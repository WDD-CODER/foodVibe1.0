import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test.use({ viewport: { width: 390, height: 700 } })

// No category, so its recipe row shows the "incomplete" badge that opens the quick edit. Nothing is saved.
const PRODUCT = {
  _id: 'qa811-prod-2',
  nameHebrew: 'מוצר בדיקה 811ב',
  baseUnit: 'kg',
  sources: [],
  purchaseOptions: [],
  categories: [],
  yieldFactor: 1,
  allergens: [],
  minStockLevel: 0,
  expiryDaysDefault: 0
}

test('811-2: in the phone quick edit the unit and category lists show at most 5 options inside the popup', async ({
  page,
  context
}) => {
  await signInQa(context)
  await page.route('**/api/v1/data/products**', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: [PRODUCT] }) : route.abort()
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
  for (const field of ['#qep-unit', '#qep-category']) {
    await card.locator(`${field}`).click()
    const list = card.locator('.c-dropdown__list').first()
    await expect(list).toBeVisible()
    await page.waitForTimeout(500)
    const result = await card.evaluate((cardEl) => {
      const listEl = cardEl.querySelector<HTMLElement>('.c-dropdown__list')!
      const l = listEl.getBoundingClientRect()
      const c = cardEl.getBoundingClientRect()
      const inView = Array.from(listEl.children).filter((o) => {
        const r = o.getBoundingClientRect()
        return r.top >= l.top - 1 && r.bottom <= l.bottom + 1
      }).length
      return { inView, inside: l.top >= c.top - 1 && l.bottom <= c.bottom + 1 }
    })
    expect(result.inView).toBeLessThanOrEqual(5)
    expect(result.inside).toBe(true)
    await page.screenshot({ path: 'screens/811-2.png' })
    await page.keyboard.press('Escape')
  }
})
