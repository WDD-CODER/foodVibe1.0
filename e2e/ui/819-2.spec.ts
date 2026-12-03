import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test.use({ viewport: { width: 1280, height: 800 } })

// Plan 819: while a list loads, the loader is centred in the loading area and has no box of its own.
// The recipe book list is the one in this plan's scope that shows the loader while it loads. A first page load is held
// by the route's resolver (the app's overlay loader), so the list's own loading state is reached the way a member
// reaches it: the first read fails, then "retry" is pressed while the second read is slow. Nothing is saved.
test('819-2: the loader is centred in the loading list and has no box', async ({ page, context }) => {
  await signInQa(context)
  let reads = 0
  await page.route('**/api/v1/data/recipes**', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    reads++
    if (reads === 1) return route.fulfill({ status: 500, json: { error: 'qa819' } })
    await new Promise((resolve) => setTimeout(resolve, 4000))
    await route.continue()
  })
  await page.goto('/recipe-book')
  await page.locator('.rb-search-miss app-empty-state button').click()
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
