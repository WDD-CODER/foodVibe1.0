import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1031: the dashboard's first-time guide opens, and skipping it closes it.
test.use({ viewport: { width: 1280, height: 800 } })

test('1031-1: the dashboard guide starts and can be skipped', async ({ page, context }) => {
  await signInQa(context)
  await context.addInitScript(() => localStorage.setItem('fv_tour_force', '1'))
  await page.goto('/dashboard')
  const welcome = page.getByText('ברוכים הבאים ל-foodCo')
  await expect(welcome).toBeVisible({ timeout: 15000 })
  await page.screenshot({ path: 'screens/1031-1.png' })
  await page.getByRole('button', { name: 'דלג על הסיור' }).click()
  await expect(welcome).toHaveCount(0)
})
