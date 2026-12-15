import { test, expect } from '@playwright/test'
import { createQaEvent, deleteQaEvent, signInQa } from '../helpers/qa-session'

// Plan 869: with no signal a tick stays on the line as «עוד לא נשלח»; back online it is sent and the note goes.
test.use({ viewport: { width: 1280, height: 800 } })

const API = process.env['E2E_API_URL'] ?? 'http://localhost:3000'
const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jerusalem',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
}).format(new Date())

test('869-1: offline tick shows «עוד לא נשלח»; back online the text disappears', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const name = 'E2E offline ' + Date.now()
  const id = await createQaEvent(request, session, { name, eventDate: today })
  const headers = { authorization: `Bearer ${session.token}` }
  let sheetId: string | undefined
  try {
    const saved = await request.put(`${API}/api/v1/prep-sheets/event/${id}`, {
      headers,
      data: {
        eventName: name,
        eventDate: today,
        eventUpdatedAt: Date.now(),
        lines: [{ key: 'mise:e2e|kg|', name: 'בצל קצוץ', qty: 2, unit: 'kg', station: '', category: '', forDishes: [] }]
      }
    })
    expect(saved.ok()).toBeTruthy()
    sheetId = (await saved.json())._id

    await page.goto('/prep-sheets')
    const card = page.locator('[data-testid="pd-card"]', { hasText: name })
    await expect(card).toBeVisible()

    await context.setOffline(true)
    await card.locator('[data-testid="pd-box"]').check()
    await expect(card.getByText('עוד לא נשלח')).toBeVisible()
    await page.screenshot({ path: 'screens/869-1.png' })

    await context.setOffline(false)
    await page.getByTestId('pd-send-now').click()
    await expect(card.getByText('עוד לא נשלח')).toHaveCount(0)
  } finally {
    await context.setOffline(false)
    if (sheetId) await request.delete(`${API}/api/v1/prep-sheets/${sheetId}`, { headers })
    await deleteQaEvent(request, session, id)
  }
})
