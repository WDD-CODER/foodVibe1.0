import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const SUPPLIERS = [7, 5].map((n) => ({
  _id: `qa810-sup-${n}`,
  nameHebrew: `ספק בדיקה ${n}`,
  minOrderMov: 0,
  leadTimeDays: 0,
  deliveryDays: []
}))
// No category, so its recipe row shows the "incomplete" badge that opens the quick edit.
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

test.use({ viewport: { width: 1280, height: 800 } })

// Nothing is saved: the product and its suppliers are answered by the spec.
test('810-1: the quick edit starts on the supplier chosen on the row', async ({ page, context }) => {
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

  await page.locator('.supplier-picker__btn').first().click()
  await page.locator('.supplier-picker__row', { hasText: SUPPLIERS[0].nameHebrew }).click()
  await page.locator('.warning-badge').first().click()

  const panel = page.locator('app-quick-edit-product-panel').first()
  await expect(panel.locator('.c-chip--toggle.is-on')).toHaveCount(1)
  await expect(panel.locator('.c-chip--toggle.is-on')).toContainText(SUPPLIERS[0].nameHebrew)
  await expect(panel.locator('#qep-price')).toHaveValue('7')
  await page.screenshot({ path: 'screens/810-1.png' })
})
