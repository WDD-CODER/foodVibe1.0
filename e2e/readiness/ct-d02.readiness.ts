// Readiness run (plan 912) — catering, diary day 2 (Mon 04/01/2027): price lists, the wholesale-market receipt, more recipes.
// Continues on the SCRIPT business that ct-d01 made (suffix 912301, owner rdct_yael_912301, day 1 complete): no sign-up.
// Replays day 2 through the real screens (four AI price-list pastes, one receipt scan, product forms, two new dishes) and
// compares every number of the day-2 truth table (CT-D02-01 … CT-D02-39) with the truth file worked out by hand.
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts ct-d02
//
// Env: READINESS_OWNER (default rdct_yael_912301), READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE (screenshot folder),
//      READINESS_AI_LOG (ai-calls.log; every real AI call is logged BEFORE it is made),
//      READINESS_SKIP_AI=1 (re-run without any real AI call: the import steps are skipped, the rest is replayed),
//      READINESS_ASSIST=1 (the hand-played owner rdct_yael: the imports were done by hand in the browser, so steps 1, 2 and 4
//      are skipped and only the product forms, the pack units, the recipes and the readings run, with the same helpers).
// Passwords only through lib/secrets.ts. Every step that creates something first checks whether it exists (skip-if-exists).
// RUN IT ONCE per business, only with no other build / test / playwright process running.
//
// Drift from the diary that this script follows on purpose (each one is a finding in the readiness findings folder):
//   - a pasted name that equals a starter product (sugar, carrots) stays linked to it (F-010): the starter product is edited
//     afterwards (foreign supplier prices removed, unit ק"ג, price retyped because a unit change does not convert it: F-008);
//   - a pasted name that only resembles a starter product (tahini) is retyped so it becomes a new product (F-010), keeps the
//     printed unit גרם and 0.022 until the chef changes the unit AND retypes the price (F-008);
//   - the 5 ק"ג chocolate pack is shown on the row and not saved as a purchase unit (F-011);
//   - each paste costs 2 AI requests (F-009), so CT-D02-39 is expected to fail with 8;
//   - the receipt's printed supplier name differs from the supplier the chef chose first, so the scan replaces the choice by
//     "ספק לא קיים" and the chef picks S5 again;
//   - the day-1 pack units are linked to their supplier today (F-028), and a pack row that is there twice is removed.
import { test, expect, type Page } from '@playwright/test'
import { appendFileSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, parseTruth } from './lib/truth'
import {
  addPackUnit, buildRecipe, clickOption, editExistingProduct, exactText, findProductId, log, pickSupplier, readProduct, readRecipe,
  recipeId, saveRecipe, setEvidenceDir, setNumber, shot, wasteInput,
} from './lib/ui'

const TRUTH = process.env.READINESS_TRUTH || join(READINESS_DIR, 'truth', 'catering.md')
const ASSIST = process.env.READINESS_ASSIST === '1'
const SKIP_AI = process.env.READINESS_SKIP_AI === '1'
const OWNER = process.env.READINESS_OWNER || (ASSIST ? 'rdct_yael' : 'rdct_yael_912301')
const EVIDENCE = process.env.READINESS_EVIDENCE || join(READINESS_DIR, 'evidence', 'CT-D02', 'script-run-evidence')
const AI_LOG = process.env.READINESS_AI_LOG || join(READINESS_DIR, 'ai-calls.log')
const RECEIPT = resolve(__dirname, 'fixtures', 'receipt-88140.png')

const S1 = 'ירקות הגליל - אחים כהן'
const S2 = 'משק הדר - עוף ובשר'
const S3 = 'סיטונאות המזרח'
const S4 = 'דגי החוף'
const S5 = 'השוק הסיטונאי - פתח תקווה'

function aiCallsToday(): number {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  const day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  return readFileSync(AI_LOG, 'utf8').split(/\r?\n/).filter((l) => l.startsWith(day)).length
}

function logAiCall(what: string): void {
  if (aiCallsToday() >= 650) throw new Error('AI limit: 650 calls logged today, the AI step is skipped')
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  appendFileSync(AI_LOG, `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())} | CT-D02-script | ${what}\n`)
}

