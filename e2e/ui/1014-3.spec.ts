import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1014: the fifth starter chip asks what was done today. The model's answer is stubbed.
test.use({ viewport: { width: 1280, height: 800 } })

test('1014-3: the chip asks what was done today', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    route.fulfill({ json: { reply: 'היום הוספתי ספק ועדכנתי לקוח', steps: [], model: 'm' } })
  )
  await page.goto('/dashboard')
  await page.locator('[data-testid="fab-main"]').click()
  await page.locator('[data-testid="fab-assistant"]').click()
  const widget = page.locator('[data-testid="op-widget"]')
  const sent = page.waitForRequest('**/api/v1/ai/operator/turn')
  await widget.locator('[data-testid="op-starter"]', { hasText: 'מה עשית היום?' }).click()
  const { messages } = (await sent).postDataJSON()
  expect(messages[messages.length - 1].text).toBe('מה עשית היום?')
  await expect(
    widget.locator('[data-testid="chat-bubble"]', { hasText: 'היום הוספתי ספק ועדכנתי לקוח' })
  ).toBeVisible()
  await page.screenshot({ path: 'screens/1014-3.png' })
})
