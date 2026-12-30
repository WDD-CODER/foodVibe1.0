import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1032: the products list's first-time guide opens.
test.use({ viewport: { width: 1280, height: 800 } })

test('1032-1: the products list guide starts', async ({ page, context }) => {
  await signInQa(context)
  await context.addInitScript(() => localStorage.setItem('fv_tour_force', '1'))
  await page.goto('/inventory/list')
  await expect(page.locator('.driver-popover-title')).toHaveText('המוצרים שלכם', { timeout: 15000 })
  await page.screenshot({ path: 'screens/1032-1.png' })
})
