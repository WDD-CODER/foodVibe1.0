import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

for (const path of ['/menu-library', '/inventory/invoices', '/inventory/count', '/cook']) {
  test(`900-1: ${path} has no sideways scroll at 375px and its title shows whole`, async ({ page, context }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await signInQa(context)
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    // The cook page without a recipe has no page title.
    if (path !== '/cook') await expect(page.locator('h1.ph-title')).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    for (const title of await page.locator('h1.ph-title:visible').all()) {
      expect(await title.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true)
    }
    await page.screenshot({ path: `screens/900-1${path.replaceAll('/', '-')}.png` })
  })
}
