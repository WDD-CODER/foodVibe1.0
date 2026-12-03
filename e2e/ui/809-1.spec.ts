import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test.use({ viewport: { width: 390, height: 700 } })

const SUPPLIERS = Array.from({ length: 24 }, (_, i) => ({
  _id: `qa809-sup-${i + 1}`,
  nameHebrew: `ספק בדיקה ${i + 1}`,
  minOrderMov: 0,
  leadTimeDays: 0,
  deliveryDays: []
}))
// No category, so its recipe row shows the "incomplete" badge that opens the quick edit.
const PRODUCT = {
  _id: 'qa809-prod',
  nameHebrew: 'מוצר בדיקה 809',
  baseUnit: 'kg',
  sources: [{ supplierId: SUPPLIERS[0]._id, price: 5 }],
  purchaseOptions: [],
  categories: [],
  yieldFactor: 1,
  allergens: [],
  minStockLevel: 0,
  expiryDaysDefault: 0
}

// Nothing is saved: the product and its suppliers are answered by the spec; the list is only opened.
test('809-1: on a phone the quick-edit supplier list shows at most 5 options and scrolls inside', async ({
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

  const card = page.locator('.c-modal-card.quick-edit-product-modal')
  await card.locator('#qep-supplier').click()

  const list = card.locator('app-chip-search-dropdown .c-dropdown__list')
  const listBox = (await list.boundingBox())!
  const visible = await card.evaluate((cardEl) => {
    const listEl = cardEl.querySelector<HTMLElement>('app-chip-search-dropdown .c-dropdown__list')!
    const l = listEl.getBoundingClientRect()
    return Array.from(listEl.querySelectorAll<HTMLElement>('.dropdown-item[role="option"]')).filter((o) => {
      const r = o.getBoundingClientRect()
      return r.top >= l.top - 1 && r.bottom <= l.bottom + 1
    }).length
  })
  expect(visible).toBeLessThanOrEqual(5)
  expect(visible).toBeGreaterThan(0)
  expect(listBox.height).toBeLessThan(5 * 60)
  // The rest scroll inside the list, with no native scroll bar.
  expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  await expect(list).toHaveCSS('scrollbar-width', 'none')
  await page.screenshot({ path: 'screens/809-1.png' })
})
