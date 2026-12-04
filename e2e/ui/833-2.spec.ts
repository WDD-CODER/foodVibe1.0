import { test, expect } from '@playwright/test'
import { createQaEvent, deleteQaEvent, signInQa } from '../helpers/qa-session'
import type { QaSession } from '../helpers/qa-session'

test.describe('833-2: two events on one day are flagged as a clash', () => {
  let session: QaSession
  const ids: string[] = []

  test.afterAll(async ({ request }) => {
    for (const id of ids) await deleteQaEvent(request, session, id)
  })

  test('833-2: the week view shows "התנגשות"', async ({ page, context, request }) => {
    session = await signInQa(context)
    const day = '2031-06-15'
    ids.push(await createQaEvent(request, session, { eventDate: day }))
    ids.push(await createQaEvent(request, session, { eventDate: day }))
    await page.goto(`/events-calendar?view=week&date=${day}`)
    await expect(page.getByText('התנגשות').first()).toBeVisible()
    await page.screenshot({ path: 'screens/833-2.png' })
  })
})
