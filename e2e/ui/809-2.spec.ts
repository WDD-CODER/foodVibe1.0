import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const SUPPLIERS = [
  { _id: 'qa809-sup-a', nameHebrew: 'ספק שבע 809', minOrderMov: 0, leadTimeDays: 0, deliveryDays: [] },
  { _id: 'qa809-sup-b', nameHebrew: 'ספק חמש 809', minOrderMov: 0, leadTimeDays: 0, deliveryDays: [] }
]
// No category, so its recipe row shows the "incomplete" badge that opens the quick edit.
const PRODUCT = {
  _id: 'qa809-prod-avg',
  nameHebrew: 'מוצר ממוצע 809',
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

// Nothing is saved: the product and its suppliers are answered by the spec; no chip is marked.
test('809-2: no supplier marked shows the average 6 and «ממוצע», and the price box cannot be edited', async ({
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
  await page.locator('.warning-badge').first().click()

  const card = page.locator('app-quick-edit-product-panel')
  await expect(card.locator('#qep-price')).toHaveValue('6')
  await expect(card.locator('.qep__average')).toHaveText('ממוצע')
  await expect(card.locator('#qep-price')).toHaveAttribute('aria-disabled', 'true')
  await expect(card.locator('#qep-price')).toHaveJSProperty('readOnly', true)
  await page.screenshot({ path: 'screens/809-2.png' })
})
