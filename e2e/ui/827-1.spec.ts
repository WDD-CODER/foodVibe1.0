import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test('827-1: the data-quality screen shows its heading and summary', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/inventory/quality')
  await expect(page.getByRole('heading', { name: 'בדיקת נתונים' })).toBeVisible()
  await expect(page.locator('[data-testid="dq-summary"]')).toBeVisible()
  await page.screenshot({ path: 'screens/827-1.png' })
})
