import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// The quick add product popup opens from the recipe builder's ingredient search; nothing is saved here.
test('780-1: cancel in quick add product asks first, and stay keeps the typed name', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/recipe-builder')

  const name = 'מוצר בדיקה 780'
  const search = page.getByPlaceholder('חפש מוצר או מתכון').first()
  await search.click()
  await search.fill(name)
  await page.locator('.search-combobox__option--add').click()

  const popup = page.getByRole('dialog', { name: 'הוספה מהירה' })
  await expect(popup).toBeVisible()
  const nameField = popup.locator('#quick-add-name')
  await nameField.fill(name + ' חדש')
  await popup.getByRole('button', { name: 'ביטול', exact: true }).click()

  const question = page.getByRole('dialog', { name: 'יש שינויים שלא נשמרו. האם אתה בטוח שברצונך לצאת?' })
  await expect(question).toBeVisible()
  await page.screenshot({ path: 'screens/780-1.png' })

  // "Stay" is the question's own cancel button.
  await question.getByRole('button', { name: 'ביטול', exact: true }).click()
  await expect(question).toHaveCount(0)
  await expect(popup).toBeVisible()
  await expect(nameField).toHaveValue(name + ' חדש')
})
