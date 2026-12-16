import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 892, on a seeded slot: from the count page, add two products to an area, drag the second above the first,
// save, and see the rows in the new order. The area is made through the generic data API and deleted again.
test.use({ viewport: { width: 1280, height: 800 } })

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

test('892-1: add two products to an area, drag to order, save', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const headers = { authorization: `Bearer ${session.token}` }
  const res = await request.get(`${API}/api/v1/data/products`, { headers })
  const body = await res.json()
  const products: { _id: string; nameHebrew: string }[] = Array.isArray(body) ? body : (body.data ?? body.items ?? [])
  expect(products.length, 'seeded products').toBeGreaterThanOrEqual(2)

  const name = `אזור בדיקה ${Date.now()}`
  const created = await request.post(`${API}/api/v1/data/stockAreas`, { headers, data: { name, productIds: [] } })
  expect(created.status()).toBe(201)
  const area: { _id: string } = await created.json()

  try {
    await page.goto('/inventory/count')
    await page.getByTestId('stk-area-chip').filter({ hasText: name }).click()
    await page.getByTestId('stk-area-edit').click()
    const options = page.locator('[data-testid="stk-area-editor-pick"] .custom-select-option')
    // A picked option leaves the list, so the first one is picked twice.
    await options.first().click()
    await options.first().click()
    // Plan 909: the list closes the way a user closes it — a click outside it, on the editor's title line.
    await page.getByTestId('stk-area-editor').locator(':scope > span.c-note').click()
    const rows = page.getByTestId('stk-area-editor-row')
    await expect(rows).toHaveCount(2)
    const [first, second] = await rows.locator('.sae-row__name').allTextContents()

    const from = (await page.getByTestId('stk-area-editor-grip').nth(1).boundingBox())!
    const to = (await rows.nth(0).boundingBox())!
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(from.x + from.width / 2, to.y + 2, { steps: 12 })
    await page.mouse.up()
    await expect(rows.nth(0)).toContainText(second.trim())

    await page.getByTestId('stk-area-editor-save').click()
    await expect(page.getByTestId('stk-area-editor')).toHaveCount(0)
    const sheet = page.getByTestId('stk-row')
    await expect(sheet).toHaveCount(2)
    await expect(sheet.nth(0)).toContainText(second.trim())
    await expect(sheet.nth(1)).toContainText(first.trim())
    await page.screenshot({ path: 'screens/892-1.png', fullPage: true })
  } finally {
    await request.delete(`${API}/api/v1/data/stockAreas/${area._id}`, { headers })
  }
})
