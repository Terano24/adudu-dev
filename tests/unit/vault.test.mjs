import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { call, closePool, login, resetDatabase } from './helpers.mjs'

const as = {}
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n')
const doc = (extra = {}) => ({
  title: 'Analisis Rem Regeneratif',
  abstract: 'Studi pemulihan energi saat pengereman.',
  category: 'Powertrain',
  year: 2026,
  author: 'Tim Powertrain',
  tags: ['regen', 'BLDC'],
  ...extra,
})

before(async () => {
  resetDatabase()
  for (const name of ['admin', 'anggota', 'alumni']) as[name] = await login(name)
})
after(closePool)

test('Admin/PO dan anggota bisa menambah; Alumni tidak', async () => {
  assert.equal((await call('POST', '/vault/docs', { cookie: as.anggota, body: doc() })).status, 200)
  assert.equal((await call('POST', '/vault/docs', { cookie: as.admin, body: doc({ title: 'Dokumen PO' }) })).status, 200)
  assert.equal((await call('POST', '/vault/docs', { cookie: as.alumni, body: doc() })).status, 403)
})

test('hanya Admin/PO yang bisa memberi status Verified', async () => {
  assert.equal((await call('POST', '/vault/docs', { cookie: as.anggota, body: doc({ status: 'Verified' }) })).status, 403)
  const created = await call('POST', '/vault/docs', { cookie: as.anggota, body: doc({ status: 'In Review' }) })
  const id = created.data.doc.id
  assert.equal((await call('PATCH', `/vault/docs/${id}`, { cookie: as.anggota, body: { status: 'Verified' } })).status, 403)
  const verified = await call('PATCH', `/vault/docs/${id}`, { cookie: as.admin, body: { status: 'Verified' } })
  assert.equal(verified.data.doc.status, 'Verified')
  // Anggota yang mengubah isi dokumen terverifikasi membuatnya direview ulang.
  const edited = await call('PATCH', `/vault/docs/${id}`, { cookie: as.anggota, body: { abstract: 'Revisi abstrak' } })
  assert.equal(edited.data.doc.status, 'In Review')
})

test('hanya penambah dokumen atau Admin/PO yang bisa mengubah dan menghapus', async () => {
  const { data } = await call('POST', '/vault/docs', { cookie: as.admin, body: doc({ title: 'Milik PO' }) })
  assert.equal((await call('PATCH', `/vault/docs/${data.doc.id}`, { cookie: as.anggota, body: { title: 'x' } })).status, 403)
  assert.equal((await call('DELETE', `/vault/docs/${data.doc.id}`, { cookie: as.anggota })).status, 403)
  assert.equal((await call('DELETE', `/vault/docs/${data.doc.id}`, { cookie: as.alumni })).status, 403)
  assert.equal((await call('DELETE', `/vault/docs/${data.doc.id}`, { cookie: as.admin })).status, 200)
  assert.equal((await call('GET', `/vault/docs/${data.doc.id}`, { cookie: as.admin })).status, 404)
})

test('validasi: bidang, tahun, tag, dan tautan http(s) saja', async () => {
  assert.equal((await call('POST', '/vault/docs', { cookie: as.admin, body: doc({ category: 'Lain' }) })).status, 400)
  assert.equal((await call('POST', '/vault/docs', { cookie: as.admin, body: doc({ year: 1800 }) })).status, 400)
  assert.equal((await call('POST', '/vault/docs', { cookie: as.admin, body: doc({ linkUrl: 'javascript:alert(1)' }) })).status, 400)
  const ok = await call('POST', '/vault/docs', { cookie: as.admin, body: doc({ linkUrl: 'https://contoh.id/a.pdf', tags: '#CFD, Aero, CFD' }) })
  assert.equal(ok.data.doc.linkUrl, 'https://contoh.id/a.pdf')
  assert.deepEqual(ok.data.doc.tags, ['CFD', 'Aero'])
})

