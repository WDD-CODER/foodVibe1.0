import { test, expect, type Page } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1009: a question typed in the widget gets its answer there. The answer is stubbed.
test.use({ viewport: { width: 1280, height: 800 } })

async function openWidget(page: Page): Promise<void> {
  await page.locator('[data-testid="fab-main"]').click()
  await page.locator('[data-testid="fab-assistant"]').click()
}

async function ask(page: Page, text: string): Promise<void> {
  const box = page.locator('[data-testid="op-input"]')
  await box.fill(text)
  await box.press('Enter')
}

test('1009-1: the answer appears in the widget', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    route.fulfill({ json: { reply: 'כן, יש עגבנייה אחת', steps: [], model: 'm' } })
  )
  await page.goto('/dashboard')
  await openWidget(page)
  await ask(page, 'יש לי עגבניות?')
  await expect(page.locator('[data-testid="op-widget"] [data-testid="chat-bubble"]', { hasText: 'כן, יש עגבנייה אחת' })).toBeVisible()
  await page.screenshot({ path: 'screens/1009-1.png' })
})
