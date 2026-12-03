import { test, expect, type Page } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 825: the empty, error and loading message is centred across the whole list.
// Needs a slot seeded with `pnpm run seed:qa`.
async function centred(page: Page, selector: string, checkWidth: boolean) {
  const el = page.locator(`.table-body > ${selector}`).first()
  await expect(el).toBeVisible({ timeout: 15000 })
  const m = await page.evaluate((sel) => {
    const body = document.querySelector('.table-body')!.getBoundingClientRect()
    const box = document.querySelector(`.table-body > ${sel}`)!
    const r = box.getBoundingClientRect()
    const icon = box.querySelector('svg, img, .icon, mat-icon, i, app-icon')?.getBoundingClientRect() ?? r
    return { bw: body.width, bc: body.left + body.width / 2, w: r.width, ic: icon.left + icon.width / 2, bm: body.top + body.height / 2, rm: r.top + r.height / 2 }
  }, selector)
  if (checkWidth) expect(Math.abs(m.w - m.bw)).toBeLessThanOrEqual(2)
  expect(Math.abs(m.ic - m.bc)).toBeLessThanOrEqual(8)
  expect(Math.abs(m.rm - m.bm)).toBeLessThanOrEqual(8)
}

for (const width of [375, 1366]) {
  test(`825-1: list messages are centred at ${width}px`, async ({ page, context }) => {
    await signInQa(context)
    await page.setViewportSize({ width, height: 800 })

    await page.route('**/api/products*', (route) => route.fulfill({ status: 500, body: '{}' }))
    await page.goto('/inventory')
    await centred(page, 'app-empty-state', true)
    await page.screenshot({ path: `screens/825-1-${width}.png` })
    await page.unroute('**/api/products*')

    await page.route('**/api/products*', async (route) => {
      await new Promise((r) => setTimeout(r, 3000))
      await route.continue()
    })
    await page.goto('/inventory')
    await centred(page, 'app-loader', false)
    await page.unroute('**/api/products*')

    await page.goto('/inventory')
    await page.getByRole('searchbox').first().fill('zzzqqqxxx')
    await centred(page, 'app-empty-state, .no-results', false)
  })
}
