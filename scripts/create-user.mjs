/**
 * Membuat atau memperbarui akun pengguna (untuk production, pengganti akun demo).
 *
 *   npm run user:create -- --username agung --name "I Nyoman Agung" --role "Admin/PO"
 *   npm run user:create -- --username dimas --name "Dimas" --role "Anggota Tim" --assignee "Dimas"
 *   npm run user:create -- --username reza --name "Ir. Ahmad Reza" --role "Alumni Reviewer" --reset-password
 *
 * Tanpa --password, password acak dibuat dan ditampilkan sekali. Berikan kepada
 * pemilik akun lewat jalur pribadi.
 */
import { randomBytes } from 'node:crypto'
import pg from 'pg'
import { loadEnvFiles } from './env.mjs'
import { hashPassword } from '../server/passwords.js'

loadEnvFiles()
const ROLES = ['Admin/PO', 'Anggota Tim', 'Alumni Reviewer']

function readArgs(argv) {
  const args = {}
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '')
    const next = argv[i + 1]
    if (next && !next.startsWith('--')) {
      args[key] = next
      i += 1
    } else args[key] = true
  }
  return args
}

const args = readArgs(process.argv.slice(2))
const username = String(args.username || '').trim().toLowerCase()
if (!/^[a-z0-9_.-]{3,40}$/.test(username) || !args.name || !ROLES.includes(args.role)) {
  console.error('Pakai: npm run user:create -- --username <nama> --name "<Nama Lengkap>" --role "Admin/PO|Anggota Tim|Alumni Reviewer"')
  console.error('Opsional: --assignee "<nama di kolom assignee card>" --division "<divisi>" --password <minimal 10 karakter> --reset-password')
  process.exit(1)
}
if (args.password && String(args.password).length < 10) {
  console.error('Password minimal 10 karakter.')
  process.exit(1)
}
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL belum diatur.')
  process.exit(1)
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()
try {
  const { rows } = await client.query('select id from users where username = $1', [username])
  const exists = Boolean(rows[0])
  const shouldSetPassword = !exists || args['reset-password'] || args.password
  const password = shouldSetPassword ? String(args.password || randomBytes(12).toString('base64url')) : null

  if (exists) {
    await client.query(
      `update users set name = $2, role = $3, division = coalesce($4, division), assignee_name = coalesce($5, assignee_name)
       ${password ? ', password_hash = $6' : ''} where username = $1`,
      [username, args.name, args.role, args.division || null, args.assignee || null, ...(password ? [await hashPassword(password)] : [])]
    )
  } else {
    await client.query(
      `insert into users (username, name, role, division, assignee_name, password_hash) values ($1,$2,$3,$4,$5,$6)`,
      [username, args.name, args.role, args.division || null, args.assignee || null, await hashPassword(password)]
    )
  }
  console.log(`✓ Akun ${username} (${args.role}) ${exists ? 'diperbarui' : 'dibuat'}.`)
  if (password && !args.password) console.log(`  Password sementara: ${password}`)
} finally {
  await client.end()
}
