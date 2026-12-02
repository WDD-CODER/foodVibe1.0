import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const WAKING = 'השרת מתעורר, זה לוקח בערך דקה. אפשר להמתין, והמסך ייטען מעצמו.'

test('795-1: the waking banner shows while the server is held and goes away after', async ({ page, context }) => {
  await signInQa(context)
  let release!: () => void
  const released = new Promise<void>(resolve => (release = resolve))
  const hold = async (route: import('@playwright/test').Route) => {
    await new Promise(r => setTimeout(r, 14_000))
    await released
    await route.continue()
  }
  await page.route('**/api/v1/health', hold)
  await page.route('**/api/v1/data/supplier*', hold)
  await page.goto('/suppliers/list')
  await expect(page.getByText(WAKING)).toBeVisible({ timeout: 13_000 })
  await page.screenshot({ path: 'screens/795-1.png' })
  release()
  await expect(page.getByText(WAKING)).toBeHidden({ timeout: 30_000 })
})
