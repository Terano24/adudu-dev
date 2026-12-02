import pg from 'pg'
import { HttpError } from './http.js'

// Tanggal tetap berupa 'YYYY-MM-DD', angka desimal menjadi number.
pg.types.setTypeParser(1082, (value) => value)
pg.types.setTypeParser(1700, (value) => Number(value))
pg.types.setTypeParser(20, (value) => Number(value))

/** @type {pg.Pool | null} */
let pool = null

export function getPool() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL
    if (!connectionString) throw new HttpError(503, 'Database belum dikonfigurasi (DATABASE_URL).')
    pool = new pg.Pool({ connectionString, max: Number(process.env.PG_POOL_MAX) || 5 })
  }
  return pool
}

/** @param {string} text @param {any[]} [params] */
export async function query(text, params = []) {
  return getPool().query(text, params)
}

/**
 * Menjalankan beberapa query dalam satu transaksi.
 * @template T
 * @param {(client: pg.PoolClient) => Promise<T>} fn
 * @returns {Promise<T>}
 */
export async function transaction(fn) {
  const client = await getPool().connect()
  try {
    await client.query('begin')
    const result = await fn(client)
    await client.query('commit')
    return result
  } catch (error) {
    await client.query('rollback')
    throw error
  } finally {
    client.release()
  }
}

/** ID berikutnya, mis. CARD-007. Memakai lock agar dua request tidak mendapat ID sama. */
export async function nextId(client, table, prefix) {
  await client.query(`lock table ${table} in share row exclusive mode`)
  const { rows } = await client.query(
    `select coalesce(max((regexp_match(id, '^${prefix}-(\\d+)$'))[1]::int), 0) + 1 as next from ${table}`
  )
  return `${prefix}-${String(rows[0].next).padStart(3, '0')}`
}

export async function closePool() {
  await pool?.end()
  pool = null
}
