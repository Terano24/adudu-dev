/**
 * Perintah database:
 *   node scripts/db.mjs migrate        jalankan migrasi yang belum ada
 *   node scripts/db.mjs seed           isi data awal (hanya jika database masih kosong)
 *   node scripts/db.mjs reset --yes    hapus semua tabel lalu migrate + seed (khusus lokal/test)
 * Memakai DATABASE_URL dari environment atau file .env / .env.local.
 */
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'
import { loadEnvFiles } from './env.mjs'
import { seedCore } from '../db/seed/core.mjs'

loadEnvFiles()
const [command, flag] = process.argv.slice(2)
const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL belum diatur. Salin .env.example ke .env lalu isi.')
  process.exit(1)
}

const client = new pg.Client({ connectionString: url })
await client.connect()

async function migrate() {
  await client.query('create table if not exists schema_migrations (name text primary key, at timestamptz default now())')
  const dir = path.resolve('db/migrations')
  const done = new Set((await client.query('select name from schema_migrations')).rows.map((r) => r.name))
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(file)) continue
    await client.query('begin')
    try {
      await client.query(fs.readFileSync(path.join(dir, file), 'utf8'))
      await client.query('insert into schema_migrations (name) values ($1)', [file])
      await client.query('commit')
      console.log(`✓ migrasi ${file}`)
    } catch (error) {
      await client.query('rollback')
      throw error
    }
  }
}

async function seed() {
  const { rows } = await client.query('select count(*)::int as n from users')
  if (rows[0].n > 0) {
    console.log('Database sudah berisi data; seed dilewati.')
    return
  }
  await client.query('begin')
  try {
    await seedCore(client)
    await client.query('commit')
    console.log('✓ data awal dimasukkan')
  } catch (error) {
    await client.query('rollback')
    throw error
  }
}

const isProductionUrl = /neon\.tech|vercel-storage|amazonaws/.test(url)

try {
  if (command === 'migrate') await migrate()
  else if (command === 'seed') {
    await migrate()
    await seed()
  } else if (command === 'reset') {
    if (flag !== '--yes' || isProductionUrl) {
      console.error('Reset menghapus semua data. Hanya untuk database lokal/test, jalankan dengan --yes.')
      process.exit(1)
    }
    await client.query('drop schema public cascade; create schema public;')
    await migrate()
    await seed()
  } else {
    console.error('Perintah: migrate | seed | reset --yes')
    process.exit(1)
  }
} finally {
  await client.end()
}
