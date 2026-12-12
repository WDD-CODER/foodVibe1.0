import { test, expect } from '@playwright/test'
import { signInQa, createQaEvent, deleteQaEvent } from '../helpers/qa-session'

// Plan 894: a new step lands after the last one, and the rows keep their places until the card is closed.
// The event is a throwaway one and is never saved from the page.
test('894-1: timeline rows stay put until the card closes', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const id = await createQaEvent(request, session, {
    eventDate: '2030-06-15',
    serveTime: '19:00',
    timeline: [
      { _id: 'e2earrival', key: 'arrival', time: '17:00' },
      { _id: 'e2eserving', key: 'serving', time: '19:00' }
    ]
  })
  try {
    await page.goto('/menu-intelligence/' + id)
    const panel = page.locator('app-event-timeline-panel')
    const toggle = panel.getByRole('button', { name: 'לוח זמנים לאירוע' })
    const times = panel.locator('.timeline-row input.time-field-text')
    const valuesNow = () => times.evaluateAll((list) => list.map((i) => (i as HTMLInputElement).value))

    await toggle.click()
    await panel.getByRole('button', { name: 'הוסף שלב' }).click()
    await expect.poll(valuesNow).toEqual(['17:00', '19:00', '20:00'])

    await times.first().fill('21:00')
    await times.first().blur()
    await expect.poll(valuesNow).toEqual(['21:00', '19:00', '20:00'])
    await page.screenshot({ path: 'screens/894-1.png' })

    await toggle.click()
    await toggle.click()
    await expect.poll(valuesNow).toEqual(['19:00', '20:00', '21:00'])
  } finally {
    await deleteQaEvent(request, session, id)
  }
})
