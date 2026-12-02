/**
 * Mengimpor hasil simulator (.json atau .csv) ke database sebagai run Replay.
 *   npm run telemetry:import -- simulator/RUN-2026-004.json [--replace]
 */
import pg from 'pg'
import { loadEnvFiles } from './env.mjs'
import { prepareRun, readRunFile, saveRun } from '../db/telemetry.mjs'

loadEnvFiles()
const files = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))
const replace = process.argv.includes('--replace')
if (files.length === 0) {
  console.error('Pakai: npm run telemetry:import -- <file.json|file.csv> [--replace]')
  process.exit(1)
}
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL belum diatur.')
  process.exit(1)
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()
try {
  for (const file of files) {
    const prepared = prepareRun(readRunFile(file))
    await client.query('begin')
    await saveRun(client, prepared, { replace })
    await client.query('commit')
    console.log(`✓ ${prepared.id}: ${prepared.sampleCount} sampel, ${prepared.lapCount} lap`)
  }
} catch (error) {
  await client.query('rollback').catch(() => {})
  console.error(`Gagal mengimpor: ${error.message}`)
  process.exitCode = 1
} finally {
  await client.end()
}
