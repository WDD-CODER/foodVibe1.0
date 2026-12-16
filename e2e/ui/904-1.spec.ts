import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

// Plan 904: the product form's price history button opens the history in a popup over the form; the address stays
// on the form and Escape closes the popup with the focus back on the button.
test('904-1: price history opens in a popup over the product form', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const res = await request.get(`${API}/api/v1/data/products`, { headers: { authorization: `Bearer ${session.token}` } })
  const body = await res.json()
  const products: { _id: string; supplierIds?: string[] }[] = Array.isArray(body)
    ? body
    : (body.data ?? body.items ?? [])
  const id = (products.find((p) => p.supplierIds?.length) ?? products[0])?._id
  expect(id).toBeTruthy()

  await page.route('**/api/v1/price-history**', (route) =>
    route.fulfill({
      json: [
        { supplierId: 's1', price: 12, prevPrice: 10, changePct: 20, at: 1_764_000_000_000, source: 'manual' },
        { supplierId: 's1', price: 10, prevPrice: 9, changePct: 11.1, at: 1_763_000_000_000, source: 'import' }
      ]
    })
  )
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(`/inventory/edit/${id}`)
  const button = page.getByTestId('price-history-link')
  await button.click({ timeout: 30_000 })

  const dialog = page.getByRole('dialog', { name: 'היסטוריית מחירים' })
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('[data-testid="price-history-row"]')).toHaveCount(2)
  await expect(page).toHaveURL(new RegExp(`/inventory/edit/${id}`))
  await page.screenshot({ path: 'screens/904-1.png', fullPage: false })

  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(new RegExp(`/inventory/edit/${id}`))
  await expect(button).toBeFocused()
})
