import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')
const DEFAULTS = ['events', 'event_logistics', 'frontdesk', 'ai_create']

/** A real 1×1 PNG: the picture the chef uploads and the "cleaned" picture the stubbed AI answers. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const UPLOADED = 'https://res.cloudinary.com/demo/image/upload/e2e-773-cleaned.png'

/** A complete design, written here so the test does not depend on the app's base looks. */
const draft = {
  baseTemplate: 'classic',
  fonts: { title: 'suez-one', section: 'frank-ruhl-libre', dish: 'heebo' },
  colors: {
    page: '#fbf7ee',
    text: '#2b2a28',
    title: '#8a1c1c',
    section: '#7a5a2f',
    accent: '#b08d4a',
    border: '#b08d4a'
  },
  background: {
    kind: 'image',
    imageUrl: 'https://res.cloudinary.com/pending-upload/menu-background',
    imageFit: 'cover',
    veil: 0
  },
  frame: { style: 'none', width: 1, inset: 'normal' },
  divider: 'none',
  logo: { size: 'm', placement: 'top' },
  layout: { align: 'center', density: 'normal', titleSize: 'l', sectionSize: 'm', dishSize: 'm' },
  fixedTexts: {},
  origin: 'ai'
}

test('773-1: my own menu picture becomes the background under the sample menu', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const headers = { authorization: `Bearer ${session.token}` }
  const business = await (await request.get(`${API}/api/v1/business`, { headers })).json()
  const put = (modules: string[]) =>
    request.put(`${API}/api/v1/admin/businesses/${business._id}/platform`, {
      headers,
      data: { modules, reason: 'e2e 773' }
    })
  try {
    expect((await put(['events', 'menu_design'])).ok()).toBeTruthy()
    // No model call and no real upload: both answers are fixed here, and so is the uploaded picture itself.
    await page.route('**/api/v1/ai/menu-design/from-image', (route) =>
      route.fulfill({ json: { image: { mimeType: 'image/png', base64: PNG }, draft } })
    )
    await page.route('https://api.cloudinary.com/**', (route) => route.fulfill({ json: { secure_url: UPLOADED } }))
    await page.route(UPLOADED, (route) => route.fulfill({ contentType: 'image/png', body: Buffer.from(PNG, 'base64') }))
    await page.goto('/menu-design/new?base=classic')
    const panel = page.locator('app-menu-design-ai-panel')
    await panel.getByText('מהתפריט שלי', { exact: true }).first().click()
    await panel.locator('input[data-upload="own-menu"]').setInputFiles({
      name: 'my-menu.png',
      mimeType: 'image/png',
      buffer: Buffer.from(PNG, 'base64')
    })
    const preview = page.frameLocator('.menu-designer__preview iframe')
    await expect(preview.locator('.md-bg')).toHaveCSS('background-image', new RegExp('e2e-773-cleaned\\.png'))
    await expect(preview.locator('body')).toContainText('תפריט ערב')
    await page.screenshot({ path: 'screens/773-1.png' })
  } finally {
    await put(DEFAULTS)
  }
})
