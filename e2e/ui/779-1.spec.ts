import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test('779-1: a failed suppliers load shows the error, and retry shows the rows', async ({ page, context }) => {
  await signInQa(context)
  const suppliersRoute = '**/api/v1/data/suppliers**'
  await page.route(suppliersRoute, (route) => route.fulfill({ status: 500 }))
  await page.goto('/suppliers/list')

  await expect(page.getByText('לא הצלחנו לטעון את הנתונים. בדקו את החיבור ונסו שוב.')).toBeVisible()
  const retry = page.getByRole('button', { name: 'נסה שוב' })
  await expect(retry).toBeVisible()
  await expect(page.getByText('אין ספקים עדיין')).toHaveCount(0)
  await page.screenshot({ path: 'screens/779-1.png' })

  await page.unroute(suppliersRoute)
  await retry.click()
  await expect(page.locator('.supplier-grid-row').first()).toBeVisible()
})
