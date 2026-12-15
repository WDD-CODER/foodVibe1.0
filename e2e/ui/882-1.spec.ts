import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test('882-1: the saved menu import opens with its rows, and leaving never asks', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/recipe-book/import')

  const rows = page.locator('[data-testid="menu-import-row"]')
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(0).locator('[data-testid="menu-import-exists"]')).toContainText('כבר בספר המתכונים')
  const matches = rows.nth(1).locator('[data-testid="menu-import-match"]')
  await expect(matches).toHaveCount(3)
  await expect(matches.first()).toContainText('%')
  await expect(rows.nth(2).locator('[data-testid="menu-import-matches"]')).toHaveCount(0)
  const names = page.locator('[data-testid="menu-import-name"]')
  const before = await names.evaluateAll((inputs) => inputs.map((i) => (i as HTMLInputElement).value))

  await page.locator('app-page-header a[href="/recipe-book"]').first().click()
  await expect(page).toHaveURL(/\/recipe-book$/)
  await page.goto('/recipe-book/import')
  await expect(rows).toHaveCount(3)
  expect(await names.evaluateAll((inputs) => inputs.map((i) => (i as HTMLInputElement).value))).toEqual(before)
  await page.screenshot({ path: 'screens/882-1.png', fullPage: true })
})
