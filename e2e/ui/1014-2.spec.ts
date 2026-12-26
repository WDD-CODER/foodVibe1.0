import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1014: after the confirm every step has a line, and the last done one is taken back. All answers are stubbed.
test.use({ viewport: { width: 1280, height: 800 } })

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

test('1014-2: a line per step and the undo', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    route.fulfill({ json: { reply: 'לאשר את שלושת השלבים?', steps: [], model: 'm', plan: PLAN } })
  )
  await page.route('**/api/v1/ai/operator/confirm', (route) =>
    route.fulfill({
      status: 409,
      json: {
        error: 'already_exists',
        failedStep: 2,
        done: PLAN.steps.slice(0, 2).map(({ id, action, kind, type, label }) => ({ id, action, kind, type, label }))
      }
    })
  )
  await page.route('**/api/v1/ai/operator/undo', (route) =>
    route.fulfill({
      json: { ok: true, undone: { kind: 'update', type: 'clients', targetId: 'c1', label: 'דנה כהן' } }
    })
  )
  await page.goto('/dashboard')
  await page.locator('[data-testid="fab-main"]').click()
  await page.locator('[data-testid="fab-assistant"]').click()
  const widget = page.locator('[data-testid="op-widget"]')
  const box = widget.locator('[data-testid="op-input"]')
  await box.fill('תעשה שלושה דברים')
  await box.press('Enter')
  await widget.locator('[data-testid="op-confirm"]').click()
  const lines = widget.locator('[data-testid="op-result-line"]')
  await expect(lines).toHaveCount(3)
  await expect(lines.nth(2)).toHaveAttribute('data-state', 'failed')
  await expect(widget.locator('[data-testid="op-undo"]')).toHaveCount(1)
  await lines.nth(1).locator('[data-testid="op-undo"]').click()
  await expect(lines.nth(1)).toHaveAttribute('data-undone', 'true')
  await expect(widget.locator('[data-testid="chat-bubble"]', { hasText: 'בוטל:' })).toBeVisible()
  await page.screenshot({ path: 'screens/1014-2.png' })
})
