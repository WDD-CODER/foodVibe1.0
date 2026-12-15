import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 858: the targets page opens from the inventory chips and shows its title.
test.use({ viewport: { width: 1280, height: 800 } })

test('858-1: /inventory/par shows «כמויות יעד ליום»', async ({ page }) => {
  await signInQa(page)
  await page.goto('/inventory/par')
  await expect(page.locator('[data-testid="par-title"]')).toContainText('כמויות יעד ליום')
  await page.screenshot({ path: 'screens/858-1.png' })
})
