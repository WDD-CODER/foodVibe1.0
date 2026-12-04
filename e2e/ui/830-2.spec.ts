import { test, expect } from '@playwright/test'
import { createQaEvent, deleteQaEvent, signInQa } from '../helpers/qa-session'
import type { QaSession } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

test.describe('830-2: staff lines in the pricing meter', () => {
  let session: QaSession
  let original: Record<string, unknown> | null = null
  let eventId = ''

  test.afterAll(async ({ request }) => {
    if (!session) return
    if (original) {
      await request.put(`${API}/api/v1/business/settings`, {
        headers: { authorization: `Bearer ${session.token}` },
        data: { ...original, labourRates: original['labourRates'] ?? [] }
      })
    }
    if (eventId) await deleteQaEvent(request, session, eventId)
  })

  test('830-2: 2 cooks × 5 hours at 80 show a labour total of 800', async ({ page, context, request }) => {
    session = await signInQa(context)
    const headers = { authorization: `Bearer ${session.token}` }
    const got = await request.get(`${API}/api/v1/business`, { headers })
    expect(got.ok()).toBeTruthy()
    original = ((await got.json()) as { settings: Record<string, unknown> }).settings
    const saved = await request.put(`${API}/api/v1/business/settings`, {
      headers,
      data: { ...original, labourRates: [{ key: 'e2e-cook', name: 'טבח', rate: 80, unit: 'hour' }] }
    })
    expect(saved.ok()).toBeTruthy()
    eventId = await createQaEvent(request, session, { eventDate: new Date().toISOString().slice(0, 10) })

    await page.goto(`/menu-intelligence/${eventId}`)
    await page.getByRole('button', { name: 'הוספת תפקיד' }).click()
    await page.getByTestId('labour-count-0').fill('2')
    await page.getByTestId('labour-hours-0').fill('5')
    await expect(page.getByTestId('labour-total').first()).toContainText('800')
    await page.screenshot({ path: 'screens/830-2.png' })
  })
})
