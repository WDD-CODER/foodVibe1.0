import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 786: the designs list's rename button opens the shared tooltip on hover, and carries no browser title.
test('786-1: hovering the first design rename button shows the shared tooltip, with no title attribute', async ({
  page,
  context
}) => {
  const session = await signInQa(context)
  // The QA user has no stored design (the built-in plain look has no rename button) and not the menu_design module,
  // and is no platform admin: so the business and the designs list are answered for this page only (nothing is saved).
  const user = session.user as { _id?: string; businessId?: string }
  const NOW = Date.now()
  const design = {
    _id: 'qa786-design',
    schemaVersion: 2,
    businessId: user.businessId ?? 'qa',
    createdBy: user._id ?? 'qa',
    createdAt: NOW,
    updatedAt: NOW,
    name: 'עיצוב בדיקה 786',
    baseTemplate: 'modern',
    fonts: { title: 'Heebo', section: 'Rubik', dish: 'Assistant' },
    colors: { page: '#ffffff', text: '#1f2933', title: '#111827', section: '#0f766e', accent: '#0f766e', border: '#d1d5db' },
    background: { kind: 'color', imageFit: 'cover', veil: 0 },
    frame: { style: 'none', width: 0, inset: 'normal' },
    divider: 'line',
    logo: { size: 's', placement: 'top' },
    layout: { align: 'start', density: 'airy', titleSize: 'l', sectionSize: 'm', dishSize: 'm' },
    fixedTexts: {},
    origin: 'manual'
  }
  await page.route('**/api/v1/business', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    const res = await route.fetch()
    const business = (await res.json()) as { modules?: string[] }
    await route.fulfill({ response: res, json: { ...business, modules: [...(business.modules ?? []), 'menu_design'] } })
  })
  await page.route('**/api/v1/data/menuDesigns', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: [design] }) : route.continue()
  )
  await page.goto('/menu-design')
  const rename = page.getByRole('button', { name: 'שינוי שם' }).first()
  await expect(rename).toBeVisible()
  await expect(rename).not.toHaveAttribute('title', /.*/)
  await rename.hover()
  const tip = page.locator('.c-tooltip')
  await expect(tip).toBeVisible()
  await expect(tip).toContainText('שינוי שם')
  await page.screenshot({ path: 'screens/786-1.png' })
})
