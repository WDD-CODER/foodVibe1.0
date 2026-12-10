import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 891, on a seeded slot: two invoice photos chosen together are read one call each and reviewed on one screen,
// a section per invoice. The read route is stubbed (no demo invoice photos exist, and a live AI call is not
// repeatable); each call answers a different invoice. Nothing is saved.
test.use({ viewport: { width: 1280, height: 800 } })

/** A 1×1 PNG: small and decodable, so the page can shrink it before sending. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
)

const answer = (supplierName: string, invoiceNumber: string, line: string) => ({
  header: { supplierName, invoiceNumber, invoiceDate: '2026-12-01' },
  supplier: { supplierKey: `name:${supplierName}` },
  rows: [
    {
      name: line,
      baseUnit: 'kg',
      price: 5,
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

test('891-1: two invoices chosen together show two sections and the sum line', async ({ page, context }) => {
  await signInQa(context)
  const answers = [answer('ספק בדיקה א', 'T-891-A', 'בצל בדיקה'), answer('ספק בדיקה ב', 'T-891-B', 'גזר בדיקה')]
  let reads = 0
  await page.route('**/ai/invoices/read', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(answers[reads++ % 2]) })
  )
  await page.route('**/ai/match-product-names', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ matches: [] }) })
  )

  await page.goto('/inventory/import')
  await page.getByTestId('import-photo-upload-input').setInputFiles([
    { name: 'invoice-a.png', mimeType: 'image/png', buffer: PNG },
    { name: 'invoice-b.png', mimeType: 'image/png', buffer: PNG }
  ])

  const sections = page.getByTestId('batch-section')
  await expect(sections).toHaveCount(2)
  await expect(sections.nth(0).getByText('פרטי החשבונית')).toBeVisible()
  await expect(sections.nth(1).getByText('פרטי החשבונית')).toBeVisible()
  await expect(page.getByTestId('batch-sum')).toContainText('2 חשבוניות')
  expect(reads).toBe(2)
  await page.screenshot({ path: 'screens/891-1.png', fullPage: true })
})
