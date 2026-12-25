import { test, expect, type Page } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1009: confirming a proposed change closes the card and says what was added. Both answers are stubbed.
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

test('1009-2: confirm closes the card and adds the line', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    route.fulfill({
      json: {
        reply: 'להוסיף את הספק?',
        steps: [],
        model: 'm',
        proposal: {
          action: 'create',
          type: 'suppliers',
          label: 'ירקות הגליל',
          fields: { nameHebrew: 'ירקות הגליל', phone: '0501234567' }
        }
      }
    })
  )
  await page.route('**/api/v1/ai/operator/confirm', (route) =>
    route.fulfill({ json: { ok: true, action: 'create', type: 'suppliers', id: 's1', label: 'ירקות הגליל' } })
  )
  await page.goto('/dashboard')
  await openWidget(page)
  await ask(page, 'תוסיף ספק ירקות הגליל')
  await page.locator('[data-testid="op-confirm"]').click()
  await expect(page.locator('[data-testid="op-card"]')).toHaveCount(0)
  await expect(page.locator('[data-testid="op-widget"] [data-testid="chat-bubble"]', { hasText: 'נוסף: ירקות הגליל' })).toBeVisible()
  await page.screenshot({ path: 'screens/1009-2.png' })
})
