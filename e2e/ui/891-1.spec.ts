import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 891, on a seeded slot (demo data): two invoices chosen together are read one call each and shown as two
// sections. The read route is stubbed (no live AI call); each file gets its own header. Nothing is saved.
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

test('891-1: two invoices chosen together get a section each and the sum line counts them', async ({
  page,
  context
}) => {
  await signInQa(context)
  let reads = 0
  await page.route('**/api/v1/ai/invoices/read', (route) => {
    reads += 1
    const body = reads === 1 ? answer('ספק ראשון', 'A-1', 'בצל') : answer('ספק שני', 'B-2', 'גזר')
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  })
  await page.goto('/inventory/import')
  // A tiny valid PNG, twice under two names.
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
    'base64'
  )
  await page.getByTestId('import-photo-upload-input').setInputFiles([
    { name: 'invoice-1.png', mimeType: 'image/png', buffer: png },
    { name: 'invoice-2.png', mimeType: 'image/png', buffer: png }
  ])

  await expect(page.getByTestId('batch-section')).toHaveCount(2)
  await expect(page.getByTestId('batch-section').nth(0).getByText('פרטי החשבונית')).toBeVisible()
  await expect(page.getByTestId('batch-section').nth(1).getByText('פרטי החשבונית')).toBeVisible()
  await expect(page.getByTestId('batch-summary')).toContainText('2 חשבוניות')
  expect(reads).toBe(2)
  await page.screenshot({ path: 'screens/891-1.png', fullPage: true })
})
