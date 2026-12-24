import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1007: confirming a proposed change closes the card and says what was added. Both answers are stubbed.
test.use({ viewport: { width: 1280, height: 800 } })

test('1007-2: confirm closes the card and adds the line', async ({ page, context }) => {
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
  await page.goto('/assistant')
  const box = page.locator('[data-testid="op-input"]')
  await box.fill('תוסיף ספק ירקות הגליל')
  await box.press('Enter')
  await page.locator('[data-testid="op-confirm"]').click()
  await expect(page.locator('[data-testid="op-card"]')).toHaveCount(0)
  await expect(page.locator('[data-testid="chat-bubble"]', { hasText: 'נוסף: ירקות הגליל' })).toBeVisible()
  await page.screenshot({ path: 'screens/1007-2.png' })
})
