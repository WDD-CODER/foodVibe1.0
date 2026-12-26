import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1017: a WhatsApp reply shows the guest and the exact text, and is sent only by the confirm. Both answers stubbed.
test.use({ viewport: { width: 1280, height: 800 } })

const STEP = {
  id: 'proposal-1017',
  action: 'F7',
  kind: 'special',
  type: 'conversations',
  targetId: 'c1',
  label: 'דנה כהן',
  actionLabel: 'מענה בשיחת אורחים',
  fields: { text: 'נתראה מחר בשש\nמחכים לכם' },
  preview: { channel: 'whatsapp', to: 'דנה כהן · +972501234567', text: 'נתראה מחר בשש\nמחכים לכם' }
}

test('1017-1: the card shows the message and the line says it was sent', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    route.fulfill({ json: { reply: 'לשלוח?', steps: [], model: 'm', plan: { planId: 'plan-1017', steps: [STEP] } } })
  )
  await page.route('**/api/v1/ai/operator/confirm', (route) => {
    const { id, action, kind, type, targetId, label } = STEP
    return route.fulfill({ json: { ok: true, planId: 'plan-1017', steps: [{ id, action, kind, type, targetId, label }] } })
  })
  await page.goto('/dashboard')
  await page.locator('[data-testid="fab-main"]').click()
  await page.locator('[data-testid="fab-assistant"]').click()
  const widget = page.locator('[data-testid="op-widget"]')
  const box = widget.locator('[data-testid="op-input"]')
  await box.fill('תענה לאורח')
  await box.press('Enter')
  await expect(widget.locator('[data-testid="op-step-to"]')).toHaveText('דנה כהן · +972501234567')
  const text = widget.locator('[data-testid="op-step-text"]')
  await expect(text).toContainText('נתראה מחר בשש')
  await expect(text).toContainText('מחכים לכם')
  await expect(widget.locator('[data-testid="op-step-note"]')).toHaveText('לא ניתן לבטל שליחה.')
  await page.screenshot({ path: 'screens/1017-1.png' })
  await widget.locator('[data-testid="op-confirm"]').click()
  const line = widget.locator('[data-testid="op-result-line"]')
  await expect(line).toHaveCount(1)
  await expect(line).toContainText('נשלח:')
  await expect(widget.locator('[data-testid="op-undo"]')).toHaveCount(0)
})
