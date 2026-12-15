import { test, expect, type Page } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 885, on a seeded slot: the demo tomato product and last month's imported sales show «קובץ המקור», and a click
// opens the file in a new tab or, where file storage is off, says so. Read-only: nothing is changed.
test.use({ viewport: { width: 1280, height: 800 } })

/** A new tab that stays open, or one of the two calm messages (the seeded file resolves at no provider). */
async function expectOpensOrExplains(page: Page): Promise<void> {
  const popup = page.waitForEvent('popup')
  await page.getByTestId('source-file-button').first().click()
  const tab = await popup
  const message = page.getByText(/שמירת קבצים כבויה כאן|לא הצלחנו לפתוח את הקובץ/)
  await expect(async () => {
    expect((await message.count()) > 0 || (!tab.isClosed() && tab.url() !== 'about:blank')).toBe(true)
  }).toPass()
  if (!tab.isClosed()) await tab.close()
}

test('885-1: the product and the sales month open the file they came from', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const api = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')
  const res = await request.get(`${api}/api/v1/data/products`, {
    headers: { authorization: `Bearer ${session.token}` }
  })
  const body = await res.json()
  const products: { _id: string; nameHebrew: string; sourceFileId?: string }[] = Array.isArray(body)
    ? body
    : (body.data ?? body.items ?? [])
  const tomato = products.find((p) => p.nameHebrew === 'עגבנייה' && p.sourceFileId)
  expect(tomato, 'the seeded product with a source file').toBeTruthy()

  await page.goto(`/inventory/edit/${tomato!._id}`)
  await expect(page.getByTestId('source-file-button')).toHaveText('קובץ המקור')
  await expectOpensOrExplains(page)

  const now = new Date()
  const last = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const month = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}`
  await page.goto(`/restaurant-menu/sales?month=${month}`)
  await expect(page.getByTestId('source-file-button').first()).toHaveText('קובץ המקור')
  await expectOpensOrExplains(page)
  await page.screenshot({ path: 'screens/885-1.png', fullPage: true })
})
