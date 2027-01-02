import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1058: at 1440px the open panel covers no part of the page or of a bar fixed to its bottom. The page is
// right-to-left, so the panel stands at the left side.
test.use({ viewport: { width: 1440, height: 900 } })

test('1058-2: the page and its bottom bar move aside for the panel', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/menu-intelligence')
  const bar = page.locator('.pricing-meter')
  await expect(bar).toBeVisible()
  await page.locator('[data-testid="header-assistant"]').click()
  const widget = page.locator('[data-testid="op-widget"]')
  await expect(widget).toBeVisible()
  await expect(widget).toHaveCSS('opacity', '1')
  const panel = (await widget.boundingBox())!
  for (const part of [page.locator('.app-content'), bar]) {
    const box = (await part.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(panel.x + panel.width - 1)
  }
  await page.screenshot({ path: 'screens/1058-2.png' })
})
