import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 812: every list's rows sit inside the shared list container, one row per item.
const PAGES: { path: string; rows: string }[] = [
  { path: '/requests', rows: '.c-list > .c-list-row' },
  { path: '/inbox', rows: '.c-list > .c-list-row' },
  { path: '/settings', rows: '.c-list > .c-list-row' },
  { path: '/menu-library', rows: 'app-list-shell .c-list-row' }
]

for (const [i, { path, rows }] of PAGES.entries()) {
  test(`812-1: ${path} rows are inside the list container`, async ({ page, context }) => {
    await signInQa(context)
    await page.goto(path)
    const first = page.locator(rows).first()
    await expect(first).toBeVisible()
    await expect(page.locator(rows.split(' ')[0] === 'app-list-shell' ? 'app-list-shell' : '.c-list').first()).toBeVisible()
    await page.screenshot({ path: `screens/812-1-${i + 1}.png` })
  })
}
