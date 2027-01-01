import { test, expect } from '@playwright/test'
import { createQaEvent, deleteQaEvent, signInQa } from '../helpers/qa-session'
import type { QaSession } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')
const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jerusalem',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
}).format(new Date())

// Plan 1050: a prep line ticked in one window shows as ticked in another open window, with no reload there.
test.describe('1050-1: a prep tick reaches the other open windows', () => {
  let session: QaSession
  let eventId = ''
  let sheetId = ''

  test.afterAll(async ({ request }) => {
    const headers = { authorization: `Bearer ${session?.token}` }
    if (sheetId) await request.delete(`${API}/api/v1/prep-sheets/${sheetId}`, { headers })
    if (eventId) await deleteQaEvent(request, session, eventId)
  })

  test('1050-1: the same line is ticked in the second window', async ({ browser, request }) => {
    const first = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const second = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    session = await signInQa(first)
    await signInQa(second)
    const name = `E2E 1050 ${Date.now()}`
    eventId = await createQaEvent(request, session, { name, eventDate: today })
    const saved = await request.put(`${API}/api/v1/prep-sheets/event/${eventId}`, {
      headers: { authorization: `Bearer ${session.token}` },
      data: {
        eventName: name,
        eventDate: today,
        eventUpdatedAt: Date.now(),
        lines: [
          { key: 'mise:e2e-a|kg|', name: 'בצל קצוץ', qty: 2, unit: 'kg', station: '', category: '', forDishes: [] },
          { key: 'mise:e2e-b|kg|', name: 'גזר קלוף', qty: 1, unit: 'kg', station: '', category: '', forDishes: [] }
        ]
      }
    })
    expect(saved.ok()).toBeTruthy()
    sheetId = (await saved.json())._id

    const pages = await Promise.all([first.newPage(), second.newPage()])
    let loads = 0
    pages[1].on('load', () => loads++)
    await Promise.all(
      pages.map(async (page) => {
        const live = page.waitForResponse((res) => res.url().includes('/api/v1/live?ticket=') && res.ok())
        await page.goto('/prep-sheets')
        await live
      })
    )
    const boxes = pages.map((page) => page.getByTestId('pd-card').filter({ hasText: name }).getByTestId('pd-box'))
    for (const box of boxes) await expect(box).toHaveCount(2)
    await expect(boxes[1].first()).not.toBeChecked()
    const loadsBefore = loads

    await boxes[0].first().check()

    await expect(boxes[1].first()).toBeChecked({ timeout: 10_000 })
    await expect(boxes[1].last()).not.toBeChecked()
    expect(loads).toBe(loadsBefore)
    await pages[1].screenshot({ path: 'screens/1050-1.png' })
    await first.close()
    await second.close()
  })
})
