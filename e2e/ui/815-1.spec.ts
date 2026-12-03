import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const SUPPLIERS = [7, 5].map((n) => ({
  _id: `qa815-sup-${n}`,
  nameHebrew: `ספק בדיקה ${n}`,
  minOrderMov: 0,
  leadTimeDays: 0,
  deliveryDays: []
}))
const PRODUCT = {
  _id: 'qa815-prod',
  nameHebrew: 'מוצר בדיקה 815',
  baseUnit: 'kg',
  sources: [
    { supplierId: SUPPLIERS[0]._id, price: 7 },
    { supplierId: SUPPLIERS[1]._id, price: 5 }
  ],
  purchaseOptions: [],
  categories: [],
  yieldFactor: 1,
  allergens: [],
  minStockLevel: 0,
  expiryDaysDefault: 0
}

test.use({ viewport: { width: 1280, height: 800 } })

// Nothing is saved: the product and its suppliers are answered by the spec; the list is only opened.
test('815-1: the supplier list opens above its button with no tooltip', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/data/products**', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: [PRODUCT] }) : route.abort()
  )
  await page.route('**/api/v1/data/suppliers**', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: SUPPLIERS }) : route.abort()
  )
  await page.goto('/recipe-builder')

  const search = page.getByPlaceholder('חפש מוצר או מתכון').first()
  await search.click()
  await search.fill(PRODUCT.nameHebrew)
  await page
    .locator('.search-combobox__option:not(.search-combobox__option--add)', { hasText: PRODUCT.nameHebrew })
    .first()
    .click()

  const button = page.locator('.supplier-picker__btn').first()
  await button.hover()
  await button.click()
  const box = page.locator('.supplier-picker__box')
  await expect(box).toBeVisible()
  await expect
    .poll(async () => {
      const b = (await button.boundingBox())!
      const l = (await box.boundingBox())!
      return b.y - (l.y + l.height)
    })
    .toBeGreaterThanOrEqual(0)
  const b = (await button.boundingBox())!
  const l = (await box.boundingBox())!
  expect(b.y - (l.y + l.height)).toBeLessThanOrEqual(12)
  await expect(page.locator('[role="tooltip"]:not(.supplier-picker__box)')).toHaveCount(0)
  await page.screenshot({ path: 'screens/815-1.png' })
})
