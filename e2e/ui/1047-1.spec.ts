import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1047: the dashboard at seven widths.
const WIDTHS = [360, 390, 600, 768, 1024, 1440, 1920]

test('1047-1: the dashboard holds at every width', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/dashboard')
  const funnel = page.getByTestId('funnel')
  const upcoming = page.getByTestId('upcoming')

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    await expect(funnel).toBeVisible({ timeout: 15000 })
    await expect(upcoming).toBeVisible()

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow, `sideways scroll at ${width}`).toBeLessThanOrEqual(0)

    if (width >= 1024) {
      const a = (await funnel.boundingBox())!
      const b = (await upcoming.boundingBox())!
      expect(Math.abs(a.height - b.height), `panel heights at ${width}`).toBeLessThanOrEqual(1)
    }

    await page.screenshot({ path: `screens/1047-1-${width}.png`, fullPage: true })
  }
})
