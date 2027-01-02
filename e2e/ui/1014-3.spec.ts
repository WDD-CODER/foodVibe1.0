import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plans 1014, 1058: a suggested job is sent at once. The answer is stubbed.
test.use({ viewport: { width: 1280, height: 800 } })

test('1014-3: a suggested job is sent at once', async ({ page, context }) => {
  await signInQa(context)
  const reply = 'חסרים בצל יבש ועגבניות שרי'
  await page.route('**/api/v1/ai/operator/turn', (route) => route.fulfill({ json: { reply, steps: [], model: 'm' } }))
  await page.goto('/dashboard')
  await page.locator('[data-testid="header-assistant"]').click()
  const widget = page.locator('[data-testid="op-widget"]')
  const asked = page.waitForRequest('**/api/v1/ai/operator/turn')
  await widget.locator('[data-testid="op-starter"]', { hasText: 'מה חסר במלאי?' }).click()
  expect((await asked).postDataJSON().messages.at(-1).text).toBe('מה חסר במלאי?')
  await expect(widget.locator('[data-testid="chat-bubble"]', { hasText: reply })).toBeVisible()
  await page.screenshot({ path: 'screens/1014-3.png' })
})
