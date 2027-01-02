import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test.use({ viewport: { width: 1366, height: 768 } })

test('602-4: /settings?tab=team', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/settings?tab=team')
  // Plan 1053: the title is inset in the white header bar, so the bar's edge is the one that lines up with the tabs.
  const bar = page.locator('app-page-header .ph').first()
  const tab = page.locator('.team-tab').first()
  await expect(bar).toBeVisible()
  await expect(tab).toBeVisible()
  const b = (await bar.boundingBox())!
  const m = (await tab.boundingBox())!
  expect(Math.abs(b.x + b.width - (m.x + m.width))).toBeLessThanOrEqual(2)
  await page.screenshot({ path: 'screens/602-4.png' })
})
