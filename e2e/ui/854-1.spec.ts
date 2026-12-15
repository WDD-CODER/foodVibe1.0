import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

test('854-1: a line fully covered by stock says "מכוסה מהמלאי"', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const res = await request.get(`${API}/api/v1/data/menuEvents`, { headers: { authorization: `Bearer ${session.token}` } })
  const body = await res.json()
  const events: { _id: string }[] = Array.isArray(body) ? body : (body.data ?? body.items ?? [])
  const id = events[0]?._id
  expect(id).toBeTruthy()

  // First visit: read the first line's product id.
  await page.goto(`/menu-intelligence/${id}`)
  await page.getByRole('button', { name: 'הזמנות לספקים' }).click()
  const firstLine = page.locator('.so-line[data-product-id]').first()
  await expect(firstLine).toBeVisible()
  const productId = await firstLine.getAttribute('data-product-id')
  expect(productId).toBeTruthy()

  // Second visit: the stock request answers with a very large stock for that product.
  await page.route('**/api/v1/stock/on-hand', (route) =>
    route.fulfill({ json: [{ productId, baseQuantity: 1_000_000, countedAt: Date.now() }] })
  )
  await page.goto(`/menu-intelligence/${id}`)
  await page.getByRole('button', { name: 'הזמנות לספקים' }).click()
  const line = page.locator(`.so-line[data-product-id="${productId}"]`).first()
  await expect(line.getByText('מכוסה מהמלאי')).toBeVisible()
  await page.screenshot({ path: 'screens/854-1.png' })
})
