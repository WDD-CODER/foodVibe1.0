import { test, expect, type Page } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1053: one white header bar on every page, at seven widths: nothing scrolls sideways, and no part of the bar lies
// on another part or outside the bar. Nothing is saved: every write is refused.
const WIDTHS = [360, 390, 600, 768, 1024, 1440, 1920]
const PAGES: [path: string, back?: string][] = [
  ['/inventory/reorder'],
  ['/inventory/par'],
  ['/inventory/waste'],
  ['/inventory/list'],
  ['/inventory/count'],
  ['/inventory/quality', 'רשימת מוצרים'],
  ['/inventory/import-file', 'רשימת מוצרים'],
  ['/inventory/add'],
  ['/recipe-book'],
  ['/recipe-book/import', 'ספר מתכונים'],
  ['/menu-library'],
  ['/production-units', 'תפריטי אירוע'],
  ['/suppliers/list'],
  ['/suppliers/add', 'ספקים'],
  ['/venues/list'],
  ['/venues/add', 'מיקומי אירוע'],
  ['/clients'],
  ['/report'],
  ['/restaurant-menu/sales/import', 'מכירות החודש'],
  ['/inventory/equipment/add'],
  ['/menu-design/new', 'עיצובי תפריט'],
  ['/settings']
]
const VENUE = {
  _id: 'qa1053-venue',
  nameHebrew: 'אולם בדיקה עם שם ארוך במיוחד לבדיקת הכותרת',
  environmentType: 'professional_kitchen',
  address: 'דיזינגוף 15, תל אביב',
  capacity: 120,
  availableInfrastructure: [],
  createdAt: 1
}

/** What is wrong with the header and the page at the present width; an empty list when all is well. */
function faults(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = []
    const doc = document.documentElement
    if (doc.scrollWidth > window.innerWidth) out.push(`page scrolls sideways: ${doc.scrollWidth}`)
    const bar = document.querySelector('app-page-header .ph')!
    const box = bar.getBoundingClientRect()
    const parts = Array.from(
      bar.querySelectorAll('.ph-back, .ph-from, .ph-title, .ph-count, .ph-meta, .ph-search, .ph-stats, .ph-end > *')
    )
      .map((el) => ({ name: el.className, r: el.getBoundingClientRect() }))
      .filter((part) => part.r.width > 0 && part.r.height > 0)
    for (const [i, a] of parts.entries()) {
      if (a.r.left < box.left - 1 || a.r.right > box.right + 1 || a.r.bottom > box.bottom + 1)
        out.push(`outside the bar: ${a.name}`)
      for (const b of parts.slice(i + 1)) {
        const wide = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left)
        const high = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)
        if (wide > 1 && high > 1) out.push(`overlap: ${a.name} / ${b.name}`)
      }
    }
    return out
  })
}

async function checkWidths(page: Page, path: string): Promise<void> {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    await expect.poll(() => faults(page), { message: `${path} at ${width}px`, timeout: 5_000 }).toEqual([])
  }
}

test.beforeEach(async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/data/**', (route) =>
    ['GET', 'OPTIONS'].includes(route.request().method()) ? route.continue() : route.abort()
  )
})

for (const [path, back] of PAGES) {
  test(`1053-1: ${path} opens with the bar at every width`, async ({ page }) => {
    await page.goto(path)
    await expect(page.locator('app-page-header h1')).toHaveCount(1, { timeout: 30_000 })
    await expect(page.locator('.ph-from')).toHaveText(back ? [back] : [])
    await checkWidths(page, path)
  })
}

for (const path of ['/inventory/list', '/suppliers/list', '/trash']) {
  test(`1053-1: ${path} gives the search all the room between the title and the actions`, async ({ page }) => {
    await page.goto(path)
    await expect(page.locator('.ph-search input')).toBeVisible({ timeout: 30_000 })
    for (const width of [1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 })
      const unused = () =>
        page.evaluate(() => {
          const box = (part: string) => document.querySelector(part)!.getBoundingClientRect()
          const [title, search, field, end] = [
            '.ph-heading',
            '.ph-search',
            '.ph-search .c-input-wrapper',
            '.ph-end'
          ].map(box)
          return Math.round(Math.max(title.left - search.right, search.left - end.right, search.width - field.width))
        })
      await expect.poll(unused, { message: `${path} at ${width}px` }).toBeLessThanOrEqual(17)
    }
  })
}

test('1053-1: a venue page has one bar with the way back, its facts and the edit button', async ({ page }) => {
  await page.route(/\/api\/v1\/data\/[^/?]*venue[^/?]*(\/[^?]*)?(\?.*)?$/i, (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    const one = route.request().url().includes(VENUE._id)
    return route.fulfill({ json: one ? VENUE : [VENUE] })
  })
  await page.goto(`/venues/view/${VENUE._id}`)
  const bar = page.locator('app-page-header')
  await expect(bar.locator('h1')).toHaveText(VENUE.nameHebrew, { timeout: 30_000 })
  await expect(page.locator('h1')).toHaveCount(1)
  await expect(bar.locator('.ph-from')).toHaveText('מיקומי אירוע')
  await expect(bar.getByText('120')).toBeVisible()
  await expect(bar.getByTestId('venue-edit')).toBeVisible()
  await checkWidths(page, '/venues/view/:id')
  await bar.getByTestId('venue-edit').click()
  await expect(page).toHaveURL(/\/venues\/edit\//)
  await expect(bar.locator('.ph-from')).toHaveText('מיקום')
  await bar.locator('.ph-back').click()
  await expect(page).toHaveURL(/\/venues\/view\//)
  await bar.locator('.ph-back').click()
  await expect(page).toHaveURL(/\/venues\/list/)
})
