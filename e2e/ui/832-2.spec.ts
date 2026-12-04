import { test, expect } from '@playwright/test'
import { createQaEvent, deleteQaEvent, signInQa } from '../helpers/qa-session'
import type { QaSession } from '../helpers/qa-session'

test.describe('832-2: save an event as a template and find it again', () => {
  let session: QaSession
  let eventId = ''

  test.afterAll(async ({ request }) => {
    if (eventId) await deleteQaEvent(request, session, eventId)
  })

  test('832-2: the toast shows and the "מתבנית" popup lists the template', async ({ page, context, request }) => {
    session = await signInQa(context)
    eventId = await createQaEvent(request, session, {})

    await page.goto('/menu-library')
    await page.locator('.c-list-row').first().locator('[aria-label="שמור כתבנית"]').click()
    const templateName = await page.getByRole('dialog').locator('#event-copy-name').inputValue()
    await page.getByRole('dialog').getByRole('button', { name: 'שמור', exact: true }).click()
    await expect(page.getByText('התבנית נשמרה')).toBeVisible()

    await page.getByRole('button', { name: 'מתבנית' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('אירוע מתבנית').first()).toBeVisible()
    await dialog.getByRole('combobox').first().click()
    await expect(page.getByRole('option', { name: templateName }).first()).toBeVisible()
    await page.screenshot({ path: 'screens/832-2.png' })
  })
})
