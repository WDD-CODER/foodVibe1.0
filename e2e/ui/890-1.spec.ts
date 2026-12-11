import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 890: the «לבדיקה» chip says why. The read is stubbed, so no AI call is made and the line is always the same.
test('890-1: the review chip of a line with an unreadable unit says why', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/parse-price-list', (route) =>
    route.fulfill({
      json: {
        rows: [
          {
            name: 'מוצר בדיקה 890',
            baseUnit: 'unit',
            price: 12,
            purchaseUnit: null,
            purchaseQty: null,
            category: null,
            needsReview: true,
            reviewReason: 'unit_unknown',
            duplicate: false
          }
        ],
        truncated: false
      }
    })
  )

  await page.goto('/inventory/import')
  await page.locator('[data-testid="import-text"]').fill('מוצר בדיקה 890 ארגזון 12')
  await page.locator('[data-testid="import-parse"]').click()
  await page.locator('[data-testid="import-flag-review"]').hover()

  await expect(page.getByRole('tooltip')).toContainText('היחידה לא זוהתה')
  await page.screenshot({ path: 'screens/890-1.png', fullPage: true })
})
