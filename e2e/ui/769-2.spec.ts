import { test, expect } from '@playwright/test'
import { signInQa, createQaEvent, deleteQaEvent } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')
const DEFAULTS = ['events', 'event_logistics', 'frontdesk', 'ai_create']

test('769-2: the subtitle and the bottom note are saved with the menu', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const headers = { authorization: `Bearer ${session.token}` }
  const business = await (await request.get(`${API}/api/v1/business`, { headers })).json()
  const put = (modules: string[]) =>
    request.put(`${API}/api/v1/admin/businesses/${business._id}/platform`, {
      headers,
      data: { modules, reason: 'e2e 769' }
    })

  const subtitle = 'ערב קיץ בגינה'
  const note = 'המחירים כוללים מע"מ'
  let eventId: string | null = null
  try {
    expect((await put(['events', 'menu_design'])).ok()).toBeTruthy()
    eventId = await createQaEvent(request, session)

    await page.goto('/menu-intelligence/' + eventId)
    // The stored name shows once the menu has loaded; typing earlier would be overwritten.
    await expect(page.locator('#menu-focus-name')).toHaveValue(/^E2E /)
    await page.getByPlaceholder('כותרת משנה').fill(subtitle)
    await page.getByPlaceholder('הערה בתחתית התפריט').fill(note)
    await page.locator('.pill--save').click()
    await expect(page).toHaveURL(/\/menu-library/)

    await page.goto('/menu-intelligence/' + eventId)
    await expect(page.getByPlaceholder('כותרת משנה')).toHaveValue(subtitle)
    await expect(page.getByPlaceholder('הערה בתחתית התפריט')).toHaveValue(note)
    await page.screenshot({ path: 'screens/769-2.png', fullPage: true })
  } finally {
    if (eventId) await deleteQaEvent(request, session, eventId)
    await put(DEFAULTS)
  }
})
