import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 883: the dish popup of a dish with two recipes and a product shows the food cost %, a removed recipe lowers
// the cost at once, and an existing product is added and saved with no "old data" message.
// Run against a seeded slot (QA demo data); it changes the demo dish, so re-seed before a second run.
test.use({ viewport: { width: 1280, height: 800 } })

test('883-1: food cost %, remove a recipe, add a product and save', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/restaurant-menu')
  const row = page.locator('[data-testid="menu-dish-row"]', { hasText: 'דמו — פלטת עוף וסלט' })
  await row.locator('[data-testid="menu-dish-edit"]').click()
  const dialog = page.locator('[data-testid="menu-dish-dialog"]')
  await expect(dialog.locator('[data-testid="menu-dish-live-food-pct"]')).toContainText(/עלות מזון\s*[\d.]+%/)

  const cost = dialog.locator('[data-testid="menu-dish-live-cost"]')
  const amountOf = async () => Number(((await cost.textContent()) ?? '').replace(/[^\d.]/g, ''))
  const before = await amountOf()
  await dialog.locator('[data-testid="menu-dish-item-remove"]').first().click()
  await expect.poll(amountOf).toBeLessThan(before)

  await dialog.locator('#menu-dish-add-product').fill('עגבנ')
  await page.getByRole('option').first().click()
  await page.screenshot({ path: 'screens/883-1.png' })
  await dialog.locator('[data-testid="menu-dish-save"]').click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('נתון ישן')).toHaveCount(0)
})
