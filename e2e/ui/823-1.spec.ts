import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 823: signed in as the QA user on a seeded slot (E2E_SEED_QA=1 or `pnpm run seed:qa`), the main pages show
// real data. No page.route mock: every read comes from the seeded database.
test.use({ viewport: { width: 1280, height: 800 } })

test('823-1: inventory, recipe book, suppliers, requests and the bell show the seeded data', async ({ page, context }) => {
  await signInQa(context)

  const pages = ['/inventory', '/recipe-book', '/suppliers', '/requests']
  for (const [i, path] of pages.entries()) {
    await page.goto(path)
    const rows = page.locator('[role="row"], .c-list-row, [data-testid$="-row"], [data-testid$="-card"], .c-card')
    await expect.poll(async () => rows.count(), { timeout: 15000, message: `${path} shows rows` }).toBeGreaterThanOrEqual(3)
    if (i === pages.length - 1) await page.screenshot({ path: 'screens/823-1.png' })
  }

  await page.goto('/')
  await expect(page.locator('[data-testid="notification-count"]').first()).toBeVisible({ timeout: 15000 })
})
