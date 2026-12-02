import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test('779-2: a failed products load shows the error, not the empty inventory', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/data/products**', (route) => route.fulfill({ status: 500 }))
  await page.goto('/inventory/list')

  await expect(page.getByText('לא הצלחנו לטעון את הנתונים. בדקו את החיבור ונסו שוב.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'נסה שוב' })).toBeVisible()
  await expect(page.getByText('המלאי ריק')).toHaveCount(0)
  await page.screenshot({ path: 'screens/779-2.png' })
})
