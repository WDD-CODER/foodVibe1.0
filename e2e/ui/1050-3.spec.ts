import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'
import type { QaSession } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

// Plan 1050: waste logged elsewhere shows in the open waste page, and the form there keeps what was typed.
test.describe('1050-3: a waste entry reaches the other open windows', () => {
  let session: QaSession
  let entryId = ''

  test.afterAll(async ({ request }) => {
    if (!entryId) return
    const voided = await request.post(`${API}/api/v1/waste/${entryId}/void`, {
      headers: { authorization: `Bearer ${session.token}` }
    })
    expect(voided.ok()).toBeTruthy()
  })

  test('1050-3: the entry is listed and the typed note stays', async ({ browser, request }) => {
    const first = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const second = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    session = await signInQa(first)
    await signInQa(second)
    const headers = { authorization: `Bearer ${session.token}` }
    const answer = await (await request.get(`${API}/api/v1/data/products`, { headers })).json()
    const product = (Array.isArray(answer) ? answer : (answer.data ?? answer.items ?? []))[0]
    expect(product?._id).toBeTruthy()

    const pages = await Promise.all([first.newPage(), second.newPage()])
    let loads = 0
    pages[1].on('load', () => loads++)
    await Promise.all(
      pages.map(async (page) => {
        const live = page.waitForResponse((res) => res.url().includes('/api/v1/live?ticket=') && res.ok())
        await page.goto('/inventory/waste')
        await live
      })
    )
    // One of the two is drawn only when the page has loaded, so the count below is of a loaded list.
    await expect(pages[1].getByTestId(/^waste-(count|empty-period)$/).first()).toBeVisible()
    const note = pages[1].getByTestId('waste-note')
    await note.fill('הערה שלא נשמרה')
    const entries = pages.map((page) => page.getByTestId('waste-entry'))
    const before = await entries[1].count()
    const loadsBefore = loads

    const saved = await request.post(`${API}/api/v1/waste`, {
      headers,
      data: { kind: 'product', itemId: product._id, quantity: 1, unit: product.baseUnit, reason: 'expired' }
    })
    expect(saved.ok()).toBeTruthy()
    entryId = (await saved.json())._id

    await expect(entries[1]).toHaveCount(before + 1, { timeout: 10_000 })
    await expect(entries[1].first()).toContainText(product.nameHebrew)
    await expect(note).toHaveValue('הערה שלא נשמרה')
    expect(loads).toBe(loadsBefore)
    await pages[1].screenshot({ path: 'screens/1050-3.png' })
    await first.close()
    await second.close()
  })
})
