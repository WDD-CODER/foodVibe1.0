import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 842: the owner's usage report tab shows its title and the AI calls line.
test.use({ viewport: { width: 1280, height: 800 } })

test('842-1: the usage tab shows «שימוש בתקופה» and the «קריאות AI» line', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/settings?tab=usage')
  await expect(page.locator('[data-testid="usage-title"]')).toContainText('שימוש בתקופה')
  await expect(page.locator('[data-testid="usage-ai-calls"]')).toContainText('קריאות AI')
  await page.screenshot({ path: 'screens/842-1.png' })
})
