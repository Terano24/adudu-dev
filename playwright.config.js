import { defineConfig } from '@playwright/test'

/**
 * E2E berjalan pada build production (vite build + vite preview dengan API),
 * memakai database terpisah yang direset sebelum tes (lihat e2e/global-setup.js).
 */
const PORT = 4173
export const E2E_DATABASE_URL = process.env.DATABASE_URL_E2E || 'postgres://localhost:5432/senaflow_e2e'

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.js',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  timeout: 45_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } } },
    {
      name: 'mobile',
      use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/login`,
    timeout: 120_000,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: E2E_DATABASE_URL,
      SESSION_SECRET: 'e2e-session-secret-yang-panjangnya-lebih-dari-32-karakter',
      ENABLE_DEV_TOOLS: 'false',
      VITE_MQTT_WS_URL: '',
    },
  },
})
