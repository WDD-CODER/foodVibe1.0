import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test('900-2: the date field has no focusable control under 24px and the row actions are 24x24 or more', async ({
  page,
  context
}) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await signInQa(context)

  await page.goto('/inventory/count')
  const controls = page.locator('app-date-field input:visible')
  await expect(controls.first()).toBeVisible()
  for (const control of await controls.all()) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(24)
  }

  await page.goto('/menu-library')
  const buttons = page.locator('app-row-actions-menu button:visible')
  await expect(buttons.first()).toBeVisible()
  for (const button of (await buttons.all()).slice(0, 8)) {
    const box = (await button.boundingBox())!
    expect(box.width).toBeGreaterThanOrEqual(24)
    expect(box.height).toBeGreaterThanOrEqual(24)
  }
  await page.screenshot({ path: 'screens/900-2.png' })
})
