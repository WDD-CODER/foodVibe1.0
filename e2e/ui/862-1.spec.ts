import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 862: log one wasted product and see it saved; the entry is cancelled again so the QA data stays clean.
test.use({ viewport: { width: 1280, height: 800 } })

test('862-1: saving waste shows «הפסולת נשמרה»', async ({ page }) => {
  await signInQa(page)
  await page.goto('/inventory/waste')

  await page.locator('[data-testid="waste-item"] input').first().click()
  await page.locator('[data-testid="waste-item"] [role="option"]').first().click()
  await page.locator('[data-testid="waste-amount"] input').fill('2')
  // Saving also needs a reason.
  await page.locator('[data-testid="waste-reason-expired"]').click()
  await page.getByRole('button', { name: 'שמור פסולת' }).click()

  await expect(page.getByText('הפסולת נשמרה')).toBeVisible()
  await page.screenshot({ path: 'screens/862-1.png' })

  await page.locator('[data-testid="waste-cancel"]').first().click()
  await page.getByRole('button', { name: 'אשר', exact: true }).click()
  await expect(page.getByText('הרשומה בוטלה')).toBeVisible()
})
