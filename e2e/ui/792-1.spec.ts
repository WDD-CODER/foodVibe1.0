import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test('792-1: sign out of all devices asks first; cancel keeps the session', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'יציאה מכל המכשירים' }).first().click()
  await expect(page.getByText('לצאת מכל המכשירים?')).toBeVisible()
  await page.screenshot({ path: 'screens/792-1.png' })
  await page.getByRole('button', { name: /ביטול/ }).click()
  await expect(page.getByText('לצאת מכל המכשירים?')).toHaveCount(0)
})
