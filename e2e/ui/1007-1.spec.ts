import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1007: a question typed on /assistant gets its answer in the thread. The model's answer is stubbed.
test.use({ viewport: { width: 1280, height: 800 } })

test('1007-1: the answer appears in the thread', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    route.fulfill({ json: { reply: 'כן, יש עגבנייה אחת', steps: [], model: 'm' } })
  )
  await page.goto('/assistant')
  const box = page.locator('[data-testid="op-input"]')
  await box.fill('יש לי עגבניות?')
  await box.press('Enter')
  await expect(page.locator('[data-testid="chat-bubble"]', { hasText: 'כן, יש עגבנייה אחת' })).toBeVisible()
  await page.screenshot({ path: 'screens/1007-1.png' })
})
