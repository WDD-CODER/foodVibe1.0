import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1009: the conversation survives closing the widget and moving to another page. The model's answer is stubbed.
test.use({ viewport: { width: 1280, height: 800 } })

test('1009-3: the conversation is still there on another page', async ({ page, context }) => {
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
  await widget.locator('[data-testid="op-close"]').click()
  await expect(widget).toHaveCount(0)

  // A link of the app, not page.goto: a reload starts a new conversation.
  await page.locator('.header-nav a.nav-pill[href^="/inventory"]').first().click()
  await expect(page).toHaveURL(/\/inventory\/list/)
  await page.locator('[data-testid="fab-main"]').click()
  await page.locator('[data-testid="fab-assistant"]').click()
  await expect(widget.locator('[data-testid="chat-bubble"]', { hasText: 'יש לי עגבניות?' })).toBeVisible()
  await expect(widget.locator('[data-testid="chat-bubble"]', { hasText: 'כן, יש עגבנייה אחת' })).toBeVisible()
  await expect(page).toHaveURL(/\/inventory\/list/)
  await page.screenshot({ path: 'screens/1009-3.png' })
})
