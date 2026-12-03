import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 812: every list's rows sit inside the shared list container, one row per item.
// The QA user has no conversations and no menus, so those two pages are given two items each (nothing is saved).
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
const MENUS = ['1', '2'].map((id) => ({
  _id: `qa812-menu-${id}`,
  name: `תפריט בדיקה 812 ${id}`,
  eventType: '',
  servingType: '',
  guestCount: 20,
  sections: [],
  stage: 'inquiry',
  createdAt: NOW,
  updatedAt: NOW
}))

const PAGES: { path: string; rows: string; mock?: { url: string; json: unknown } }[] = [
  { path: '/requests', rows: '.c-list > .c-list-row' },
  {
    path: '/inbox',
    rows: '.c-list > .c-list-row',
    mock: { url: '**/api/v1/conversations**', json: { conversations: CONVERSATIONS, now: NOW } }
  },
  { path: '/settings', rows: '.c-list > .c-list-row' },
  { path: '/menu-library', rows: 'app-list-shell .c-list-row', mock: { url: '**/api/v1/data/menuEvents**', json: MENUS } }
]

for (const [i, { path, rows, mock }] of PAGES.entries()) {
  test(`812-1: ${path} rows are inside the list container`, async ({ page, context }) => {
    await signInQa(context)
    if (mock) {
      await page.route(mock.url, (route) =>
        route.request().method() === 'GET' ? route.fulfill({ json: mock.json }) : route.continue()
      )
    }
    await page.goto(path)
    const first = page.locator(rows).first()
    await expect(first).toBeVisible()
    await expect(page.locator(rows.split(' ')[0] === 'app-list-shell' ? 'app-list-shell' : '.c-list').first()).toBeVisible()
    await page.screenshot({ path: `screens/812-1-${i + 1}.png` })
  })
}
