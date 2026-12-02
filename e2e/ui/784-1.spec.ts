import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test('784-1: a reload while the server is unreachable keeps the user signed in and shows the load error', async ({
  page,
  context
}) => {
  await signInQa(context)
  const refreshRoute = '**/api/v1/auth/refresh**'
  const suppliersRoute = '**/api/v1/data/suppliers**'
  await page.route(refreshRoute, (route) => route.abort('connectionrefused'))
  await page.route(suppliersRoute, (route) => route.fulfill({ status: 503 }))
  await page.goto('/suppliers/list')

  await expect(page.getByText('לא הצלחנו לטעון את הנתונים. בדקו את החיבור ונסו שוב.')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.screenshot({ path: 'screens/784-1.png' })

  await page.unroute(refreshRoute)
  await page.unroute(suppliersRoute)
  await page.getByRole('button', { name: 'נסה שוב' }).click()
  await expect(page.locator('.supplier-grid-row').first()).toBeVisible()
})
