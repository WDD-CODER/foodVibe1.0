import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1052: the first click into a number field selects the number, so typing 1 over a 0 gives 1, not 10. Fields that
// never had the directive. Every write is refused, so nothing can be saved.
const FIELDS = [
  ['/inventory/par', 'input[inputmode="decimal"]:visible:enabled'],
  ['/monthly-plan', 'input[type="number"]:visible:enabled'],
  ['/frontdesk/settings', 'input[type="number"]:visible:enabled']
]

for (const [path, selector] of FIELDS) {
  test(`${path}: the first click selects the number`, async ({ page, context }) => {
    await signInQa(context)
    await page.route('**/api/v1/data/**', (route) =>
      route.request().method() === 'GET' ? route.continue() : route.abort()
    )
    await page.goto(path)
    const box = page.locator(selector).first()
    await expect(box).toBeVisible({ timeout: 20_000 })
    // Without events: the page does not see a change, the click does see a 0.
    await box.evaluate((el: HTMLInputElement) => (el.value = '0'))
    await box.click()
    await page.keyboard.press('1')
    await expect(box).toHaveValue('1')
  })
}
