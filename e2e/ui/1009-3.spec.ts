import { test, expect, type Page } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1009: the conversation stays when the widget is closed and the page changes.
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

test('1009-3: the conversation survives a page change', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    route.fulfill({ json: { reply: 'כן, יש עגבנייה אחת', steps: [], model: 'm' } })
  )
  await page.goto('/dashboard')
  await openWidget(page)
  await ask(page, 'יש לי עגבניות?')
  await expect(page.locator('[data-testid="op-widget"] [data-testid="chat-bubble"]', { hasText: 'כן, יש עגבנייה אחת' })).toBeVisible()
  await page.locator('[data-testid="op-close"]').click()
  // A move inside the app: a full load would start a new conversation by design.
  await page.evaluate(() => {
    history.pushState({}, '', '/inventory/list')
    dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page).toHaveURL(/\/inventory\/list/)
  await openWidget(page)
  await expect(page.locator('[data-testid="op-widget"] [data-testid="chat-bubble"]', { hasText: 'יש לי עגבניות?' })).toBeVisible()
  await expect(page.locator('[data-testid="op-widget"] [data-testid="chat-bubble"]', { hasText: 'כן, יש עגבנייה אחת' })).toBeVisible()
  await expect(page).toHaveURL(/\/inventory\/list/)
  await page.screenshot({ path: 'screens/1009-3.png' })
})
