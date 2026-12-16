// Readiness run (plan 912): screen helpers shared by the kept `*.readiness.ts` scripts (private chef day 1 first).
// Every helper drives the real screens; the server is only read (ids, never written) through ./api.
import { expect, type Locator, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { call } from './api'

let evidenceDir = join('test-results', 'readiness')

export function setEvidenceDir(dir: string): void {
  evidenceDir = dir
}

export function log(message: string): void {
  console.log(`[${new Date().toISOString().slice(11, 19)}] ${message}`)
}

export function esc(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function exactText(s: string): RegExp {
  return new RegExp(`^\\s*${esc(s)}\\s*$`)
}

export async function shot(page: Page, name: string): Promise<void> {
  mkdirSync(evidenceDir, { recursive: true })
  await page.screenshot({ path: join(evidenceDir, `${name}.png`), fullPage: true })
}

export async function clickOption(page: Page, text: RegExp): Promise<void> {
  const option = page.locator('[role=option]').filter({ hasText: text }).first()
  await option.waitFor({ state: 'attached', timeout: 10_000 })
  await option.evaluate((el) => (el as HTMLElement).click())
}

export async function typeInto(input: Locator, text: string): Promise<void> {
  await input.click()
  await input.pressSequentially(text, { delay: 25 })
}

export async function pickSupplier(page: Page, picker: Locator, search: string, fullName: string): Promise<void> {
  await typeInto(picker, search)
  await clickOption(page, exactText(fullName))
}

/** Product number inputs: waste is the number box right before the yield-factor box. */
export function wasteInput(page: Page): Locator {
  return page.locator('input.yield-factor-input').locator('xpath=preceding::input[@type="number"][1]')
}

export async function setNumber(box: Locator, value: string): Promise<void> {
  await box.fill(value)
  await box.press('Tab')
}

export interface ProductSpec {
  name: string
  price: string
  supplier: string
  supplierSearch: string
  unit: string
  waste?: string
  yieldFactor?: string
  pack?: { name: string; key: string; qty: string }
}

export async function findProductId(token: string, name: string): Promise<string | null> {
  const res = await call('GET', '/data/products', { token })
  const list = res.data as Array<{ _id: string; nameHebrew: string }>
  return list.find((p) => p.nameHebrew === name)?._id ?? null
}

async function saveProduct(page: Page, label: RegExp): Promise<void> {
  await page.getByRole('button', { name: label }).click()
  await page.waitForURL(/\/inventory\/list/, { timeout: 15_000 })
}

/** The supplier picker sits in the collapsed "ספק" tile until a supplier exists: open it first. */
async function openSupplierTile(page: Page): Promise<Locator> {
  const direct = page.locator('input.custom-select-input[placeholder="בחר ספק"]')
  if (await direct.isVisible()) return direct
  if (await page.locator('#csd-2-input').isVisible()) return page.locator('#csd-2-input')
  await page.locator('[role=button]:visible').filter({ hasText: exactText('ספק') }).first().click()
  return page.locator('#csd-2-input')
}

export async function editExistingProduct(page: Page, id: string, p: ProductSpec): Promise<void> {
  await page.goto(`/inventory/edit/${id}`)
  await page.locator('input[placeholder="למשל: עגבניות מגי"]').waitFor()
  await page.waitForTimeout(800)
  // the starter catalog gives this product 4-5 supplier prices: remove them, the diary has exactly one
  let guard = 0
  while ((await page.locator('.chipe.supplier').count()) > 0 && guard++ < 10) {
    await page.locator('.chipe.supplier').first().click()
    await page.waitForTimeout(200)
  }
  const unitInput = page.locator('input[aria-label="בחר יחידה"]').first()
  if ((await unitInput.inputValue()) !== p.unit) {
    await unitInput.click()
    await clickOption(page, exactText(p.unit))
    await page.keyboard.press('Escape')
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  }
  await pickSupplier(page, await openSupplierTile(page), p.supplierSearch, p.supplier)
  await page.locator('input[id^="supplier-price-"]').fill(p.price)
  await page.keyboard.press('Tab')
  if ((p.waste !== undefined || p.yieldFactor !== undefined) && !(await page.locator('input.yield-factor-input').isVisible())) {
    // a product with no waste keeps the "לוגיקת פחת וניצולת" tile closed
    await page.locator('[role=button]:visible').filter({ hasText: /^\s*לוגיקת פחת/ }).first().click()
    await page.waitForTimeout(400)
  }
  if (p.waste !== undefined) await setNumber(wasteInput(page), p.waste)
  if (p.yieldFactor !== undefined) await setNumber(page.locator('input.yield-factor-input'), p.yieldFactor)
  await saveProduct(page, /^עדכן מוצר$/)
}

export async function addNewProduct(page: Page, p: ProductSpec): Promise<void> {
  await page.goto('/inventory/add')
  await page.locator('input[placeholder="למשל: עגבניות מגי"]').fill(p.name)
  await page.locator('input[placeholder="0.00"]').fill(p.price)
  await pickSupplier(page, await openSupplierTile(page), p.supplierSearch, p.supplier)
  if (p.waste !== undefined || p.yieldFactor !== undefined) {
    await page.locator('[role=button]').filter({ hasText: /^\s*לוגיקת פחת/ }).click()
    if (p.waste !== undefined) await setNumber(wasteInput(page), p.waste)
    if (p.yieldFactor !== undefined) await setNumber(page.locator('input.yield-factor-input'), p.yieldFactor)
  }
  await saveProduct(page, /^שמור פריט$/)
}

export async function addPackUnit(page: Page, id: string, pack: { name: string; key: string; qty: string }): Promise<void> {
  await page.goto(`/inventory/edit/${id}`)
  await page.locator('input[placeholder="למשל: עגבניות מגי"]').waitFor()
  await page.waitForTimeout(800)
  await page.locator('button').filter({ hasText: 'הוסף יחידת רכש' }).click()
  const unitBoxes = page.locator('input[placeholder="בחר יחידה"]')
  let empty = unitBoxes.last()
  for (let i = 0; i < (await unitBoxes.count()); i++) {
    if ((await unitBoxes.nth(i).inputValue()) === '') empty = unitBoxes.nth(i)
  }
  await empty.click()
  await empty.pressSequentially(pack.name, { delay: 25 })
  const addOption = page.locator('[role=option]').filter({ hasText: /^\s*הוסף/ }).first()
  const mustAdd = await addOption.waitFor({ state: 'attached', timeout: 4000 }).then(() => true, () => false)
  if (mustAdd) {
    await addOption.evaluate((el) => (el as HTMLElement).click())
    // dialog 1: how many base units are in one pack
    const dialogName = page.locator('input[placeholder="למשל: דלי"]')
    await dialogName.waitFor()
    await dialogName.locator('xpath=following::input[1]').fill(pack.qty)
    await page.getByRole('button', { name: 'אשר ושמור יחידה' }).click()
    // dialog 2: the app asks the Hebrew-speaking chef for an English key (finding F-004)
    await page.getByText('הזן מפתח אנגלי').waitFor()
    await page.keyboard.type(pack.key)
    await page.getByRole('button', { name: 'שמור יחידה', exact: true }).click()
    await page.waitForTimeout(1200)
  } else {
    // the pack unit already exists in this business (made for another product): pick it, the row then asks "כמות נטו"
    await clickOption(page, exactText(pack.name))
    await page.locator('input[aria-label="כמות נטו"]').last().fill(pack.qty)
    await page.keyboard.press('Tab')
  }
  await saveProduct(page, /^עדכן מוצר$/)
}

export interface RowSpec {
  name: string
  kind: 'מוצר' | 'מתכון'
  qty: string
  unit: string
}

export async function buildRecipe(page: Page, name: string, isDish: boolean, yieldQty: string, yieldUnit: string, rows: RowSpec[]): Promise<void> {
  await page.goto('/recipe-builder')
  const nameBox = page.locator('input[placeholder="שם המתכון..."]')
  await nameBox.waitFor()
  await nameBox.fill(name)
  // the chip shows "הכנה" (preparation); one click turns the recipe into a dish ("מנה") and resets its yield to 1
  if (isDish) {
    await page.locator('button.c-chip--toggle').first().click()
    // the app asks "המעבר למנה ישנה את התפוקה למספר מנות. להמשיך?" (finding F-002)
    await page.getByRole('button', { name: 'אשר', exact: true }).click()
    await page.waitForTimeout(400)
  }
  await page.locator('input[placeholder="בחר"]').click()
  await clickOption(page, exactText(yieldUnit))
  await setNumber(page.locator('input').nth(3), yieldQty)
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r]
    if (r > 0) {
      await page.getByRole('button', { name: 'הוסף שורה' }).click()
      await page.waitForTimeout(400)
    }
    // a row that already has an item shows its name instead of the search box: the empty box is the newest one
    const search = page.locator('input[placeholder="חפש מוצר או מתכון"]').last()
    await typeInto(search, row.name)
    await clickOption(page, new RegExp(`^\\s*${esc(row.name)}\\s+${row.kind}\\s*$`))
    await page.waitForTimeout(500)
    const unitInput = page.locator('input[placeholder="יחידה"]').nth(r)
    if ((await unitInput.inputValue()) !== row.unit) {
      await unitInput.click()
      await clickOption(page, exactText(row.unit))
      await page.waitForTimeout(300)
    }
    await setNumber(unitInput.locator('xpath=following::input[1]'), row.qty)
  }
  await page.waitForTimeout(600)
}

