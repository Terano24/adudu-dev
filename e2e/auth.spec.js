import { expect, login, test } from './fixtures.js'

const ACCOUNTS = [
  ['admin', 'Admin/PO'],
  ['anggota', 'Anggota Tim'],
  ['alumni', 'Alumni Reviewer'],
]

for (const [username, role] of ACCOUNTS) {
  test(`login sebagai ${role} lalu logout`, async ({ page }) => {
    await login(page, username)
    const me = await page.evaluate(() => fetch('/api/auth/me').then((r) => r.json()))
    expect(me.user.role).toBe(role)
    await page.reload()
    await expect(page).toHaveURL(/\/board/)

    await page.evaluate(() => fetch('/api/auth/logout', { method: 'POST', headers: { 'X-SenaFlow': '1' } }))
    await page.goto('/board')
    await expect(page).toHaveURL(/\/login/)
  })
}

test('password salah menampilkan pesan dan tidak masuk', async ({ page }) => {
  await page.goto('/login')
  await page.locator('#lp-username').fill('admin')
  await page.locator('#lp-password').fill('salah')
  await page.locator('.lp-submit-btn').click()
  await expect(page.locator('.lp-error-banner')).toContainText('Username atau password salah')
  await expect(page).toHaveURL(/\/login/)
})

test('build production tidak menampilkan alat dev dan akun demo', async ({ page }) => {
  await page.goto('/login')
  await expect(page.locator('.lp-test-btn')).toHaveCount(0)
  await login(page, 'admin')
  await expect(page.getByText('Reset Seed')).toHaveCount(0)
  await page.locator('.user-profile-pill').click()
  await expect(page.getByText(/ganti peran cepat/i)).toHaveCount(0)
})
