import { test, expect } from '@playwright/test'
import { signInQa, createQaEvent, deleteQaEvent } from '../helpers/qa-session'
import { newDesign } from '../../shared/schemas/menu-design/menu-base-templates'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')
const DEFAULTS = ['events', 'event_logistics', 'frontdesk', 'ai_create']

test('769-1: the menu wears the default design and the chef switches it', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const headers = { authorization: `Bearer ${session.token}` }
  const business = await (await request.get(`${API}/api/v1/business`, { headers })).json()
  const put = (modules: string[]) =>
    request.put(`${API}/api/v1/admin/businesses/${business._id}/platform`, {
      headers,
      data: { modules, reason: 'e2e 769' }
    })
  const setDefault = (designId: string) =>
    request.put(`${API}/api/v1/business/menu-design-default`, { headers, data: { designId } })

  const stamp = Date.now()
  const first = `עיצוב ראשון ${stamp}`
  const second = `עיצוב שני ${stamp}`
  const designs: string[] = []
  let eventId: string | null = null
  try {
    expect((await put(['events', 'menu_design'])).ok()).toBeTruthy()
    for (const name of [first, second]) {
      const res = await request.post(`${API}/api/v1/data/menuDesigns`, { headers, data: { ...newDesign(), name } })
      expect(res.ok()).toBeTruthy()
      designs.push(((await res.json()) as { _id: string })._id)
    }
    expect((await setDefault(designs[0])).ok()).toBeTruthy()
    eventId = await createQaEvent(request, session)

    await page.goto('/menu-intelligence/' + eventId)
    const switcher = page.getByTestId('menu-design-switcher')
    await expect(page.locator('.paper')).toHaveClass(/paper--designed/)
    await expect(switcher).toContainText(first)

    await switcher.click()
    await page.getByRole('option', { name: second }).click()
    await expect(switcher).toContainText(second)
    await page.screenshot({ path: 'screens/769-1.png' })
  } finally {
    if (eventId) await deleteQaEvent(request, session, eventId)
    // The business keeps the default it had; only what this run created is removed.
    const previous: string | undefined = business.menuDesign?.defaultDesignId
    if (previous) await setDefault(previous)
    for (const id of designs) {
      await request.delete(`${API}/api/v1/data/menuDesigns/${id}?permanent=true`, { headers })
    }
    await put(DEFAULTS)
  }
})
