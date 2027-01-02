import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1047: a client page at seven widths, and the phone number in the call button's tooltip.
const WIDTHS = [360, 390, 600, 768, 1024, 1440, 1920]

test('1047-2: the client page keeps its side space and shows the number on hover', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/clients')
  await page.locator('.client-grid-row').first().click()
  await expect(page.getByTestId('client-timeline')).toBeVisible({ timeout: 15000 })

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    await expect(page.getByTestId('client-timeline')).toBeVisible()

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow, `sideways scroll at ${width}`).toBeLessThanOrEqual(0)

    const viewWidth = await page.evaluate(() => document.documentElement.clientWidth)
    for (const panel of await page.locator('.profile-contact, .profile-panels > *').all()) {
      const box = (await panel.boundingBox())!
      // The shared phone gutter is 0.75rem: 11.25px at the app's 15px root size.
      expect(box.x, `left edge at ${width}`).toBeGreaterThanOrEqual(11)
      expect(viewWidth - box.x - box.width, `right edge at ${width}`).toBeGreaterThanOrEqual(11)
    }

    await page.screenshot({ path: `screens/1047-2-${width}.png`, fullPage: true })
  }

  await page.setViewportSize({ width: 1440, height: 900 })
  const call = page.getByTestId('client-call')
  const number = ((await call.getAttribute('href')) ?? '').replace('tel:+972', '')
  await expect(page.locator('.profile-contact')).not.toContainText(/\d{2,3}-?\d{3}-?\d{4}/)
  await call.hover()
  const tip = page.getByRole('tooltip')
  await expect(tip).toBeVisible()
  expect((await tip.innerText()).replace(/\D/g, '')).toContain(number.slice(-7))
  await page.screenshot({ path: 'screens/1047-2.png' })
})
