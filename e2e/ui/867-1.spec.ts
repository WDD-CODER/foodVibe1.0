import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test('867-1: with fewer than two finished counts the variance page says so', async ({ page, context }) => {
  await signInQa(context)
  await page.route(
    (url) => url.pathname === '/api/v1/stock/counts',
    (route) => route.fulfill({ json: [] })
  )
  await page.goto('/inventory/variance')
  await expect(page.getByText('צריך לפחות שתי ספירות מלאי סגורות')).toBeVisible()
  await page.screenshot({ path: 'screens/867-1.png' })
})
