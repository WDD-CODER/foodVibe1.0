import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

// Plan 852: the row is added and removed again without saving the event, so no seed data changes.
test('852-1: adding "דני" to "צוות באירוע" shows "משובצים 1"', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const res = await request.get(`${API}/api/v1/data/menuEvents`, {
    headers: { authorization: `Bearer ${session.token}` }
  })
  expect(res.ok()).toBeTruthy()
  const body = await res.json()
  const list: { _id: string; crew?: unknown[] }[] = Array.isArray(body) ? body : (body.data ?? body.items ?? [])
  const event = list.find((e) => !e.crew || e.crew.length === 0) ?? list[0]
  await page.goto(`/menu-intelligence/${event._id}`)

  const panel = page.getByTestId('crew-panel')
  await expect(panel).toBeVisible()
  const rowsBefore = await panel.locator('[data-testid^="crew-row-"]').count()
  await page.getByTestId('crew-add').click()
  const name = page.getByTestId(`crew-name-${rowsBefore}`)
  await name.fill('דני')
  await name.blur()
  await expect(name).toHaveValue('דני')
  await expect(page.getByTestId('crew-assigned')).toContainText(`משובצים ${rowsBefore + 1}`)
  await page.screenshot({ path: 'screens/852-1.png' })

  await page.getByTestId(`crew-remove-${rowsBefore}`).click()
  await expect(page.getByTestId(`crew-row-${rowsBefore}`)).toHaveCount(0)
})
