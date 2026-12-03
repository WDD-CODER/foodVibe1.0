import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

// Setup adds one staff member through the real route; the reset itself is the thing under test.
test('801-1: the owner gives a staff member a new password', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const name = `cook${Date.now().toString().slice(-8)}`
  const added = await request.post(`${API}/api/v1/business/team`, {
    headers: { authorization: `Bearer ${session.token}` },
    data: { name, password: `${'a'.repeat(32)}:${'b'.repeat(64)}` }
  })
  expect(added.ok()).toBeTruthy()

  await page.goto('/settings')
  await page.getByRole('tab', { name: 'צוות' }).click()
  const row = page.locator('[data-testid="team-row"]', { hasText: name })
  await row.getByRole('button', { name: 'איפוס סיסמה' }).click()
  await page.locator('[data-testid="team-reset-form"] input[type="password"]').fill('newpass123')
  await page.getByRole('button', { name: 'שמור' }).click()
  await expect(page.getByText('הסיסמה של חבר הצוות עודכנה')).toBeVisible()
  await page.screenshot({ path: 'screens/801-1.png' })
})
