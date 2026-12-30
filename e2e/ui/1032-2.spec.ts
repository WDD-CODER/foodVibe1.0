import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1032: the recipe builder's first-time guide opens.
test.use({ viewport: { width: 1280, height: 800 } })

test('1032-2: the recipe builder guide starts', async ({ page, context }) => {
  await signInQa(context)
  await context.addInitScript(() => localStorage.setItem('fv_tour_force', '1'))
  await page.goto('/recipe-builder')
  await expect(page.getByText('כך בונים מתכון')).toBeVisible({ timeout: 15000 })
  await page.screenshot({ path: 'screens/1032-2.png' })
})

test('1032-2: on a phone the guide starts and has its preparation-or-dish step', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signInQa(context)
  await context.addInitScript(() => localStorage.setItem('fv_tour_force', '1'))
  await page.goto('/recipe-builder')
  await expect(page.getByText('כך בונים מתכון')).toBeVisible({ timeout: 15000 })
  await page.locator('.driver-popover-next-btn').click()
  await expect(page.locator('.driver-popover-title')).toHaveText('הכנה או מנה')
})
