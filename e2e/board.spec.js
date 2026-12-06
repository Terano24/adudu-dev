import { apiCall, expect, login, test, unique } from './fixtures.js'

/** Card dicari lewat judulnya yang unik per tes. */
const cardByTitle = (page, title) => page.locator('.kanban-card').filter({ hasText: title })

async function createCard(page, title) {
  await page.getByRole('button', { name: 'Tambah Card' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[type="text"]').first().fill(title)
  await dialog.getByRole('button', { name: 'Simpan Card' }).click()
  await expect(cardByTitle(page, title)).toBeVisible()
  const id = (await cardByTitle(page, title).locator('.card-id-label').innerText()).trim()
  return id
}

async function moveWithMenu(page, title, column) {
  await cardByTitle(page, title).locator('.card-dots-btn').click()
  await page.locator('.card-popover-menu').getByRole('button', { name: column, exact: true }).click()
}

test('buat card, pindah, Done diblokir saat DoD belum lengkap, lalu Done setelah DoD dan persetujuan', async ({ page, browser }, testInfo) => {
  const title = unique(testInfo, 'Card E2E')
  await login(page, 'anggota')
  const id = await createCard(page, title)

  await moveWithMenu(page, title, 'In Progress')
  await expect(page.locator('.kanban-column').nth(1)).toContainText(title)

  // Done ditolak karena checklist DoD belum lengkap; alasannya tampil.
  await moveWithMenu(page, title, 'Done')
  await expect(page.locator('.board-toast')).toContainText('belum bisa dipindah ke Done')
  await expect(page.locator('.board-toast')).toContainText('0/5')
  await expect(page.locator('.kanban-column').nth(3)).not.toContainText(title)

  // Centang semua poin DoD lewat modal detail.
  await page.locator('.board-toast-action').click()
  const checkboxes = page.locator('.dod-checkbox')
  await expect(checkboxes).toHaveCount(5)
  for (let i = 0; i < 5; i += 1) {
    await checkboxes.nth(i).check()
    await expect(checkboxes.nth(i)).toBeChecked()
  }
  await page.locator('.card-detail-modal .btn-cancel').click()

  // DoD lengkap tetapi belum disetujui: masih ditolak.
  await moveWithMenu(page, title, 'Review')
  await moveWithMenu(page, title, 'Done')
  await expect(page.locator('.board-toast')).toContainText('belum disetujui')

  // Persetujuan hanya oleh PO: alumni ditolak, PO berhasil (sesi terpisah).
  const alumniContext = await browser.newContext()
  const alumni = await alumniContext.newPage()
  await login(alumni, 'alumni')
  expect((await apiCall(alumni, 'POST', `/cards/${id}/approval`, { decision: 'approved', reason: 'Sesuai AC' })).status).toBe(403)
  await alumniContext.close()
  const poContext = await browser.newContext()
  const po = await poContext.newPage()
  await login(po, 'admin')
  expect((await apiCall(po, 'POST', `/cards/${id}/approval`, { decision: 'approved', reason: 'Sesuai AC' })).status).toBe(200)
  await poContext.close()

  await page.reload()
  await moveWithMenu(page, title, 'Done')
  await expect(page.locator('.kanban-column').nth(3)).toContainText(title)
})

test('Alumni tidak bisa membuat, memindahkan, atau menghapus card (UI dan API)', async ({ page }) => {
  await login(page, 'alumni')
  await expect(page.locator('.kanban-card').first()).toBeVisible()
  await expect(page.locator('.kanban-card').first()).toHaveAttribute('draggable', 'false')

  // Penolakan tampil sebagai pop-up di tengah layar, bisa ditutup.
  await page.getByRole('button', { name: 'Tambah Card' }).click()
  const denied = page.getByRole('dialog', { name: 'Izin Ditolak: Tidak Dapat Membuat Card' })
  await expect(denied).toBeVisible()
  await denied.getByRole('button', { name: 'Mengerti' }).click()
  await expect(denied).toHaveCount(0)

  // Alumni tidak melihat tombol Setujui di card Review.
  await expect(page.locator('.kanban-card').filter({ hasText: 'CARD-005' }).getByRole('button', { name: 'Setujui' })).toHaveCount(0)

  expect((await apiCall(page, 'POST', '/cards', { title: 'Card alumni' })).status).toBe(403)
  expect((await apiCall(page, 'POST', '/cards/CARD-003/move', { to: 'Review' })).status).toBe(403)
  expect((await apiCall(page, 'DELETE', '/cards/CARD-003')).status).toBe(403)
  expect((await apiCall(page, 'PATCH', '/cards/CARD-003', { title: 'Diubah' })).status).toBe(403)

  const board = await apiCall(page, 'GET', '/board')
  const card = board.data.cards.find((c) => c.id === 'CARD-003')
  expect(card.title).toBe('Papan Kanban 4 Kolom Interaktif')
})

test('anggota bisa menghapus card buatannya dengan konfirmasi', async ({ page }, testInfo) => {
  const title = unique(testInfo, 'Card hapus')
  await login(page, 'anggota')
  await createCard(page, title)
  page.once('dialog', (dialog) => dialog.accept())
  await cardByTitle(page, title).locator('.card-dots-btn').click()
  await page.locator('.card-popover-menu').getByRole('button', { name: 'Hapus Card' }).click()
  await expect(cardByTitle(page, title)).toHaveCount(0)
})

test('PO menyetujui card Review langsung dari papan dengan alasan wajib', async ({ page }, testInfo) => {
  await login(page, 'admin')
  const title = unique(testInfo, 'Approval')
  await createCard(page, title)
  await moveWithMenu(page, title, 'Review')
  const card = cardByTitle(page, title)
  await card.getByRole('button', { name: 'Setujui' }).click()
  await card.getByRole('button', { name: 'Kirim' }).click()
  await expect(card.getByRole('alert')).toHaveText('Alasan keputusan wajib diisi.')
  await card.getByLabel(/Alasan persetujuan/).fill('Sesuai acceptance criteria')
  await card.getByRole('button', { name: 'Kirim' }).click()
  await expect(card.getByText('Disetujui', { exact: true })).toBeVisible()
  await expect(card.getByRole('button', { name: 'Kirim' })).toHaveCount(0)
})
