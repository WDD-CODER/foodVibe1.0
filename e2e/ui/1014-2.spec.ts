import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1014: a line per step after the confirm, and undo on the last done one. The server's answers are stubbed.
test.use({ viewport: { width: 1280, height: 800 } })

const create = (id: string, label: string) => ({
  id,
  action: 'C1',
  kind: 'create',
  type: 'suppliers',
  label,
  fields: { nameHebrew: label }
})
const done = (id: string, label: string, targetId: string) => ({
  id,
  action: 'C1',
  kind: 'create',
  type: 'suppliers',
  targetId,
  label
})
const plan = {
  planId: 'plan-1014',
  steps: [create('proposal-1', 'ירקות הגליל'), create('proposal-2', 'דגי הצפון'), create('proposal-3', 'מאפיית השדה')]
}
const stopped = {
  error: 'already_exists',
  failedStep: 2,
  done: [done('proposal-1', 'ירקות הגליל', 's1'), done('proposal-2', 'דגי הצפון', 's2')],
  undo: {
    id: 'undo-card-1',
    action: 'L1',
    kind: 'special',
    type: 'suppliers',
    targetId: 's2',
    label: 'דגי הצפון',
    fields: {}
  }
}

test('1014-2: each step reports and the last done one can be undone', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    route.fulfill({ json: { reply: 'הכנתי שלושה שלבים', steps: [], model: 'm', plan } })
  )
  await page.route('**/api/v1/ai/operator/confirm', (route) => route.fulfill({ status: 409, json: stopped }))
  await page.route('**/api/v1/ai/operator/undo', (route) => route.fulfill({ json: { ok: true } }))
  await page.goto('/dashboard')
  await page.locator('[data-testid="fab-main"]').click()
  await page.locator('[data-testid="fab-assistant"]').click()
  const widget = page.locator('[data-testid="op-widget"]')
  const box = widget.locator('[data-testid="op-input"]')
  await box.fill('תוסיף שלושה ספקים')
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
