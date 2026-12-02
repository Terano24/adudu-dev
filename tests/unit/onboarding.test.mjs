import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { call, closePool, login, resetDatabase } from './helpers.mjs'

const as = {}
before(async () => {
  resetDatabase()
  for (const name of ['admin', 'anggota', 'alumni']) as[name] = await login(name)
})
after(closePool)

test('langkah onboarding bawaan dan progres tersimpan per pengguna', async () => {
  const { data } = await call('GET', '/onboarding', { cookie: as.anggota })
  assert.deepEqual(data.steps.map((s) => s.title), ['Kenali tim dan peran', 'Baca dokumen wajib di Vault', 'Coba Board', 'Lihat telemetri'])
  const first = data.steps[0].id
  const done = await call('PUT', `/onboarding/steps/${first}/progress`, { cookie: as.anggota, body: { done: true } })
  assert.deepEqual(done.data.progress.map((p) => p.stepId), [first])
  assert.equal((await call('GET', '/onboarding', { cookie: as.alumni })).data.progress.length, 0)
  const undone = await call('PUT', `/onboarding/steps/${first}/progress`, { cookie: as.anggota, body: { done: false } })
  assert.equal(undone.data.progress.length, 0)
})

test('hanya Admin/PO yang bisa menambah, mengubah, mengurutkan, dan menghapus langkah', async () => {
  const step = { title: 'Ikuti sprint review', description: 'Hadir di sprint review pertama.', docId: 'CTH-007' }
  assert.equal((await call('POST', '/onboarding/steps', { cookie: as.anggota, body: step })).status, 403)
  const created = await call('POST', '/onboarding/steps', { cookie: as.admin, body: step })
  const added = created.data.steps.at(-1)
  assert.equal(added.docTitle.startsWith('Karakterisasi PEM'), true)
  const ids = created.data.steps.map((s) => s.id)
  const reordered = await call('POST', '/onboarding/steps/reorder', { cookie: as.admin, body: { ids: [added.id, ...ids.slice(0, -1)] } })
  assert.equal(reordered.data.steps[0].id, added.id)
  assert.equal((await call('POST', '/onboarding/steps/reorder', { cookie: as.admin, body: { ids: [added.id] } })).status, 400)
  const edited = await call('PATCH', `/onboarding/steps/${added.id}`, { cookie: as.admin, body: { title: 'Ikuti sprint review dan retro' } })
  assert.equal(edited.data.steps[0].title, 'Ikuti sprint review dan retro')
  assert.equal((await call('PATCH', `/onboarding/steps/${added.id}`, { cookie: as.admin, body: { linkPath: 'https://evil.example' } })).status, 400)
  assert.equal((await call('DELETE', `/onboarding/steps/${added.id}`, { cookie: as.alumni })).status, 403)
  assert.equal((await call('DELETE', `/onboarding/steps/${added.id}`, { cookie: as.admin })).data.steps.length, 4)
})

test('retrospective: anggota bisa menambah, alumni hanya melihat', async () => {
  const body = { title: 'Retro Sprint 2', sprintId: 2, eventDate: '2026-12-21', wentWell: 'Review cepat', toImprove: 'Deadline', actions: ['Buat template card', 'Cek DoD harian'] }
  assert.equal((await call('POST', '/retrospectives', { cookie: as.alumni, body })).status, 403)
  const { data } = await call('POST', '/retrospectives', { cookie: as.anggota, body })
  const retro = data.retrospectives.find((r) => r.title === 'Retro Sprint 2')
  assert.equal(retro.sprintName, 'Sprint 2')
  assert.deepEqual(retro.actions.map((a) => a.text), ['Buat template card', 'Cek DoD harian'])
})

test('aksi retrospective menjadi card dengan satu klik, tidak bisa dua kali', async () => {
  const { data } = await call('GET', '/evaluations', { cookie: as.anggota })
  const retro = data.retrospectives.find((r) => r.title === 'Retrospective Sprint 1')
  const action = retro.actions[0]
  assert.equal((await call('POST', `/retrospectives/${retro.id}/actions/${action.id}/card`, { cookie: as.alumni })).status, 403)
  const converted = await call('POST', `/retrospectives/${retro.id}/actions/${action.id}/card`, { cookie: as.anggota })
  assert.match(converted.data.cardId, /^CARD-\d+$/)
  const board = await call('GET', '/board', { cookie: as.anggota })
  const card = board.data.cards.find((c) => c.id === converted.data.cardId)
  assert.equal(card.column, 'To Do')
  assert.equal(card.title, action.text)
  assert.equal((await call('POST', `/retrospectives/${retro.id}/actions/${action.id}/card`, { cookie: as.anggota })).status, 409)
})

test('lessons learned dengan tag; hanya pembuat atau Admin/PO yang bisa menghapus', async () => {
  const created = await call('POST', '/lessons', { cookie: as.anggota, body: { title: 'Cek baut roda', body: 'Torsi baut dicek sebelum run.', tags: '#Safety, Chassis' } })
  const lesson = created.data.lessons.find((l) => l.title === 'Cek baut roda')
  assert.deepEqual(lesson.tags, ['Safety', 'Chassis'])
  const other = created.data.lessons.find((l) => l.createdById !== lesson.createdById)
  if (other) assert.equal((await call('DELETE', `/lessons/${other.id}`, { cookie: as.alumni })).status, 403)
  assert.equal((await call('DELETE', `/lessons/${lesson.id}`, { cookie: as.admin })).status, 200)
})
