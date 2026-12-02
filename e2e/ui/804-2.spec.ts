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
  const list = field.locator('app-scrollable-dropdown')
  await expect(list).toBeVisible()

  await page.locator('app-header').first().click({ position: { x: 5, y: 5 } })
  await expect(list).toHaveCount(0)
  await page.screenshot({ path: 'screens/804-2.png' })
})
