import { apiCall, expect, login, test, unique } from './fixtures.js'

test('komentar dan review card memicu notifikasi yang bisa dibuka', async ({ page, browser }, testInfo) => {
  const comment = unique(testInfo, 'Mohon dicek @anggota')

  // Alumni berkomentar dan mereview card di kolom Review.
  await login(page, 'alumni')
  await page.locator('.kanban-card').filter({ hasText: 'CARD-005' }).locator('.card-title').click()
  await page.locator('#tab-comments').click()
  await page.getByLabel('Tulis komentar').fill(comment)
  await page.getByRole('button', { name: 'Kirim', exact: true }).click()
  await expect(page.locator('.comment-list')).toContainText(comment)
  expect((await apiCall(page, 'PUT', '/cards/CARD-005/review', { rating: 4, note: 'Tampilan backlog rapi' })).status).toBe(200)

  // Anggota (assignee CARD-001 lewat mention) menerima notifikasi.
  const context = await browser.newContext({ viewport: page.viewportSize() })
  const member = await context.newPage()
  await login(member, 'anggota')
  const bell = member.getByRole('button', { name: /Notifikasi, \d+ belum dibaca/ })
  await expect(bell).toBeVisible()
  await bell.click()
  const item = member.locator('.nt-item').filter({ hasText: 'menyebut Anda di CARD-005' }).first()
  await expect(item).toBeVisible()
  await item.click()
  await expect(member).toHaveURL(/card=CARD-005/)
  await expect(member.locator('.card-detail-modal')).toContainText('Halaman Product Backlog Terurut MoSCoW')
  await context.close()
})

test('Tandai semua dibaca mengosongkan jumlah belum dibaca', async ({ page }) => {
  await login(page, 'admin')
  await page.locator('.notif-btn').click()
  const markAll = page.getByRole('button', { name: 'Tandai semua dibaca' })
  if (await markAll.isVisible()) await markAll.click()
  await expect(page.locator('.nt-count')).toHaveCount(0)
})
