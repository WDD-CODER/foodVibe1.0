import { test, expect } from '@playwright/test'
import { signInQa, createQaEvent, deleteQaEvent } from '../helpers/qa-session'

test('851-2: two overlapping events on one day are marked on the day page', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const date = '2030-06-16'
  const nameA = 'E2E851 A ' + Date.now()
  const idA = await createQaEvent(request, session, { name: nameA, eventDate: date, startTime: '16:00', serveTime: '21:00' })
  let idB: string | null = null
  try {
    idB = await createQaEvent(request, session, {
      name: 'E2E851 B ' + Date.now(),
      eventDate: date,
      startTime: '19:00',
      serveTime: '23:00'
    })
    await page.goto('/day-schedule?date=' + date)
    await expect(page.getByText('חפיפה', { exact: true })).toHaveCount(2)
    const row = page.locator('.day-row').filter({ hasText: nameA }).filter({ hasText: 'הגשה' })
    await expect(row).toContainText('21:00')
    await page.screenshot({ path: 'screens/851-2.png' })
  } finally {
    await deleteQaEvent(request, session, idA)
    if (idB) await deleteQaEvent(request, session, idB)
  }
})
