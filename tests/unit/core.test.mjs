import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import { call, closePool, login, resetDatabase } from './helpers.mjs'

/** @type {Record<string, string>} */
const as = {}

before(async () => {
  resetDatabase()
  for (const name of ['admin', 'anggota', 'alumni']) as[name] = await login(name)
})
after(closePool)

describe('Autentikasi', () => {
  test('password salah ditolak dan tanpa sesi tidak bisa membaca data', async () => {
    assert.equal((await call('POST', '/auth/login', { body: { username: 'admin', password: 'salah' } })).status, 401)
    assert.equal((await call('GET', '/board')).status, 401)
  })

  test('cookie palsu atau diubah tidak diterima', async () => {
    const tampered = as.alumni.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'))
    assert.equal((await call('GET', '/board', { cookie: tampered })).status, 401)
  })

  test('permintaan tanpa header keamanan ditolak (CSRF)', async () => {
    const result = await call('POST', '/cards', { cookie: as.admin, body: { title: 'x' }, headers: { 'x-senaflow': '' } })
    assert.equal(result.status, 403)
  })

  test('peran diambil dari database', async () => {
    const { data } = await call('GET', '/auth/me', { cookie: as.alumni })
    assert.equal(data.user.role, 'Alumni Reviewer')
  })
})

describe('RBAC di server', () => {
  test('Alumni tidak bisa membuat, mengubah, memindahkan, atau menghapus card', async () => {
    const attempts = [
      ['POST', '/cards', { title: 'Card alumni' }],
      ['PATCH', '/cards/CARD-003', { title: 'Diubah alumni' }],
      ['POST', '/cards/CARD-003/move', { to: 'In Progress' }],
      ['DELETE', '/cards/CARD-003'],
      ['POST', '/cards/CARD-003/dod/dod-1'],
      ['POST', '/dod-items', { text: 'x' }],
      ['PATCH', '/backlog/PBI-001/priority', { priority: 'Could' }],
    ]
    for (const [method, path, body] of attempts) {
      const result = await call(method, path, { cookie: as.alumni, body })
      assert.equal(result.status, 403, `${method} ${path}`)
    }
    const { data } = await call('GET', '/board', { cookie: as.alumni })
    const card = data.cards.find((c) => c.id === 'CARD-003')
    assert.equal(card.title, 'Papan Kanban 4 Kolom Interaktif')
    assert.equal(card.column, 'To Do')
  })

  test('Anggota Tim hanya bisa menghapus card buatannya sendiri', async () => {
    const other = await call('DELETE', '/cards/CARD-004', { cookie: as.anggota })
    assert.equal(other.status, 403)
    const { data } = await call('POST', '/cards', { cookie: as.anggota, body: { title: 'Card milik anggota' } })
    const mine = data.board.cards.find((c) => c.title === 'Card milik anggota')
    assert.equal((await call('DELETE', `/cards/${mine.id}`, { cookie: as.anggota })).status, 200)
  })

  test('persetujuan khusus PO dan review khusus Alumni', async () => {
    assert.equal((await call('POST', '/cards/CARD-005/approval', { cookie: as.alumni, body: { decision: 'approved', reason: 'x' } })).status, 403)
    const poReview = await call('PUT', '/cards/CARD-005/review', { cookie: as.admin, body: { rating: 5, note: 'x' } })
    assert.equal(poReview.status, 403)
    assert.equal((await call('PUT', '/cards/CARD-005/review', { cookie: as.alumni, body: { rating: 4, note: 'Rapi' } })).status, 200)
  })

  test('Anggota Tim tidak bisa mereview, menyetujui, atau mengubah prioritas backlog', async () => {
    assert.equal((await call('PUT', '/cards/CARD-005/review', { cookie: as.anggota, body: { rating: 5, note: 'x' } })).status, 403)
    assert.equal((await call('POST', '/cards/CARD-005/approval', { cookie: as.anggota, body: { decision: 'approved', reason: 'x' } })).status, 403)
    assert.equal((await call('PATCH', '/backlog/PBI-001/priority', { cookie: as.anggota, body: { priority: 'Could' } })).status, 403)
  })

  test('Reset data ditolak untuk selain Admin', async () => {
    assert.equal((await call('POST', '/dev/reset', { cookie: as.anggota })).status, 403)
  })
})

