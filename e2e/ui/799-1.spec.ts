import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test('799-1: the owner picks the business type in Settings and sees it saved', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/settings')
  await page.getByRole('tab', { name: 'הגדרות עסק' }).click()
  const row = page.locator('[data-testid="business-kind-row"]')
  await expect(row).toBeVisible()
  await row.locator('app-custom-select button').first().click()
  await page.getByRole('option', { name: 'מסעדה', exact: true }).click()
  await expect(page.getByText('סוג העסק נשמר')).toBeVisible()
  await page.screenshot({ path: 'screens/799-1.png' })
})
