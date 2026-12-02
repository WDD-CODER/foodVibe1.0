import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Nothing is saved: an allowance is only typed, and the leave question is answered with "stay".
// User management is the platform admin's card, so the QA user has to be one.
test('785-2: leaving the metadata page with a typed AI allowance asks first', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/dashboard?tab=metadata')

  const allowance = page.locator('#mm-sec-user [data-testid="ai-allowance-input"]').first()
  await expect(allowance).toBeVisible()
  const typed = String(Number(await allowance.inputValue()) === 7 ? 8 : 7)
  await allowance.fill(typed)

  await page.locator('app-header a.nav-pill[href="/dashboard"]').click()

  const question = page.getByRole('dialog', { name: 'יש שינויים שלא נשמרו. האם אתה בטוח שברצונך לצאת?' })
  await expect(question).toBeVisible()
  await page.screenshot({ path: 'screens/785-2.png' })

  // "Stay" is the question's own cancel button.
  await question.getByRole('button', { name: 'ביטול', exact: true }).click()
  await expect(question).toHaveCount(0)
  await expect(page).toHaveURL(/tab=metadata/)
  await expect(allowance).toHaveValue(typed)
})
