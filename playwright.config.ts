import { defineConfig } from '@playwright/test'

const engine =
  process.env.AV_BROWSER === 'firefox'
    ? 'firefox'
    : process.env.AV_BROWSER === 'webkit'
      ? 'webkit'
      : 'chromium'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  testIgnore: engine === 'chromium' ? [] : ['**/pwa.spec.ts', '**/touch.spec.ts'],
  workers: 2,
  retries: 0,
  timeout: 30000,
  use: {
    baseURL: process.env.AV_TEST_URL || 'https://av.test/',
    browserName: engine,
    serviceWorkers: 'block',
    viewport: { width: 1440, height: 900 },
    launchOptions:
      engine === 'chromium' && process.env.CHROMIUM_PATH
        ? { executablePath: process.env.CHROMIUM_PATH }
        : {},
    screenshot: 'only-on-failure',
  },
})
