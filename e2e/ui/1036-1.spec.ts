import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1036: the first visit to the settings opens its tour.
test.use({ viewport: { width: 1280, height: 800 } })

test('1036-1: the tour of the settings opens', async ({ page, context }) => {
  await signInQa(context)
  await context.addInitScript(() => localStorage.setItem('fv_tour_force', '1'))
  await page.goto('/settings')
  await expect(page.locator('.driver-popover-title')).toHaveText('הגדרות העסק', { timeout: 15000 })
  await page.screenshot({ path: 'screens/1036-1.png' })
})
