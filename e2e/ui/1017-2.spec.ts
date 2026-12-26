import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1017: a long e-mail on a phone wraps inside the card, and the confirm button stays reachable. Turn stubbed.
test.use({ viewport: { width: 360, height: 640 } })

const TEXT = Array.from({ length: 30 }, (_, i) => `• שורה ${i + 1} – עגבניה שרי אדומה מתוקה במיוחד, 4 ק"ג`).join('\n')

const STEP = {
  id: 'proposal-1017',
  action: 'C5',
  kind: 'special',
  type: 'purchaseOrders',
  targetId: 'po1',
  label: 'ירקות הגליל',
  actionLabel: 'שליחת הזמנה לספק',
  fields: {},
  baseUpdatedAt: 1,
  preview: {
    channel: 'email',
    to: 'orders.of.the.galilee.vegetables@example.com',
    subject: 'הזמנה מ-מסעדת הגליל העליון והכרמל — אירוע החתונה של משפחת מזרחי 12.03.2027',
    text: TEXT
  }
}

test('1017-2: a long send card fits the phone', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    route.fulfill({ json: { reply: 'לשלוח?', steps: [], model: 'm', plan: { planId: 'plan-1017', steps: [STEP] } } })
  )
  await page.goto('/dashboard')
  await page.locator('[data-testid="fab-main"]').click()
  await page.locator('[data-testid="fab-assistant"]').click()
  const widget = page.locator('[data-testid="op-widget"]')
  const box = widget.locator('[data-testid="op-input"]')
  await box.fill('תשלח את ההזמנה')
  await box.press('Enter')
  const card = widget.locator('[data-testid="op-card"]')
  await expect(card.locator('[data-testid="op-step-subject"]')).toBeVisible()
  const text = card.locator('[data-testid="op-step-text"]')
  await expect(text).toContainText('שורה 30')
  const overflow = (el: Element): number => el.scrollWidth - el.clientWidth
  expect(await widget.evaluate(overflow)).toBeLessThanOrEqual(0)
  expect(await card.evaluate(overflow)).toBeLessThanOrEqual(0)
  expect(await text.evaluate(overflow)).toBeLessThanOrEqual(0)
  const confirm = card.locator('[data-testid="op-confirm"]')
  await confirm.scrollIntoViewIfNeeded()
  await expect(confirm).toBeInViewport()
  await page.screenshot({ path: 'screens/1017-2.png' })
})
