import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test('865-1: the invoices page opens the accounting export dialog', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/data/invoices*', (route) =>
    route.fulfill({
      json: [
        {
          _id: 'inv-865',
          schemaVersion: 2,
          businessId: 'b',
          createdBy: 'u',
          createdAt: 1_763_000_000_000,
          updatedAt: 1_763_000_000_000,
          supplierName: 'ספק בדיקה 865',
          invoiceNumber: 'INV-865',
          invoiceDate: '2026-11-01',
          vatIncluded: true,
          source: 'photo',
          lines: [{ printedName: 'מוצר', lineTotal: 118, price: null, needsReview: false, result: 'created' }]
        }
      ]
    })
  )
  await page.goto('/inventory/invoices')
  await page.locator('[data-testid="invoices-export"]').click()
  await expect(page.locator('[data-testid="export-dialog"]')).toBeVisible()
  await expect(page.getByText('ייצוא לרואה החשבון').first()).toBeVisible()
  await page.screenshot({ path: 'screens/865-1.png' })
})
