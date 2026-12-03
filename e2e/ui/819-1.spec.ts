import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 819: inbox and the settings team tab are real list containers; requests are one card each, in a grid.
// Nothing is saved: the pages are given mock data.
const NOW = Date.now()
const CONVERSATIONS = ['1', '2'].map((id) => ({
  _id: id,
  businessId: 'qa',
  clientId: `c-${id}`,
  channel: 'sim',
  waId: `97250000000${id}`,
  status: 'bot',
  lastMessageAt: NOW - 60_000,
  lastInboundAt: NOW - 60_000,
  unread: 0,
  windowExpiresAt: NOW + 3_600_000,
  client: { _id: `c-${id}`, name: `לקוח בדיקה ${id}`, phone: `050111111${id}` },
  last: { text: 'שלום', direction: 'in', kind: 'text', at: NOW - 60_000 }
}))
const REQUESTS = ['1', '2', '3'].map((id) => ({
  _id: `qa819-req-${id}`,
  schemaVersion: 2,
  businessId: 'qa',
  kind: 'table',
  status: 'new',
  guestName: `אורח בדיקה ${id}`,
  guestPhone: `050222222${id}`,
  answers: {},
  wanted: { date: '2026-12-20', time: '20:00', partySize: 2 },
  source: 'public',
  statusHistory: [{ status: 'new', at: NOW, by: 'guest', byName: 'אורח', via: 'public' }],
  publicToken: `qa819-token-${id}-0123456789`,
  createdAt: NOW,
  updatedAt: NOW
}))

test.use({ viewport: { width: 1280, height: 800 } })

test('819-1: inbox rows sit inside one list container', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/conversations**', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { conversations: CONVERSATIONS, now: NOW } }) : route.continue()
  )
  await page.goto('/inbox')
  await expect(page.locator('.ibx-frame .c-list > .c-list-row').first()).toBeVisible()
  await expect(page.locator('.ibx-frame')).toHaveCount(1)
  await page.screenshot({ path: 'screens/819-1-1.png' })
})

test('819-1: settings team rows sit inside one list container', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/settings')
  await expect(page.locator('.team-frame .c-list > .c-list-row').first()).toBeVisible()
  await page.screenshot({ path: 'screens/819-1-2.png' })
})

test('819-1: each request is its own card and the cards share a grid', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/data/requests**', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: REQUESTS }) : route.continue()
  )
  await page.goto('/requests')
  const cards = page.locator('.rq-list > app-request-card')
  await expect(cards.first()).toBeVisible()
  await expect(page.locator('.c-list')).toHaveCount(0)
  const a = (await cards.nth(0).boundingBox())!
  const b = (await cards.nth(1).boundingBox())!
  expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: 'screens/819-1-3.png' })
})
