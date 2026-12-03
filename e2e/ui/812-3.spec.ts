import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Two products answered by the spec; nothing is saved (the order changes in the form only).
const PRODUCTS = ['א', 'ב'].map((tag, i) => ({
  _id: `qa812-prod-${i + 1}`,
  nameHebrew: `מוצר בדיקה 812 ${tag}`,
  baseUnit: 'kg',
  sources: [],
  purchaseOptions: [],
  categories: ['ירקות'],
  yieldFactor: 1,
  allergens: [],
  minStockLevel: 0,
  expiryDaysDefault: 0
}))

/** The name of each filled ingredient row, in screen order (text or the picked value in the row's name box). */
async function rowNames(page: import('@playwright/test').Page): Promise<string[]> {
  const names = await page.locator('.ingredient-grid-row .col-name').evaluateAll((cells) =>
    cells.map((cell) => {
      const input = cell.querySelector('input') as HTMLInputElement | null
      return `${cell.textContent ?? ''} ${input?.value ?? ''}`.trim()
    })
  )
  return names.filter((name) => PRODUCTS.some((p) => name.includes(p.nameHebrew)))
}

// Plan 812: at tablet width a recipe with two ingredients; dragging the second row's handle above the first swaps them.
test('812-3: at 768 px dragging the second ingredient above the first changes the order', async ({ page, context }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  await signInQa(context)
  await page.route('**/api/v1/data/products**', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: PRODUCTS }) : route.abort()
  )
  await page.goto('/recipe-builder')

  for (const [index, product] of PRODUCTS.entries()) {
    // A filled row leaves no empty search row behind: the second product needs a new row first.
    if (index > 0) await page.getByRole('button', { name: 'הוסף שורה' }).click()
    const search = page.getByPlaceholder('חפש מוצר או מתכון').last()
    await search.click()
    await search.fill(product.nameHebrew)
    await page
      .locator('.search-combobox__option:not(.search-combobox__option--add)', { hasText: product.nameHebrew })
      .first()
      .click()
  }

  await expect.poll(() => rowNames(page)).toHaveLength(2)
  const before = await rowNames(page)
  const handles = page.locator('.ingredient-grid-row .c-drag-handle')
  await expect(handles.nth(1)).toBeVisible()
  const first = await handles.nth(0).boundingBox()
  const second = await handles.nth(1).boundingBox()
  if (!first || !second) throw new Error('the drag handles are not on screen')
  await page.mouse.move(second.x + second.width / 2, second.y + second.height / 2)
  await page.mouse.down()
  await page.mouse.move(first.x + first.width / 2, first.y - 6, { steps: 12 })
  await page.mouse.up()

  await expect.poll(() => rowNames(page)).toEqual([before[1], before[0]])
  await page.screenshot({ path: 'screens/812-3.png' })
})
