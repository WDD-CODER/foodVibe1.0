import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 907: the platform business list sits in the shared list frame (app-list-shell) with a header and rows, and at
// 375 px nothing scrolls sideways. The QA user is not a platform admin, so the page runs with the admin flag on the
// session user and the admin endpoints answered in the browser (never on the shared database).
const ROWS = Array.from({ length: 8 }, (_, i) => ({
  _id: 'e2e-biz-' + i,
  name: 'עסק בדיקה ' + (i + 1),
  ownerName: 'בעלים ' + (i + 1),
  staffCount: i,
  createdAt: Date.now() - (i + 30) * 86_400_000,
  internal: false,
  lastActivityAt: Date.now() - i * 86_400_000,
  activeDays7: i % 7,
  events: { total: 10 + i, active: 1, closed: 2, finished: 1 },
  closeRate: 0.5,
  lastEventDate: '2026-12-01',
  frontDesk: null,
  modules: ['events'],
  businessKind: null,
  aiPrivate: false,
  aiMonthlyTokenCap: null,
  aiTokensThisMonth: 0,
  aiMonthlyCalls: null,
  aiCallsThisMonth: 0
}))

test('907-1: the platform list is the shared list frame, and a phone has no sideways scroll', async ({
  page,
  context
}) => {
  const session = await signInQa(context)
  await context.addInitScript((user) => {
    sessionStorage.setItem('loggedInUser', JSON.stringify({ ...user, isPlatformAdmin: true }))
  }, session.user)
  await context.route('**/api/v1/admin/**', (route) => {
    const url = route.request().url()
    if (url.includes('/admin/businesses')) return route.fulfill({ json: { rows: ROWS } })
    if (url.includes('/admin/ai-usage')) return route.fulfill({ json: { rows: [], pricesAsOf: '2026-12' } })
    if (url.includes('/admin/frontdesk-stats')) return route.fulfill({ json: { rows: [] } })
    // The other sections of the page answer empty, in their own shapes, so the run leaves no error in the log.
    if (url.includes('/admin/ai-shots')) return route.fulfill({ json: { candidates: [], shared: [] } })
    if (url.includes('/admin/learning/status')) return route.fulfill({ json: { fileStore: false } })
    if (url.includes('/admin/learning/stats')) {
      return route.fulfill({
        json: {
          days: 30,
          from: '2026-11-17',
          to: '2026-12-17',
          flows: [],
          brain: { suppliers: 0, names: 0, businesses: 0 },
          privateBusinesses: 0,
          truncated: false
        }
      })
    }
    return route.fulfill({ json: { rows: [] } })
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/platform')
  const shell = page.locator('app-list-shell.platform-list')
  await expect(shell).toBeVisible({ timeout: 30_000 })
  await expect(shell.locator('.table-header .c-grid-header-cell').first()).toBeVisible()
  await expect(shell.getByTestId('biz-row')).toHaveCount(ROWS.length)
  await expect(shell.getByTestId('platform-totals')).toBeVisible()
  await page.screenshot({ path: 'screens/907-1.png' })

  await page.setViewportSize({ width: 375, height: 800 })
  await page.waitForTimeout(500)
  await expect(shell.getByTestId('biz-row')).toHaveCount(ROWS.length)
  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(sideways).toBeLessThanOrEqual(0)
  await page.screenshot({ path: 'screens/907-1-phone.png' })
})
