import { HttpError, readBody, sendJson } from './http.js'
import { loadUser, readSessionUserId } from './auth.js'

/**
 * @typedef {{ id: number, username: string, name: string, role: string, assigneeName: string | null }} User
 * @typedef {{
 *   req: import('node:http').IncomingMessage & { body?: any },
 *   res: import('node:http').ServerResponse,
 *   params: Record<string, string>, query: URLSearchParams, user: User,
 *   body: (options?: { limit?: number, raw?: boolean }) => Promise<any>,
 * }} Context
 * @typedef {(ctx: Context) => Promise<any>} Handler
 */

/** @type {{ method: string, pattern: RegExp, keys: string[], handler: Handler, isPublic: boolean }[]} */
const routes = []

/** @param {string} method @param {string} path mis. '/cards/:id/move' @param {Handler} handler */
export function route(method, path, handler, { isPublic = false } = {}) {
  const keys = []
  const pattern = new RegExp(
    `^${path.replace(/:([a-zA-Z]+)/g, (_, key) => {
      keys.push(key)
      return '([^/]+)'
    })}$`
  )
  routes.push({ method, pattern, keys, handler, isPublic })
}

/** Path API tanpa awalan /api. Di Vercel, path dikirim lewat query __path (lihat vercel.json). */
function resolvePath(url) {
  const forwarded = url.searchParams.get('__path')
  const raw = forwarded !== null ? `/${forwarded}` : url.pathname.replace(/^\/api(?=\/|$)/, '')
  return raw.replace(/\/+$/, '') || '/'
}

export async function dispatch(req, res) {
  try {
    const url = new URL(req.url || '/', 'http://localhost')
    const path = resolvePath(url)
    const candidates = routes.filter((r) => r.pattern.test(path))
    if (candidates.length === 0) throw new HttpError(404, 'Endpoint tidak ditemukan.')
    const match = candidates.find((r) => r.method === req.method)
    if (!match) throw new HttpError(405, 'Metode tidak diizinkan.')

    // Permintaan yang mengubah data wajib membawa header khusus. Situs lain tidak bisa
    // mengirimnya tanpa izin CORS, jadi serangan CSRF tertahan.
    if (req.method !== 'GET' && req.headers['x-senaflow'] !== '1') {
      throw new HttpError(403, 'Permintaan ditolak (header keamanan tidak ada).')
    }

    const user = await loadUser(readSessionUserId(req))
    if (!match.isPublic && !user) throw new HttpError(401, 'Sesi berakhir. Silakan login kembali.')

    const values = path.match(match.pattern).slice(1).map(decodeURIComponent)
    const params = Object.fromEntries(match.keys.map((key, i) => [key, values[i]]))
    const result = await match.handler({
      req,
      res,
      params,
      query: url.searchParams,
      user,
      body: (options) => readBody(req, options),
    })
    if (!res.writableEnded) sendJson(res, 200, result ?? { success: true })
  } catch (error) {
    if (error instanceof HttpError) {
      sendJson(res, error.status, { success: false, error: error.message, ...error.extra })
    } else {
      console.error('[api]', error)
      sendJson(res, 500, { success: false, error: 'Terjadi kesalahan di server. Coba lagi.' })
    }
  }
}
