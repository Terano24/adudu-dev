import { createHmac, timingSafeEqual } from 'node:crypto'
import { query } from './db.js'
import { HttpError, parseCookies, serializeCookie } from './http.js'

const COOKIE = 'sf_session'
const SESSION_DAYS = 7

export const isProduction = () => process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production'

function getSecret() {
  const secret = process.env.SESSION_SECRET
  if (secret && secret.length >= 32) return secret
  if (isProduction()) throw new HttpError(500, 'SESSION_SECRET belum diatur (minimal 32 karakter).')
  return 'senaflow-dev-secret-jangan-dipakai-di-production'
}

const sign = (payload) => createHmac('sha256', getSecret()).update(payload).digest('base64url')

export function createSessionCookie(userId, req) {
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: Date.now() + SESSION_DAYS * 86_400_000 })).toString(
    'base64url'
  )
  return serializeCookie(COOKIE, `${payload}.${sign(payload)}`, {
    maxAge: SESSION_DAYS * 86_400,
    secure: isSecure(req),
  })
}

export const clearSessionCookie = (req) => serializeCookie(COOKIE, '', { maxAge: 0, secure: isSecure(req) })

const isSecure = (req) => isProduction() || req.headers['x-forwarded-proto'] === 'https'

/** ID pengguna dari cookie sesi yang tanda tangannya valid dan belum kedaluwarsa. */
export function readSessionUserId(req) {
  const token = parseCookies(req.headers.cookie)[COOKIE]
  if (!token) return null
  const [payload, signature] = token.split('.')
  if (!payload || !signature) return null
  const expected = Buffer.from(sign(payload))
  const actual = Buffer.from(signature)
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null
  try {
    const { uid, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return exp > Date.now() ? uid : null
  } catch {
    return null
  }
}

export const PUBLIC_USER_COLUMNS =
  'id, username, name, role, division, assignee_name as "assigneeName", tour_completed_at as "tourCompletedAt"'

/** Peran selalu dibaca dari database pada setiap request. */
export async function loadUser(userId) {
  if (!userId) return null
  const { rows } = await query(`select ${PUBLIC_USER_COLUMNS} from users where id = $1`, [userId])
  return rows[0] || null
}

const MAX_FAILURES = 8
const WINDOW_MINUTES = 15

export async function assertLoginAllowed(username, ip) {
  const { rows } = await query(
    `select count(*)::int as n from login_attempts
     where success = false and at > now() - interval '${WINDOW_MINUTES} minutes' and (username = $1 or ip = $2)`,
    [username, ip]
  )
  if (rows[0].n >= MAX_FAILURES) {
    throw new HttpError(429, `Terlalu banyak percobaan login. Coba lagi dalam ${WINDOW_MINUTES} menit.`)
  }
}

export async function recordLoginAttempt(username, ip, success) {
  await query('insert into login_attempts (username, ip, success) values ($1, $2, $3)', [username, ip, success])
}
