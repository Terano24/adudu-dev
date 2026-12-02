import { test as base, expect } from '@playwright/test'

export { expect }

/** Setiap tes gagal jika ada error di console atau error JavaScript di halaman. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = []
    page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
    page.on('console', (message) => {
      if (message.type() !== 'error') return
      // Respons 4xx dari API memang diharapkan dalam tes izin (mis. 403 untuk Alumni).
      if (/Failed to load resource: the server responded with a status of 4\d\d/.test(message.text())) return
      errors.push(`console: ${message.text()}`)
    })
    await use(page)
    expect(errors, 'Halaman tidak boleh punya error di console').toEqual([])
  },
})

/** Login lewat form (seperti pengguna sungguhan). */
export async function login(page, username, password = username) {
  await page.goto('/login')
  await page.locator('#lp-username').fill(username)
  await page.locator('#lp-password').fill(password)
  await page.locator('.lp-submit-btn').click()
  await page.waitForURL('**/board')
}

/** Panggilan API langsung dari halaman (memakai cookie sesi halaman itu). */
export async function apiCall(page, method, path, body) {
  return page.evaluate(
    async ({ method, path, body }) => {
      const response = await fetch(`/api${path}`, {
        method,
        headers: { 'X-SenaFlow': '1', 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      return { status: response.status, data: await response.json().catch(() => null) }
    },
    { method, path, body }
  )
}

export const isMobile = (testInfo) => testInfo.project.name === 'mobile'

/** Nama unik per proyek agar data tes desktop dan mobile tidak bertabrakan. */
export const unique = (testInfo, label) => `${label} ${testInfo.project.name} ${Date.now().toString(36)}`
