import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 891, on a seeded slot: two invoice files chosen together give two sections, each with its own header. The
// read and the AI name match are answered here, so no live AI call is made. Read-only: nothing is saved.
test.use({ viewport: { width: 1280, height: 800 } })

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWmjHQAAAABJRU5ErkJggg==',
  'base64'
)

const answer = (n: number) => ({
  header: { supplierName: `ספק ${n}`, invoiceNumber: `891-${n}`, invoiceDate: '2026-12-01' },
  supplier: { supplierKey: `name:ספק ${n}` },
  rows: [
    {
      name: `מוצר בדיקה ${n}`,
      baseUnit: 'kg',
      price: 5 + n,
      purchaseUnit: null,
      purchaseQty: null,
      category: null,
      needsReview: false,
      duplicate: false
    }
  ],
  printed: [],
  truncated: false,
  draftId: null,
  fileId: null
})

test('891-1: two invoices chosen together are reviewed on one screen, each with its own header', async ({
  page,
  context
}) => {
  await signInQa(context)
  let reads = 0
  await page.route('**/api/v1/ai/invoices/read', (route) => route.fulfill({ json: answer(++reads) }))
  await page.route('**/api/v1/ai/match-product-names', (route) => route.fulfill({ json: { matches: [] } }))

  await page.goto('/inventory/import')
  await page.getByTestId('import-photo-upload-input').setInputFiles([
    { name: 'invoice-one.png', mimeType: 'image/png', buffer: PIXEL },
    { name: 'invoice-two.png', mimeType: 'image/png', buffer: PIXEL }
  ])

  const sections = page.getByTestId('batch-section')
  await expect(sections).toHaveCount(2)
  await expect(sections.nth(0).getByRole('heading', { name: 'פרטי החשבונית' })).toBeVisible()
  await expect(sections.nth(1).getByRole('heading', { name: 'פרטי החשבונית' })).toBeVisible()
  await expect(page.getByTestId('batch-summary')).toContainText('2 חשבוניות')
  await page.screenshot({ path: 'screens/891-1.png', fullPage: true })
})
