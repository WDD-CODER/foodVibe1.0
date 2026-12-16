import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

interface DemoProduct {
  _id: string
  nameHebrew: string
  sources?: { supplierId?: string; price?: number }[]
  purchaseOptions?: { unitSymbol?: string; supplierIds?: string[] }[]
}
interface DemoRecipe {
  _id: string
  ingredients?: { referenceId?: string; type?: string; unit?: string }[]
}

// Plan 889 (C5): picking the supplier that sells rice in a sack moves the line to the sack and re-costs it.
test('889-1: picking the sack supplier switches the line to «שק» and changes the cost', async ({
  page,
  context,
  request
}) => {
  const session = await signInQa(context)
  const headers = { authorization: `Bearer ${session.token}` }
  const products = (await (await request.get(`${API}/api/v1/data/products`, { headers })).json()) as DemoProduct[]
  // Plan 909: rice is used by a dish (שוק עוף עם אורז), and the builder opens dishes and preparations alike.
  const recipes = [
    ...((await (await request.get(`${API}/api/v1/data/recipes`, { headers })).json()) as DemoRecipe[]),
    ...((await (await request.get(`${API}/api/v1/data/dishes`, { headers })).json()) as DemoRecipe[])
  ]

  const priced = (p: DemoProduct) => [
    ...new Set((p.sources ?? []).filter((s) => s.supplierId && (s.price ?? 0) > 0).map((s) => s.supplierId))
  ]
  const sackOf = (p: DemoProduct) =>
    (p.purchaseOptions ?? []).find(
      (o) => o.unitSymbol === 'שק' && (o.supplierIds ?? []).some((id) => priced(p).includes(id))
    )
  const isRice = (p: DemoProduct) => p.nameHebrew.includes('אורז')
  const candidates = products.filter((p) => priced(p).length >= 2 && sackOf(p))
  const rice = candidates.find(isRice) ?? candidates[0]
  expect(rice, 'demo data: a product (rice) with two priced suppliers, one selling it in a sack').toBeTruthy()
  const recipe = recipes.find((r) =>
    (r.ingredients ?? []).some((i) => i.referenceId === rice._id && i.type === 'product' && i.unit !== 'שק')
  )
  expect(recipe, 'demo data: a recipe that uses that product in another unit').toBeTruthy()

  await page.goto(`/recipe-builder/${recipe!._id}`)
  const line = page.locator('.ingredient-grid-row').filter({ hasText: rice.nameHebrew }).first()
  // The builder first loads the whole kitchen (the «רגע, מכינים הכל...» loader), which can take more than 5 s.
  await expect(line).toBeVisible({ timeout: 30_000 })
  const cost = line.locator('.col-cost .cost-value')
  const costBefore = (await cost.textContent())?.trim()

  await line.locator('.supplier-picker__btn').click()
  const sackSupplier = sackOf(rice)!.supplierIds!.find((id) => priced(rice).includes(id))!
  // The sack supplier's row carries its own unit text.
  await page
    .locator('.supplier-picker__row')
    .filter({ has: page.locator('.supplier-picker__unit', { hasText: 'שק' }) })
    .first()
    .click()
  expect(sackSupplier).toBeTruthy()

  const unitCell = line.locator('.col-unit')
  await expect
    .poll(async () => {
      const input = unitCell.locator('input')
      const value = (await input.count()) ? await input.first().inputValue() : ''
      return `${value} ${(await unitCell.textContent()) ?? ''}`
    })
    .toContain('שק')
  await expect(cost).not.toHaveText(costBefore ?? '')

  await page.screenshot({ path: 'screens/889-1.png', fullPage: false })
})
