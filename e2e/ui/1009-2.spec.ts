import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1009: confirming a proposed change closes the card and says what was added. Both answers are stubbed.
test.use({ viewport: { width: 1280, height: 800 } })

test('1009-2: confirm closes the card and adds the line', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    route.fulfill({
      json: {
        reply: 'להוסיף את הספק?',
        steps: [],
        model: 'm',
        proposal: {
          id: 'proposal-1009-2',
          action: 'C1',
          kind: 'create',
          type: 'suppliers',
          label: 'ירקות הגליל',
          fields: { nameHebrew: 'ירקות הגליל', phone: '0501234567' }
        }
      }
    })
  )
  await page.route('**/api/v1/ai/operator/confirm', (route) =>
    route.fulfill({
      json: {
        ok: true,
        planId: 'plan-1009-2',
        steps: [
          {
            id: 'proposal-1009-2',
            action: 'C1',
            kind: 'create',
            type: 'suppliers',
            targetId: 's1',
            label: 'ירקות הגליל'
          }
        ]
      }
    })
  )
  await page.goto('/dashboard')
  await page.locator('[data-testid="fab-main"]').click()
  await page.locator('[data-testid="fab-assistant"]').click()
  const widget = page.locator('[data-testid="op-widget"]')
  const box = widget.locator('[data-testid="op-input"]')
  await box.fill('תוסיף ספק ירקות הגליל')
  await box.press('Enter')
  await widget.locator('[data-testid="op-confirm"]').click()
  await expect(page.locator('[data-testid="op-card"]')).toHaveCount(0)
  await expect(widget.locator('[data-testid="chat-bubble"]', { hasText: 'נוסף: ירקות הגליל' })).toBeVisible()
  await page.screenshot({ path: 'screens/1009-2.png' })
})
