import { test, expect } from '@playwright/test'

test('790-1: an invalid reset link says so', async ({ page }) => {
  await page.goto('/reset-password#token=not-a-real-token')
  await page.locator('#reset-password').fill('Password1')
  await page.locator('#reset-confirm').fill('Password1')
  await page.getByRole('button', { name: 'שמור סיסמה' }).click()
  await expect(page.getByText('הקישור אינו תקף או שפג תוקפו')).toBeVisible()
  await page.screenshot({ path: 'screens/790-1.png' })
})
