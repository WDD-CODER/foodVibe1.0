import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 880, on a seeded slot: finished events stay listed with «בוצע», open payments show in the header, and at 390px
// each calendar event is a named chip tall enough to tap. Read-only: nothing is changed.
test.use({ viewport: { width: 1280, height: 800 } })

const OPEN = 'דמו — אירוע שבוצע עם יתרה'
const PAID = 'דמו — אירוע שבוצע ושולם'

test('880-1: done events stay listed, open payments are in the header, calendar chips are named', async ({
  page,
  context,
  request
}) => {
  const session = await signInQa(context)
  const rows = page.locator('.c-list-row')
  const open = rows.filter({ hasText: OPEN })
  const paid = rows.filter({ hasText: PAID })

  await page.goto('/menu-library')
  await expect(open.locator('.done-chip')).toHaveText('בוצע')
  await expect(paid.locator('.done-chip')).toHaveText('בוצע')

  await page.locator('.open-balances-btn').click()
  await expect(open).toHaveCount(1)
  await expect(paid).toHaveCount(0)

  await page.goto('/dashboard')
  await page.getByTestId('header-open-balances').click()
  await expect(page).toHaveURL(/\/menu-library\?.*balances=1/)
  await expect(page.locator('.open-balances-btn')).toHaveAttribute('aria-pressed', 'true')
  await expect(open).toHaveCount(1)
  await expect(paid).toHaveCount(0)

  const api = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')
  const res = await request.get(`${api}/api/v1/data/menuEvents`, {
    headers: { authorization: `Bearer ${session.token}` }
  })
  const body = await res.json()
  const events: { _id: string; name: string; eventDate: string }[] = Array.isArray(body)
    ? body
    : (body.data ?? body.items ?? [])
  const event = events.find((e) => e.name === OPEN)
  expect(event, 'the seeded past event').toBeTruthy()

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/events-calendar?view=month&date=${event!.eventDate}`)
  const chip = page.locator('a.cal-pill').filter({ hasText: OPEN })
  await expect(chip).toBeVisible()
  await expect(chip.locator('.cal-pill-name')).toBeVisible()
  expect((await chip.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await page.screenshot({ path: 'screens/880-1.png', fullPage: true })

  await chip.click()
  await expect(page).toHaveURL(new RegExp(`/menu-intelligence/${event!._id}`))
})
