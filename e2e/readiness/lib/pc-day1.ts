// Readiness run (plan 912) — private chef, diary day 1: the products, recipes and number readings (steps 5-8).
// Shared by pc-d01.readiness.ts (fresh business) so the steps can be rehearsed on an existing run business too.
import { expect, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compare, loadTruth } from './truth'
import {
  addNewProduct, addPackUnit, buildRecipe, editExistingProduct, findProductId, log, readProduct, readRecipe, saveRecipe,
  shot, type ProductSpec,
} from './ui'

export const S1 = 'ירקות השוק של מוטי'
export const S2 = 'הקצב של בן-דוד'
export const S3 = 'סיטונאות אלון'
export const S4 = 'דגי הנמל'

export const PRODUCTS: ProductSpec[] = [
  { name: 'עגבניות', price: '8', supplier: S1, supplierSearch: 'ירקות', unit: 'ק"ג', waste: '20', pack: { name: 'ארגז', key: 'crate', qty: '10' } },
  { name: 'בצל', price: '4', supplier: S1, supplierSearch: 'ירקות', unit: 'ק"ג', waste: '20' },
  { name: 'שמן זית', price: '30', supplier: S3, supplierSearch: 'סיטונאות', unit: 'ליטר' },
  { name: 'מלח', price: '3', supplier: S3, supplierSearch: 'סיטונאות', unit: 'ק"ג' },
  { name: 'חזה עוף', price: '40', supplier: S2, supplierSearch: 'הקצב', unit: 'ק"ג', yieldFactor: '0.8' },
  { name: 'אורז בסמטי', price: '10', supplier: S3, supplierSearch: 'סיטונאות', unit: 'ק"ג', pack: { name: 'שק', key: 'sack', qty: '5' } },
  { name: 'שמנת מתוקה', price: '20', supplier: S3, supplierSearch: 'סיטונאות', unit: 'ליטר', pack: { name: 'קרטון', key: 'carton', qty: '6' } },
  { name: 'ביצים', price: '1.2', supplier: S3, supplierSearch: 'סיטונאות', unit: 'יחידה', pack: { name: 'תבנית', key: 'tray', qty: '30' } },
]

/** Steps 5-7: products, recipes, readings. Runs on whichever business the page is signed in to. */
export async function productsRecipesAndReadings(page: Page, token: string, opts: { skipProducts?: boolean } = {}): Promise<Record<string, string | null>> {
  const productIds: Record<string, string> = {}

  log('5. products P01-P08 (edit the starter ones, add the missing ones)')
  for (const p of PRODUCTS) {
    if (!opts.skipProducts) {
      const existing = await findProductId(token, p.name)
      if (existing) await editExistingProduct(page, existing, p)
      else await addNewProduct(page, p)
    }
    const id = await findProductId(token, p.name)
    expect(id, `${p.name} saved`).not.toBeNull()
    productIds[p.name] = id as string
    log(`   product saved: ${p.name}`)
  }
  for (const p of PRODUCTS) {
    if (!p.pack || opts.skipProducts) continue
    await addPackUnit(page, productIds[p.name], p.pack)
    log(`   pack unit saved: ${p.pack.name} on ${p.name}`)
  }

  log('6. recipes: sauce (preparation), salad and chicken dish')
  await buildRecipe(page, 'רוטב עגבניות', false, '2', 'ק"ג', [
    { name: 'עגבניות', kind: 'מוצר', qty: '2.4', unit: 'ק"ג' },
    { name: 'בצל', kind: 'מוצר', qty: '0.32', unit: 'ק"ג' },
    { name: 'שמן זית', kind: 'מוצר', qty: '0.12', unit: 'ליטר' },
  ])
  await shot(page, '06-sauce-built')
  await saveRecipe(page)
  await buildRecipe(page, 'סלט עגבניות ובצל', true, '4', 'מנה', [
    { name: 'עגבניות', kind: 'מוצר', qty: '0.8', unit: 'ק"ג' },
    { name: 'בצל', kind: 'מוצר', qty: '0.16', unit: 'ק"ג' },
    { name: 'שמן זית', kind: 'מוצר', qty: '0.04', unit: 'ליטר' },
  ])
  await shot(page, '07-salad-built')
  await saveRecipe(page)
  await buildRecipe(page, 'חזה עוף ברוטב עגבניות ואורז', true, '4', 'מנה', [
    { name: 'חזה עוף', kind: 'מוצר', qty: '0.8', unit: 'ק"ג' },
    { name: 'רוטב עגבניות', kind: 'מתכון', qty: '0.4', unit: 'ק"ג' },
    { name: 'אורז בסמטי', kind: 'מוצר', qty: '0.32', unit: 'ק"ג' },
    { name: 'שמן זית', kind: 'מוצר', qty: '0.04', unit: 'ליטר' },
  ])
  await shot(page, '08-chicken-built')
  await saveRecipe(page)

  return readDay1(page, token, productIds)
}

