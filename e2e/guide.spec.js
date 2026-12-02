import { apiCall, expect, login, test } from './fixtures.js'

test('panduan per peran bisa dicari', async ({ page }) => {
  await login(page, 'alumni')
  await page.goto('/panduan')
  await expect(page.getByRole('heading', { name: 'Panduan pengguna' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Alumni Reviewer (Anda)' })).toHaveAttribute('aria-pressed', 'true')
  for (const section of ['Board', 'Backlog', 'Telemetri', 'Knowledge Vault', 'Onboarding & evaluasi']) {
    await expect(page.getByRole('heading', { name: section, exact: true })).toBeVisible()
  }
  await expect(page.getByText('Pertanyaan umum (FAQ)')).toBeVisible()

  await page.locator('.gd-search input').fill('CSV')
  await expect(page.getByRole('heading', { name: 'Telemetri', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Knowledge Vault', exact: true })).toHaveCount(0)

  await page.locator('.gd-search input').fill('')
  await page.getByRole('button', { name: 'Admin/PO' }).click()
  await expect(page.getByText('Hanya PO yang bisa melakukannya.').first()).toBeVisible()
})

test('tur muncul saat login pertama, bisa dilewati, dan bisa diulang dari menu profil', async ({ page }) => {
  await login(page, 'anggota')
  await apiCall(page, 'POST', '/auth/tour', { completed: false })
  await page.reload()
  const tour = page.getByRole('dialog', { name: 'Selamat datang di SenaFlow' })
  await expect(tour).toBeVisible()
  await page.getByRole('button', { name: 'Berikutnya' }).click()
  await expect(page.getByRole('dialog', { name: 'Board sprint' })).toBeVisible()
  await page.getByRole('button', { name: 'Lewati tur' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await page.reload()
  await expect(page.locator('.kanban-card').first()).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await page.locator('.user-profile-pill').click()
  await page.getByRole('button', { name: 'Ulangi tur' }).click()
  await expect(page.getByRole('dialog', { name: 'Selamat datang di SenaFlow' })).toBeVisible()
  for (let i = 0; i < 4; i += 1) await page.getByRole('button', { name: 'Berikutnya' }).click()
  await page.getByRole('button', { name: 'Selesai' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
