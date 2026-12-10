import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

interface DemoProduct {
  _id: string
  purchaseOptions: { unitSymbol?: string }[]
}

test('888-1: one height for suppliers and barcode, and a barcode error that moves nothing', async ({
  page,
  context,
  request
}) => {
  const session = await signInQa(context)
  const headers = { authorization: `Bearer ${session.token}` }
  const response = await request.get(`${API}/api/v1/data/products`, { headers })
  const products = (await response.json()) as DemoProduct[]
  const product = products.find((p) => p.purchaseOptions.some((o) => o.unitSymbol))!

  await page.goto(`/inventory/edit/${product._id}`)
  const row = page.locator('.scaling-box').first()
  const fields = row.locator('[data-testid="unit-extra-fields"]')
  const chip = row.locator('[data-testid="unit-extra-chip"]')
  await expect(chip).toBeAttached()
  if (!(await chip.isChecked())) await row.locator('label:has([data-testid="unit-extra-chip"])').click()
  await expect(fields).toBeVisible()

  const suppliers = fields.locator('.custom-multi-select-trigger')
  const barcode = fields.locator('input#unit-barcode-0')
  const heights = [(await suppliers.boundingBox())!.height, (await barcode.boundingBox())!.height]
  // An existing product may list several suppliers: the box then grows, and is never lower than the barcode box.
  const chips = await suppliers.locator('.c-chip').count()
  if (chips <= 1) expect(Math.abs(heights[0] - heights[1])).toBeLessThan(1)
  else expect(heights[0]).toBeGreaterThanOrEqual(heights[1] - 1)

  const quantity = row.locator('.row-qty input')
  await barcode.fill('')
  const before = (await quantity.boundingBox())!.y
  await barcode.fill('12')
  await expect(fields.locator('.c-field-error')).toBeVisible()
  expect((await quantity.boundingBox())!.y).toBeCloseTo(before, 0)
  await page.screenshot({ path: 'screens/888-1.png', fullPage: true })
})
