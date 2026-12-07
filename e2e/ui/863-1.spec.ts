import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 863: pressing a storage area's chip on the count page shows only that area's products.
// Run against a seeded slot (`pnpm run seed:qa`); written, not run by the builder.
test.use({ viewport: { width: 1280, height: 800 } })

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

test('863-1: the area chip shows exactly the area products', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const headers = { Authorization: `Bearer ${session.token}` }
  const productsRes = await request.get(`${API}/api/v1/data/products`, { headers })
  expect(productsRes.ok()).toBeTruthy()
  const products = (await productsRes.json()) as { _id: string; nameHebrew: string }[]
  const [first, second] = products
  expect(second).toBeDefined()

  const created = await request.post(`${API}/api/v1/data/stockAreas`, {
    headers,
    data: { name: 'מקרר', productIds: [first._id, second._id] }
  })
  expect(created.ok()).toBeTruthy()
  const area = (await created.json()) as { _id: string }
  try {
    await page.goto('/inventory/count')
    await page.locator('[data-testid="stk-area-chip"]', { hasText: 'מקרר' }).click()
    await expect(page.locator('[data-testid="stk-row"]')).toHaveCount(2)
    await expect(page.locator('[data-testid="stk-row"]').first()).toContainText(first.nameHebrew)
    await page.screenshot({ path: 'screens/863-1.png' })
  } finally {
    await request.delete(`${API}/api/v1/data/stockAreas/${area._id}`, { headers })
  }
})
