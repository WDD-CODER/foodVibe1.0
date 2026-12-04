import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 840: "report a problem" from the top bar sends the report and thanks the person.
test.use({ viewport: { width: 1280, height: 800 } })

test('840-1: sending "הכפתור לא עובד" from the top bar shows the thanks text', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/')
  await page.locator('[data-testid="support-open"]').click()
  await expect(page.locator('[data-testid="support-modal"]')).toBeVisible()
  await page.locator('[data-testid="support-message"]').fill('הכפתור לא עובד')
  await page.locator('[data-testid="support-send"]').click()
  await expect(page.locator('[data-testid="support-thanks"]')).toContainText('תודה, קיבלנו את הדיווח')
  await page.screenshot({ path: 'screens/840-1.png' })
})
