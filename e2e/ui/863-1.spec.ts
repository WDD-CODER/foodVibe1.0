import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 863, on a seeded slot: an area of two products shows exactly those two on the count sheet. The area is made
// through the generic data API and deleted again.
test.use({ viewport: { width: 1280, height: 800 } })

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

test('863-1: the area chip shows only its products', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const headers = { authorization: `Bearer ${session.token}` }
  const res = await request.get(`${API}/api/v1/data/products`, { headers })
  const body = await res.json()
  const products: { _id: string; nameHebrew: string }[] = Array.isArray(body) ? body : (body.data ?? body.items ?? [])
  expect(products.length, 'seeded products').toBeGreaterThanOrEqual(2)
  const two = products.slice(0, 2)

  const created = await request.post(`${API}/api/v1/data/stockAreas`, {
    headers,
    data: { name: 'מקרר', productIds: two.map((p) => p._id) }
  })
  expect(created.status()).toBe(201)
  const area: { _id: string } = await created.json()

  try {
    await page.goto('/inventory/count')
    const chip = page.locator(`[data-testid="stk-area-chip"]`, { hasText: 'מקרר' }).last()
    await chip.click()
    await expect(chip).toHaveText('מקרר')
    const rows = page.getByTestId('stk-row')
    // An open draft may have been restored with lines outside the area; then the chip is locked and this fails loudly.
    await expect(rows).toHaveCount(2)
    for (const [i, p] of two.entries()) await expect(rows.nth(i)).toContainText(p.nameHebrew)
    await page.screenshot({ path: 'screens/863-1.png', fullPage: true })
  } finally {
    await request.delete(`${API}/api/v1/data/stockAreas/${area._id}`, { headers })
  }
})