describe('Board', () => {
  test('buat, pindah, dan riwayat perpindahan tercatat', async () => {
    const created = await call('POST', '/cards', { cookie: as.anggota, body: { title: 'Card uji', points: 3 } })
    assert.equal(created.status, 200)
    const id = created.data.cardId
    const moved = await call('POST', `/cards/${id}/move`, { cookie: as.anggota, body: { to: 'In Progress' } })
    const card = moved.data.board.cards.find((c) => c.id === id)
    assert.equal(card.column, 'In Progress')
    assert.equal(card.history.at(-1).to, 'In Progress')
    assert.ok(card.history.at(-1).movedAt)
  })

  test('Done ditolak saat DoD belum lengkap, lewat move maupun form', async () => {
    const move = await call('POST', '/cards/CARD-001/move', { cookie: as.admin, body: { to: 'Done' } })
    assert.equal(move.status, 409)
    assert.ok(move.data.gate)
    assert.match(move.data.reasons[0], /2\/5/)
    const form = await call('PATCH', '/cards/CARD-001', { cookie: as.admin, body: { column: 'Done' } })
    assert.equal(form.status, 409)
    assert.equal((await call('POST', '/cards', { cookie: as.admin, body: { title: 'x', column: 'Done' } })).status, 409)
  })

  test('DoD lengkap + disetujui boleh Done', async () => {
    await call('POST', '/cards/CARD-005/dod/dod-5', { cookie: as.admin })
    assert.equal((await call('POST', '/cards/CARD-005/move', { cookie: as.admin, body: { to: 'Done' } })).status, 409)
    await call('POST', '/cards/CARD-005/approval', { cookie: as.admin, body: { decision: 'approved', reason: 'Sesuai' } })
    const done = await call('POST', '/cards/CARD-005/move', { cookie: as.admin, body: { to: 'Done' } })
    assert.equal(done.status, 200)
  })

  test('approval lama direset saat card Done dibuka kembali ke Review', async () => {
    const { data } = await call('POST', '/cards/CARD-005/move', { cookie: as.admin, body: { to: 'Review' } })
    const card = data.board.cards.find((c) => c.id === 'CARD-005')
    assert.equal(card.column, 'Review')
    assert.equal(card.approval, null)
    assert.equal((await call('POST', '/cards/CARD-005/move', { cookie: as.admin, body: { to: 'Done' } })).status, 409)
  })

  test('poin DoD tidak bisa dihapus hingga di bawah 5', async () => {
    const blocked = await call('DELETE', '/dod-items/dod-1', { cookie: as.admin })
    assert.equal(blocked.status, 409)
    assert.match(blocked.error || blocked.data.error, /minimal 5/)
    const { data } = await call('POST', '/dod-items', { cookie: as.admin, body: { text: 'Poin tambahan' } })
    const extra = data.board.dodTemplate.at(-1)
    assert.equal((await call('DELETE', `/dod-items/${extra.id}`, { cookie: as.admin })).status, 200)
  })

  test('PATCH tidak bisa mengubah field di luar daftar', async () => {
    await call('PATCH', '/cards/CARD-002', { cookie: as.admin, body: { title: 'Baru', created_by: 99, history: [] } })
    const { data } = await call('GET', '/board', { cookie: as.admin })
    const card = data.cards.find((c) => c.id === 'CARD-002')
    assert.equal(card.title, 'Baru')
    assert.equal(card.history.length, 1)
  })

  test('komentar dan hanya penulis yang bisa menghapus', async () => {
    const { data } = await call('POST', '/cards/CARD-002/comments', { cookie: as.alumni, body: { text: 'Masukan alumni' } })
    const comment = data.board.cards.find((c) => c.id === 'CARD-002').comments.at(-1)
    assert.equal(comment.name, 'Ir. Ahmad Reza (Alumni)')
    assert.equal((await call('DELETE', `/comments/${comment.id}`, { cookie: as.anggota })).status, 403)
    assert.equal((await call('DELETE', `/comments/${comment.id}`, { cookie: as.alumni })).status, 200)
  })

  test('dependensi melingkar ditolak', async () => {
    assert.equal((await call('POST', '/cards/CARD-003/dependencies', { cookie: as.admin, body: { dependsOnId: 'CARD-004' } })).status, 200)
    assert.equal((await call('POST', '/cards/CARD-004/dependencies', { cookie: as.admin, body: { dependsOnId: 'CARD-003' } })).status, 409)
  })
})
