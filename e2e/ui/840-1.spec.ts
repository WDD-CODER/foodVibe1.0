import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test('840-1: a signed-in user sends a problem report and sees the thanks', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/')
  await page.locator('[data-testid="support-open"]').first().click()
  await expect(page.locator('[data-testid="support-modal"]')).toBeVisible()
  await page.locator('[data-testid="support-message"]').fill('הכפתור לא עובד')
  await page.locator('[data-testid="support-send"]').click()
  await expect(page.locator('[data-testid="support-thanks"]')).toContainText('תודה, קיבלנו את הדיווח')
  await page.screenshot({ path: 'screens/840-1.png' })
})
