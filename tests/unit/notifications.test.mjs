import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import { call, closePool, login, query, resetDatabase } from './helpers.mjs'

const as = {}
before(async () => {
  resetDatabase()
  for (const name of ['admin', 'anggota', 'alumni']) as[name] = await login(name)
})
beforeEach(() => query('delete from notifications'))
after(closePool)

const inbox = async (name) => (await call('GET', '/notifications', { cookie: as[name] })).data

test('komentar di card memberi tahu pembuat dan assignee, bukan penulisnya', async () => {
  // CARD-001 dibuat admin dan di-assign ke Dian Permana (akun "anggota").
  await call('POST', '/cards/CARD-001/comments', { cookie: as.alumni, body: { text: 'Cek layout HP' } })
  const admin = await inbox('admin')
  const anggota = await inbox('anggota')
  assert.equal(admin.unreadCount, 1)
  assert.equal(anggota.items[0].type, 'comment')
  assert.match(anggota.items[0].link, /\/board\?card=CARD-001/)
  assert.equal((await inbox('alumni')).unreadCount, 0)
})

test('@mention memberi notifikasi khusus, ikut berkomentar ikut diberi tahu', async () => {
  await call('POST', '/cards/CARD-003/comments', { cookie: as.anggota, body: { text: 'Mohon dicek @alumni' } })
  const alumni = await inbox('alumni')
  assert.equal(alumni.items[0].type, 'mention')
  await call('POST', '/cards/CARD-003/comments', { cookie: as.admin, body: { text: 'Sudah saya prioritaskan' } })
  const anggota = await inbox('anggota')
  assert.ok(anggota.items.some((n) => n.type === 'comment' && n.title.includes('mengomentari CARD-003')))
})

test('di-assign dan permintaan persetujuan', async () => {
  await call('PATCH', '/cards/CARD-004', { cookie: as.admin, body: { assignee: 'Dian Permana' } })
  assert.equal((await inbox('anggota')).items[0].type, 'assigned')
  await call('POST', '/cards/CARD-004/move', { cookie: as.anggota, body: { to: 'Review' } })
  assert.equal((await inbox('admin')).items.filter((n) => n.type === 'approval_request').length, 1)
  // Persetujuan tugas PO, jadi alumni tidak diminta menyetujui.
  assert.equal((await inbox('alumni')).items.filter((n) => n.type === 'approval_request').length, 0)
})

test('review dan keputusan persetujuan ke pemilik card', async () => {
  await call('PUT', '/cards/CARD-004/review', { cookie: as.alumni, body: { rating: 4, note: 'Drag halus' } })
  await call('POST', '/cards/CARD-004/approval', { cookie: as.admin, body: { decision: 'revision', reason: 'Tambah animasi' } })
  const types = (await inbox('anggota')).items.map((n) => n.type)
  assert.ok(types.includes('review'))
  assert.ok(types.includes('approval_decision'))
})

test('komentar dan review run memberi tahu peserta diskusi run', async () => {
  const first = await call('POST', '/telemetry/runs/RUN-2026-002/comments', { cookie: as.anggota, body: { text: 'Lap 4 lambat' } })
  await call('POST', '/telemetry/runs/RUN-2026-002/comments', { cookie: as.alumni, body: { text: 'Cek ban', parentId: first.data.commentId } })
  const anggota = await inbox('anggota')
  assert.ok(anggota.items[0].title.includes('membalas'))
  assert.match(anggota.items[0].link, /\/telemetry\?run=RUN-2026-002&comment=\d+/)
  await call('PUT', '/telemetry/runs/RUN-2026-002/review', { cookie: as.alumni, body: { rating: 5, note: 'Baik' } })
  assert.ok((await inbox('anggota')).items.some((n) => n.type === 'review'))
})

test('tandai dibaca hanya untuk notifikasi milik sendiri', async () => {
  await call('POST', '/cards/CARD-001/comments', { cookie: as.alumni, body: { text: 'Halo' } })
  const [item] = (await inbox('anggota')).items
  assert.equal((await call('POST', `/notifications/${item.id}/read`, { cookie: as.admin })).status, 404)
  await call('POST', `/notifications/${item.id}/read`, { cookie: as.anggota })
  assert.equal((await inbox('anggota')).unreadCount, 0)
  await call('POST', '/cards/CARD-001/comments', { cookie: as.alumni, body: { text: 'Lagi' } })
  await call('POST', '/notifications/read-all', { cookie: as.admin })
  assert.equal((await inbox('admin')).unreadCount, 0)
  assert.equal((await inbox('anggota')).unreadCount, 1)
})
