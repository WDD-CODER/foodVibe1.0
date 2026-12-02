import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test.use({ viewport: { width: 390, height: 700 } })

// Enough suppliers that the popup is taller than the phone window.
const SUPPLIERS = Array.from({ length: 24 }, (_, i) => ({
  _id: `qa787-sup-${i + 1}`,
  nameHebrew: `ספק בדיקה ${i + 1}`,
  minOrderMov: 0,
  leadTimeDays: 0,
  deliveryDays: []
}))
// No category, so its recipe row shows the "incomplete" badge that opens the quick edit.
const PRODUCT = {
  _id: 'qa787-prod',
  nameHebrew: 'מוצר בדיקה 787',
  baseUnit: 'kg',
  sources: SUPPLIERS.map((s) => ({ supplierId: s._id, price: 5 })),
  purchaseOptions: [],
  categories: [],
  yieldFactor: 1,
  allergens: [],
  minStockLevel: 0,
  expiryDaysDefault: 0
}

// Nothing is saved: the product and its suppliers are answered by the spec, and the popup is only scrolled.
test('787-1: on a phone the quick-edit popup scrolls to its Save button', async ({ page, context }) => {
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

  const popup = page.locator('.quick-edit-product-modal')
  await expect(popup.locator('.c-chip--toggle')).toHaveCount(SUPPLIERS.length)
  const save = popup.getByRole('button', { name: 'שמור', exact: true })
  // The popup is taller than the window (its body has more to scroll); Save may already show when the footer is pinned.
  // The card itself is the scrolling body (quick-edit-product-modal.component.scss).
  await expect.poll(() => popup.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)

  // A real wheel scroll: a body that clips instead of scrolling does not move.
  const box = (await popup.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.wheel(0, 5000)

  await expect(save).toBeVisible()
  await expect(save).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: 'screens/787-1.png' })
})