export async function saveRecipe(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^שמור (מתכון|מנה)$/ }).click()
  const confirm = page.getByRole('button', { name: 'אשר', exact: true })
  try {
    await confirm.waitFor({ state: 'visible', timeout: 6000 })
    await confirm.click()
  } catch {
    // no "net quantity" confirmation this time
  }
  await page.waitForURL(/\/recipe-book/, { timeout: 15_000 })
}

export async function money(page: Page): Promise<string[]> {
  return (await page.locator('body').innerText()).match(/₪[\d,]+\.\d\d/g) ?? []
}

export async function recipeId(token: string, name: string): Promise<string | null> {
  for (const type of ['dishes', 'recipes']) {
    const res = await call('GET', `/data/${type}`, { token })
    const list = res.data as Array<{ _id: string; nameHebrew: string; seeded?: boolean; legacyImport?: boolean }>
    const hit = list.find((x) => x.nameHebrew === name && !x.seeded && !x.legacyImport)
    if (hit) return hit._id
  }
  return null
}

export async function readRecipe(page: Page, token: string, name: string, shotName: string): Promise<{ header: string; rows: string[]; weight: string; volume: string }> {
  const id = await recipeId(token, name)
  expect(id, `recipe ${name} exists`).not.toBeNull()
  await page.goto(`/recipe-builder/${id}`)
  await page.locator('.metric-group-weight-volume').waitFor()
  await page.waitForTimeout(1500)
  const tokens = await money(page)
  const weight = (await page.locator('.metric-group-weight-volume').innerText()).replace(/\s+/g, ' ').trim()
  await shot(page, shotName)
  // weight and volume share one tile: a click switches it
  await page.locator('.metric-group-weight-volume').click()
  await page.waitForTimeout(400)
  const volume = (await page.locator('.metric-group-weight-volume').innerText()).replace(/\s+/g, ' ').trim()
  return { header: tokens[0], rows: tokens.slice(1), weight, volume }
}

export async function readProduct(page: Page, id: string, shotName: string): Promise<{ net: string; yieldFactor: string; waste: string }> {
  await page.goto(`/inventory/edit/${id}`)
  await page.locator('input.yield-factor-input').waitFor({ state: 'attached' })
  await page.waitForTimeout(1200)
  // a product with no waste keeps the "לוגיקת פחת וניצולת" tile closed: open it to read the boxes
  if (!(await page.locator('input.yield-factor-input').isVisible())) {
    await page.locator('[role=button]:visible').filter({ hasText: /^\s*לוגיקת פחת/ }).first().click()
    await page.waitForTimeout(400)
  }
  const text = await page.locator('body').innerText()
  const net = text.match(/עלות נטו מחושבת \(לאחר פחת\):\s*(₪[\d,]+\.\d\d)/)?.[1] ?? ''
  const yieldFactor = await page.locator('input.yield-factor-input').inputValue()
  const waste = await wasteInput(page).inputValue()
  await shot(page, shotName)
  return { net, yieldFactor, waste }
}
