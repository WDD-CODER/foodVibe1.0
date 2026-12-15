import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'
import type { QaSession } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

test.describe('830-1: the owner saves a role rate in the business settings', () => {
  let session: QaSession
  let original: Record<string, unknown> = {}

  test.afterAll(async ({ request }) => {
    if (!session) return
    await request.put(`${API}/api/v1/business/settings`, {
      headers: { authorization: `Bearer ${session.token}` },
      data: { ...original, labourRates: original['labourRates'] ?? [] }
    })
  })

  test('830-1: "התעריפים נשמרו" shows after saving the role "טבח" at 80 per hour', async ({ page, context, request }) => {
    session = await signInQa(context)
    const headers = { authorization: `Bearer ${session.token}` }
    const got = await request.get(`${API}/api/v1/business`, { headers })
    expect(got.ok()).toBeTruthy()
    original = ((await got.json()) as { settings: Record<string, unknown> }).settings
    // start from an empty list so the name is never a duplicate
    const cleared = await request.put(`${API}/api/v1/business/settings`, { headers, data: { ...original, labourRates: [] } })
    expect(cleared.ok()).toBeTruthy()

    await page.goto('/settings?tab=business')
    await page.getByTestId('labour-rate-add').click()
    await page.getByTestId('labour-rate-name-0').fill('טבח')
    await page.getByTestId('labour-rate-value-0').fill('80')
    await page.getByRole('button', { name: 'שמירת תעריפים' }).click()
    await expect(page.getByText('התעריפים נשמרו')).toBeVisible()
    await page.screenshot({ path: 'screens/830-1.png' })
  })
})
