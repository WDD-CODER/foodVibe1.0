import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 897: the recipe builder's «ייצוא» opens the same centred popup as the menu's («צ׳קליסט והדפסות»);
// Escape closes it. The by-supplier preview needs a recipe with ingredients: the seeded demo data has them.
// Run against a seeded slot (QA demo data).
test.use({ viewport: { width: 1280, height: 800 } })

test('897-1: the recipe export opens the shared popup, offers the by-supplier list, Escape closes it', async ({
  page,
  context
}) => {
  await signInQa(context)
  await page.goto('/recipe-book')
  await page.locator('app-recipe-book-list').getByRole('link').first().click()
  await page.getByRole('button', { name: 'ייצוא' }).first().click()
  const sheet = page.locator('app-export-sheet .mes-sheet.is-open')
  await expect(sheet).toBeVisible()
  await expect(sheet.getByText('צ׳קליסט והדפסות').first()).toBeVisible()
  await expect(page.locator('app-export-toolbar-overlay')).toHaveCount(0)
  await page.screenshot({ path: 'screens/897-1.png' })
  const bySupplier = sheet.locator('.mes-row', { hasText: 'לפי ספק' })
  await bySupplier.getByRole('button', { name: 'תצוגה' }).click()
  await expect(page.locator('app-export-preview')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('app-export-sheet .mes-sheet.is-open')).toHaveCount(0)
})
