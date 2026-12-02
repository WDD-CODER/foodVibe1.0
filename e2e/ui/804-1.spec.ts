import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const supplier = (id: string, nameHebrew: string) => ({
  _id: id,
  nameHebrew,
  minOrderMov: 0,
  leadTimeDays: 0,
  deliveryDays: []
})
const SUPPLIERS = [supplier('qa804-sup-a', 'ספק ראשון 804'), supplier('qa804-sup-b', 'ספק שני 804')]
// One supplier and no category, so its recipe row shows the "incomplete" badge that opens the quick edit.
const PRODUCT = {
  _id: 'qa804-prod',
  nameHebrew: 'מוצר בדיקה 804',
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
test('804-1: the quick-edit supplier list closes on a click outside it', async ({ page, context }) => {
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
  await panel.getByPlaceholder('בחר ספק').click()
  // The list host has no box of its own; its options are what the user sees.
  const option = panel.getByRole('option', { name: SUPPLIERS[1].nameHebrew })
  await expect(option).toBeVisible()

  await panel.locator('.inline-edit-title').click()
  await expect(option).toBeHidden()
  await page.screenshot({ path: 'screens/804-1.png' })
})
