import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { call, closePool, login, resetDatabase } from './helpers.mjs'

const as = {}
const RUN = '/telemetry/runs/RUN-2026-003'
before(async () => {
  resetDatabase()
  for (const name of ['admin', 'anggota', 'alumni']) as[name] = await login(name)
})
after(closePool)

test('hanya Alumni yang bisa mereview run; Admin/PO dan Anggota Tim tidak', async () => {
  assert.equal((await call('PUT', `${RUN}/review`, { cookie: as.alumni, body: { rating: 4, note: 'Stabil' } })).status, 200)
  assert.equal((await call('PUT', `${RUN}/review`, { cookie: as.admin, body: { rating: 5, note: 'Bagus' } })).status, 403)
  assert.equal((await call('PUT', `${RUN}/review`, { cookie: as.anggota, body: { rating: 5, note: 'x' } })).status, 403)
})

test('satu reviewer satu review, mengirim ulang memperbarui', async () => {
  const again = await call('PUT', `${RUN}/review`, { cookie: as.alumni, body: { rating: 2, note: 'Ada anomali' } })
  assert.equal(again.data.updated, true)
  const mine = again.data.feedback.reviews.filter((r) => r.username === 'alumni')
  assert.equal(mine.length, 1)
  assert.equal(mine[0].rating, 2)
  assert.ok(mine[0].updatedAt)
})

test('rata-rata rating tampil di daftar run', async () => {
  const { data } = await call('GET', '/telemetry/runs', { cookie: as.anggota })
  const run = data.runs.find((r) => r.id === 'RUN-2026-003')
  assert.equal(run.avgRating, 2)
  assert.equal(run.reviewCount, 1)
})

test('validasi review', async () => {
  assert.equal((await call('PUT', `${RUN}/review`, { cookie: as.alumni, body: { rating: 6, note: 'x' } })).status, 400)
  assert.equal((await call('PUT', `${RUN}/review`, { cookie: as.alumni, body: { rating: 3, note: ' ' } })).status, 400)
  assert.equal((await call('PUT', '/telemetry/runs/RUN-X/review', { cookie: as.alumni, body: { rating: 3, note: 'x' } })).status, 404)
})

test('anggota bisa berkomentar dengan tautan waktu/lap dan membalas', async () => {
  const root = await call('POST', `${RUN}/comments`, { cookie: as.anggota, body: { text: 'Tegangan turun di sini', timeSec: 155.5 } })
  assert.equal(root.status, 200)
  const reply = await call('POST', `${RUN}/comments`, { cookie: as.alumni, body: { text: 'Cek konektor', parentId: root.data.commentId } })
  const lap = await call('POST', `${RUN}/comments`, { cookie: as.anggota, body: { text: 'Lap ini paling efisien', lap: 2 } })
  const comments = lap.data.feedback.comments
  assert.equal(comments.find((c) => c.id === root.data.commentId).timeSec, 155.5)
  assert.equal(comments.find((c) => c.id === reply.data.commentId).parentId, root.data.commentId)
  assert.equal(comments.find((c) => c.id === lap.data.commentId).lap, 2)
})

test('tautan di luar run dan balasan ke run lain ditolak', async () => {
  assert.equal((await call('POST', `${RUN}/comments`, { cookie: as.anggota, body: { text: 'x', timeSec: 99999 } })).status, 400)
  assert.equal((await call('POST', `${RUN}/comments`, { cookie: as.anggota, body: { text: 'x', lap: 99 } })).status, 400)
  const other = await call('POST', '/telemetry/runs/RUN-2026-001/comments', { cookie: as.anggota, body: { text: 'run lain' } })
  const wrong = await call('POST', `${RUN}/comments`, { cookie: as.anggota, body: { text: 'x', parentId: other.data.commentId } })
  assert.equal(wrong.status, 400)
})

test('hanya penulis yang bisa menghapus komentar; balasan ikut terhapus', async () => {
  const root = await call('POST', `${RUN}/comments`, { cookie: as.anggota, body: { text: 'Akan dihapus' } })
  await call('POST', `${RUN}/comments`, { cookie: as.admin, body: { text: 'Balasan', parentId: root.data.commentId } })
  assert.equal((await call('DELETE', `/comments/${root.data.commentId}`, { cookie: as.alumni })).status, 403)
  const removed = await call('DELETE', `/comments/${root.data.commentId}`, { cookie: as.anggota })
  assert.ok(!removed.data.feedback.comments.some((c) => c.text === 'Akan dihapus' || c.text === 'Balasan'))
})
