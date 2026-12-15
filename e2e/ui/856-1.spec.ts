import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

test('856-1: the price history of a product lists every change', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const res = await request.get(`${API}/api/v1/data/products`, { headers: { authorization: `Bearer ${session.token}` } })
  const body = await res.json()
  const products: { _id: string }[] = Array.isArray(body) ? body : (body.data ?? body.items ?? [])
  const id = products[0]?._id
  expect(id).toBeTruthy()

  await page.route('**/api/v1/price-history**', (route) =>
    route.fulfill({
      json: [
        { supplierId: 's1', price: 12, prevPrice: 10, changePct: 20, at: 1_764_000_000_000, source: 'manual' },
        { supplierId: 's1', price: 10, prevPrice: 9, changePct: 11.1, at: 1_763_000_000_000, source: 'import' }
      ]
    })
  )
  await page.goto(`/inventory/price-history/${id}`)
  await expect(page.getByRole('heading', { name: 'היסטוריית מחירים' })).toBeVisible()
  await expect(page.locator('[data-testid="price-history-row"]')).toHaveCount(2)
  await page.screenshot({ path: 'screens/856-1.png' })
})
