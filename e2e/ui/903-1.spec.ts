import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 903: every products-list row has its pencil and trash from the first paint; on a computer the pencil opens the
// quick edit in place and a row click opens the product form; on a phone the ⋮ opens a menu with its buttons.
test('903-1: row actions, the quick edit in place, and the phone menu', async ({ page, context }) => {
  await signInQa(context)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/inventory/list')
  await page.reload()
  const row = page.locator('.product-grid-row').first()
  const actions = row.locator('.c-col-actions')
  await expect(actions.getByTestId('product-row-edit')).toBeVisible({ timeout: 30_000 })
  await expect(actions.getByTestId('product-row-delete')).toBeVisible()

  // The pencil opens the quick edit in place; the address stays the list.
  await actions.getByTestId('product-row-edit').click()
  await expect(page.getByTestId('product-quick-edit')).toBeVisible()
  await expect(page).toHaveURL(/\/inventory\/list/)
  await page.screenshot({ path: 'screens/903-1-open.png', fullPage: false })
  // Escape closes it and the focus is back on the pencil.
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('product-quick-edit')).toHaveCount(0)
  await expect(actions.getByTestId('product-row-edit')).toBeFocused()
  await page.screenshot({ path: 'screens/903-1.png', fullPage: false })

  // A click on the row's name opens the full product form.
  await row.locator('.name-text').click()
  await expect(page).toHaveURL(/\/inventory\/edit\//)

  // Phone: the ⋮ opens a menu with at least one button.
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/inventory/list')
  const phoneRow = page.locator('.product-grid-row').first()
  await phoneRow.locator('.ram-trigger').click({ timeout: 30_000 })
  const menu = phoneRow.locator('.ram-popover.is-open')
  await expect(menu).toBeVisible()
  expect(await menu.locator('button').count()).toBeGreaterThan(0)
})
