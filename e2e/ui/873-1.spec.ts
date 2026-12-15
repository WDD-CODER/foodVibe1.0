import { test, expect } from '@playwright/test'

// Plan 873: an unknown name at sign-in gets the one wrong-name-or-password message
// (never types a wrong password for a real user, so nothing real can lock).
test.use({ viewport: { width: 1280, height: 800 } })

test('873-1: signing in with an unknown name shows "שם המשתמש או הסיסמה שגויים"', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill('no-such-user-873')
  await page.locator('#auth-password').fill('Password1')
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-testid="auth-message"]')).toContainText('שם המשתמש או הסיסמה שגויים')
  await page.screenshot({ path: 'screens/873-1.png' })
})
