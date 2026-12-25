import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1009: on a phone the widget is a full-width sheet, and an AI account with no credit gets its own line. Stubbed.
test.use({ viewport: { width: 360, height: 740 } })

test('1009-4: a depleted AI account has its own line on a phone', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    route.fulfill({
      status: 502,
      json: { error: 'Gemini API error: 402', geminiMessage: 'depleted', code: 'ai_error', geminiStatus: 402 }
    })
  )
  await page.goto('/dashboard')
  await page.locator('[data-testid="fab-main"]').click()
  await page.locator('[data-testid="fab-assistant"]').click()
  const widget = page.locator('[data-testid="op-widget"]')
  const box = widget.locator('[data-testid="op-input"]')
  await box.fill('יש לי עגבניות?')
  await box.press('Enter')
  await expect(widget.locator('[data-testid="op-error"]')).toContainText('שירות ה-AI לא זמין כרגע — בדקו את חשבון ה-AI')
  const size = await widget.boundingBox()
  expect(size!.x).toBe(0)
  expect(size!.width).toBe(360)
  await page.screenshot({ path: 'screens/1009-4.png' })
})
