import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test.use({ viewport: { width: 1280, height: 800 } })

// Plan 820: while a page loads, the header stays and the loader sits inside the page content area.
// The first recipe read is held for 3 s so the loader can be looked at; nothing is saved.
test('820-3: reloading /recipe-book keeps the header and centres the loader in the content area', async ({
  page,
  context
}) => {
  await signInQa(context)
  await page.route(/\/api\/v1\/data\/(recipes|dishes|products)/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3000))
    await route.continue().catch(() => undefined)
  })
  await page.goto('/recipe-book', { waitUntil: 'commit' })

  const loader = page.locator('app-loader .pot-wrap').first()
  await expect(loader).toBeVisible()
  const header = page.locator('app-header').first()
  await expect(header).toBeVisible()
  await page.screenshot({ path: 'screens/820-3-1.png' })

  const headerBox = (await header.boundingBox())!
  const content = (await page.locator('.app-content').boundingBox())!
  const pot = (await loader.boundingBox())!
  const centreY = pot.y + pot.height / 2
  expect(centreY).toBeGreaterThan(headerBox.y + headerBox.height)
  expect(centreY).toBeGreaterThanOrEqual(content.y)
  expect(centreY).toBeLessThanOrEqual(content.y + content.height)
})
