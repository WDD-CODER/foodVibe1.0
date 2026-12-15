import { test, expect } from '@playwright/test'
import { createQaEvent, deleteQaEvent, signInQa } from '../helpers/qa-session'
import type { QaSession } from '../helpers/qa-session'

// Plan 835: an owner adds a payment to an event and sees the open balance.
test.use({ viewport: { width: 1280, height: 800 } })

test.describe('835-1: adding a payment shows the balance', () => {
  let session: QaSession
  let eventId = ''

  test.afterAll(async ({ request }) => {
    if (eventId) await deleteQaEvent(request, session, eventId)
  })

  test('835-1: the panel lists one row and shows «יתרה לתשלום»', async ({ page, context, request }) => {
    session = await signInQa(context)
    eventId = await createQaEvent(request, session, {
      pricing: {
        foodCost: 0,
        revenue: 1000,
        grossRevenue: 1180,
        profit: 0,
        profitPct: null,
        partial: false,
        computedAt: Date.now()
      }
    })

    await page.goto('/menu-intelligence/' + eventId)
    await page.getByRole('button', { name: 'תשלומים' }).click()
    await page.getByRole('button', { name: 'הוסף תשלום' }).click()
    await page.locator('app-event-payments-panel input[inputmode="decimal"]').first().fill('500')
    await page.getByRole('button', { name: 'שמור', exact: true }).click()

    const panel = page.locator('app-event-payments-panel')
    await expect(panel.locator('.payment-row')).toHaveCount(1)
    await expect(panel).toContainText('יתרה לתשלום')
    await page.screenshot({ path: 'screens/835-1.png' })
  })
})
