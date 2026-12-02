import { assertLoginAllowed, clearSessionCookie, createSessionCookie, PUBLIC_USER_COLUMNS, recordLoginAttempt } from '../auth.js'
import { query } from '../db.js'
import { HttpError } from '../http.js'
import { verifyPassword } from '../passwords.js'
import { route } from '../router.js'

const clientIp = (req) => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim()

route(
  'POST',
  '/auth/login',
  async ({ req, res, body }) => {
    const { username, password } = await body()
    const name = String(username || '').trim().toLowerCase()
    if (!name || !password) throw new HttpError(400, 'Username dan password wajib diisi.')
    const ip = clientIp(req)
    await assertLoginAllowed(name, ip)

    const { rows } = await query(`select ${PUBLIC_USER_COLUMNS}, password_hash from users where username = $1`, [name])
    const account = rows[0]
    const isValid = account ? await verifyPassword(String(password), account.password_hash) : false
    await recordLoginAttempt(name, ip, isValid)
    if (!isValid) throw new HttpError(401, 'Username atau password salah.')

    const { password_hash: _hash, ...user } = account
    res.setHeader('Set-Cookie', createSessionCookie(user.id, req))
    return { success: true, user }
  },
  { isPublic: true }
)

route(
  'POST',
  '/auth/logout',
  async ({ req, res }) => {
    res.setHeader('Set-Cookie', clearSessionCookie(req))
    return { success: true }
  },
  { isPublic: true }
)

route('GET', '/auth/me', async ({ user }) => ({ user }), { isPublic: true })

/** Tur pengenalan: tandai selesai, atau kosongkan agar tampil lagi. */
route('POST', '/auth/tour', async ({ user, body }) => {
  const { completed } = await body()
  const { rows } = await query(
    `update users set tour_completed_at = ${completed ? 'now()' : 'null'} where id = $1 returning ${PUBLIC_USER_COLUMNS}`,
    [user.id]
  )
  return { user: rows[0] }
})
