import { test, expect } from '@playwright/test'
import { createQaEvent, deleteQaEvent, signInQa } from '../helpers/qa-session'
import type { QaSession } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

// Plan 1048: a stage move made in one window shows in another open window, with no reload there.
test.describe('1048-1: an event change reaches the other open windows', () => {
  let session: QaSession
  let eventId = ''

  test.afterAll(async ({ request }) => {
    if (eventId) await deleteQaEvent(request, session, eventId)
  })

  test('1048-1: a moved event shows its new stage in the second window', async ({ browser, request }) => {
    const first = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const second = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    session = await signInQa(first)
    await signInQa(second)
    const name = `E2E 1048 ${Date.now()}`
    eventId = await createQaEvent(request, session, { name })

    const pages = await Promise.all([first.newPage(), second.newPage()])
    let loads = 0
    pages[1].on('load', () => loads++)
    await Promise.all(
      pages.map(async (page) => {
        const live = page.waitForResponse((res) => res.url().includes('/api/v1/live?ticket=') && res.ok())
        await page.goto('/menu-library')
        await live
      })
    )
    const rows = pages.map((page) => page.getByRole('row').filter({ hasText: name }))
    for (const row of rows) await expect(row).toContainText('פנייה')
    const loadsBefore = loads

    const moved = await request.put(`${API}/api/v1/events/${eventId}/stage`, {
      headers: { authorization: `Bearer ${session.token}` },
      data: { stage: 'quote_sent' }
    })
    expect(moved.ok()).toBeTruthy()

    for (const row of rows) await expect(row).toContainText('הצעת מחיר נשלחה', { timeout: 10_000 })
    expect(loads).toBe(loadsBefore)
    await pages[1].screenshot({ path: 'screens/1048-1.png' })
    await first.close()
    await second.close()
  })
})
