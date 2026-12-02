import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const SUPPLIERS = [
  { _id: 'qa807-sup-a', nameHebrew: 'ספק שבע 807', minOrderMov: 0, leadTimeDays: 0, deliveryDays: [] },
  { _id: 'qa807-sup-b', nameHebrew: 'ספק חמש 807', minOrderMov: 0, leadTimeDays: 0, deliveryDays: [] }
]
// No category, so its recipe row shows the "incomplete" badge that opens the quick edit.
const PRODUCT = {
  _id: 'qa807-prod-avg',
  nameHebrew: 'מוצר ממוצע 807',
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

// Nothing is saved: the product and its suppliers are answered by the spec; the chips are only marked.
test('807-2: two marked suppliers priced 7 and 5 show 6 and «ממוצע»', async ({ page, context }) => {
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

  // Desktop: the quick edit opens inline under the row (the popup is the phone form); the panel is the same.
  const card = page.locator('app-quick-edit-product-panel')
  for (const s of SUPPLIERS) await card.locator('.c-chip--toggle', { hasText: s.nameHebrew }).click()

  await expect(card.locator('#qep-price')).toHaveValue('6')
  await expect(card.locator('.qep__average')).toHaveText('ממוצע')
  await page.screenshot({ path: 'screens/807-2.png' })
})
