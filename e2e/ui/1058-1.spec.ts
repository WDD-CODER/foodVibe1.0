import { test, expect, type Page } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1058: at every width, with the panel closed and open: no sideways scroll, nothing of the header is cut off or
// pushed out, and the box at the bottom of the panel is fully visible. From 600px the top bar's button opens it, on a
// phone the flame.
const WIDTHS = [360, 390, 600, 768, 1024, 1440]
const HEIGHT = 800

const noSidewaysScroll = async (page: Page): Promise<void> => {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(over).toBeLessThanOrEqual(0)
}

const headerFits = async (page: Page, width: number): Promise<void> => {
  if (width < 600) return
  const controls = page.locator('.header-nav .auth-section, .header-nav .brand-section')
  for (const control of await controls.all()) {
    const box = (await control.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1)
  }
}

for (const width of WIDTHS) {
  test(`1058-1: the panel closed and open at ${width}px`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: HEIGHT })
    await signInQa(context)
    await page.goto('/dashboard')
    const opener = page.locator(width < 600 ? '[data-testid="fab-main"]' : '[data-testid="header-assistant"]')
    await expect(opener).toBeVisible()
    await noSidewaysScroll(page)
    await headerFits(page, width)

    await opener.click()
    if (width < 600) await page.locator('[data-testid="fab-assistant"]').click()
    const widget = page.locator('[data-testid="op-widget"]')
    await expect(widget.locator('[data-testid="op-input"]')).toBeVisible()
    await expect(widget).toHaveCSS('opacity', '1')
    await noSidewaysScroll(page)
    await headerFits(page, width)
    for (const id of ['op-input', 'op-send', 'op-attach-button']) {
      const box = (await widget.locator(`[data-testid="${id}"]`).boundingBox())!
      expect(box.x, id).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, id).toBeLessThanOrEqual(width + 1)
      expect(box.y + box.height, id).toBeLessThanOrEqual(HEIGHT + 1)
    }
    await page.screenshot({ path: `screens/1058-1-${width}.png` })
  })
}
