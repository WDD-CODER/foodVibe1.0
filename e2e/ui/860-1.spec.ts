import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 860: the reorder screen opens with the stock read answered empty and shows its title.
test.use({ viewport: { width: 1280, height: 800 } })

test('860-1: /inventory/reorder shows «הזמנה לפי המלאי»', async ({ page }) => {
  await signInQa(page)
  await page.route(/\/api\/v1\/stock\/on-hand$/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  )
  await page.goto('/inventory/reorder')
  await expect(page.getByText('הזמנה לפי המלאי').first()).toBeVisible()
  await page.screenshot({ path: 'screens/860-1.png' })
})
