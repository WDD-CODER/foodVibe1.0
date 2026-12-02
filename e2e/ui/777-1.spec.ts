import { test, expect } from '@playwright/test'
import { signInQa, createQaEvent, deleteQaEvent } from '../helpers/qa-session'
import { newDesign } from '../../shared/schemas/menu-design/menu-base-templates'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')
const DEFAULTS = ['events', 'event_logistics', 'frontdesk', 'ai_create']
/** A public sample picture, cut to the shape of an A4 page. */
const PICTURE = 'https://res.cloudinary.com/demo/image/upload/c_fill,w_848,h_1200/sample.jpg'

/** A menu section of `count` dishes written by hand (no recipe behind them). */
const sections = (count: number) => [
  {
    _id: 'e2e-777',
    name: 'starters',
    sortOrder: 1,
    items: Array.from({ length: count }, (_, at) => ({
      recipeId: '',
      recipeType: 'dish',
      derivedPortions: 0,
      unlinkedName: `מנה ${at + 1}`
    }))
  }
]

test('777-1: the picture stays on a long sheet and the bottom note stays at the bottom edge', async ({
  page,
  context,
  request
}) => {
  const session = await signInQa(context)
  const headers = { authorization: `Bearer ${session.token}` }
  const business = await (await request.get(`${API}/api/v1/business`, { headers })).json()
  const put = (modules: string[]) =>
    request.put(`${API}/api/v1/admin/businesses/${business._id}/platform`, {
      headers,
      data: { modules, reason: 'e2e 777' }
    })
  const setDefault = (designId: string) =>
    request.put(`${API}/api/v1/business/menu-design-default`, { headers, data: { designId } })

  const sheet = page.locator('.paper')
  const measure = () =>
    sheet.evaluate((paper) => {
      const style = getComputedStyle(paper)
      const box = paper.getBoundingClientRect()
      const note = paper.querySelector('[data-testid="menu-bottom-note"]')!.getBoundingClientRect()
      return {
        picture: style.borderImageSource,
        height: box.height,
        gap: box.bottom - note.bottom,
        padding: parseFloat(style.paddingBottom)
      }
    })

  let designId: string | null = null
  let eventId: string | null = null
  try {
    expect((await put(['events', 'menu_design'])).ok()).toBeTruthy()
    const created = await request.post(`${API}/api/v1/data/menuDesigns`, {
      headers,
      data: {
        ...newDesign(),
        name: `עיצוב תמונה ${Date.now()}`,
        background: { kind: 'image', imageUrl: PICTURE, imageFit: 'cover', veil: 0.3 }
      }
    })
    expect(created.ok()).toBeTruthy()
    designId = ((await created.json()) as { _id: string })._id
    expect((await setDefault(designId)).ok()).toBeTruthy()
    eventId = await createQaEvent(request, session, { sections: sections(2), bottomNote: 'המחירים כוללים מע"מ' })

    await page.goto('/menu-intelligence/' + eventId)
    await expect(sheet).toHaveClass(/paper--picture/)
    await expect(page.getByText('מנה 2', { exact: true })).toBeVisible()
    await page.waitForLoadState('networkidle')
    const short = await measure()
    await sheet.screenshot({ path: 'screens/777-1a.png' })

    const longer = await request.put(`${API}/api/v1/data/menuEvents/${eventId}`, {
      headers,
      data: { sections: sections(27) }
    })
    expect(longer.ok()).toBeTruthy()
    await page.reload()
    await expect(page.getByText('מנה 27', { exact: true })).toBeVisible()
    await page.waitForLoadState('networkidle')
    const long = await measure()
    await sheet.screenshot({ path: 'screens/777-1b.png' })

    for (const seen of [short, long]) {
      expect(seen.picture).toContain(PICTURE)
      expect(seen.gap).toBeGreaterThanOrEqual(0)
      expect(seen.gap).toBeLessThanOrEqual(seen.padding + 1)
    }
    expect(long.height).toBeGreaterThan(short.height)
  } finally {
    if (eventId) await deleteQaEvent(request, session, eventId)
    // The business keeps the default it had; only what this run created is removed.
    const previous: string | undefined = business.menuDesign?.defaultDesignId
    if (previous) await setDefault(previous)
    if (designId) await request.delete(`${API}/api/v1/data/menuDesigns/${designId}?permanent=true`, { headers })
    await put(DEFAULTS)
  }
})
