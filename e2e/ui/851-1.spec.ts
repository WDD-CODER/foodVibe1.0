import { test, expect, type Page } from '@playwright/test'
import { signInQa, createQaEvent, deleteQaEvent } from '../helpers/qa-session'

const panel = (page: Page) => page.locator('app-event-timeline-panel')
const rowOf = (page: Page, label: string) =>
  panel(page).locator('.timeline-row').filter({ has: page.locator('app-custom-select', { hasText: label }) })

test('851-1: fill from the serve time gives serving 20:00 and departure 18:00', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const id = await createQaEvent(request, session, { eventDate: '2030-06-15', serveTime: '20:00' })
  try {
    await page.goto('/menu-intelligence/' + id)
    await panel(page).getByRole('button', { name: 'לוח זמנים לאירוע' }).click()
    await panel(page).getByRole('button', { name: 'מלא לפי שעת ההגשה' }).click()
    await expect(rowOf(page, 'הגשה').locator('input.time-field-text')).toHaveValue('20:00')
    await expect(rowOf(page, 'יציאה').locator('input.time-field-text')).toHaveValue('18:00')
    await page.screenshot({ path: 'screens/851-1.png' })
  } finally {
    await deleteQaEvent(request, session, id)
  }
})
