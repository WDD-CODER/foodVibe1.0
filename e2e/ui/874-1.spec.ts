import { test, expect, type Page, type BrowserContext } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 874: five screen steps. At 375×667 no main page scrolls sideways; at 768×1024 its content sits in a centred
// column of at most 720px (the sign-in window: at most 560px). 600×960 is the first tablet width: screenshots and no
// sideways scroll. Run on a seeded slot (QA demo data); written, not run by the builder.
const PAGES = [
  { name: 'inventory', url: '/inventory/list' },
  { name: 'recipe-book', url: '/recipe-book' },
  { name: 'recipe', url: '/recipe-book', openFirstRecipe: true },
  { name: 'events', url: '/menu-library' },
  { name: 'team', url: '/settings?tab=team' }
]

async function openPage(page: Page, context: BrowserContext, p: (typeof PAGES)[number]): Promise<void> {
  await signInQa(context)
  // Not 'networkidle': a signed-in page keeps polling, so the network never goes quiet.
  await page.goto(p.url)
  await expect(page.locator('.app-content')).toBeVisible()
  if (p.openFirstRecipe) {
    await page.locator('app-recipe-book-list .c-list-row .col-name').first().click()
    await page.waitForURL(/\/(cook|recipe-builder)\//)
  }
  await page.waitForTimeout(1500)
}

const scrollWidth = (page: Page): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth)

/** The sign-in window of a signed-out visitor, opened from the welcome page. */
async function openSignIn(page: Page): Promise<void> {
  await page.goto('/welcome')
  await page.getByTestId('welcome-sign-in').click()
  await expect(page.locator('.c-modal-card')).toBeVisible()
}

for (const width of [375, 600]) {
  const height = width === 375 ? 667 : 960
  for (const p of PAGES) {
    test(`874-1: ${p.name} at ${width}px has no sideways page scroll`, async ({ page, context }) => {
      await page.setViewportSize({ width, height })
      await openPage(page, context, p)
      expect(await scrollWidth(page)).toBeLessThanOrEqual(width)
      await page.screenshot({ path: `screens/874-1-${p.name}-${width}.png` })
    })
  }

  test(`874-1: the sign-in window at ${width}px has no sideways page scroll`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await openSignIn(page)
    expect(await scrollWidth(page)).toBeLessThanOrEqual(width)
    await page.screenshot({ path: `screens/874-1-sign-in-${width}.png` })
  })
}

for (const p of PAGES) {
  test(`874-2: ${p.name} at 768px sits in a centred column of at most 720px`, async ({ page, context }) => {
    await page.setViewportSize({ width: 768, height: 1024 })
    await openPage(page, context, p)
    const box = (await page.locator('.app-content').boundingBox())!
    const client = await page.evaluate(() => document.documentElement.clientWidth)
    expect(box.width).toBeLessThanOrEqual(720)
    expect(Math.abs(box.x - (client - box.x - box.width))).toBeLessThanOrEqual(1)
    await page.screenshot({ path: `screens/874-2-${p.name}-768.png` })
  })
}

test('874-2: the sign-in window at 768px is at most 560px wide and centred', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  await openSignIn(page)
  const card = page.locator('.c-modal-card')
  const box = (await card.boundingBox())!
  expect(box.width).toBeLessThanOrEqual(560)
  expect(Math.abs(box.x - (768 - box.x - box.width))).toBeLessThanOrEqual(1)
  await page.screenshot({ path: 'screens/874-2-sign-in-768.png' })
})
