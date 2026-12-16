import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

interface DemoProduct {
  _id: string
  purchaseOptions: { unitSymbol?: string }[]
}

// Plan 888 (C1, C7): the suppliers box and the barcode box of a purchase unit are one height, and a barcode error
// shows under its field without moving the quantity box.
test('888-1: equal suppliers and barcode boxes; a barcode error moves nothing', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const headers = { authorization: `Bearer ${session.token}` }
  const response = await request.get(`${API}/api/v1/data/products`, { headers })
  const products = (await response.json()) as DemoProduct[]
  const withUnit = products.find((p) => p.purchaseOptions.some((o) => o.unitSymbol))!

  await page.goto(`/inventory/edit/${withUnit._id}`)
  const row = page.locator('.scaling-box').first()
  const chip = row.locator('[data-testid="unit-extra-chip"]')
  const fields = row.locator('[data-testid="unit-extra-fields"]')
  if (!(await chip.isChecked())) await row.locator('label:has([data-testid="unit-extra-chip"])').click()
  await expect(fields).toBeVisible()

  const suppliers = fields.locator('app-custom-multi-select fieldset > button')
  const barcode = fields.locator('input.unit-barcode')
  const suppliersBox = (await suppliers.boundingBox())!
  const barcodeBox = (await barcode.boundingBox())!
  expect(Math.abs(suppliersBox.height - barcodeBox.height)).toBeLessThan(1)

  // Plan 909: positions are read against the row, because typing may scroll the page (a box's y is per viewport).
  const qty = row.locator('.row-qty input')
  const fromRow = async (box: { y: number } | null) => box!.y - (await row.boundingBox())!.y
  const qtyTopBefore = await fromRow(await qty.boundingBox())
  const barcodeTopBefore = await fromRow(barcodeBox)
  await barcode.fill('12')
  await expect(fields.locator('.c-field-error')).toBeVisible()
  expect(Math.abs((await fromRow(await qty.boundingBox())) - qtyTopBefore)).toBeLessThan(1)
  expect(Math.abs((await fromRow(await barcode.boundingBox())) - barcodeTopBefore)).toBeLessThan(1)

  await page.screenshot({ path: 'screens/888-1.png', fullPage: false })
})
