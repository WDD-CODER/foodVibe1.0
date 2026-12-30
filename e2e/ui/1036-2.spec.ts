import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1036: the first visit to the business lists opens its tour.
test.use({ viewport: { width: 1280, height: 800 } })

test('1036-2: the tour of the business lists opens', async ({ page, context }) => {
  await signInQa(context)
  await context.addInitScript(() => localStorage.setItem('fv_tour_force', '1'))
  await page.goto('/dashboard?tab=metadata')
  await expect(page.locator('.driver-popover-title')).toHaveText('הרשימות של העסק', { timeout: 15000 })
  await page.screenshot({ path: 'screens/1036-2.png' })
})
