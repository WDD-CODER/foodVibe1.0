import { test, expect } from '@playwright/test'
import { signInQa, createQaEvent, deleteQaEvent } from '../helpers/qa-session'

test('850-1: two ticked events saved as a unit show the purchase tab', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const first = await createQaEvent(request, session, { name: 'ייצור א', eventDate: '2030-06-14' })
  const second = await createQaEvent(request, session, { name: 'ייצור ב', eventDate: '2030-06-15' })
  try {
    await page.goto('/production-units')
    const rows = page.locator('.pu-event input[type="checkbox"]')
    await rows.nth(0).check()
    await rows.nth(1).check()
    await page.getByTestId('unit-name').fill('סוף שבוע')
    await page.getByRole('button', { name: 'שמור' }).click()
    await expect(page.getByRole('tab', { name: 'רשימת קנייה' })).toBeVisible()
    await expect(page.getByText('סוף שבוע').first()).toBeVisible()
    await page.screenshot({ path: 'screens/850-1.png' })
    // The unit is removed through the page itself (the trash icon asks first).
    await page.getByTestId('unit-delete').click()
    await page.getByRole('button', { name: 'מחיקה' }).click()
  } finally {
    await deleteQaEvent(request, session, first)
    await deleteQaEvent(request, session, second)
  }
})