test('unggah PDF, buka/unduh perlu login, bukan PDF ditolak', async () => {
  const { data } = await call('POST', '/vault/docs', { cookie: as.anggota, body: doc({ title: 'Dengan berkas' }) })
  const id = data.doc.id
  const fake = await call('PUT', `/vault/docs/${id}/file?name=x.pdf`, { cookie: as.anggota, raw: Buffer.from('<html>'), contentType: 'application/pdf' })
  assert.equal(fake.status, 400)
  const wrongType = await call('PUT', `/vault/docs/${id}/file`, { cookie: as.anggota, raw: PDF, contentType: 'text/plain' })
  assert.equal(wrongType.status, 400)
  const up = await call('PUT', `/vault/docs/${id}/file?name=laporan%20rem.pdf`, { cookie: as.anggota, raw: PDF, contentType: 'application/pdf' })
  assert.equal(up.status, 200)
  assert.equal(up.data.doc.fileName, 'laporan rem.pdf')
  assert.equal(up.data.doc.fileSize, PDF.length)

  assert.equal((await call('GET', `/vault/docs/${id}/file`)).status, 401)
  const file = await call('GET', `/vault/docs/${id}/file?download=1`, { cookie: as.alumni })
  assert.equal(file.status, 200)
  assert.ok(Buffer.compare(file.data, PDF) === 0)
  assert.match(String(file.headers['content-disposition']), /^attachment; filename="laporan rem.pdf"/)
  assert.equal(file.headers['content-security-policy'], 'sandbox')
  assert.equal(file.headers['x-content-type-options'], 'nosniff')
})

test('berkas lebih dari 4 MB ditolak', async () => {
  const { data } = await call('POST', '/vault/docs', { cookie: as.admin, body: doc({ title: 'Besar' }) })
  const big = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(4 * 1024 * 1024)])
  const result = await call('PUT', `/vault/docs/${data.doc.id}/file`, { cookie: as.admin, raw: big, contentType: 'application/pdf' })
  assert.equal(result.status, 413)
})

test('daftar dokumen tidak memuat isi berkas', async () => {
  const { data } = await call('GET', '/vault/docs', { cookie: as.alumni })
  assert.ok(data.docs.length >= 6)
  assert.ok(data.docs.every((d) => !('file_data' in d) && !('fileData' in d)))
  assert.ok(data.docs.some((d) => d.isSample))
})

test('data contoh: 18 dokumen di semua bidang, 2023-2026, semua status, dengan PDF', async () => {
  const { data } = await call('GET', '/vault/docs', { cookie: as.admin })
  const samples = data.docs.filter((d) => d.isSample)
  assert.ok(samples.length >= 15)
  assert.equal(new Set(samples.map((d) => d.category)).size, 6)
  assert.deepEqual([...new Set(samples.map((d) => d.year))].sort(), [2023, 2024, 2025, 2026])
  assert.deepEqual([...new Set(samples.map((d) => d.status))].sort(), ['Draft', 'In Review', 'Verified'])
  assert.ok(samples.every((d) => d.fileName && d.fileSize > 0))
  const file = await call('GET', `/vault/docs/${samples[0].id}/file`, { cookie: as.alumni })
  assert.equal(file.data.subarray(0, 5).toString(), '%PDF-')
  assert.match(file.data.toString('latin1'), /DOKUMEN CONTOH .*FIKTIF/)
})

test('hapus massal contoh hanya untuk Admin/PO dan tidak menyentuh dokumen asli', async () => {
  assert.equal((await call('DELETE', '/vault/samples', { cookie: as.anggota })).status, 403)
  const before = (await call('GET', '/vault/docs', { cookie: as.admin })).data.docs
  const removed = await call('DELETE', '/vault/samples', { cookie: as.admin })
  const after = (await call('GET', '/vault/docs', { cookie: as.admin })).data.docs
  assert.equal(removed.data.deleted, before.filter((d) => d.isSample).length)
  assert.equal(after.length, before.filter((d) => !d.isSample).length)
  assert.ok(after.every((d) => !d.isSample))
})
