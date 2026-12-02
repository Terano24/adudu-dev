export class HttpError extends Error {
  /** @param {number} status @param {string} message @param {Record<string, any>} [extra] */
  constructor(status, message, extra = {}) {
    super(message)
    this.status = status
    this.extra = extra
  }
}

export const badRequest = (message, extra) => new HttpError(400, message, extra)
export const forbidden = (message = 'Akses ditolak untuk peran Anda.') => new HttpError(403, message, { denied: true })
export const notFound = (what = 'Data') => new HttpError(404, `${what} tidak ditemukan.`)
export const conflict = (message, extra) => new HttpError(409, message, extra)

/** Membaca body request (JSON atau mentah) dengan batas ukuran. */
export async function readBody(req, { limit = 200_000, raw = false } = {}) {
  // Vercel bisa sudah mem-parse body; aliran tetap terbaca selama req.body belum diakses.
  if (!raw && req.readableEnded && req.body !== undefined) return req.body
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw new HttpError(413, `Ukuran data melebihi batas ${Math.round(limit / 1_000_000)} MB.`)
    chunks.push(chunk)
  }
  const buffer = Buffer.concat(chunks)
  if (raw) return buffer
  if (buffer.length === 0) return {}
  try {
    return JSON.parse(buffer.toString('utf8'))
  } catch {
    throw badRequest('Format JSON tidak valid.')
  }
}

export function sendJson(res, status, data) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(data))
}

export function parseCookies(header = '') {
  return Object.fromEntries(
    header
      .split(';')
      .map((part) => part.trim().split('='))
      .filter(([key]) => key)
      .map(([key, ...rest]) => [key, decodeURIComponent(rest.join('='))])
  )
}

export function serializeCookie(name, value, { maxAge, secure }) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`]
  if (secure) parts.push('Secure')
  return parts.join('; ')
}

/** Teks wajib diisi dengan panjang maksimum. */
export function requireText(value, label, max = 500) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (!text) throw badRequest(`${label} wajib diisi.`)
  if (text.length > max) throw badRequest(`${label} maksimal ${max} karakter.`)
  return text
}

export function optionalText(value, max = 4000) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text.length > max) throw badRequest(`Teks maksimal ${max} karakter.`)
  return text
}
