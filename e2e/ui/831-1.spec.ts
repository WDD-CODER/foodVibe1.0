import { test, expect } from '@playwright/test'
import { createQaEvent, deleteQaEvent, signInQa } from '../helpers/qa-session'
import type { QaSession } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

const snapshot = {
  at: Date.now(),
  suppliers: [{ supplierId: null, name: 'ירקן', plannedCost: 1000 }],
  extraCosts: 500,
  plannedRevenue: 5000,
  plannedProfit: 3500,
  plannedProfitPct: 70
}

test.describe('831-1: an ad-hoc purchase in the closing dialog', () => {
  let session: QaSession
  let eventId = ''

  test.afterAll(async ({ request }) => {
    if (eventId) await deleteQaEvent(request, session, eventId)
  })

  test('831-1: the added purchase shows as a row and in the section total', async ({ page, context, request }) => {
    session = await signInQa(context)
    const headers = { authorization: `Bearer ${session.token}` }
    eventId = await createQaEvent(request, session, { eventDate: new Date().toISOString().slice(0, 10) })
    const ordering = await request.put(`${API}/api/v1/events/${eventId}/stage`, {
      headers,
      data: { stage: 'ordering', planSnapshot: snapshot }
    })
    expect(ordering.ok()).toBeTruthy()
    const execution = await request.put(`${API}/api/v1/events/${eventId}/stage`, {
      headers,
      data: { stage: 'execution' }
    })
    expect(execution.ok()).toBeTruthy()

    await page.goto(`/menu-intelligence/${eventId}`)
    await page.getByRole('button', { name: 'סגירת אירוע' }).click()
    await page.getByRole('button', { name: 'הוסף קנייה' }).click()
    await page.getByLabel('חנות').fill('שוק הכרמל')
    await page.getByLabel('סכום').fill('250')
    await page.getByRole('button', { name: 'הוסף', exact: true }).click()

    const section = page.locator('section.purchases')
    await expect(section.locator('.purchase-row input[type="text"]').first()).toHaveValue('שוק הכרמל')
    await expect(section.getByText('סה״כ קניות נוספות')).toBeVisible()
    await expect(section.locator('[data-testid="purchases-total"]')).toContainText('250')
    await page.screenshot({ path: 'screens/831-1.png' })
  })
})
