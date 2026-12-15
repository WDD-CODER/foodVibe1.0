import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

interface DemoProduct {
  _id: string
  nameHebrew: string
  baseUnit: string
  purchaseOptions: { barcode?: string }[]
  pendingUnits?: unknown[]
}

test('881-1: suppliers and barcode of a purchase unit, and a new unit on the import', async ({
  page,
  context,
  request
}) => {
  const session = await signInQa(context)
  const headers = { authorization: `Bearer ${session.token}` }
  const response = await request.get(`${API}/api/v1/data/products`, { headers })
  const products = (await response.json()) as DemoProduct[]
  const withBarcode = products.find((p) => p.purchaseOptions.some((o) => o.barcode))!
  const waiting = products.find((p) => p.pendingUnits?.length)!
  const byWeight = products.find((p) => p.baseUnit === 'kg')!

  await page.goto(`/inventory/edit/${withBarcode._id}`)
  const chip = page.locator('label:has([data-testid="unit-extra-chip"])').first()
  const fields = page.locator('[data-testid="unit-extra-fields"]')
  await expect(fields).toBeVisible()
  await chip.click()
  await expect(fields).toBeHidden()
  await chip.click()
  await expect(page.locator('[data-testid="unit-extra-chip"]').first()).toBeChecked()
  await expect(fields).toBeVisible()

  await page.route('**/api/v1/ai/parse-price-list', (route) =>
    route.fulfill({
      json: {
        rows: [
          {
            name: byWeight.nameHebrew,
            baseUnit: 'unit',
            price: 30,
            purchaseUnit: null,
            purchaseQty: null,
            category: null,
            needsReview: false,
            duplicate: false
          }
        ],
        truncated: false
      }
    })
  )
  await page.goto('/inventory/import')
  await expect(page.locator('[data-testid="pending-units"]')).toContainText(waiting.nameHebrew)
  await page.locator('[data-testid="import-text"]').fill(`${byWeight.nameHebrew} 30`)
  await page.locator('[data-testid="import-parse"]').click()
  await expect(page.locator('[data-testid="import-new-unit"]')).toContainText('יחידה חדשה לרכישה')
  await page.screenshot({ path: 'screens/881-1.png', fullPage: true })
})
