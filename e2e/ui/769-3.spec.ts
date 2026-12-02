import { test, expect } from '@playwright/test'
import { signInQa, createQaEvent, deleteQaEvent } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')
const DEFAULTS = ['events', 'event_logistics', 'frontdesk', 'ai_create']

test('769-3: without the menu_design module the menu editor is the plain one', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const headers = { authorization: `Bearer ${session.token}` }
  const business = await (await request.get(`${API}/api/v1/business`, { headers })).json()
  const put = (modules: string[]) =>
    request.put(`${API}/api/v1/admin/businesses/${business._id}/platform`, {
      headers,
      data: { modules, reason: 'e2e 769' }
    })

  let eventId: string | null = null
  try {
    expect((await put(DEFAULTS)).ok()).toBeTruthy()
    eventId = await createQaEvent(request, session, { subtitle: 'כותרת שמורה' })

    await page.goto('/menu-intelligence/' + eventId)
    await expect(page.locator('#menu-focus-name')).toHaveValue(/^E2E /)
    await expect(page.locator('.paper')).not.toHaveClass(/paper--designed/)
    await expect(page.getByTestId('menu-design-switcher')).toHaveCount(0)
    await expect(page.getByPlaceholder('כותרת משנה')).toHaveCount(0)
    await page.screenshot({ path: 'screens/769-3.png' })
  } finally {
    if (eventId) await deleteQaEvent(request, session, eventId)
    await put(DEFAULTS)
  }
})
