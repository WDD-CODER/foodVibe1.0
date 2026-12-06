import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 859: «הכנה יומית» opens on the day's sheet. The day request is answered by a mock of the exact URL.
test.use({ viewport: { width: 1280, height: 800 } })

const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jerusalem',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
}).format(new Date())

test('859-1: open /daily-prep: «דף ההכנה היומי» shows', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/daily-prep?date=*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        _id: 'e2e-859',
        schemaVersion: 2,
        businessId: 'qa',
        createdBy: 'qa',
        createdAt: 1,
        updatedAt: 1,
        sheetDate: today,
        savedAt: 1,
        savedBy: 'qa',
        savedByName: 'QA',
        lines: [
          { key: 'r1|kg|', recipeId: 'r1', name: 'חומוס', station: '', unit: 'kg', par: 5, batch: 2, make: 6 }
        ]
      })
    })
  )
  await page.goto('/daily-prep')
  await expect(page.getByText('דף ההכנה היומי')).toBeVisible()
  await page.screenshot({ path: 'screens/859-1.png' })
})
