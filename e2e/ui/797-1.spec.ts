import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test('797-1: the owner sees this month\'s AI calls and invoice scans in Settings', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/settings')
  await page.getByRole('tab', { name: 'הגדרות עסק' }).click()
  await expect(page.getByText('שימוש ב-AI החודש')).toBeVisible()
  await expect(page.getByText(/קריאות AI/).first()).toBeVisible()
  await expect(page.getByText(/סריקות חשבוניות/).first()).toBeVisible()
  await page.screenshot({ path: 'screens/797-1.png' })
})
