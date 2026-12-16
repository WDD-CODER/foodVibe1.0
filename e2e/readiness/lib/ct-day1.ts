// Readiness run (plan 912) — catering, diary day 1: the products, recipes and number readings (steps 5-7).
// Used by ct-d01.readiness.ts (fresh business) and, with READINESS_ASSIST=1, to finish the hand-played business.
import { expect, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compare, loadTruth } from './truth'
import {
  addNewProduct, addPackUnit, buildRecipe, editExistingProduct, findProductId, log, readProduct, readRecipe, saveRecipe,
  shot, type ProductSpec,
} from './ui'

export const S1 = 'ירקות הגליל - אחים כהן'
export const S2 = 'משק הדר - עוף ובשר'
export const S3 = 'סיטונאות המזרח'
export const S4 = 'דגי החוף'

// P01-P08 of the truth file (prices net, per base unit). Pack unit keys are English because the app asks for one (F-004).
export const PRODUCTS: ProductSpec[] = [
  { name: 'עגבניות', price: '6', supplier: S1, supplierSearch: 'ירקות הגליל', unit: 'ק"ג', waste: '20', pack: { name: 'ארגז', key: 'crate', qty: '12' } },
  { name: 'בצל', price: '4', supplier: S1, supplierSearch: 'ירקות הגליל', unit: 'ק"ג', waste: '20' },
  { name: 'שמן זית', price: '28', supplier: S3, supplierSearch: 'סיטונאות המזרח', unit: 'ליטר', pack: { name: 'פח', key: 'tin', qty: '5' } },
  { name: 'מלח', price: '4', supplier: S3, supplierSearch: 'סיטונאות המזרח', unit: 'ק"ג' },
  { name: 'חזה עוף', price: '32', supplier: S2, supplierSearch: 'משק הדר', unit: 'ק"ג', yieldFactor: '0.8', pack: { name: 'קרטון', key: 'carton', qty: '10' } },
  { name: 'אורז בסמטי', price: '9', supplier: S3, supplierSearch: 'סיטונאות המזרח', unit: 'ק"ג', pack: { name: 'שק', key: 'sack', qty: '25' } },
  { name: 'שמנת מתוקה', price: '18', supplier: S3, supplierSearch: 'סיטונאות המזרח', unit: 'ליטר', pack: { name: 'קרטון', key: 'carton', qty: '12' } },
  { name: 'ביצים', price: '1', supplier: S3, supplierSearch: 'סיטונאות המזרח', unit: 'יחידה', pack: { name: 'מגש', key: 'tray', qty: '30' } },
]

export const SAUCE = 'רוטב עגבניות ובצל'
export const SALAD = 'סלט ירקות קצוץ'
export const CHICKEN = 'חזה עוף ברוטב עגבניות'

