import fs from 'node:fs'
import { expect, login, test, unique } from './fixtures.js'

test('telemetri replay: daftar run, KPI, grafik, lap, dan export CSV', async ({ page }) => {
  await login(page, 'anggota')
  await page.goto('/telemetry')
  await expect(page.locator('.tm-run-table tbody tr')).toHaveCount(3)
  await expect(page.locator('.tm-mode').first()).toHaveText(/Replay/)
  await expect(page.locator('.tm-mode.is-live')).toHaveCount(0)
  await expect(page.locator('.tm-kpi')).toHaveCount(6)
  await expect(page.locator('.tm-kpis')).toContainText('vs RUN-2026-002')
  await expect(page.locator('.tm-sensor-chart')).toHaveCount(5)
  await expect(page.locator('.tm-lap-table tbody tr.is-best')).toHaveCount(1)

  await page.getByRole('button', { name: '1 mnt' }).click()
  await expect(page.locator('.tm-slider')).toContainText('1:01')

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export CSV' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('RUN-2026-003-simulasi.csv')
  const lines = fs.readFileSync(await file.path(), 'utf8').trim().split('\n')
  expect(lines[0]).toMatch(/^run_id,sumber_data,detik/)
  expect(lines.length).toBeGreaterThan(1000)
})

test('komentar run tertaut waktu menggeser kursor grafik', async ({ page }, testInfo) => {
  const text = unique(testInfo, 'Lihat titik ini')
  await login(page, 'alumni')
  await page.goto('/telemetry?run=RUN-2026-001')
  await expect(page.locator('.rf-panel')).toBeVisible()
  await page.locator('.tm-sensors').focus()
  for (let i = 0; i < 10; i += 1) await page.keyboard.press('ArrowRight')
  const cursor = (await page.locator('.tm-card-head strong').first().innerText()).trim()
  const form = page.locator('.rf-comment-form').first()
  await form.locator('select').selectOption('time')
  await form.locator('textarea').fill(text)
  await form.getByRole('button', { name: 'Kirim' }).click()
  const comment = page.locator('.rf-comment').filter({ hasText: text })
  await expect(comment.locator('.rf-anchor')).toContainText(cursor)

  await page.locator('.tm-sensors').focus()
  await page.keyboard.press('Home')
  await comment.locator('.rf-anchor').click()
  await expect(page.locator('.tm-card-head strong').first()).toHaveText(cursor)
})
