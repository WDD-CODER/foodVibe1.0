import { test, expect } from '@playwright/test'

// Plan 870: an unknown name at sign-in says so (never types a password for a real user, so nothing can lock).
test.use({ viewport: { width: 1280, height: 800 } })

test('870-1: signing in with an unknown name shows "לא מצאנו משתמש בשם הזה"', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill('no-such-user-870')
  await page.locator('#auth-password').fill('Password1')
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-testid="auth-message"]')).toContainText('לא מצאנו משתמש בשם הזה')
  await page.screenshot({ path: 'screens/870-1.png' })
})
