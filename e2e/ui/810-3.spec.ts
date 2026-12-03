import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const SUPPLIERS = [7, 5].map((n) => ({
  _id: `qa810-sup-${n}`,
  nameHebrew: `ספק בדיקה ${n}`,
  minOrderMov: 0,
  leadTimeDays: 0,
  deliveryDays: []
}))
const PRODUCT = {
  _id: 'qa810-prod',
  nameHebrew: 'מוצר בדיקה 810',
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

for (const width of [390, 768]) {
  test(`810-3: the supplier box is as wide as the category box at ${width}px`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 900 })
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
    await page.locator('.warning-badge').first().click()

    // Phone: a popup; wider screens: the panel opens inline under the row. The panel is the same in both.
    const card = page.locator('app-quick-edit-product-panel')
    await expect(card.locator('.csd-box')).toBeVisible()
    const supplier = (await card.locator('.csd-box').boundingBox())!
    const category = (await card.locator('app-custom-select:has(#qep-category)').boundingBox())!
    expect(Math.abs(supplier.width - category.width)).toBeLessThanOrEqual(2)
    // One line like the other fields, not a taller two-line box.
    expect(Math.abs(supplier.height - category.height)).toBeLessThanOrEqual(4)
    await page.screenshot({ path: `screens/810-3-${width}.png` })
  })
}
