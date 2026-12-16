import { test, expect, type Page, type Locator } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

const backgrounds = (row: Locator): Promise<string[]> =>
  row.locator('.c-list-body-cell').evaluateAll((cells) => cells.map((c) => getComputedStyle(c).backgroundColor))

/** Each product row is display:contents, so a row is found through its name cell. */
const rowOf = (page: Page, name: string): Locator =>
  page.locator('.product-grid-row').filter({ has: page.locator('.name-text', { hasText: name }) })

// Plan 902: a visible, even row hover; an unfinished row is one colour (the carousel cell too); a long name shows on
// two smaller lines inside the same row height. Two throwaway products are made through the API and deleted again.
test('902-1: row hover, one tint for an unfinished row, two-line names', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const headers = { authorization: `Bearer ${session.token}` }
  const suppliers = (await (await request.get(`${API}/api/v1/data/suppliers`, { headers })).json()) as { _id: string }[]
  const tag = `בדיקה 902 ${Date.now()}`
  const base = { baseUnit: 'kg', purchaseOptions: [], yieldFactor: 1, allergens: [], minStockLevel: 0, expiryDaysDefault: 0 }
  const shortName = `${tag} קצר`
  const longName = `${tag} מוצר עם שם ארוך מאוד שלא נכנס בשורה אחת של הרשימה בטלפון בכלל`
  const made: string[] = []
  const create = async (data: object): Promise<void> => {
    const res = await request.post(`${API}/api/v1/data/products`, { headers, data })
    expect(res.status()).toBe(201)
    made.push(((await res.json()) as { _id: string })._id)
  }
  await create({ ...base, nameHebrew: shortName, categories: ['vegetables'], sources: [{ supplierId: suppliers[0]._id, price: 5 }] })
  // No category: an unfinished row.
  await create({ ...base, nameHebrew: longName, categories: [], sources: [] })

  try {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/inventory/list')
    await page.locator('#product-search').fill(tag)
    const short = rowOf(page, shortName)
    const unfinished = rowOf(page, longName)
    await expect(short.locator('.c-list-body-cell').first()).toBeVisible({ timeout: 30_000 })

    // Resting cells, then the same row hovered: one background in every cell, different from the resting one.
    await page.mouse.move(0, 0)
    const resting = await backgrounds(short)
    await short.locator('.name-text').hover()
    await expect.poll(async () => new Set(await backgrounds(short)).size).toBe(1)
    const hovered = await backgrounds(short)
    expect(hovered[0]).not.toBe(resting[0])

    // The unfinished row: one tint in every cell, the carousel cell included.
    await page.mouse.move(0, 0)
    const tint = await backgrounds(unfinished)
    expect(tint.length).toBeGreaterThan(2)
    expect(new Set(tint).size, tint.join(' | ')).toBe(1)
    expect(tint[0]).not.toBe(resting[0])

    // Phone: the long name is on at most two lines, and its row is as tall as the short one's.
    await page.setViewportSize({ width: 375, height: 800 })
    const longText = unfinished.locator('.name-text')
    await expect(longText).toHaveClass(/is-two-lines/)
    const lines = await longText.evaluate((el) => {
      const style = getComputedStyle(el)
      return Math.round(el.getBoundingClientRect().height / parseFloat(style.lineHeight))
    })
    expect(lines).toBeLessThanOrEqual(2)
    const height = async (row: Locator) => (await row.locator('.col-name').boundingBox())!.height
    expect(Math.abs((await height(unfinished)) - (await height(short)))).toBeLessThan(1)
    await page.screenshot({ path: 'screens/902-1.png', fullPage: false })
  } finally {
    for (const id of made) await request.delete(`${API}/api/v1/data/products/${id}`, { headers })
  }
})
