import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1034: the first visit to the event menus opens their tour.
test.use({ viewport: { width: 1280, height: 800 } })

test('1034-2: the event menus tour opens', async ({ page, context }) => {
  await signInQa(context)
  await context.addInitScript(() => localStorage.setItem('fv_tour_force', '1'))
  await page.goto('/menu-library')
  await expect(page.locator('.driver-popover-title')).toHaveText('תפריטי אירוע', { timeout: 15000 })
  await page.screenshot({ path: 'screens/1034-2.png' })
})
