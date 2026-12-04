import { test, expect } from '@playwright/test'
import { createQaEvent, deleteQaEvent, signInQa } from '../helpers/qa-session'

// Plan 838: an allergy need for 2 guests is listed as "× 2" and is still there after a reload.
test.use({ viewport: { width: 1280, height: 800 } })

test('838-1: add an allergy for 2 guests, save, reload: "× 2" is shown again', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const id = await createQaEvent(request, session)
  try {
    await page.goto(`/menu-intelligence/${id}`)
    const card = page.locator('app-event-dietary-panel')
    await expect(card).toBeVisible()

    await card.locator('.dietary-kind').click()
    await page.getByRole('option', { name: 'אלרגיה' }).click()
    await card.locator('.dietary-allergen').click()
    await page.getByRole('option').first().click()
    await card.locator('.dietary-guests').fill('2')
    await card.getByRole('button', { name: 'הוספה' }).click()
    await card.getByRole('button', { name: 'שמירה' }).click()
    await expect(card).toContainText('× 2')

    await page.reload()
    await expect(page.locator('app-event-dietary-panel')).toContainText('× 2')
    await page.screenshot({ path: 'screens/838-1.png' })
  } finally {
    await deleteQaEvent(request, session, id)
  }
})
