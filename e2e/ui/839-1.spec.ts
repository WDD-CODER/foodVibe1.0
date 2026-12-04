import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 839: the auto-tag heading in the label popup explains when the label is applied.
test.use({ viewport: { width: 1280, height: 800 } })

test('839-1: hovering "מקורות תיוג אוטומטי" shows when the label is applied', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/dashboard?tab=metadata')
  await page.getByRole('button', { name: 'הוסף תווית חדשה' }).first().click()
  const heading = page.getByText('מקורות תיוג אוטומטי')
  await expect(heading).toBeVisible()
  await heading.hover()
  await expect(page.getByRole('tooltip')).toContainText('התווית תיתווסף למתכון כשהוא נשמר')
  await page.screenshot({ path: 'screens/839-1.png' })

  // Close without saving so the QA data stays unchanged.
  await page.keyboard.press('Escape')
})
