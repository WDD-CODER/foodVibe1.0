import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 849: a three-row CSV chosen on /inventory/import-file shows "נמצאו 3 שורות" and an enabled save button.
// The spec never presses the save button, so the QA data stays as it is.
test.use({ viewport: { width: 1280, height: 800 } })

test('849-1: choosing a CSV shows the preview heading and an enabled "ייבוא לרשימה"', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/inventory/import-file')
  const csv = 'שם,יחידה,מחיר\nקמח בדיקה 849א,kg,4.5\nשמן בדיקה 849ב,liter,12\nסוכר בדיקה 849ג,kg,3\n'
  await page.locator('[data-testid="file-import-input"]').setInputFiles({
    name: 'qa-849.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv, 'utf-8')
  })
  await expect(page.getByText('נמצאו 3 שורות')).toBeVisible()
  await expect(page.getByRole('button', { name: 'ייבוא לרשימה' })).toBeEnabled()
  await page.screenshot({ path: 'screens/849-1.png' })
})
