import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

/**
 * Plan 901 at 375px: the dish type is not covered by the sold/returned boxes on dish sales, the trash row actions are
 * one-line icon buttons, and every settings team row shows a name or an e-mail.
 */
test.describe('901-1: phone layouts at 375px', () => {
  test.beforeEach(async ({ page, context }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await signInQa(context)
  })

  test('901-1: /restaurant-menu/sales — the first dish-type cell is not covered by an input', async ({ page }) => {
    await page.goto('/restaurant-menu/sales')
    // not networkidle: the live updates stream keeps the network busy
    await page.locator('h1').first().waitFor({ timeout: 60000 })
    await page.waitForTimeout(1500)
    const row = page.locator('[data-testid="dish-sales-row"]').first()
    await expect(row).toBeVisible()
    // The type sits in the switching column on a phone: its cell is the one of the 'type' column.
    const cell = row.locator('app-column-carousel-cell .c-list-body-cell').first()
    await expect(cell).toBeVisible()
    const hit = await cell.evaluate((el) => {
      const box = el.getBoundingClientRect()
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      return !!top && (top === el || el.contains(top)) && !top.closest('input, .c-input-wrapper')
    })
    expect(hit).toBe(true)
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.screenshot({ path: 'screens/901-1.png' })
  })

  // A phone button is 44px tall on purpose (the shared tap size); "one line" means the buttons sit side by side on
  // one row and none is taller than that tap size (a wrapped label would make it taller).
  test('901-1: /trash — the row action buttons sit on one line', async ({ page }) => {
    await page.goto('/trash')
    // not networkidle: the live updates stream keeps the network busy
    await page.locator('h1').first().waitFor({ timeout: 60000 })
    await page.waitForTimeout(1500)
    const firstRow = page.locator('.c-list-row').first()
    await expect(firstRow).toBeVisible()
    const buttons = firstRow.locator('.actions-cell button')
    const count = await buttons.count()
    expect(count).toBeGreaterThan(0)
    const tops = new Set<number>()
    for (let i = 0; i < count; i++) {
      const box = await buttons.nth(i).boundingBox()
      expect(box?.height ?? 0).toBeLessThanOrEqual(48)
      tops.add(Math.round(box?.y ?? 0))
    }
    expect(tops.size).toBe(1)
    await page.screenshot({ path: 'screens/901-2.png' })
  })

  test('901-1: /settings team tab — every member row shows a name or an e-mail', async ({ page }) => {
    await page.goto('/settings?tab=team')
    // not networkidle: the live updates stream keeps the network busy
    await page.locator('h1').first().waitFor({ timeout: 60000 })
    await page.waitForTimeout(1500)
    const names = page.locator('.team-list [data-testid="team-name"]')
    await expect(names.first()).toBeVisible()
    const count = await names.count()
    for (let i = 0; i < count; i++) {
      const name = names.nth(i)
      await expect(name).toBeVisible()
      expect((await name.innerText()).trim().length).toBeGreaterThan(0)
      const box = await name.boundingBox()
      expect(box?.width ?? 0).toBeGreaterThan(24)
    }
    await page.screenshot({ path: 'screens/901-3.png' })
  })
})
