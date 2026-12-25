import { test, expect, type Page } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1009: on a phone the widget spans the screen and says honestly that the AI account is out of credit.
test.use({ viewport: { width: 360, height: 740 } })

async function openWidget(page: Page): Promise<void> {
  await page.locator('[data-testid="fab-main"]').click()
  await page.locator('[data-testid="fab-assistant"]').click()
}

async function ask(page: Page, text: string): Promise<void> {
  const box = page.locator('[data-testid="op-input"]')
  await box.fill(text)
  await box.press('Enter')
}

test('1009-4: the depleted account line on a phone', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    route.fulfill({ status: 502, json: { error: 'Gemini API error: 402', code: 'ai_error', geminiStatus: 402 } })
  )
  await page.goto('/dashboard')
  await openWidget(page)
  await ask(page, 'יש לי עגבניות?')
  await expect(page.locator('[data-testid="op-error"]')).toContainText('שירות ה-AI לא זמין כרגע — בדקו את חשבון ה-AI')
  const box = await page.locator('[data-testid="op-widget"]').boundingBox()
  expect(Math.round(box!.width)).toBe(360)
  await page.screenshot({ path: 'screens/1009-4.png' })
})
