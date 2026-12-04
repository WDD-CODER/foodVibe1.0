import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 826: a list body shows the centred loader while its rows load. Needs a slot seeded with `pnpm run seed:qa`.
const LISTS = [
  { path: '/suppliers', read: /\/api\/v1\/data\/suppliers(\?.*)?$/ },
  // Equipment and clients hold the route on a resolver until loaded, so their list never mounts while loading;
  // invoices has no resolver, so its list shows the loader.
  { path: '/inventory/invoices', read: /\/api\/v1\/data\/invoices(\?.*)?$/ },
]

for (const list of LISTS) {
  test(`826-1: ${list.path} shows a centred loader while loading`, async ({ page, context }) => {
    await signInQa(context)
    await page.setViewportSize({ width: 1366, height: 800 })
    await page.route(list.read, async (route) => {
      if (route.request().method() === 'GET') await new Promise((r) => setTimeout(r, 3000))
      await route.continue()
    })
    await page.goto(list.path)
    const loader = page.locator('.table-body > app-loader').first()
    await expect(loader).toBeVisible({ timeout: 15000 })
    const m = await page.evaluate(() => {
      const b = document.querySelector('.table-body')!.getBoundingClientRect()
      const r = document.querySelector('.table-body > app-loader')!.getBoundingClientRect()
      return { dx: Math.abs(r.left + r.width / 2 - (b.left + b.width / 2)), dy: Math.abs(r.top + r.height / 2 - (b.top + b.height / 2)) }
    })
    expect(m.dx).toBeLessThanOrEqual(8)
    expect(m.dy).toBeLessThanOrEqual(8)
    await page.screenshot({ path: `screens/826-1-${list.path.replace(/\W+/g, '_')}.png` })
  })
}
