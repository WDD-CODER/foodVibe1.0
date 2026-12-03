import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test.use({ viewport: { width: 1280, height: 800 } })

// Plan 819: while a list loads, the loader is centred in the loading area and has no box of its own.
// The recipe book list is the one in this plan's scope that shows the loader while it loads.
test('819-2: the loader is centred in the loading list and has no box', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/data/recipes**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 4000))
    await route.continue()
  })
  await page.goto('/recipe-book')
  const area = page.locator('.rb-wait')
  const loader = page.locator('.rb-wait .loader-wrap')
  await expect(loader).toBeVisible()
  const a = (await area.boundingBox())!
  const l = (await loader.boundingBox())!
  const pot = (await page.locator('.rb-wait .pot-wrap').boundingBox())!
  expect(Math.abs(pot.x + pot.width / 2 - (a.x + a.width / 2))).toBeLessThanOrEqual(8)
  expect(Math.abs(pot.y + pot.height / 2 - (a.y + a.height / 2))).toBeLessThanOrEqual(8)
  expect(l.width).toBeGreaterThan(0)
  const bg = await loader.evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(bg).toBe('rgba(0, 0, 0, 0)')
  await page.screenshot({ path: 'screens/819-2.png' })
})
