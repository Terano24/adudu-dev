import AxeBuilder from '@axe-core/playwright'
import { expect, login, test } from './fixtures.js'

const PAGES = ['/board', '/backlog', '/telemetry', '/vault', '/onboarding', '/evaluasi']

/** Audit aksesibilitas dasar (axe, WCAG 2 A/AA) di setiap halaman utama. */
for (const path of PAGES) {
  test(`axe: ${path} tanpa pelanggaran serius`, async ({ page }) => {
    await login(page, 'admin')
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
    const serious = results.violations
      .filter((v) => ['serious', 'critical'].includes(v.impact))
      .map((v) => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)
    expect(serious, serious.join('\n')).toEqual([])
  })
}

test('axe: halaman login', async ({ page }) => {
  await page.goto('/login')
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  const serious = results.violations
    .filter((v) => ['serious', 'critical'].includes(v.impact))
    .map((v) => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)
  expect(serious, serious.join('\n')).toEqual([])
})
