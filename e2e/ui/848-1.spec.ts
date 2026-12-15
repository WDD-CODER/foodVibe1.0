import { test, expect } from '@playwright/test'
import { createQaEvent, deleteQaEvent, signInQa } from '../helpers/qa-session'

// Plan 848: «דפי הכנה» shows today's live sheet; a tick says who ticked it and stays after a reload.
// The throwaway QA event has no dishes, so its sheet is saved through the route the prep sheets window calls.
test.use({ viewport: { width: 1280, height: 800 } })

const API = process.env['E2E_API_URL'] ?? 'http://localhost:3000'
const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jerusalem',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
}).format(new Date())

test('848-1: open /prep-sheets: «דפי הכנה להיום» and the saved event show; a tick holds after a reload', async ({
  page,
  context,
  request
}) => {
  const session = await signInQa(context)
  const name = 'E2E prep ' + Date.now()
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
    await expect(page.getByText('דפי הכנה להיום')).toBeVisible()
    const card = page.locator('[data-testid="pd-card"]', { hasText: name })
    await expect(card).toBeVisible()
    const box = card.locator('[data-testid="pd-box"]')
    await expect(box).toHaveCount(1)
    await box.check()
    await expect(card).toContainText('סומן על ידי')

    await page.reload()
    await expect(page.locator('[data-testid="pd-card"]', { hasText: name })).toContainText('סומן על ידי')
    await page.screenshot({ path: 'screens/848-1.png' })
  } finally {
    if (sheetId) await request.delete(`${API}/api/v1/prep-sheets/${sheetId}`, { headers })
    await deleteQaEvent(request, session, id)
  }
})
