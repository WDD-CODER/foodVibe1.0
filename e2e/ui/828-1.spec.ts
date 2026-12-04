import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test('828-1: a saved event priced before VAT shows the out-of-date marker', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/menu-library')
  const marker = page.locator('[data-testid="event-price-stale"]').first()
  await expect(marker).toBeVisible()
  await marker.hover()
  await expect(page.getByText('החישוב נשמר לפני שנוסף מס ערך מוסף. פתחו ושמרו כדי לעדכן.')).toBeVisible()
  await page.screenshot({ path: 'screens/828-1.png' })
})
