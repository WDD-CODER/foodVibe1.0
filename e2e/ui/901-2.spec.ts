import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

/**
 * Plan 901 at 1366px: reorder and par have the shared page gutter, the menu import uses the app's own fields and
 * toggles, and the front-desk simulator frame shows the empty-state text instead of a blank panel.
 */
test.describe('901-2: desktop layouts at 1366px', () => {
  test.beforeEach(async ({ page, context }) => {
    await page.setViewportSize({ width: 1366, height: 800 })
    await signInQa(context)
  })

  for (const [path, selector] of [
    ['/inventory/reorder', '.reorder h1'],
    ['/inventory/par', '[data-testid="par-title"]']
  ]) {
    test(`901-2: ${path} — the h1 starts at least 16px from the inline-start edge`, async ({ page }) => {
      await page.goto(path)
      // not networkidle: the live updates stream keeps the network busy
      await page.locator('h1').first().waitFor({ timeout: 60000 })
      await page.waitForTimeout(1500)
      const title = page.locator(selector).first()
      await expect(title).toBeVisible()
      // The page is right-to-left: the inline-start edge is the right edge of the screen.
      const gap = await title.evaluate((el) => window.innerWidth - el.getBoundingClientRect().right)
      expect(gap).toBeGreaterThanOrEqual(16)
      await page.screenshot({ path: `screens/901-2${path.replaceAll('/', '-')}.png` })
    })
  }

  test('901-2: /recipe-book/import — no bare browser radio or checkbox, and the text box is the app field', async ({
    page
  }) => {
    await page.goto('/recipe-book/import')
    // not networkidle: the live updates stream keeps the network busy
    await page.locator('h1').first().waitFor({ timeout: 60000 })
    await page.waitForTimeout(1500)
    await page.locator('[data-testid="menu-import-toggle"]').click()
    await expect(page.locator('[data-testid="menu-import-text"]')).toHaveClass(/c-input/)
    const bare = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLInputElement>('input[type="radio"], input[type="checkbox"]')).filter(
        (el) => {
          const box = el.getBoundingClientRect()
          const visible = box.width > 1 && box.height > 1 && getComputedStyle(el).visibility !== 'hidden'
          return visible && !el.closest('.c-chip--toggle, .list-row-checkbox')
        }
      ).length
    )
    expect(bare).toBe(0)
    await page.screenshot({ path: 'screens/901-2-import.png' })
  })

  test('901-2: /frontdesk/simulator — the frame shows the empty-state text', async ({ page }) => {
    await page.goto('/frontdesk/simulator')
    // not networkidle: the live updates stream keeps the network busy
    await page.locator('h1').first().waitFor({ timeout: 60000 })
    await page.waitForTimeout(1500)
    const frame = page.locator('[data-testid="sim-phone-frame"]')
    await expect(frame).toBeVisible()
    await expect(frame.locator('[data-testid="sim-frame-empty"]')).toContainText('בחרו אורח בדיקה')
    await page.screenshot({ path: 'screens/901-2-simulator.png' })
  })
})
