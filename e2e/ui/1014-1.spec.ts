import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1014: a plan of three steps shows in words on one card. The model's answer is stubbed.
test.use({ viewport: { width: 1280, height: 800 } })

const supplier = { action: 'C1', kind: 'create', type: 'suppliers', label: 'ירקות הגליל' }
const plan = {
  planId: 'plan-1014',
  steps: [
    {
      ...supplier,
      id: 'proposal-1',
      fields: { nameHebrew: 'ירקות הגליל', deliveryDays: [0, 3], leadTimeDays: 2 }
    },
    {
      id: 'proposal-2',
      action: 'F2',
      kind: 'update',
      type: 'clients',
      targetId: 'c1',
      label: 'דנה כהן',
      fields: { phone: '0520000000' },
      before: { phone: '0500000000' },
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

test('1014-1: the card shows three steps in words', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    route.fulfill({ json: { reply: 'הכנתי שלושה שלבים', steps: [], model: 'm', plan } })
  )
  await page.goto('/dashboard')
  await page.locator('[data-testid="fab-main"]').click()
  await page.locator('[data-testid="fab-assistant"]').click()
  const widget = page.locator('[data-testid="op-widget"]')
  const box = widget.locator('[data-testid="op-input"]')
  await box.fill('תעדכן שלושה דברים')
  await box.press('Enter')

  const card = widget.locator('[data-testid="op-card"]')
  await expect(card.locator('[data-testid="op-step"]')).toHaveCount(3)
  await expect(card.locator('[data-testid="op-chip"]')).toHaveText(['ראשון', 'רביעי'])
  await expect(card).toContainText('2 ימים')
  await expect(card).toContainText('אפשר לשחזר מהאשפה במשך 30 יום.')
  await expect(card.locator('[data-testid="op-confirm"]')).toHaveCount(1)
  await page.screenshot({ path: 'screens/1014-1.png' })
})
