import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 891: two invoices chosen together are read one by one and reviewed on one screen. The read is stubbed.
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
)

const answer = (supplierName: string, invoiceNumber: string, name: string) => ({
  header: { supplierName, invoiceNumber, invoiceDate: '2026-12-01' },
  supplier: { supplierKey: `name:${supplierName}` },
  rows: [
    {
      name,
      baseUnit: 'kg',
      price: 12,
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

test('891-1: two invoices chosen together get a section each and a sum line', async ({ page, context }) => {
  await signInQa(context)
  let reads = 0
  await page.route('**/api/v1/ai/invoices/read', (route) => {
    reads += 1
    return route.fulfill({
      json:
        reads === 1
          ? answer('ספק בדיקה א', '8911', 'מוצר בדיקה 891 א')
          : answer('ספק בדיקה ב', '8912', 'מוצר בדיקה 891 ב')
    })
  })

  await page.goto('/inventory/import')
  await page.locator('[data-testid="import-photo-upload-input"]').setInputFiles([
    { name: 'invoice-891-a.png', mimeType: 'image/png', buffer: PIXEL },
    { name: 'invoice-891-b.png', mimeType: 'image/png', buffer: PIXEL }
  ])

  const sections = page.locator('[data-testid="batch-section"]')
  await expect(sections).toHaveCount(2)
  await expect(sections.nth(0).getByRole('heading', { name: 'פרטי החשבונית' })).toBeVisible()
  await expect(sections.nth(1).getByRole('heading', { name: 'פרטי החשבונית' })).toBeVisible()
  await expect(page.locator('[data-testid="batch-summary"]')).toContainText('2 חשבוניות')
  await page.screenshot({ path: 'screens/891-1.png', fullPage: true })
})
