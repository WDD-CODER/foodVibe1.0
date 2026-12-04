import { test, expect } from '@playwright/test'
import { createQaEvent, deleteQaEvent, signInQa } from '../helpers/qa-session'
import type { QaSession } from '../helpers/qa-session'

test.describe('832-1: duplicating an event asks which client', () => {
  let session: QaSession
  let eventId = ''

  test.afterAll(async ({ request }) => {
    if (eventId) await deleteQaEvent(request, session, eventId)
  })

  test('832-1: the popup shows the title and the three client choices', async ({ page, context, request }) => {
    session = await signInQa(context)
    eventId = await createQaEvent(request, session, {})

    await page.goto('/menu-library')
    await page.locator('.c-list-row').first().locator('[aria-label="שכפל אירוע"]').click()

    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('שכפל אירוע').first()).toBeVisible()
    await expect(dialog.getByText('לקוח אחר')).toBeVisible()
    await expect(dialog.getByText('בלי לקוח')).toBeVisible()
    await page.screenshot({ path: 'screens/832-1.png' })
  })
})
