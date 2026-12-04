import { test, expect } from '@playwright/test'
import { createQaEvent, deleteQaEvent, signInQa } from '../helpers/qa-session'
import type { QaSession } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

test.describe('829-2: the shared quote page needs no sign-in and hides the cost', () => {
  let session: QaSession
  const ids: string[] = []

  test.afterAll(async ({ request }) => {
    for (const id of ids) await deleteQaEvent(request, session, id)
  })

  test('829-2: /q/<token> shows "סה״כ לתשלום" and not "עלות מזון"', async ({ browser, context, request }) => {
    session = await signInQa(context)
    ids.push(await createQaEvent(request, session, { pricePerGuest: 118 }))
    const res = await request.post(`${API}/api/v1/events/${ids[0]}/quotes`, {
      headers: { authorization: `Bearer ${session.token}` },
      data: {
        eventName: 'E2E', guestCount: 50, pricePerGuest: 118, vatRatePct: 18,
        total: 5900, vatAmount: 900, netTotal: 5000, sections: [{ title: 'ראשונות', dishes: ['סלט'] }], validityDays: 14
      }
    })
    expect(res.ok()).toBeTruthy()
    const { token } = (await res.json()) as { token: string }
    const fresh = await browser.newContext()
    const page = await fresh.newPage()
    await page.goto(`${API}/q/${token}`)
    await expect(page.getByText('סה״כ לתשלום')).toBeVisible()
    await expect(page.locator('body')).not.toContainText('עלות מזון')
    await page.screenshot({ path: 'screens/829-2.png' })
    await fresh.close()
  })
})
