/**
 * Mengisi Knowledge Vault dengan dokumen CONTOH (fiktif) beserta PDF-nya (PBI-019).
 *   npm run seed:vault              untuk database lokal/development
 *   npm run seed:vault -- --force   untuk database production (hanya jika memang diinginkan)
 * Tidak pernah dijalankan otomatis di production. Hapus kembali lewat tombol
 * "Hapus semua contoh" di halaman Vault (khusus Admin/PO).
 */
import pg from 'pg'
import { loadEnvFiles } from './env.mjs'
import { seedVaultSamples } from '../db/seed/vaultSamples.mjs'

loadEnvFiles()
const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL belum diatur.')
  process.exit(1)
}

const looksProduction =
  process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production' || /neon\.tech|vercel-storage/.test(url)
if (looksProduction && !process.argv.includes('--force')) {
  console.error('Database terlihat seperti production. Data contoh tidak dimasukkan.')
  console.error('Jika memang ingin, jalankan ulang dengan: npm run seed:vault -- --force')
  process.exit(1)
}

const client = new pg.Client({ connectionString: url })
await client.connect()
try {
  await client.query('begin')
  const count = await seedVaultSamples(client)
  await client.query('commit')
  console.log(`✓ ${count} dokumen contoh (fiktif) beserta PDF dimasukkan ke Vault.`)
} catch (error) {
  await client.query('rollback')
  console.error(`Gagal: ${error.message}`)
  process.exitCode = 1
} finally {
  await client.end()
}
