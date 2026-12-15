import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

test('846-1: a short first line leaves the order partially received', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const headers = { authorization: `Bearer ${session.token}` }
  const suppliers = await (await request.get(`${API}/api/v1/data/suppliers`, { headers })).json()
  const supplier = (Array.isArray(suppliers) ? suppliers : (suppliers.data ?? suppliers.items ?? []))[0]
  const events = await (await request.get(`${API}/api/v1/data/menuEvents`, { headers })).json()
  const event = (Array.isArray(events) ? events : (events.data ?? events.items ?? []))[0]
  expect(supplier?._id).toBeTruthy()
  expect(event?._id).toBeTruthy()

  const created = await request.post(`${API}/api/v1/data/purchaseOrders`, {
    headers,
    data: {
      supplierId: supplier._id,
      supplierName: supplier.nameHebrew ?? 'ספק',
      eventIds: [event._id],
      source: 'event',
      status: 'sent',
      sendCount: 1,
      lines: [
        { productId: null, name: 'עגבניות', unit: 'kg', buyQty: 10 },
        { productId: null, name: 'מלפפונים', unit: 'kg', buyQty: 5 }
      ]
    }
  })
  expect(created.ok()).toBeTruthy()
  const order = await created.json()

  try {
    await page.goto(`/receiving/${order._id}`)
    const first = page.locator('[data-testid="rc-received-0"]')
    await first.fill('0')
    await page.locator('[data-testid="rc-save"]').click()
    await page.goto(`/receiving/${order._id}`)
    await expect(page.getByText('התקבלה חלקית').first()).toBeVisible()
    await page.screenshot({ path: 'screens/846-1.png' })
  } finally {
    await request.delete(`${API}/api/v1/data/purchaseOrders/${order._id}`, { headers })
  }
})
