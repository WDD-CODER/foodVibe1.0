import { defineConfig, devices } from '@playwright/test'

// Readiness run (plan 912): runs only the kept `*.readiness.ts` scripts against a slot's running app.
// npx playwright test -c e2e/readiness/playwright.readiness.config.ts [file]
// E2E_APP_URL picks the slot (default wt-2). No webServer: the slot's servers are started with slot-serve.
const appUrl = process.env.E2E_APP_URL || 'http://localhost:4202'

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.readiness\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  reporter: [['list'], ['json', { outputFile: process.env.READINESS_REPORT || 'test-results/readiness-report.json' }]],
  use: {
    baseURL: appUrl,
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
    locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
