import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test.use({ viewport: { width: 390, height: 700 } })

// Enough suppliers that the open supplier list is taller than the phone window.
const SUPPLIERS = Array.from({ length: 24 }, (_, i) => ({
  _id: `qa807-sup-${i + 1}`,
  nameHebrew: i === 0 ? 'ספק בדיקה עם שם ארוך מאוד שלא נכנס בשורה אחת של השדה 807' : `ספק בדיקה ${i + 1}`,
  minOrderMov: 0,
  leadTimeDays: 0,
  deliveryDays: []
}))
// No category, so its recipe row shows the "incomplete" badge that opens the quick edit.
const PRODUCT = {
  _id: 'qa807-prod',
  nameHebrew: 'מוצר בדיקה 807',
  baseUnit: 'kg',
  sources: [{ supplierId: SUPPLIERS[0]._id, price: 5 }],
  purchaseOptions: [],
  categories: [],
  yieldFactor: 1,
  allergens: [],
  minStockLevel: 0,
  expiryDaysDefault: 0
}

// Nothing is saved: the product and its suppliers are answered by the spec; the list is only opened and scrolled.
test('807-1: on a phone the supplier list stays inside the quick-edit popup, which scrolls with the app arrows', async ({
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
  // The «ספק» field (its label points at the search input).
  const supplier = card.locator('#qep-supplier')
  await expect(card.locator('label[for="qep-supplier"]')).toHaveText('ספק')
  await supplier.click()
  const options = card.locator('app-chip-search-dropdown .dropdown-item[role="option"]')
  await expect(options).toHaveCount(SUPPLIERS.length + 1)

  // Every option lies inside the popup: scrolled into view through the popup's body, it is within the card's box.
  const outside = await card.evaluate((cardEl) => {
    const misses: string[] = []
    for (const opt of Array.from(cardEl.querySelectorAll<HTMLElement>('.dropdown-item[role="option"]'))) {
      opt.scrollIntoView({ block: 'nearest' })
      const o = opt.getBoundingClientRect()
      const c = cardEl.getBoundingClientRect()
      if (o.bottom > c.bottom + 1 || o.top < c.top - 1) misses.push(opt.textContent?.trim() ?? '')
    }
    return misses
  })
  expect(outside).toEqual([])

  // No native scroll bar: what scrolls in the popup is the shell's app-scroll-area body, or (plan 809) the
  // quick edit's five-row supplier list, which scrolls inside with the app's arrows.
  const scrollers = await card.evaluate((cardEl) =>
    [cardEl, ...Array.from(cardEl.querySelectorAll<HTMLElement>('*'))]
      .filter((el) => {
        const { overflowY } = getComputedStyle(el)
        return (overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight
      })
      .map((el) => ({
        inScrollArea:
          (el.classList.contains('c-scroll-area') && el.parentElement?.tagName === 'APP-SCROLL-AREA') ||
          el.classList.contains('c-dropdown__list--capped'),
        scrollbarWidth: getComputedStyle(el).scrollbarWidth
      }))
  )
  expect(scrollers.length).toBeGreaterThan(0)
  expect(scrollers).toEqual(scrollers.map(() => ({ inScrollArea: true, scrollbarWidth: 'none' })))

  // The long supplier name wraps inside the list: the list is no wider than the field.
  const field = card.locator('.qep__supplier-field app-chip-search-dropdown')
  const list = card.locator('app-chip-search-dropdown .c-dropdown')
  const fieldBox = (await field.boundingBox())!
  const listBox = (await list.boundingBox())!
  expect(Math.abs(listBox.width - fieldBox.width)).toBeLessThan(2)

  // The app's scroll arrow shows where there is more.
  // (Plan 809 caps the list at five rows, so the popup may now fit the window; the arrow shows only when it does not.)
  const body = card.locator('app-scroll-area .c-scroll-area')
  await body.evaluate((el) => el.scrollTo({ top: 0 }))
  if (await body.evaluate((el) => el.scrollHeight > el.clientHeight + 1)) {
    await expect(card.locator('app-scroll-area .c-scroll-arrow--bottom')).toHaveCSS('opacity', '0.8')
  }
  await page.screenshot({ path: 'screens/807-1.png' })
})
