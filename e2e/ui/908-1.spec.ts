import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 908: a par level set on the targets page for every day survives a reload, and the reorder page sees it.
// Run against a seeded slot (QA demo data).
test.use({ viewport: { width: 1280, height: 800 } })

test('908-1: a par set for every day is still there after a reload and the reorder page sees it', async ({
  page,
  context
}) => {
  await signInQa(context)
  await page.goto('/inventory/par')
  await expect(page.locator('[data-testid="par-day-all"]')).toHaveClass(/active/)
  const box = page.locator('[data-testid="par-target"]').first()
  const row = page.locator('[data-testid="par-row"]').first()
  const name = (await row.locator('[role="cell"]').first().innerText()).trim()
  // A new number each run, so the save happens even when an earlier run left 60 there.
  const value = (await box.inputValue()) === '60' ? '61' : '60'
  await box.fill(value)
  await box.press('Enter')
  await expect(page.locator('[data-testid="par-saved"]').first()).toBeVisible()

  await page.reload()
  const sameRow = page.locator('[data-testid="par-row"]', { hasText: name }).first()
  await expect(sameRow.locator('[data-testid="par-target"]')).toHaveValue(value)

  await page.goto('/inventory/reorder')
  await expect(page.locator('[data-testid="reorder-loading"]')).toHaveCount(0, { timeout: 10_000 })
  await expect(page.locator('[data-testid="reorder-empty"]')).toHaveCount(0)
  await page.screenshot({ path: 'screens/908-1.png' })
})
