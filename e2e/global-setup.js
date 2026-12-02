import { execFileSync } from 'node:child_process'
import pg from 'pg'
import { E2E_DATABASE_URL } from '../playwright.config.js'

/** Database E2E selalu mulai dari data awal yang sama (termasuk akun dan data demo). */
export default async function globalSetup() {
  execFileSync('node', ['scripts/db.mjs', 'reset', '--yes'], {
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL, SEED_DEMO: 'true' },
    stdio: 'inherit',
  })
  // Tur pengenalan diuji tersendiri (guide.spec.js); di tes lain tur dianggap sudah dilihat.
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL })
  await client.connect()
  await client.query('update users set tour_completed_at = now()')
  await client.end()
}
