import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 879, on a seeded slot: «שמור» frees up after only a dealer-type or month-target change, and «חברה בע״מ» stays
// after a reload. The dealer type is put back at the end; the month target is never saved.
test.use({ viewport: { width: 1280, height: 800 } })

test('879-1: a third dealer type saves, and a month target alone frees save', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/settings?tab=business')

  const row = page.getByTestId('business-dealerType-row')
  const trigger = row.locator('.custom-select-trigger')
  const save = page.getByTestId('business-settings-save')
  const target = page.getByTestId('business-month-profitPct')
  const pick = async (label: string) => {
    await trigger.click()
    await row.getByRole('option', { name: label, exact: true }).click()
    await expect(trigger).toContainText(label)
  }
  const saveAndWait = async () => {
    const saved = page.waitForResponse((r) => r.url().includes('/business/settings') && r.request().method() === 'PUT')
    await save.click()
    expect((await saved).ok()).toBeTruthy()
    await expect(page.getByText('ההגדרות נשמרו').first()).toBeVisible()
  }

  // The stored values are in the form once save says there is nothing to save.
  await expect(save).toHaveAttribute('aria-disabled', 'true')
  await expect(target).not.toHaveValue('')
  const before = (await trigger.innerText()).trim()
  if (before === 'חברה בע״מ') {
    await pick('עוסק מורשה')
    await saveAndWait()
  }

  await pick('חברה בע״מ')
  await expect(save).not.toHaveAttribute('aria-disabled', 'true')
  await saveAndWait()

  await page.reload()
  await expect(trigger).toContainText('חברה בע״מ')
  await expect(save).toHaveAttribute('aria-disabled', 'true')

  const profit = Number(await target.inputValue())
  await target.fill(String(profit === 8 ? 9 : 8))
  await expect(save).not.toHaveAttribute('aria-disabled', 'true')
  await page.screenshot({ path: 'screens/879-1.png', fullPage: true })

  await target.fill(String(profit))
  await pick(before)
  if (before !== 'חברה בע״מ') await saveAndWait()
})
