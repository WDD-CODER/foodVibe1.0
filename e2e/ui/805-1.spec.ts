import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const SUPPLIERS = [
  { _id: 'qa805-sup-1', nameHebrew: 'ספק בדיקה 805 א', minOrderMov: 0, leadTimeDays: 0, deliveryDays: [] },
  { _id: 'qa805-sup-2', nameHebrew: 'ספק בדיקה 805 ב', minOrderMov: 0, leadTimeDays: 0, deliveryDays: [] }
]
// One kg costs 10 at the first supplier and 20 at the second; the base unit is kg, so one kg on a row costs the price.
const PRODUCT = {
  _id: 'qa805-prod',
  nameHebrew: 'מוצר בדיקה 805',
  baseUnit: 'kg',
  sources: [
    { supplierId: SUPPLIERS[0]._id, price: 10 },
    { supplierId: SUPPLIERS[1]._id, price: 20 }
  ],
  purchaseOptions: [],
  categories: ['qa805-cat'],
  yieldFactor: 1,
  allergens: [],
  minStockLevel: 0,
  expiryDaysDefault: 0
}

// Nothing is saved: the product and its suppliers are answered by the spec; the recipe is only built on screen.
test('805-1: a row with no supplier costs the average and says so; choosing a supplier costs its price', async ({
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
  await row.locator('.qty-input').fill('1')

  await expect(row.locator('.cost-value')).toContainText('15.00')
  await expect(row.locator('.cost-average')).toHaveText('ממוצע')
  await page.screenshot({ path: 'screens/805-1.png' })

  await row.locator('.supplier-picker__btn').click()
  await page.locator('.supplier-picker__row', { hasText: SUPPLIERS[1].nameHebrew }).click()
  await expect(row.locator('.cost-value')).toContainText('20.00')
  await expect(row.locator('.cost-average')).toHaveCount(0)
})
