/**
 * Pembantu tes API: memakai database test (DATABASE_URL_TEST, default senaflow_test),
 * mereset isinya, dan memanggil handler seperti request HTTP sungguhan.
 */
import { execFileSync } from 'node:child_process'
import { Readable } from 'node:stream'

process.env.DATABASE_URL = process.env.DATABASE_URL_TEST || 'postgres://localhost:5432/senaflow_test'
process.env.SEED_DEMO = 'true'
process.env.ENABLE_DEV_TOOLS = 'true'
delete process.env.VERCEL_ENV

export function resetDatabase() {
  execFileSync('node', ['scripts/db.mjs', 'reset', '--yes'], { env: process.env, stdio: 'pipe' })
}

const { default: handler } = await import('../../server/handler.js')
export const { closePool, query } = await import('../../server/db.js')

/**
 * Memanggil API tanpa server HTTP.
 * @param {string} method @param {string} path @param {{ body?: any, cookie?: string, raw?: Buffer, contentType?: string, headers?: Record<string, string> }} [options]
 */
export async function call(method, path, { body, cookie, raw, contentType, headers = {} } = {}) {
  const payload = raw ?? (body === undefined ? Buffer.alloc(0) : Buffer.from(JSON.stringify(body)))
  const req = Object.assign(Readable.from(payload.length ? [payload] : []), {
    method,
    url: `/api${path}`,
    headers: {
      'x-senaflow': '1',
      'content-type': contentType || 'application/json',
      ...(cookie ? { cookie } : {}),
      ...headers,
    },
    socket: { remoteAddress: '127.0.0.1' },
  })
  const res = {
    statusCode: 200,
    headers: {},
    chunks: [],
    writableEnded: false,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value
    },
    end(chunk) {
      if (chunk) this.chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
      this.writableEnded = true
    },
  }
  await handler(req, res)
  const buffer = Buffer.concat(res.chunks)
  const isJson = String(res.headers['content-type'] || '').includes('json')
  return { status: res.statusCode, headers: res.headers, data: isJson ? JSON.parse(buffer.toString() || '{}') : buffer }
}

/** Login sebagai akun demo dan kembalikan cookie sesinya. */
export async function login(username) {
  const { status, headers } = await call('POST', '/auth/login', { body: { username, password: username } })
  if (status !== 200) throw new Error(`login ${username} gagal (${status})`)
  return String(headers['set-cookie']).split(';')[0]
}
