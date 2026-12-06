import { test, expect } from '@playwright/test'
import { signInQa, createQaEvent, deleteQaEvent } from '../helpers/qa-session'

test('852-1: the crew panel adds a person and counts them as assigned', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const id = await createQaEvent(request, session)
  try {
    await page.goto('/menu-intelligence/' + id)
    const panel = page.getByTestId('crew-panel')
    await expect(panel).toBeVisible()
    await page.getByTestId('crew-add').click()
    const name = page.getByTestId('crew-name-0')
    await name.fill('דני')
    await name.blur()
    await expect(name).toHaveValue('דני')
    await expect(panel).toContainText('משובצים 1')
    await page.screenshot({ path: 'screens/852-1.png' })
    // Remove the row again; the event is never saved.
    await page.getByTestId('crew-remove-0').click()
    await expect(page.getByTestId('crew-name-0')).toHaveCount(0)
  } finally {
    await deleteQaEvent(request, session, id)
  }
})
