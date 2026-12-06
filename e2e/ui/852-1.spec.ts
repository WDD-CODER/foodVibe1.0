import { test, expect } from '@playwright/test'
import { signInQa, createQaEvent, deleteQaEvent } from '../helpers/qa-session'

// Plan 852: add a crew row, name it, and the panel counts one assigned person. The row is removed again and the event
// is never saved.
test('852-1: adding a crew row named דני shows "משובצים 1"', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const id = await createQaEvent(request, session, { eventDate: '2030-06-15' })
  try {
    await page.goto('/menu-intelligence/' + id)
    await page.locator('[data-testid="crew-add"]').click()
    const name = page.locator('[data-testid="crew-name-0"]')
    await name.fill('דני')
    await name.blur()
    await expect(name).toHaveValue('דני')
    await expect(page.locator('[data-testid="crew-assigned"]')).toContainText('משובצים 1')
    await page.screenshot({ path: 'screens/852-1.png' })
    await page.locator('[data-testid="crew-remove-0"]').click()
  } finally {
    await deleteQaEvent(request, session, id)
  }
})
