import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1035: the first visit to the business info opens its tour.
test.use({ viewport: { width: 1280, height: 800 } })

test('1035-2: the tour of the business info opens', async ({ page, context }) => {
  await signInQa(context)
  await context.addInitScript(() => localStorage.setItem('fv_tour_force', '1'))
  await page.goto('/frontdesk/knowledge')
  await expect(page.locator('.driver-popover-title')).toHaveText('מה העוזר יודע', { timeout: 15000 })
  await page.screenshot({ path: 'screens/1035-2.png' })
})
