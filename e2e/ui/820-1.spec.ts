import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 820: team rows share one height; the dashboard's recent activity is a clear list. Nothing is saved:
// the team list and the activity log are given mock data.
test.use({ viewport: { width: 1280, height: 800 } })

const NOW = Date.now()
const TEAM = [
  { _id: 'qa820-owner', name: 'בעלים בדיקה', businessRole: 'owner', createdAt: NOW, lastActiveAt: NOW },
  { _id: 'qa820-m1', name: 'עובד בדיקה 1', businessRole: 'staff', createdAt: NOW, lastActiveAt: null },
  { _id: 'qa820-m2', name: 'עובד בדיקה 2', businessRole: 'staff', createdAt: NOW, lastActiveAt: NOW }
]
const ACTIVITY = [
  {
    id: 'product-p1-1',
    action: 'updated',
    entityType: 'product',
    entityId: 'p1',
    entityName: 'עגבניות בדיקה',
    timestamp: NOW - 60_000,
    changes: [
      { field: 'price', label: 'activity_field_price', from: '10 ₪', to: '12 ₪' },
      { field: 'name', label: 'activity_field_name', from: 'עגבנייה', to: 'עגבניות בדיקה' }
    ]
  },
  { id: 'dish-d1-1', action: 'created', entityType: 'dish', entityId: 'd1', entityName: 'מנת בדיקה', timestamp: NOW - 120_000 },
  { id: 'recipe-r1-1', action: 'deleted', entityType: 'recipe', entityId: 'r1', entityName: 'הכנת בדיקה', timestamp: NOW - 180_000 }
]

test('820-1: every team row has the same height', async ({ page, context }) => {
  await signInQa(context)
  await page.route(/\/team$/, (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: TEAM }) : route.continue()
  )
  await page.goto('/settings')
  const rows = page.locator('[data-testid="team-row"] > .c-list-body-cell:first-child')
  await expect(rows).toHaveCount(3)
  const heights = await rows.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))
  for (const h of heights) expect(Math.abs(h - heights[0])).toBeLessThanOrEqual(1)
  await page.screenshot({ path: 'screens/820-1-1.png' })
})

test('820-1: recent activity rows show time, kind, name and action; a click shows one line per change', async ({
  page,
  context
}) => {
  await signInQa(context)
  await context.addInitScript((log) => localStorage.setItem('activity_log', JSON.stringify(log)), ACTIVITY)
  await page.goto('/dashboard')
  const rows = page.locator('.activity-list > [data-testid="activity-item"]')
  await expect(rows).toHaveCount(3)
  const first = rows.first()
  await expect(first.locator('[data-testid="act-time"]')).toBeVisible()
  await expect(first.locator('.act-text lucide-icon')).toBeVisible()
  await expect(first.locator('.activity-name')).toHaveText('עגבניות בדיקה')
  await expect(first.locator('.c-chip--tag')).toBeVisible()
  await first.locator('.activity-name').click()
  await expect(page.locator('[data-testid="act-chip"]')).toHaveCount(2)
  await page.screenshot({ path: 'screens/820-1-2.png' })
})
