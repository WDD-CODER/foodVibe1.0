import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1014, on a phone: the spending-cap line, then a plan card that fits the width. The answers are stubbed.
test.use({ viewport: { width: 360, height: 740 } })

const step = (n: number) => ({
  id: `proposal-${n}`,
  action: 'C1',
  kind: 'create',
  type: 'suppliers',
  label: `ספק ירקות ופירות מהגליל העליון ${n}`,
  fields: { nameHebrew: 'ירקות הגליל', deliveryDays: [0, 1, 2, 3, 4, 5], minOrderMov: 300 }
})

test('1014-4: the spending cap line and a card that fits the phone', async ({ page, context }) => {
  await signInQa(context)
  let capped = true
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    capped
      ? route.fulfill({ status: 502, json: { code: 'ai_error', geminiStatus: 429, spendCap: true } })
      : route.fulfill({
          json: {
            reply: 'הכנתי שלושה שלבים',
            steps: [],
            model: 'm',
            plan: { planId: 'plan-1014', steps: [step(1), step(2), step(3)] }
          }
        })
  )
  await page.goto('/dashboard')
  await page.locator('[data-testid="fab-main"]').click()
  await page.locator('[data-testid="fab-assistant"]').click()
  const widget = page.locator('[data-testid="op-widget"]')
  const box = widget.locator('[data-testid="op-input"]')
  await box.fill('שאלה')
  await box.press('Enter')
  await expect(widget.locator('[data-testid="op-error"]')).toContainText(
    'שירות ה-AI לא זמין כרגע — בדקו את חשבון ה-AI'
  )

  capped = false
  await box.fill('תוסיף שלושה ספקים')
  await box.press('Enter')
  const card = widget.locator('[data-testid="op-card"]')
  await expect(card.locator('[data-testid="op-step"]')).toHaveCount(3)
  const overflow = await widget.locator('.c-scroll-area').evaluate((el) => el.scrollWidth - el.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  await page.screenshot({ path: 'screens/1014-4.png' })
})
