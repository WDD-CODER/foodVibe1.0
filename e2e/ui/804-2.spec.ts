import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Nothing is saved: the product form is only opened, and its base-unit list is opened and closed.
test('804-2: the product form base-unit list closes on a click outside it', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/inventory/add')

  const unit = page.locator('app-custom-select').filter({ has: page.locator('[formcontrolname="baseUnit"], button, input') }).first()
  const trigger = page.locator('app-form-field', { hasText: 'יחידת בסיס' }).locator('app-custom-select').first()
  const field = (await trigger.count()) ? trigger : unit
  await field.click()
  // The list host has no box of its own; its options are what the user sees.
  const option = field.getByRole('option').first()
  await expect(option).toBeVisible()

  await page.locator('h1, h2').first().click()
  await expect(option).toBeHidden()
  await page.screenshot({ path: 'screens/804-2.png' })
})
