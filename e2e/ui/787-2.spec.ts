import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const supplier = (id: string, nameHebrew: string) => ({
  _id: id,
  nameHebrew,
  minOrderMov: 0,
  leadTimeDays: 0,
  deliveryDays: []
})
const SUPPLIERS = [supplier('qa787-sup-a', 'ספק ראשון 787'), supplier('qa787-sup-b', 'ספק שני 787')]
// One supplier and no category, so its recipe row shows the "incomplete" badge that opens the quick edit.
const PRODUCT = {
  _id: 'qa787-prod',
  nameHebrew: 'מוצר בדיקה 787',
  baseUnit: 'kg',
  sources: [{ supplierId: SUPPLIERS[0]._id, price: 5 }],
  purchaseOptions: [],
  categories: [],
  yieldFactor: 1,
  allergens: [],
  minStockLevel: 0,
  expiryDaysDefault: 0
}

// Nothing is saved: the product and its suppliers are answered by the spec, and the panel is never saved.
test('787-2: the quick edit shows the product supplier, and the search adds another', async ({ page, context }) => {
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
  await page.locator('.search-combobox__option:not(.search-combobox__option--add)', { hasText: PRODUCT.nameHebrew }).first().click()
  await page.locator('.warning-badge').first().click()

  const panel = page.locator('app-quick-edit-product-panel')
  const chips = panel.locator('.c-chip--toggle')
  await expect(chips).toHaveCount(1)
  await expect(chips).toHaveText(SUPPLIERS[0].nameHebrew)

  const supplierSearch = panel.getByPlaceholder('בחר ספק')
  await supplierSearch.click()
  await supplierSearch.fill(SUPPLIERS[1].nameHebrew)
  await panel.getByRole('option', { name: SUPPLIERS[1].nameHebrew, exact: true }).click()

  await expect(chips).toHaveCount(2)
  await expect(chips.nth(1)).toHaveText(SUPPLIERS[1].nameHebrew)
  await page.screenshot({ path: 'screens/787-2.png' })
})
