import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1009: a question typed in the assistant widget gets its answer in the thread. The model's answer is stubbed.
test.use({ viewport: { width: 1280, height: 800 } })

test('1009-1: the answer appears in the widget', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    route.fulfill({ json: { reply: 'כן, יש עגבנייה אחת', steps: [], model: 'm' } })
  )
  await page.goto('/dashboard')
  await page.locator('[data-testid="fab-main"]').click()
  await page.locator('[data-testid="fab-assistant"]').click()
  const widget = page.locator('[data-testid="op-widget"]')
  const box = widget.locator('[data-testid="op-input"]')
  await box.fill('יש לי עגבניות?')
  await box.press('Enter')
  await expect(widget.locator('[data-testid="chat-bubble"]', { hasText: 'כן, יש עגבנייה אחת' })).toBeVisible()
  await page.screenshot({ path: 'screens/1009-1.png' })
})