/** Steps 5-7: products, recipes, readings. Runs on whichever business the page is signed in to. */
export async function productsRecipesAndReadings(page: Page, token: string): Promise<Record<string, string | null>> {
  const productIds: Record<string, string> = {}

  log('5. products P01-P08 (edit the starter ones, add the missing ones)')
  for (const p of PRODUCTS) {
    const existing = await findProductId(token, p.name)
    if (existing) await editExistingProduct(page, existing, p)
    else await addNewProduct(page, p)
    const id = await findProductId(token, p.name)
    expect(id, `${p.name} saved`).not.toBeNull()
    productIds[p.name] = id as string
    log(`   product saved: ${p.name}`)
  }
  for (const p of PRODUCTS) {
    if (!p.pack) continue
    await addPackUnit(page, productIds[p.name], p.pack)
    log(`   pack unit saved: ${p.pack.name} on ${p.name}`)
  }

  log('6. recipes: sauce (preparation), salad and chicken dish')
  await buildRecipe(page, SAUCE, false, '5', 'ק"ג', [
    { name: 'עגבניות', kind: 'מוצר', qty: '6.4', unit: 'ק"ג' },
    { name: 'בצל', kind: 'מוצר', qty: '0.8', unit: 'ק"ג' },
    { name: 'שמן זית', kind: 'מוצר', qty: '0.4', unit: 'ליטר' },
    { name: 'מלח', kind: 'מוצר', qty: '0.1', unit: 'ק"ג' },
  ])
  await shot(page, '06-sauce-built')
  await saveRecipe(page)
  await buildRecipe(page, SALAD, true, '4', 'מנה', [
    { name: 'עגבניות', kind: 'מוצר', qty: '0.8', unit: 'ק"ג' },
    { name: 'בצל', kind: 'מוצר', qty: '0.16', unit: 'ק"ג' },
    { name: 'שמן זית', kind: 'מוצר', qty: '0.06', unit: 'ליטר' },
    { name: 'מלח', kind: 'מוצר', qty: '0.01', unit: 'ק"ג' },
  ])
  await shot(page, '07-salad-built')
  await saveRecipe(page)
  await buildRecipe(page, CHICKEN, true, '4', 'מנה', [
    { name: 'חזה עוף', kind: 'מוצר', qty: '1.2', unit: 'ק"ג' },
    { name: SAUCE, kind: 'מתכון', qty: '0.5', unit: 'ק"ג' },
    { name: 'שמן זית', kind: 'מוצר', qty: '0.02', unit: 'ליטר' },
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
  readings['CT-D01-02'] = tomato.yieldFactor
  readings['CT-D01-05'] = tomato.net
  const onion = await readProduct(page, productIds['בצל'], '11-product-onion')
  readings['CT-D01-03'] = onion.yieldFactor
  readings['CT-D01-06'] = onion.net
  const chicken = await readProduct(page, productIds['חזה עוף'], '12-product-chicken')
  readings['CT-D01-04'] = chicken.waste
  readings['CT-D01-07'] = chicken.net
  const oil = await readProduct(page, productIds['שמן זית'], '13-product-oil')
  readings['CT-D01-08'] = oil.net

  const sauce = await readRecipe(page, token, SAUCE, '14-recipe-sauce')
  ;[readings['CT-D01-09'], readings['CT-D01-10'], readings['CT-D01-11'], readings['CT-D01-12']] = sauce.rows
  readings['CT-D01-13'] = sauce.header

  const salad = await readRecipe(page, token, SALAD, '15-recipe-salad')
  ;[readings['CT-D01-14'], readings['CT-D01-15'], readings['CT-D01-16'], readings['CT-D01-17']] = salad.rows
  readings['CT-D01-18'] = salad.header
  readings['CT-D01-23'] = salad.volume.replace(/^VOLUME\s*|^נפח\s*/i, '')
  readings['CT-D01-24'] = salad.weight.replace(/^משקל\s*/, '')

  const dish = await readRecipe(page, token, CHICKEN, '16-recipe-chicken')
  ;[readings['CT-D01-19'], readings['CT-D01-20'], readings['CT-D01-21']] = dish.rows
  readings['CT-D01-22'] = dish.header

  await page.goto('/recipe-book?order=asc&q=' + encodeURIComponent(CHICKEN))
  await page.waitForTimeout(2000)
  const bookText = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  const bookCost = bookText.match(/חזה עוף ברוטב עגבניות[^₪]*(₪[\d,]+\.\d\d)/)?.[1] ?? null
  log(`recipe book column for the chicken dish: ${bookCost}`)
  readings['CT-D01-22-book'] = bookCost
  await shot(page, '17-recipe-book-list')

  await page.goto('/settings')
  await page.getByRole('tab', { name: 'הגדרות עסק' }).click()
  await page.waitForTimeout(800)
  const settingsText = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['CT-D01-25'] = settingsText.match(/נוצלו \d+ מתוך \d+ קריאות AI · מתחדש ב-\d\d\/\d\d/)?.[0] ?? null
  await shot(page, '18-settings-usage')
  return readings
}

export function compareAndWrite(readings: Record<string, string | null>, suffix: string, evidenceDir: string): { bad: string[] } {
  const results = compare(loadTruth('D01'), readings)
  mkdirSync(evidenceDir, { recursive: true })
  writeFileSync(join(evidenceDir, 'readings-and-results.json'), JSON.stringify({ suffix, readings, results }, null, 2))
  const bad = results.filter((r) => r.result !== 'pass' && r.result !== 'rule-missing')
  for (const r of results.filter((x) => x.result !== 'pass')) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS ct-d01: pass=${results.filter((r) => r.result === 'pass').length} rule-missing=${results.filter((r) => r.result === 'rule-missing').length} fail/not-read=${bad.length} of ${results.length}`)
  return { bad: bad.map((r) => r.id) }
}
