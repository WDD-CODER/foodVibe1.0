import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 866: choosing "Wolt" on the standing menu shows the profit after the commission.
// Net ₪100.00 (118 with VAT) − commission 25% (₪25.00) − cost ₪10.00 = ₪65.00.
test.use({ viewport: { width: 1280, height: 800 } })

test('866-1: Wolt in "נמכר דרך" shows the profit ₪65.00', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/business', async (route) => {
    const res = await route.fetch()
    const business = await res.json()
    const modules = Array.from(new Set([...(business.modules ?? []), 'dish_analysis']))
    await route.fulfill({
      response: res,
      json: {
        ...business,
        modules,
        settings: { ...(business.settings ?? {}), deliveryCommission: { woltPct: 25, tenBisPct: 0 } }
      }
    })
  })
  await page.route('**/api/v1/data/menuDishes', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    await route.fulfill({
      json: [
        { _id: 'e2e-866', name: 'מנת בדיקה', costSource: 'typed', typedCost: 10, priceWithVat: 118, active: true }
      ]
    })
  })
  await page.goto('/restaurant-menu')
  await page.locator('[data-testid="menu-dish-sold-through"]').click()
  await page.getByText('Wolt', { exact: true }).last().click()
  await expect(page.locator('[data-testid="menu-dish-left"]').first()).toContainText('₪65.00')
  await page.screenshot({ path: 'screens/866-1.png' })
})
