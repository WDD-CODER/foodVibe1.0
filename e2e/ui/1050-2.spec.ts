import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'
import type { QaSession } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

// Plan 1050 (option A): goods received elsewhere update what is still expected, keep what is typed and say so.
test.describe('1050-2: a receipt saved elsewhere reaches the open receiving page', () => {
  let session: QaSession
  let orderId = ''

  // An order has no clean delete once goods came: it is closed by receiving it.
  test.afterAll(async ({ request }) => {
    if (!orderId) return
    const closed = await request.post(`${API}/api/v1/receiving`, {
      headers: { authorization: `Bearer ${session.token}` },
      data: { orderId, lines: [{ lineIndex: 0, receivedQty: 10 }], closeOrder: true }
    })
    expect(closed.ok()).toBeTruthy()
  })

  test('1050-2: the typed amount stays and the other line shows the new amount', async ({ browser, request }) => {
    const first = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const second = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    session = await signInQa(first)
    await signInQa(second)
    const headers = { authorization: `Bearer ${session.token}` }
    const answer = await (await request.get(`${API}/api/v1/data/suppliers`, { headers })).json()
    const supplier = (Array.isArray(answer) ? answer : (answer.data ?? answer.items ?? []))[0]
    expect(supplier?._id).toBeTruthy()
    const created = await request.post(`${API}/api/v1/data/purchaseOrders`, {
      headers,
      data: {
        supplierId: supplier._id,
        supplierName: `E2E 1050 ${Date.now()}`,
        eventIds: [],
        source: 'stock',
        status: 'sent',
        sendCount: 1,
        lines: [
          { productId: null, name: 'עגבניות', unit: 'kg', buyQty: 10 },
          { productId: null, name: 'מלפפונים', unit: 'kg', buyQty: 5 }
        ]
      }
    })
    expect(created.ok()).toBeTruthy()
    orderId = (await created.json())._id

    const pages = await Promise.all([first.newPage(), second.newPage()])
    let loads = 0
    pages[1].on('load', () => loads++)
    await Promise.all(
      pages.map(async (page) => {
        const live = page.waitForResponse((res) => res.url().includes('/api/v1/live?ticket=') && res.ok())
        await page.goto(`/receiving/${orderId}`)
        await live
      })
    )
    const typed = pages[1].getByTestId('rc-received-0')
    const other = pages[1].getByTestId('rc-received-1')
    await expect(other).toHaveValue('5')
    await typed.fill('3')
    const loadsBefore = loads

    const received = await request.post(`${API}/api/v1/receiving`, {
      headers,
      data: { orderId, lines: [{ lineIndex: 1, receivedQty: 2 }] }
    })
    expect(received.ok()).toBeTruthy()

    await expect(pages[1].getByText('ההזמנה התעדכנה בחלון אחר')).toBeVisible({ timeout: 10_000 })
    await expect(typed).toHaveValue('3')
    await expect(other).toHaveValue('3')
    await expect(pages[0].getByTestId('rc-received-1')).toHaveValue('3', { timeout: 10_000 })
    await expect(pages[0].getByText('ההזמנה התעדכנה בחלון אחר')).toHaveCount(0)
    expect(loads).toBe(loadsBefore)
    await pages[1].screenshot({ path: 'screens/1050-2.png' })
    await first.close()
    await second.close()
  })
})
