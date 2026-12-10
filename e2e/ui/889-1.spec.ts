import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const SUPPLIERS = [
  { _id: 'qa889-sup-1', nameHebrew: 'ספק בדיקה 889 א', minOrderMov: 0, leadTimeDays: 0, deliveryDays: [] },
  { _id: 'qa889-sup-2', nameHebrew: 'ספק בדיקה 889 שק', minOrderMov: 0, leadTimeDays: 0, deliveryDays: [] }
]
// The demo data's rice has one supplier, so the spec answers its own: kg from one, a 25 kg sack from the other.
const PRODUCT = {
  _id: 'qa889-rice',
  nameHebrew: 'אורז בדיקה 889',
  baseUnit: 'kg',
  sources: [
    { supplierId: SUPPLIERS[0]._id, price: 12 },
    { supplierId: SUPPLIERS[1]._id, price: 8 }
  ],
  purchaseOptions: [{ unitSymbol: 'שק', conversionRate: 25, uom: 'kg', supplierIds: [SUPPLIERS[1]._id] }],
  categories: ['qa889-cat'],
  yieldFactor: 1,
  allergens: [],
  minStockLevel: 0,
  expiryDaysDefault: 0
}

// Nothing is saved: the product and its suppliers are answered by the spec; the recipe is only built on screen.
test('889-1: picking the sack supplier of rice moves the line to the sack and changes its cost', async ({
  page,
  context
}) => {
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
  const row = page.locator('.ingredient-grid-row').first()
  // A new line of a product with a purchase unit starts in it; choose kg so the pick has a unit to switch.
  await row.locator('.col-unit app-custom-select input, .col-unit app-custom-select button').first().click()
  await page.locator('.custom-select-option', { hasText: /ק"ג|kg/ }).first().click()
  await row.locator('.qty-input').fill('50')
  await expect(row.locator('.cost-value')).toContainText('500.00')

  await row.locator('.supplier-picker__btn').click()
  await page.locator('.supplier-picker__row', { hasText: SUPPLIERS[1].nameHebrew }).click()
  await expect(row.locator('.col-unit')).toContainText('שק')
  await expect(row.locator('.qty-input')).toHaveValue('2')
  await expect(row.locator('.cost-value')).toContainText('400.00')
  await page.screenshot({ path: 'screens/889-1.png' })
})
