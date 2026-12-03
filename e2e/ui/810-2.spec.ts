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

test.use({ viewport: { width: 1280, height: 800 } })

test('810-2: the supplier list opens in the top layer and its options can be pressed', async ({ page, context }) => {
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
  const box = page.locator('.supplier-picker__box')
  await expect(box).toHaveClass(/c-tooltip/)
  await expect(box).toBeVisible()
  const option = page.locator('.supplier-picker__row').nth(1)
  const isOnTop = await option.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return !!hit && el.contains(hit)
  })
  expect(isOnTop).toBe(true)
  await page.screenshot({ path: 'screens/810-2.png' })
})