const traffic: Array<{ method: string; path: string; status?: number; body?: string }> = []

async function waitPreview(page: Page, rows: number): Promise<void> {
  await expect(page.locator('[data-testid="import-row"]')).toHaveCount(rows, { timeout: 90_000 })
  // the AI name-matching step ("import-matching") must be over before the rows are read or renamed
  await page.locator('[data-testid="import-matching"]').waitFor({ state: 'detached', timeout: 90_000 }).catch(() => undefined)
  await page.waitForTimeout(800)
}

async function openImport(page: Page): Promise<void> {
  await page.goto('/inventory/import')
  await page.locator('[data-testid="import-text"]').waitFor()
}

async function chooseImportSupplier(page: Page, search: string, full: string): Promise<void> {
  await pickSupplier(page, page.locator('[data-testid="import-supplier"] input').first(), search, full)
}

/** The row stays linked to a starter product until its name is edited; retyping a different name unlinks it (F-010). */
async function unlinkByRetyping(page: Page, index: number, name: string): Promise<void> {
  const box = page.locator('[data-testid="import-row"]').nth(index).locator('[data-testid="import-name"]')
  await box.fill(`${name} `)
  await box.fill(name)
  await page.waitForTimeout(1500)
}

async function rowReading(page: Page, index: number): Promise<{ price: string; unit: string; text: string }> {
  const row = page.locator('[data-testid="import-row"]').nth(index)
  const price = await row.locator('[data-testid="import-price"]').inputValue()
  const readonlyUnit = row.locator('.import-readonly').first()
  const unit = (await readonlyUnit.count()) > 0
    ? (await readonlyUnit.innerText()).trim()
    : (await row.locator('[data-testid="import-unit"]').innerText()).trim()
  return { price, unit, text: (await row.innerText()).replace(/\s+/g, ' ').trim() }
}

/** "שמור הכל", then the "שינוי מחיר חריג" confirmation when it appears; retried once a minute when the server was away. */
async function saveAll(page: Page): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.locator('[data-testid="import-save"]').click()
    const confirm = page.getByRole('button', { name: 'לשמור את המחירים' })
    await confirm.waitFor({ state: 'visible', timeout: 4000 }).then(() => confirm.click()).catch(() => undefined)
    try {
      const summary = page.locator('[data-testid="import-summary"]')
      await summary.waitFor({ state: 'visible', timeout: 20_000 })
      return (await summary.innerText()).replace(/\s+/g, ' ').trim()
    } catch {
      log(`   save attempt ${attempt + 1} did not finish (server away?), waiting 60 s`)
      await page.waitForTimeout(60_000)
    }
  }
  throw new Error('price list could not be saved after 3 attempts')
}

async function saveProductForm(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^עדכן מוצר$/ }).click()
  await page.waitForURL(/\/inventory\/list/, { timeout: 15_000 })
}

async function openProductForm(page: Page, id: string): Promise<void> {
  await page.goto(`/inventory/edit/${id}`)
  await page.locator('input[placeholder="למשל: עגבניות מגי"]').waitFor()
  await page.waitForTimeout(1000)
}

async function openYieldTile(page: Page): Promise<void> {
  if (!(await page.locator('input.yield-factor-input').isVisible())) {
    await page.locator('[role=button]:visible').filter({ hasText: /^\s*לוגיקת פחת/ }).first().click()
    await page.waitForTimeout(400)
  }
}

interface ProductState {
  unit: string
  sources: Array<{ supplierId: string; price: number }>
  purchaseOptions: Array<{ unitSymbol: string }>
}

async function productState(token: string, name: string): Promise<ProductState | null> {
  const res = await call('GET', '/data/products', { token })
  const list = res.data as Array<{ nameHebrew: string; baseUnit: string; sources?: ProductState['sources']; purchaseOptions?: ProductState['purchaseOptions'] }>
  const p = list.find((x) => x.nameHebrew === name)
  return p ? { unit: p.baseUnit, sources: p.sources ?? [], purchaseOptions: p.purchaseOptions ?? [] } : null
}

