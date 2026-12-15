import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 843: a supplier row on the product form opens the supplier's pack fields.
test('843-1: a supplier row shows "אריזה אצל הספק" and opens "מחיר אריזה"', async ({ page, context }) => {
  await signInQa(context)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/inventory/add')
  // Open the supplier section and pick the first supplier offered.
  await page.getByText('ספק', { exact: true }).first().click()
  await page.getByPlaceholder('בחר ספק').click()
  await page.locator('[role="option"]').first().click()
  const toggle = page.getByRole('button', { name: 'אריזה אצל הספק' }).first()
  await expect(toggle).toBeVisible()
  await toggle.click()
  await expect(page.getByText('מחיר אריזה').first()).toBeVisible()
  await page.screenshot({ path: 'screens/843-1.png' })
})