/** Step 7: read every day-1 number off the screens (products, recipes, recipe book, settings). */
export async function readDay1(page: Page, token: string, productIds: Record<string, string>): Promise<Record<string, string | null>> {
  const readings: Record<string, string | null> = {}
  log('7. read every day-1 number off the screens')
  const tomato = await readProduct(page, productIds['עגבניות'], '10-product-tomato')
  readings['PC-D01-01'] = tomato.yieldFactor
  readings['PC-D01-03'] = tomato.net
  const onion = await readProduct(page, productIds['בצל'], '11-product-onion')
  readings['PC-D01-04'] = onion.net
  const chicken = await readProduct(page, productIds['חזה עוף'], '12-product-chicken')
  readings['PC-D01-02'] = chicken.waste
  readings['PC-D01-05'] = chicken.net
  const oil = await readProduct(page, productIds['שמן זית'], '13-product-oil')
  readings['PC-D01-06'] = oil.net

  const sauce = await readRecipe(page, token, 'רוטב עגבניות', '14-recipe-sauce')
  ;[readings['PC-D01-07'], readings['PC-D01-08'], readings['PC-D01-09']] = sauce.rows
  readings['PC-D01-10'] = sauce.header

  const salad = await readRecipe(page, token, 'סלט עגבניות ובצל', '15-recipe-salad')
  ;[readings['PC-D01-11'], readings['PC-D01-12'], readings['PC-D01-13']] = salad.rows
  readings['PC-D01-14'] = salad.header
  readings['PC-D01-21'] = salad.volume.replace(/^VOLUME\s*|^נפח\s*/i, '')
  readings['PC-D01-22'] = salad.weight.replace(/^משקל\s*/, '')

  const dish = await readRecipe(page, token, 'חזה עוף ברוטב עגבניות ואורז', '16-recipe-chicken')
  ;[readings['PC-D01-15'], readings['PC-D01-16'], readings['PC-D01-17'], readings['PC-D01-18']] = dish.rows
  readings['PC-D01-19'] = dish.header

  await page.goto('/recipe-book?order=asc&q=' + encodeURIComponent('חזה עוף ברוטב עגבניות ואורז'))
  await page.waitForTimeout(2000)
  const bookText = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['PC-D01-20'] = bookText.match(/חזה עוף ברוטב עגבניות ואורז[^₪]*(₪[\d,]+\.\d\d)/)?.[1] ?? null
  await shot(page, '17-recipe-book-list')

  await page.goto('/settings')
  await page.getByRole('tab', { name: 'הגדרות עסק' }).click()
  await page.waitForTimeout(800)
  const settingsText = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['PC-D01-23'] = settingsText.match(/נוצלו \d+ מתוך \d+ קריאות AI · מתחדש ב-\d\d\/\d\d/)?.[0] ?? null
  await shot(page, '18-settings-usage')
  return readings
}

export function compareAndWrite(readings: Record<string, string | null>, suffix: string, evidenceDir: string): void {
  const results = compare(loadTruth('D01'), readings)
  mkdirSync(evidenceDir, { recursive: true })
  writeFileSync(join(evidenceDir, 'readings-and-results.json'), JSON.stringify({ suffix, readings, results }, null, 2))
  const bad = results.filter((r) => r.result !== 'pass')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS pc-d01: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  expect(bad, 'every day-1 number matches the truth file').toEqual([])
}
