import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Nothing is saved: the popup is only opened, typed into and cancelled.
test('783-1: cancel in add client asks first, and stay keeps the typed name', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/clients')
  await page.getByTestId('add-client').click()

  const popup = page.getByRole('dialog', { name: 'לקוח חדש' })
  await expect(popup).toBeVisible()
  const nameField = popup.locator('#client-form-name')
  await nameField.fill('לקוח בדיקה 783')
  await popup.getByRole('button', { name: 'ביטול', exact: true }).click()

  const question = page.getByRole('dialog', { name: 'יש שינויים שלא נשמרו. האם אתה בטוח שברצונך לצאת?' })
  await expect(question).toBeVisible()
  await page.screenshot({ path: 'screens/783-1.png' })

  // "Stay" is the question's own cancel button.
  await question.getByRole('button', { name: 'ביטול', exact: true }).click()
  await expect(question).toHaveCount(0)
  await expect(popup).toBeVisible()
  await expect(nameField).toHaveValue('לקוח בדיקה 783')
})
