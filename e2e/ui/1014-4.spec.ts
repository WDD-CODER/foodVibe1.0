import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1014: on a phone a spending cap has its own line, and the plan fits the width. Both answers are stubbed.
test.use({ viewport: { width: 360, height: 740 } })

const PLAN = {
  planId: 'plan-1014',
  steps: [
    {
      id: 'proposal-1',
      action: 'C1',
      kind: 'create',
      type: 'suppliers',
      label: 'ירקות הגליל',
      fields: { nameHebrew: 'ירקות הגליל', deliveryDays: [0, 3], leadTimeDays: 2 }
    },
    {
      id: 'proposal-2',
      action: 'F2',
      kind: 'update',
      type: 'clients',
      targetId: 'c1',
      label: 'דנה כהן',
      fields: { phone: '0521234567' },
      before: { phone: '0501234567' },
      baseUpdatedAt: 1
    },
    {
      id: 'proposal-3',
      action: 'C3.trash',
      kind: 'trash',
      type: 'suppliers',
      targetId: 's1',
      label: 'הספק הישן',
      fields: {},
      baseUpdatedAt: 1
    }
  ]
}

test('1014-4: the spending cap and the plan on a phone', async ({ page, context }) => {
  await signInQa(context)
  let isCapped = true
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    isCapped
      ? route.fulfill({
          status: 502,
          json: { error: 'Gemini API error: 429', code: 'ai_error', geminiStatus: 429, spendCap: true }
        })
      : route.fulfill({ json: { reply: 'לאשר את שלושת השלבים?', steps: [], model: 'm', plan: PLAN } })
  )
  await page.goto('/dashboard')
  await page.locator('[data-testid="fab-main"]').click()
  await page.locator('[data-testid="fab-assistant"]').click()
  const widget = page.locator('[data-testid="op-widget"]')
  const box = widget.locator('[data-testid="op-input"]')
  await box.fill('יש לי עגבניות?')
  await box.press('Enter')
  await expect(widget.locator('[data-testid="op-error"]')).toContainText('שירות ה-AI לא זמין כרגע — בדקו את חשבון ה-AI')
  isCapped = false
  await box.fill('תעשה שלושה דברים')
  await box.press('Enter')
  const card = widget.locator('[data-testid="op-card"]')
  await expect(card.locator('[data-testid="op-step"]')).toHaveCount(3)
  const [outer, inner] = [await widget.boundingBox(), await card.boundingBox()]
  expect(inner!.x).toBeGreaterThanOrEqual(outer!.x)
  expect(inner!.x + inner!.width).toBeLessThanOrEqual(outer!.x + outer!.width)
  expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: 'screens/1014-4.png' })
})
