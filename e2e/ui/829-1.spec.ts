import { test, expect } from '@playwright/test'
import { createQaEvent, deleteQaEvent, signInQa } from '../helpers/qa-session'
import type { QaSession } from '../helpers/qa-session'

test.describe('829-1: the quote card creates version 1', () => {
  let session: QaSession
  const ids: string[] = []

  test.afterAll(async ({ request }) => {
    for (const id of ids) await deleteQaEvent(request, session, id)
  })

  test('829-1: "צור הצעת מחיר" lists "גרסה 1"', async ({ page, context, request }) => {
    session = await signInQa(context)
    ids.push(await createQaEvent(request, session, { pricePerGuest: 118 }))
    await page.goto(`/menu-intelligence/${ids[0]}`)
    await page.getByRole('button', { name: 'צור הצעת מחיר' }).click()
    await expect(page.getByText('גרסה 1').first()).toBeVisible()
    await page.screenshot({ path: 'screens/829-1.png' })
  })
})
