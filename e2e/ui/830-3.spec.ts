import { test, expect } from '@playwright/test'
import { createQaEvent, deleteQaEvent, signInQa } from '../helpers/qa-session'
import type { QaSession } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

const snapshot = {
  at: Date.now(),
  suppliers: [{ supplierId: null, name: 'ירקן', plannedCost: 1000 }],
  extraCosts: 500,
  labourCost: 400,
  plannedRevenue: 5000,
  plannedProfit: 3100,
  plannedProfitPct: 62
}

test.describe('830-3: actual labour in the closing dialog', () => {
  let session: QaSession
  let eventId = ''

  test.afterAll(async ({ request }) => {
    if (eventId) await deleteQaEvent(request, session, eventId)
  })

  test('830-3: typing 900 in "עלות צוות בפועל" changes the actual profit', async ({ page, context, request }) => {
    session = await signInQa(context)
    const headers = { authorization: `Bearer ${session.token}` }
    eventId = await createQaEvent(request, session, { eventDate: new Date().toISOString().slice(0, 10) })
    const ordering = await request.put(`${API}/api/v1/events/${eventId}/stage`, {
      headers,
      data: { stage: 'ordering', planSnapshot: snapshot }
    })
    expect(ordering.ok()).toBeTruthy()
    const execution = await request.put(`${API}/api/v1/events/${eventId}/stage`, { headers, data: { stage: 'execution' } })
    expect(execution.ok()).toBeTruthy()

    await page.goto(`/menu-intelligence/${eventId}`)
    await page.getByRole('button', { name: 'סגירת אירוע' }).click()
    const footer = page.locator('.closing-footer')
    await expect(footer.getByText('רווח בפועל')).toBeVisible()
    const before = await footer.textContent()
    const box = page.getByTestId('closing-labour')
    await box.fill('900')
    await box.blur()
    await expect(box).toHaveValue('900')
    await expect(footer.getByText('רווח בפועל')).toBeVisible()
    await expect(footer).not.toHaveText(before ?? '')
    await page.screenshot({ path: 'screens/830-3.png' })
  })
})
