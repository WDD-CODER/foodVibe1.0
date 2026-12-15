import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Removal one by one already worked; this proves it still does and that the removal stays after a reopen.
test('799-2: the platform admin unticks one module, saves with a reason, and it stays unticked', async ({
  page,
  context
}) => {
  await signInQa(context)
  await page.goto('/platform')
  await page.waitForLoadState('networkidle')
  test.skip(
    !page.url().includes('/platform'),
    'QA user is not a platform admin: /platform redirected; run this as the platform admin (set-platform-admin.js on the slot database)'
  )
  await page.locator('[data-testid="biz-edit"]').first().click({ force: true })
  const dialog = page.locator('[data-testid="biz-dialog"]')
  await expect(dialog).toBeVisible()
  const box = dialog.locator('[data-testid="biz-module-ai_create"]')
  // Start from a ticked box so the test does not depend on the business it opens.
  if (!(await box.isChecked())) {
    await box.check()
    await dialog.locator('#biz-reason').fill('בדיקה: הפעלה')
    await page.locator('[data-testid="biz-save"]').click()
    await expect(dialog).toHaveCount(0)
    await page.locator('[data-testid="biz-edit"]').first().click({ force: true })
  }
  await box.uncheck()
  await dialog.locator('#biz-reason').fill('בדיקה: הסרת כלי')
  await page.locator('[data-testid="biz-save"]').click()
  await expect(dialog).toHaveCount(0)
  await page.locator('[data-testid="biz-edit"]').first().click({ force: true })
  await expect(dialog.locator('[data-testid="biz-module-ai_create"]')).not.toBeChecked()
  await page.screenshot({ path: 'screens/799-2.png' })
})
