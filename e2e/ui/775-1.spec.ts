import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')
const DEFAULTS = ['events', 'event_logistics', 'frontdesk', 'ai_create']

/** A real 1×1 PNG: each picture the stubbed AI answers. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const UPLOADED = 'https://res.cloudinary.com/demo/image/upload/e2e-775-picked.png'

/** One picture with its design, written here so the test does not depend on the app's base looks. */
const choice = (title: string) => ({
  image: { mimeType: 'image/png', base64: PNG },
  draft: {
    baseTemplate: 'classic',
    fonts: { title: 'Suez One', section: 'Frank Ruhl Libre', dish: 'Heebo' },
    colors: { page: '#fbf7ee', text: '#2b2a28', title, section: '#7a5a2f', accent: '#b08d4a', border: '#b08d4a' },
    background: {
      kind: 'image',
      imageUrl: 'https://res.cloudinary.com/pending-upload/menu-background',
      imageFit: 'cover',
      veil: 0
    },
    frame: { style: 'none', width: 1, inset: 'normal' },
    divider: 'none',
    logo: { size: 'm', placement: 'top' },
    layout: { align: 'center', density: 'normal', titleSize: 'm', sectionSize: 'm', dishSize: 'm' },
    fixedTexts: {},
    origin: 'ai'
  }
})

test('775-1: a description gives two pictures, and the picked one becomes the preview background', async ({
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
      data: { modules, reason: 'e2e 775' }
    })
  try {
    expect((await put(['events', 'menu_design'])).ok()).toBeTruthy()
    // No model call and no real upload: both answers are fixed here, and so is the uploaded picture itself.
    await page.route('**/api/v1/ai/menu-design/from-words', (route) =>
      route.fulfill({ json: { choices: [choice('#1d4ed8'), choice('#b91c1c')] } })
    )
    await page.route('https://api.cloudinary.com/**', (route) => route.fulfill({ json: { secure_url: UPLOADED } }))
    await page.route(UPLOADED, (route) => route.fulfill({ contentType: 'image/png', body: Buffer.from(PNG, 'base64') }))
    await page.goto('/menu-design/new')
    const panel = page.locator('app-menu-design-ai-panel')
    await expect(panel.getByText('מהתפריט שלי', { exact: true }).first()).toBeVisible()
    await expect(panel.getByText('תיארו במילים', { exact: true }).first()).toBeVisible()
    await expect(panel.getByText('קישור')).toHaveCount(0)
    await expect(page.getByTestId('menu-design-fine-tune')).toHaveAttribute('aria-expanded', 'false')

    await panel.getByText('תיארו במילים', { exact: true }).first().click()
    await panel.locator('textarea').fill('כפרי, חם, עץ')
    await panel.getByTestId('menu-design-ai-suggest').click()
    const choices = page.getByTestId('menu-design-ai-choice')
    await expect(choices).toHaveCount(2)
    for (let i = 0; i < 2; i++) await expect(choices.nth(i).locator('img')).toBeVisible()
    await choices.nth(1).getByRole('button', { name: 'בחירה' }).click()

    await expect(choices).toHaveCount(0)
    const preview = page.frameLocator('.menu-designer__preview iframe')
    await expect(preview.locator('.md-bg')).toHaveCSS('background-image', new RegExp('e2e-775-picked\\.png'))
    await expect(page.locator('.menu-designer__preview iframe')).toHaveAttribute('srcdoc', /--md-title: #b91c1c/)
    await page.screenshot({ path: 'screens/775-1.png' })
  } finally {
    await put(DEFAULTS)
  }
})
