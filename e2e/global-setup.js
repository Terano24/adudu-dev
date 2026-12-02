import { execFileSync } from 'node:child_process'
import { E2E_DATABASE_URL } from '../playwright.config.js'

/** Database E2E selalu mulai dari data awal yang sama (termasuk akun dan data demo). */
export default function globalSetup() {
  execFileSync('node', ['scripts/db.mjs', 'reset', '--yes'], {
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL, SEED_DEMO: 'true' },
    stdio: 'inherit',
  })
}
