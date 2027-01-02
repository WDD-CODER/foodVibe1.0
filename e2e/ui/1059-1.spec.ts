import { test, expect, type Locator } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1059: a card with an amount, a unit and a reason has no cut text and its two lists open inside the panel, at
// five widths. The answer is stubbed.
const PLAN = {
  planId: 'plan-1059',
  steps: [
    {
      id: 'proposal-1059',
      action: 'D1',
      kind: 'special',
      type: 'wasteEntries',
      targetId: 'p1',
      label: 'חזה עוף טרי',
      actionLabel: 'רישום פחת',
      fields: { kind: 'product', quantity: 12, unit: 'kg', reason: 'overproduction' },
      editable: {
        quantity: { kind: 'number', min: 0 },
        unit: { kind: 'choice', options: ['kg', 'gram', 'unit'] },
        reason: {
          kind: 'choice',
          options: ['expired', 'spoiled', 'overproduction', 'prep_trim', 'dropped', 'returned', 'staff_meal', 'other']
        }
      }
    }
  ]
}

/** True when the element lies inside the panel sideways and none of its text is wider than it. */
const fits = (element: Locator) =>
  element.evaluate((node) => {
    const panel = node.closest('[data-testid="op-widget"]')!.getBoundingClientRect()
    const box = node.getBoundingClientRect()
    return box.left >= panel.left - 1 && box.right <= panel.right + 1 && node.scrollWidth <= node.clientWidth + 1
  })

test('1059-1: the fields of a card fit the panel and their lists open inside it', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    route.fulfill({ json: { reply: 'לרשום?', steps: [], model: 'm', plan: PLAN } })
  )
  for (const width of [360, 390, 600, 1024, 1440]) {
    await page.setViewportSize({ width, height: width < 600 ? 640 : 800 })
    await page.goto('/inventory/waste')
    // A phone opens the assistant from the flame button's first line.
    if (width < 600) {
      await page.locator('[data-testid="fab-main"]').click()
      await page.locator('[data-testid="fab-assistant"]').click()
    } else await page.locator('[data-testid="header-assistant"]').click()
    const widget = page.locator('[data-testid="op-widget"]')
    await widget.locator('[data-testid="op-input"]').fill('זרקנו עוף')
    await widget.locator('[data-testid="op-input"]').press('Enter')
    const card = widget.locator('[data-testid="op-card"]')
    await expect(card.locator('[data-testid="op-field-quantity"]')).toHaveValue('12')
    for (const row of await card.locator('[data-testid="op-card-row"]').all()) expect(await fits(row)).toBe(true)

    for (const field of ['op-field-unit', 'op-field-reason']) {
      await card.locator(`[data-testid="${field}"] button`).first().click()
      const list = card.locator(`[data-testid="${field}"] .c-dropdown__list`)
      await expect(list).toBeVisible()
      await list.scrollIntoViewIfNeeded()
      expect(await fits(list)).toBe(true)
      await page.keyboard.press('Escape')
      await expect(list).toBeHidden()
    }
    await page.screenshot({ path: width === 360 ? 'screens/1059-1.png' : `screens/1059-1-${width}.png` })
  }
})