async function supplierId(token: string, name: string): Promise<string | null> {
  const res = await call('GET', '/data/suppliers', { token })
  const list = res.data as Array<{ _id: string; nameHebrew?: string; name?: string }>
  return list.find((s) => (s.nameHebrew || s.name) === name)?._id ?? null
}

/** Remove the second row of a pack unit that is on the product twice, then link every pack row to the supplier (F-028). */
async function linkPackSuppliers(page: Page, id: string, supplier: string): Promise<void> {
  await openProductForm(page, id)
  // a pack unit that is in the list twice with the same name: remove the extra one (drift, recorded in the notes)
  for (let guard = 0; guard < 4; guard++) {
    const removeButtons = page.getByRole('button', { name: 'הסר' })
    const rowsCount = await removeButtons.count()
    const names = (await page.locator('input[placeholder="בחר יחידה"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))).slice(-rowsCount || undefined)
    const dupAt = rowsCount === 0 ? -1 : names.findIndex((n, i) => n !== '' && names.indexOf(n) !== i)
    if (dupAt < 0) break
    await removeButtons.nth(dupAt).click()
    await page.waitForTimeout(300)
  }
  const toggles = page.getByText('ספקים וברקוד', { exact: true })
  const count = await toggles.count()
  for (let i = 0; i < count; i++) {
    await toggles.nth(i).evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(300)
    const pick = page.locator('button:has-text("בחר ספק")').first()
    if ((await pick.count()) === 0) continue
    await pick.evaluate((el) => (el as HTMLElement).click())
    await clickOption(page, exactText(supplier))
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
  }
  await saveProductForm(page)
}

async function addDishIfMissing(page: Page, token: string, name: string, rows: Array<{ name: string; kind: 'מוצר' | 'מתכון'; qty: string; unit: string }>, shotName: string): Promise<void> {
  if (await recipeId(token, name)) {
    log(`   dish exists, skipped: ${name}`)
    return
  }
  await buildRecipe(page, name, true, '4', 'מנה', rows)
  await shot(page, shotName)
  await saveRecipe(page)
}

test('CT day 2: price lists, the wholesale-market receipt, more recipes (script business of day 1)', async ({ page }) => {
  test.setTimeout(2_400_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const partialFile = join(EVIDENCE, 'partial-readings.json')
  let readings: Record<string, string | null> = {}
  const notes: string[] = []
  try {
    // a re-run after a script stop keeps what the earlier try had already read
    readings = JSON.parse(readFileSync(partialFile, 'utf8')) as Record<string, string | null>
  } catch {
    // first try
  }
  const keep = (): void => writeFileSync(partialFile, JSON.stringify(readings, null, 2))

  page.on('request', (req) => {
    const u = new URL(req.url())
    if (!u.pathname.startsWith('/api/v1/') || u.pathname.startsWith('/api/v1/auth/') || req.method() === 'GET') return
    traffic.push({ method: req.method(), path: u.pathname, body: (req.postData() ?? '').slice(0, 1800) })
  })
  page.on('response', (res) => {
    const u = new URL(res.url())
    if (!u.pathname.startsWith('/api/v1/') || res.request().method() === 'GET') return
    const hit = [...traffic].reverse().find((t) => t.path === u.pathname && t.status === undefined)
    if (hit) hit.status = res.status()
  })

  log(`0. sign in as ${OWNER} through the real sign-in screen (assist=${ASSIST}, skipAi=${SKIP_AI})`)
  const password = readinessPassword('rdct_yael')
  const session = await login(OWNER, password)
  const token = session.data.token as string
  expect(token, `${OWNER} can log in through the server`).toBeTruthy()
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(OWNER)
  await page.locator('#auth-password').fill(password)
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })

  const doImports = !ASSIST && !SKIP_AI

  if (!ASSIST) {
    log('1. supplier S5 (skipped when it exists)')
    if (!(await supplierId(token, S5))) {
      await page.goto('/suppliers/add')
      await page.getByRole('textbox', { name: 'שם', exact: true }).fill(S5)
      await page.getByRole('textbox', { name: 'טלפון', exact: true }).fill('03-6555555')
      await page.getByRole('button', { name: 'שמור', exact: true }).click()
      await page.waitForURL(/\/suppliers\/list/)
      await shot(page, '01-supplier-s5')
    }
  }

  if (doImports) {
    log('2. [AI] four price-list pastes')
    const beefDone = (await productState(token, 'כתף בקר'))?.sources.length
    if (!beefDone) {
      await openImport(page)
      await chooseImportSupplier(page, 'משק הדר', S2)
      await page.locator('[data-testid="import-text"]').fill('מחירון שבועי\nכתף בקר - 56 ש"ח לק"ג')
      logAiCall('price-list paste 1 (supplier משק הדר, beef shoulder)')
      logAiCall('(inside paste 1) hidden product-name matching call')
      await page.locator('[data-testid="import-parse"]').click()
      await waitPreview(page, 1)
      const beef = await rowReading(page, 0)
      readings['CT-D02-01'] = `${beef.price} ${beef.unit}`
      await shot(page, '02-paste1-preview')
      log(`   saved: ${await saveAll(page)}`)
    }

    if (!(await productState(token, 'תפוחי אדמה'))) {
      await openImport(page)
      await chooseImportSupplier(page, 'ירקות הגליל', S1)
      await page.locator('[data-testid="import-text"]').fill('תפוחי אדמה - 5 ש"ח לק"ג\nגזר - 4 ש"ח לק"ג')
      logAiCall('price-list paste 2 (supplier ירקות הגליל, potatoes and carrots)')
      logAiCall('(inside paste 2) hidden product-name matching call')
      await page.locator('[data-testid="import-parse"]').click()
      await waitPreview(page, 2)
      const potatoes = await rowReading(page, 0)
      const carrots = await rowReading(page, 1)
      readings['CT-D02-02'] = `${potatoes.price} ${potatoes.unit} / ${carrots.price} ${carrots.unit}`
      notes.push(`paste 2 carrot row: ${carrots.text}`)
      await shot(page, '04-paste2-preview')
      log(`   saved: ${await saveAll(page)}`)
    }

    if (!(await productState(token, 'שוקולד מריר'))) {
      await openImport(page)
      await chooseImportSupplier(page, 'סיטונאות המזרח', S3)
      await page.locator('[data-testid="import-text"]').fill('סוכר - 6 ש"ח לק"ג\nשוקולד מריר - מארז 5 ק"ג - 275 ש"ח\nטחינה גולמית - 0.022 ש"ח לגרם\nקמח - 4 ש"ח לק"ג')
      logAiCall('price-list paste 3 (supplier סיטונאות המזרח, sugar / chocolate / tahini / flour)')
      logAiCall('(inside paste 3) hidden product-name matching call')
      await page.locator('[data-testid="import-parse"]').click()
      await waitPreview(page, 4)
      await shot(page, '06-paste3-preview')
      const sugar = await rowReading(page, 0)
      const flour = await rowReading(page, 3)
      readings['CT-D02-03'] = `${sugar.price} ${sugar.unit} / ${flour.price} ${flour.unit}`
      notes.push(`paste 3 sugar row: ${sugar.text}`)
      // the tahini row is linked to a different starter product ("טחינה"): retyping the name makes it the diary's new product
      await unlinkByRetyping(page, 2, 'טחינה גולמית')
      const chocolate = await rowReading(page, 1)
      readings['CT-D02-04'] = `${chocolate.price} ${chocolate.unit}`
      notes.push(`paste 3 chocolate row: ${chocolate.text}`)
      const tahini = await rowReading(page, 2)
      readings['CT-D02-05'] = `${tahini.price} ${tahini.unit}`
      await shot(page, '07-paste3-tahini-new-row')
      // the chef switches the tahini row to ק"ג; the price does NOT follow (F-008), so he types 22
      const tahiniRow = page.locator('[data-testid="import-row"]').nth(2)
      await tahiniRow.locator('[data-testid="import-unit"] button').first().click()
      await clickOption(page, exactText('ק"ג'))
      notes.push(`tahini price after the unit change to ק"ג: ${await tahiniRow.locator('[data-testid="import-price"]').inputValue()}`)
      await tahiniRow.locator('[data-testid="import-price"]').fill('22')
      await page.keyboard.press('Tab')
      await shot(page, '08-paste3-ready')
      log(`   saved: ${await saveAll(page)}`)
    }

    if (!(await productState(token, 'פילה סלמון'))) {
      await openImport(page)
      await chooseImportSupplier(page, 'דגי החוף', S4)
      await page.locator('[data-testid="import-text"]').fill('פילה סלמון - 80 ש"ח לק"ג')
      logAiCall('price-list paste 4 (supplier דגי החוף, salmon)')
      logAiCall('(inside paste 4) hidden product-name matching call')
      await page.locator('[data-testid="import-parse"]').click()
      await waitPreview(page, 1)
      let salmon = await rowReading(page, 0)
      if (salmon.text.includes('קיים במלאי')) {
        notes.push(`paste 4 salmon row linked to a starter product: ${salmon.text}`)
        await unlinkByRetyping(page, 0, 'פילה סלמון')
        salmon = await rowReading(page, 0)
      }
      readings['CT-D02-06'] = `${salmon.price} ${salmon.unit}`
      await shot(page, '10-paste4-preview')
      log(`   saved: ${await saveAll(page)}`)
    }
  }

  keep()
  log('3. product forms: starter products to the diary, trim, pack units linked to their suppliers')
  const id = async (name: string): Promise<string> => {
    const found = await findProductId(token, name)
    expect(found, `${name} exists`).not.toBeNull()
    return found as string
  }
  // sugar and carrots stayed linked to the starter products (grams, 4-5 foreign supplier prices)
  await editExistingProduct(page, await id('סוכר'), { name: 'סוכר', price: '6', supplier: S3, supplierSearch: 'סיטונאות המזרח', unit: 'ק"ג' })
  await editExistingProduct(page, await id('גזר'), { name: 'גזר', price: '4', supplier: S1, supplierSearch: 'ירקות הגליל', unit: 'ק"ג', waste: '20' })

  await openProductForm(page, await id('פילה סלמון'))
  await openYieldTile(page)
  await setNumber(page.locator('input.yield-factor-input'), '0.75')
  readings['CT-D02-07'] = await wasteInput(page).inputValue()
  await saveProductForm(page)

  await openProductForm(page, await id('כתף בקר'))
  await openYieldTile(page)
  await setNumber(page.locator('input.yield-factor-input'), '0.8')
  readings['CT-D02-08'] = await wasteInput(page).inputValue()
  await saveProductForm(page)

  await openProductForm(page, await id('תפוחי אדמה'))
  await openYieldTile(page)
  await setNumber(wasteInput(page), '20')
  readings['CT-D02-09'] = await page.locator('input.yield-factor-input').inputValue()
  await saveProductForm(page)

  await openProductForm(page, await id('גזר'))
  await openYieldTile(page)
  readings['CT-D02-10'] = await page.locator('input.yield-factor-input').inputValue()

  const flourState = await productState(token, 'קמח')
  if (!flourState?.purchaseOptions.length) await addPackUnit(page, await id('קמח'), { name: 'שק', key: 'sack', qty: '25' })
  const tahiniState = await productState(token, 'טחינה גולמית')
  if (!tahiniState?.purchaseOptions.length) await addPackUnit(page, await id('טחינה גולמית'), { name: 'צנצנת', key: 'jar', qty: '2' })
  const packSuppliers: Array<[string, string]> = [
    ['קמח', S3], ['טחינה גולמית', S3], ['עגבניות', S1], ['שמן זית', S3], ['חזה עוף', S2], ['אורז בסמטי', S3], ['שמנת מתוקה', S3], ['ביצים', S3],
  ]
  for (const [name, supplier] of packSuppliers) {
    await linkPackSuppliers(page, await id(name), supplier)
    log(`   pack unit(s) of ${name} linked to ${supplier}`)
  }

  readings['CT-D02-11'] = (await readProduct(page, await id('פילה סלמון'), '09-product-salmon')).net
  readings['CT-D02-12'] = (await readProduct(page, await id('כתף בקר'), '10-product-beef')).net
  readings['CT-D02-13'] = (await readProduct(page, await id('תפוחי אדמה'), '11-product-potatoes')).net
  readings['CT-D02-14'] = (await readProduct(page, await id('גזר'), '12-product-carrots')).net

  keep()
  if (doImports) {
    log('4. [AI] receipt scan — the wholesale market, receipt 88140')
    const tomatoBefore = await productState(token, 'עגבניות')
    if ((tomatoBefore?.sources.length ?? 0) < 2) {
      // in-app route (recipe book, then inventory, then the quick-actions button) so the recipes are already in the screen state
      await page.goto('/recipe-book')
      await page.waitForTimeout(2500)
      await page.getByRole('link', { name: 'מלאי', exact: true }).first().click()
      await page.getByRole('button', { name: 'פעולות מהירות' }).click()
      await page.getByRole('button', { name: 'ייבוא מוצרים' }).first().click()
      await page.locator('[data-testid="import-text"]').waitFor()
      await chooseImportSupplier(page, 'השוק הסיטונאי', S5)
      logAiCall('invoice/receipt scan (supplier השוק הסיטונאי, receipt 88140, image through the camera button)')
      logAiCall('(inside the scan) hidden product-name matching call')
      await page.locator('[data-testid="import-photo-camera-input"]').setInputFiles(RECEIPT)
      await waitPreview(page, 2)
      await shot(page, '12-receipt-preview')
      const strip = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
      notes.push(`receipt header after the scan: ${strip.match(/פרטי החשבונית.{0,260}/)?.[0] ?? ''}`)
      // the printed name "השוק הסיטונאי" is not the supplier's full name: the scan replaces the chef's choice
      if (await page.getByRole('button', { name: 'ספק לא קיים' }).count()) {
        notes.push('the scan replaced the chosen supplier by the printed name with the chip "ספק לא קיים"; S5 was picked again')
        // after a scan the supplier box sits in the invoice strip (placeholder "ללא ספק"), not in the paste area
        await pickSupplier(page, page.locator('[data-testid="invoice-supplier"] input').first(), 'השוק הסיטונאי', S5)
        await page.waitForTimeout(1500)
      }
      const cell = async (i: number, tid: string): Promise<string> => {
        const l = page.locator('[data-testid="import-row"]').nth(i).locator(`[data-testid="${tid}"]`)
        return (await l.count()) > 0 ? (await l.first().innerText()).replace(/\s+/g, ' ').trim() : ''
      }
      readings['CT-D02-15'] = await cell(0, 'import-vat-net')
      readings['CT-D02-16'] = `${await cell(0, 'import-change')} ${await cell(0, 'import-flag-rise')}`.trim()
      readings['CT-D02-17'] = `${await page.locator('[data-testid="import-row"]').nth(1).locator('[data-testid="import-price"]').inputValue()} ${await cell(1, 'import-flag-review')}`.trim()
      readings['CT-D02-18'] = await cell(1, 'import-vat-net')
      readings['CT-D02-19'] = `${await cell(1, 'import-change')} ${await cell(1, 'import-flag-rise')}`.trim()
      await shot(page, '14-receipt-supplier-picked')
      log(`   saved: ${await saveAll(page)}`)
      await shot(page, '16-receipt-saved')
      notes.push(`price-impact panel after the receipt (the sauce went 63.60 to 79.60): ${(await page.locator('app-price-impact-panel').innerText().catch(() => 'no panel')).replace(/\s+/g, ' ')}`)
      const credit = await page.getByText('חויבו מעל המחיר המוסכם').count()
      readings['CT-D02-20'] = credit === 0 ? 'no strip (0 items)' : `strip shown (${credit})`
      keep()
      const tomatoAfter = await productState(token, 'עגבניות')
      notes.push(`tomato purchase options before/after the receipt: ${tomatoBefore?.purchaseOptions.length} / ${tomatoAfter?.purchaseOptions.length}`)
    }
  }

  log('5. tomatoes and rice (two suppliers), the two new dishes, the day-1 recipes again')
  readings['CT-D02-21'] = (await readProduct(page, await id('עגבניות'), '17-product-tomatoes')).net
  readings['CT-D02-22'] = (await readProduct(page, await id('אורז בסמטי'), '18-product-rice')).net
  await addDishIfMissing(page, token, 'אורז לבן להגשה', [
    { name: 'אורז בסמטי', kind: 'מוצר', qty: '0.4', unit: 'ק"ג' },
    { name: 'שמן זית', kind: 'מוצר', qty: '0.04', unit: 'ליטר' },
    { name: 'מלח', kind: 'מוצר', qty: '0.02', unit: 'ק"ג' },
  ], '19-rice-built')
  await addDishIfMissing(page, token, 'פילה סלמון עם ירקות', [
    { name: 'פילה סלמון', kind: 'מוצר', qty: '0.6', unit: 'ק"ג' },
    { name: 'תפוחי אדמה', kind: 'מוצר', qty: '0.8', unit: 'ק"ג' },
    { name: 'גזר', kind: 'מוצר', qty: '0.4', unit: 'ק"ג' },
    { name: 'שמן זית', kind: 'מוצר', qty: '0.05', unit: 'ליטר' },
  ], '20-salmon-built')

  const sauce = await readRecipe(page, token, 'רוטב עגבניות ובצל', '21-recipe-sauce')
  readings['CT-D02-23'] = sauce.header
  const salad = await readRecipe(page, token, 'סלט ירקות קצוץ', '22-recipe-salad')
  readings['CT-D02-24'] = salad.header
  const chicken = await readRecipe(page, token, 'חזה עוף ברוטב עגבניות', '23-recipe-chicken')
  ;[readings['CT-D02-25'], readings['CT-D02-26'], readings['CT-D02-27']] = chicken.rows
  readings['CT-D02-28'] = chicken.header
  const rice = await readRecipe(page, token, 'אורז לבן להגשה', '24-recipe-rice')
  ;[readings['CT-D02-29'], readings['CT-D02-30'], readings['CT-D02-31']] = rice.rows
  readings['CT-D02-32'] = rice.header
  const salmonDish = await readRecipe(page, token, 'פילה סלמון עם ירקות', '25-recipe-salmon')
  ;[readings['CT-D02-33'], readings['CT-D02-34'], readings['CT-D02-35'], readings['CT-D02-36']] = salmonDish.rows
  readings['CT-D02-37'] = salmonDish.header

  log('6. settings: the scans line and the AI requests used')
  await page.goto('/settings')
  await page.getByRole('tab', { name: 'הגדרות עסק' }).click()
  await page.waitForTimeout(1000)
  const settings = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['CT-D02-38'] = settings.match(/סריקות חשבוניות החודש: \d+ \(ללא הגבלה\)/)?.[0] ?? null
  readings['CT-D02-39'] = settings.match(/נוצלו \d+ מתוך \d+ קריאות AI · מתחדש ב-\d\d\/\d\d/)?.[0] ?? null
  await shot(page, '26-settings-usage')

  const results = compare(parseTruth(readFileSync(TRUTH, 'utf8')).filter((r) => r.id.includes('-D02-')), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, assist: ASSIST, skipAi: SKIP_AI, readings, results, notes }, null, 2))
  writeFileSync(join(EVIDENCE, 'script-network.json'), JSON.stringify(traffic, null, 2))
  copyFileSync(RECEIPT, join(EVIDENCE, 'receipt-88140.png'))
  const bad = results.filter((r) => r.result !== 'pass')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  for (const n of notes) console.log(`NOTE ${n}`)
  console.log(`READINESS ct-d02: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  expect(bad, 'every day-2 number matches the truth file').toEqual([])
})
