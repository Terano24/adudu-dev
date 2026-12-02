import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, login, test, unique } from './fixtures.js'

const PDF = path.join(os.tmpdir(), 'senaflow-e2e.pdf')
fs.writeFileSync(PDF, '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n')

test('Vault: cari, filter tersimpan di URL, tambah dokumen dengan PDF, dan unduh', async ({ page }, testInfo) => {
  const title = unique(testInfo, 'Laporan Uji Rem')
  await login(page, 'anggota')
  await page.goto('/vault')
  await expect(page.locator('.vt-card').first()).toBeVisible()

  await page.locator('.vt-search input').fill('fuel cell')
  await expect(page).toHaveURL(/q=fuel\+cell/)
  await expect(page.locator('.vt-card').first()).toContainText(/Fuel Cell|PEM/i)
  await page.getByRole('button', { name: 'Reset filter' }).first().click()

  await page.locator('.vt-select').filter({ hasText: 'Bidang' }).locator('select').selectOption('Powertrain')
  await page.reload()
  await expect(page.locator('.vt-select').filter({ hasText: 'Bidang' }).locator('select')).toHaveValue('Powertrain')
  await page.getByRole('button', { name: 'Reset filter' }).first().click()

  await page.getByRole('button', { name: '+ Tambah dokumen' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Judul').fill(title)
  await dialog.getByLabel('Abstrak').fill('Uji pemulihan energi saat pengereman.')
  await dialog.getByLabel('Tag (pisahkan dengan koma)').fill('BLDC, Regeneration')
  await dialog.locator('select').first().selectOption('Powertrain')
  await dialog.locator('input[type="file"]').setInputFiles(PDF)
  await dialog.getByRole('button', { name: 'Simpan dokumen' }).click()

  await expect(page.locator('#doc-detail-title')).toHaveText(title)
  await expect(page.locator('.vt-related')).not.toBeEmpty()
  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: /Unduh/ }).click()
  expect(fs.readFileSync(await (await download).path(), 'latin1').startsWith('%PDF-')).toBe(true)

  // Pencarian global menemukan dokumen baru.
  await page.keyboard.press('Escape')
  await page.locator('.gs-trigger').click()
  await page.locator('#gs-input').fill(title)
  await expect(page.locator('.gs-option').first()).toContainText(title)
})

test('onboarding: progres checklist tersimpan per pengguna', async ({ page }, testInfo) => {
  await login(page, testInfo.project.name === 'mobile' ? 'alumni' : 'anggota')
  await page.goto('/onboarding')
  const checkbox = page.locator('.tw-check input').first()
  await checkbox.check()
  await expect(checkbox).toBeChecked()
  await page.reload()
  await expect(page.locator('.tw-check input').first()).toBeChecked()
  await expect(page.locator('.tw-progress-head')).toContainText(/1 dari \d+ langkah/)
})
