// Readiness run (plan 912) — restaurant, diary day 2: products, suppliers and the first prices.
// Continues on the SCRIPT business that rs-d01 made (owner rdrs_owner_906225 in logins.local.md, day 1 complete): no sign-up.
// Replays day 2 through the real screens (invoice scan, pasted price list, CSV file, AI product, product forms) and
// compares every number of the day-2 truth table (RS-D02-01 … RS-D02-33) with the truth file worked out by hand.
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts rs-d02
//
// Env: READINESS_OWNER (owner user name, default rdrs_owner_906225), READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE
//      (screenshot folder), READINESS_AI_LOG (ai-calls.log; every real AI call is logged BEFORE it is made),
//      READINESS_STEPS (comma list of the steps to play, default all: 1 invoice A, 2 S2 list, 3 CSV, 4 AI product,
//      5 products by hand, 6 tomatoes / potatoes / second prices, 7 trim, 8 trim test, 9 pages and totals).
// RUN IT ONCE per business (the day cannot be replayed twice: the products and the AI counter would double). Only with no
// other build / test / playwright process running.
//
// Drift from the diary that this script follows on purpose (each one is a finding or a note in the readiness folder):
//   - a new business holds a starter catalog (F-001): a pasted or scanned name is linked to a starter product (tomatoes,
//     cucumbers, chicken, beef) and cannot be made new by retyping; those starter products are edited into the diary's
//     products afterwards (rename, unit ק"ג, foreign supplier prices removed, price retyped because a unit change does not
//     convert it: F-008);
//   - each price-list paste and each scan makes a second hidden AI call (F-009), so RS-D02-30 is expected to differ;
//   - the diary's CSV has no unit column: the import refuses the rows ("היחידה לא מוכרת"), so a unit column is added
//     (prices-s3-units.csv; the first try with prices-s3.csv is only read);
//   - the AI product comes out in liters, category dry goods and with an invented minimum of 10: corrected by hand.
import { test, expect, type Locator, type Page } from '@playwright/test'
import { appendFileSync, copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { call, login } from './lib/api'
import { compare, loadTruth } from './lib/truth'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import {
  clickOption, exactText, findProductId, log, pickSupplier, setEvidenceDir, setNumber, shot, wasteInput,
} from './lib/ui'

process.env.READINESS_TRUTH ||= join(READINESS_DIR, 'truth', 'restaurant.md')

const OWNER = process.env.READINESS_OWNER || 'rdrs_owner_906225'
const PASSWORD = readinessPassword('rdrs_owner')
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-rs-d02')
const AI_LOG = process.env.READINESS_AI_LOG || join(READINESS_DIR, 'ai-calls.log')
const STEPS = new Set((process.env.READINESS_STEPS || '1,2,3,4,5,6,7,8,9').split(',').map((s) => s.trim()))
const FIX = resolve(__dirname, 'fixtures')
const INVOICE_A = join(FIX, 'invoice-a-40517.png')
const CSV_S3 = join(FIX, 'prices-s3-units.csv')
const S1 = 'ירקות השרון'
const S2 = 'בשר הגליל'
const S3 = 'מחלבות הצפון'
const S4 = 'מזנון הסיטונאי'

function logAiCall(what: string): void {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  appendFileSync(AI_LOG, `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())} | RS-D02-script | ${what}\n`)
}

const traffic: Array<{ method: string; path: string; status?: number; body?: string }> = []
const outages: string[] = []

// ---------------------------------------------------------------- import screen helpers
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

async function retype(page: Page, index: number, name: string): Promise<void> {
  const box = page.locator('[data-testid="import-row"]').nth(index).locator('[data-testid="import-name"]')
  await box.fill(`${name}x`)
  await page.waitForTimeout(700)
  await box.fill(name)
  await page.waitForTimeout(1500)
}

interface ImportRow { name: string; price: string; net: string; change: string; review: string; text: string }

async function importRow(page: Page, index: number): Promise<ImportRow> {
  const row = page.locator('[data-testid="import-row"]').nth(index)
  const one = async (id: string): Promise<string> => {
    const l = row.locator(`[data-testid="${id}"]`)
    return (await l.count()) > 0 ? (await l.first().innerText()).replace(/\s+/g, ' ').trim() : ''
  }
  return {
    name: await row.locator('[data-testid="import-name"]').inputValue(),
    price: await row.locator('[data-testid="import-price"]').inputValue(),
    net: await one('import-vat-net'),
    change: await one('import-change'),
    review: await one('import-flag-review'),
    text: (await row.innerText()).replace(/\s+/g, ' ').trim(),
  }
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
      const note = `${new Date().toISOString().slice(11, 19)} save attempt ${attempt + 1} did not finish (server away?)`
      outages.push(note)
      log(`   ${note}, waiting 60 s`)
      await page.waitForTimeout(60_000)
    }
  }
  throw new Error('price list could not be saved after 3 attempts')
}

// ---------------------------------------------------------------- product form helpers
async function openProductForm(page: Page, id: string): Promise<void> {
  await page.goto(`/inventory/edit/${id}`)
  await page.locator('input[placeholder="למשל: עגבניות מגי"]').waitFor()
  await page.waitForTimeout(1200)
}

async function openYieldTile(page: Page): Promise<void> {
  if (!(await page.locator('input.yield-factor-input').isVisible())) {
    await page.locator('[role=button]:visible').filter({ hasText: /^\s*לוגיקת פחת/ }).first().click()
    await page.waitForTimeout(400)
  }
}

async function saveProductForm(page: Page, label = /^עדכן מוצר$|^שמור פריט$/): Promise<void> {
  await page.getByRole('button', { name: label }).click()
  await page.waitForURL(/\/inventory\/list/, { timeout: 20_000 })
}

async function netCost(page: Page): Promise<string> {
  await page.waitForTimeout(600)
  const text = await page.locator('body').innerText()
  return text.match(/עלות נטו מחושבת \(לאחר פחת\):\s*(₪[\d,]+\.\d+)/)?.[1] ?? text.match(/(₪[\d,]+\.\d+)\s*עלות נטו/)?.[1] ?? ''
}

/** Removes every supplier chip whose name is not in `keep` (the starter catalog gives a product 4-6 foreign prices). */
async function removeForeignSuppliers(page: Page, keep: string[]): Promise<number> {
  let removed = 0
  for (let guard = 0; guard < 12; guard++) {
    const chips = page.locator('.chipe.supplier')
    const n = await chips.count()
    let target = -1
    for (let i = 0; i < n; i++) {
      const t = (await chips.nth(i).innerText()).replace(/\s+/g, ' ').trim()
      if (!keep.some((k) => t.includes(k))) { target = i; break }
    }
    if (target < 0) break
    await chips.nth(target).click()
    removed++
    await page.waitForTimeout(250)
  }
  return removed
}

async function setUnit(page: Page, unit: string): Promise<void> {
  const unitInput = page.locator('input[aria-label="בחר יחידה"]').first()
  if ((await unitInput.inputValue()) !== unit) {
    await unitInput.click()
    await clickOption(page, exactText(unit))
    await page.keyboard.press('Escape')
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await page.waitForTimeout(300)
  }
}

async function supplierPriceInput(page: Page, supplier: string): Promise<Locator> {
  const label = page.locator('label').filter({ hasText: exactText(supplier) }).first()
  await label.waitFor({ state: 'attached', timeout: 10_000 })
  const forId = await label.getAttribute('for')
  return forId ? page.locator(`[id="${forId}"]`) : label.locator('xpath=following::input[1]')
}

async function setSupplierPrice(page: Page, supplier: string, price: string): Promise<void> {
  const input = await supplierPriceInput(page, supplier)
  await input.fill(price)
  await page.keyboard.press('Tab')
}

async function openSupplierTile(page: Page): Promise<Locator> {
  const direct = page.locator('input.custom-select-input[placeholder="בחר ספק"]')
  if (await direct.isVisible()) return direct
  if (await page.locator('#csd-2-input').isVisible()) return page.locator('#csd-2-input')
  await page.locator('[role=button]:visible').filter({ hasText: exactText('ספק') }).first().click()
  return page.locator('#csd-2-input')
}

async function addSupplierWithPrice(page: Page, search: string, full: string, price: string): Promise<void> {
  await pickSupplier(page, await openSupplierTile(page), search, full)
  await page.waitForTimeout(500)
  await setSupplierPrice(page, full, price)
}

async function setMinStock(page: Page, value: string): Promise<void> {
  const box = page.getByText('רמת מלאי מינימלית', { exact: true }).first().locator('xpath=following::input[@type="number"][1]')
  if (!(await box.isVisible())) {
    await page.locator('[role=button]:visible').filter({ hasText: /^\s*רמת מלאי מינימלית/ }).first().click()
    await page.waitForTimeout(300)
  }
  await setNumber(box, value)
}

async function setName(page: Page, name: string): Promise<void> {
  await page.locator('input[placeholder="למשל: עגבניות מגי"]').fill(name)
}

/** The starter catalog's product (or an earlier import's) by its possible names. */
async function findAny(token: string, names: string[]): Promise<string> {
  for (const n of names) {
    const id = await findProductId(token, n)
    if (id) return id
  }
  throw new Error(`product not found: ${names.join(' / ')}`)
}

async function addPurchaseUnit(page: Page, id: string, pack: { name: string; key: string; qty: string }, supplier?: string): Promise<string> {
  await openProductForm(page, id)
  await page.locator('button').filter({ hasText: 'הוסף יחידת רכש' }).click()
  const unitBoxes = page.locator('input[placeholder="בחר יחידה"]')
  let empty = unitBoxes.last()
  for (let i = 0; i < (await unitBoxes.count()); i++) {
    if ((await unitBoxes.nth(i).inputValue()) === '') empty = unitBoxes.nth(i)
  }
  await empty.click()
  await empty.pressSequentially(pack.name, { delay: 25 })
  const existing = page.locator('[role=option]').filter({ hasText: exactText(pack.name) })
  let note = 'new unit'
  if ((await existing.count()) > 0) {
    note = 'unit already in the picker'
    await clickOption(page, exactText(pack.name))
  } else {
    await clickOption(page, /^\s*הוסף/)
  }
  const dialogName = page.locator('input[placeholder="למשל: דלי"]')
  const dialogShown = await dialogName.waitFor({ state: 'visible', timeout: 4000 }).then(() => true).catch(() => false)
  if (dialogShown) {
    await dialogName.locator('xpath=following::input[1]').fill(pack.qty)
    await page.getByRole('button', { name: 'אשר ושמור יחידה' }).click()
    const keyAsked = await page.getByText('הזן מפתח אנגלי').waitFor({ state: 'visible', timeout: 4000 }).then(() => true).catch(() => false)
    if (keyAsked) {
      await page.keyboard.type(pack.key)
      await page.getByRole('button', { name: 'שמור יחידה', exact: true }).click()
    }
    await page.waitForTimeout(1200)
  } else {
    // a unit that already exists asks for its quantity in the purchase-unit row
    note += ' (no dialog)'
    const row = page.locator('input[placeholder="בחר יחידה"]').first().locator('xpath=following::input[@type="number"][1]')
    if (await row.isVisible().catch(() => false)) await row.fill(pack.qty)
  }
  if (supplier) {
    try {
      await page.getByText('ספקים וברקוד', { exact: true }).first().click({ timeout: 4000 })
      await page.locator('button:has-text("בחר ספק")').first().click({ timeout: 4000 })
      await clickOption(page, exactText(supplier))
    } catch {
      note += '; supplier link not made'
    }
  }
  await saveProductForm(page)
  return note
}

/** The AI counter line of the settings page, read after each AI step to see which calls the app counts (F-009). */
async function usageLine(page: Page): Promise<string> {
  const back = page.url()
  await page.goto('/settings')
  await page.getByRole('tab', { name: 'הגדרות עסק' }).click()
  await page.waitForTimeout(900)
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  await page.goto(back)
  return text.match(/נוצלו \d+ מתוך \d+ קריאות AI/)?.[0] ?? '?'
}

// ---------------------------------------------------------------- the day
test('RS day 2: products, suppliers and the first prices (script business of day 1)', async ({ page }) => {
  test.setTimeout(2_400_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = {}
  const notes: string[] = []
  const note = (s: string) => { notes.push(s); log(`   NOTE ${s}`) }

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

  log(`0. sign in as ${OWNER}`)
  const session = await login(OWNER, PASSWORD)
  const token = session.data.token as string
  expect(token, `${OWNER} can log in through the server`).toBeTruthy()
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(OWNER)
  await page.locator('#auth-password').fill(PASSWORD)
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })

  // ------------------------------------------------ 1. invoice A (AI scan)
  if (STEPS.has('1')) {
    log('1. [AI] invoice A scan — ירקות השרון, 40517')
    await openImport(page)
    await chooseImportSupplier(page, 'ירקות', S1)
    logAiCall('invoice A scan (supplier ירקות השרון, image upload)')
    logAiCall('(inside invoice A scan) AI product-name matching call')
    await page.locator('[data-testid="import-photo-upload-input"]').setInputFiles(INVOICE_A)
    await waitPreview(page, 5)
    await shot(page, '01-invoice-a-all-linked')
    const header = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    readings['RS-D02-07'] = header.match(/המחירים (?:בחשבונית )?כוללים מע״מ(?:\. נשמר המחיר לפני מע״מ\.)?/)?.[0] ?? null
    const strip = header.slice(header.indexOf('פרטי החשבונית'), header.indexOf('נקרא מקובץ') + 12)
    note(`invoice A header strip on screen: "${strip}"`)
    // the diary wants five NEW products: retype each name (a name the starter catalog knows stays linked: F-010)
    const names = ['עגבניות', 'בצל יבש', 'תפוחי אדמה', 'מלפפונים', 'בזיליקום טרי']
    for (let i = 0; i < names.length; i++) await retype(page, i, names[i])
    await shot(page, '02-invoice-a-after-retype')
    const rows: ImportRow[] = []
    for (let i = 0; i < 5; i++) rows.push(await importRow(page, i))
    const netOf = (r: ImportRow) => r.net.match(/₪[\d,]+\.\d+/)?.[0] ?? r.net
    readings['RS-D02-01'] = netOf(rows[0])
    readings['RS-D02-02'] = netOf(rows[1])
    readings['RS-D02-03'] = netOf(rows[2])
    readings['RS-D02-04'] = netOf(rows[3])
    readings['RS-D02-05'] = netOf(rows[4])
    readings['RS-D02-06'] = String(await page.locator('[data-testid="import-flag-review"]').count())
    const changes = rows.map((r) => r.change).filter((c) => c !== '')
    readings['RS-D02-08'] = changes.length === 0 ? 'empty on all five rows' : changes.join(' / ')
    note(`invoice A rows after retyping: ${rows.map((r) => `${r.name} [${r.net}] ${r.change}`).join(' | ')}`)
    const summary = await saveAll(page)
    log(`   saved: ${summary}`)
    readings['RS-D02-09'] = summary
    await shot(page, '03-invoice-a-saved')
    note(`AI counter after invoice A: ${await usageLine(page)}`)
  }

  // ------------------------------------------------ 2. pasted list S2 (AI)
  if (STEPS.has('2')) {
    log('2. [AI] pasted price list — בשר הגליל')
    await openImport(page)
    await chooseImportSupplier(page, 'בשר', S2)
    await page.locator('[data-testid="import-text"]').fill('ספק: בשר הגליל — מחירון (המחירים ללא מע״מ)\nחזה עוף טרי — ₪36.00 לק״ג\nבשר בקר טחון — ₪60.00 לק״ג')
    logAiCall('price-list paste S2 (supplier בשר הגליל, chicken + beef)')
    logAiCall('(inside paste S2) AI product-name matching call')
    await page.locator('[data-testid="import-parse"]').click()
    await waitPreview(page, 2)
    await shot(page, '04-paste-s2-preview')
    const chicken = await importRow(page, 0)
    const beef = await importRow(page, 1)
    readings['RS-D02-10'] = chicken.price
    readings['RS-D02-11'] = beef.price
    note(`S2 rows: ${chicken.name} ${chicken.price} [${chicken.text}] | ${beef.name} ${beef.price} [${beef.text}]`)
    log(`   saved: ${await saveAll(page)}`)
    note(`AI counter after the S2 list: ${await usageLine(page)}`)
  }

  // ------------------------------------------------ 3. CSV file S3
  if (STEPS.has('3')) {
    log('3. CSV file — מחלבות הצפון')
    await page.goto('/inventory/import-file')
    await page.locator('[data-testid="file-import-input"]').setInputFiles(CSV_S3)
    await page.locator('[data-testid="file-import-preview"]').waitFor()
    await pickSupplier(page, page.locator('input.custom-select-input').first(), 'מחלבות', S3)
    await page.getByText('המחיר בקובץ הוא למארז', { exact: true }).click()
    await page.waitForTimeout(1500)
    await shot(page, '05-csv-s3-preview')
    const preview = (await page.locator('[data-testid="file-import-preview"]').innerText()).replace(/\s+/g, ' ')
    const priceOf = (name: string): string | null => {
      const m = preview.match(new RegExp(`${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+\\S+\\s+([\\d.,]+)`))
      return m ? m[1] : null
    }
    readings['RS-D02-12'] = priceOf('גבינת פרמזן')
    readings['RS-D02-13'] = priceOf('גבינת פטה')
    readings['RS-D02-14'] = priceOf('ביצים L')
    note(`CSV preview text: ${preview}`)
    await page.locator('[data-testid="file-import-save"]').click()
    const saved = await page.getByText(/נשמרו: \d+ חדשים/).waitFor({ timeout: 20_000 }).then(() => true).catch(() => false)
    if (!saved) note('CSV save line not seen (the same file was imported before on this business?)')
    await shot(page, '06-csv-s3-saved')
  }

  // ------------------------------------------------ 4. AI product from text
  if (STEPS.has('4')) {
    log('4. [AI] product from text — מים מינרליים')
    await page.goto('/inventory/list')
    await page.getByRole('button', { name: 'פעולות מהירות' }).click()
    await page.getByRole('button', { name: 'צור עם AI' }).click()
    await page.getByPlaceholder(/תאר את המוצר/).fill('מים מינרליים בקבוק 1.5 ליטר')
    logAiCall('product from text (מים מינרליים בקבוק 1.5 ליטר)')
    await page.getByRole('button', { name: 'צור מוצר' }).click()
    await page.getByRole('button', { name: 'החל', exact: true }).waitFor({ timeout: 60_000 })
    await shot(page, '07-ai-product-dialog')
    const dialog = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    note(`AI product dialog: ${dialog.slice(dialog.indexOf('צור מוצר עם AI'), dialog.indexOf('צור מוצר עם AI') + 330)}`)
    await page.getByRole('button', { name: 'החל', exact: true }).click()
    await page.waitForURL(/\/inventory\/edit\//, { timeout: 20_000 })
    await page.waitForTimeout(1000)
    note(`AI counter after the AI product: ${await usageLine(page)}`)
    // diary: base unit יחידה (the AI chose liters), no minimum (the AI invented 10), price from S4 typed by hand
    await setName(page, 'מים מינרליים 1.5 ליטר')
    await setUnit(page, 'יחידה')
    await setMinStock(page, '0')
    await addSupplierWithPrice(page, 'מזנון', S4, '3')
    await shot(page, '08-water-form')
    await saveProductForm(page)
  }

  if (STEPS.has('4b')) {
    // only for the hand-played business: its AI product already exists, so only the corrections are made
    log('4b. correct the AI product by hand')
    await openProductForm(page, await findAny(token, ['מים מינרליים בקבוק 1.5 ליטר']))
    await setName(page, 'מים מינרליים 1.5 ליטר')
    await setUnit(page, 'יחידה')
    await setMinStock(page, '0')
    await addSupplierWithPrice(page, 'מזנון', S4, '3')
    await shot(page, '08-water-form')
    await saveProductForm(page)
  }

  // ------------------------------------------------ 5. products by hand (S4 and the starter ones)
  const prices = { oil: '30', spaghetti: '12', crumbs: '10', buns: '1.5', salt: '3', focaccia: '6' }
  if (STEPS.has('5')) {
    log('5. products by hand, S4')
    // starter products: foreign suppliers out, unit as the diary says, S4 price typed after the unit (F-008)
    const starter: Array<{ names: string[]; unit: string; price: string; label: string }> = [
      { names: ['שמן זית'], unit: 'ליטר', price: prices.oil, label: 'שמן זית' },
      { names: ['ספגטי יבש'], unit: 'ק"ג', price: prices.spaghetti, label: 'ספגטי יבש' },
      { names: ['לחמניות המבורגר'], unit: 'יחידה', price: prices.buns, label: 'לחמניות המבורגר' },
    ]
    for (const s of starter) {
      const id = await findAny(token, s.names)
      await openProductForm(page, id)
      const before = await page.locator('.chipe.supplier').count()
      const removed = await removeForeignSuppliers(page, [S4])
      await setUnit(page, s.unit)
      if ((await page.locator('.chipe.supplier').filter({ hasText: S4 }).count()) === 0) await addSupplierWithPrice(page, 'מזנון', S4, s.price)
      else await setSupplierPrice(page, S4, s.price)
      note(`${s.label}: starter product with ${before} supplier prices, ${removed} removed, unit ${s.unit}, price ${s.price} typed`)
      await shot(page, `09-${s.label}`)
      await saveProductForm(page)
    }
    // products the starter catalog does not have
    const fresh: Array<{ name: string; unit: string; price: string }> = [
      { name: 'פירורי לחם', unit: 'ק"ג', price: prices.crumbs },
      { name: 'מלח', unit: 'ק"ג', price: prices.salt },
      { name: "פוקאצ'ה", unit: 'יחידה', price: prices.focaccia },
    ]
    for (const f of fresh) {
      if (await findProductId(token, f.name)) continue // made by an earlier try of this step
      await page.goto('/inventory/add')
      await page.locator('input[placeholder="למשל: עגבניות מגי"]').fill(f.name)
      await setUnit(page, f.unit)
      await page.locator('input[placeholder="0.00"]').fill(f.price)
      await pickSupplier(page, await openSupplierTile(page), 'מזנון', S4)
      await page.waitForTimeout(400)
      await shot(page, `10-new-${f.name}`)
      await saveProductForm(page, /^שמור פריט$/)
    }
    // the diary's purchase units (S4 / S3)
    const packs: Array<{ names: string[]; pack: { name: string; key: string; qty: string }; supplier: string }> = [
      { names: ['שמן זית'], pack: { name: 'פח', key: 'tin', qty: '5' }, supplier: S4 },
      { names: ['לחמניות המבורגר'], pack: { name: 'אריזה', key: 'pack', qty: '12' }, supplier: S4 },
      { names: ['ביצים L'], pack: { name: 'תבנית', key: 'tray', qty: '30' }, supplier: S3 },
    ]
    for (const p of packs) {
      const id = await findAny(token, p.names)
      const all = (await call('GET', '/data/products', { token })).data as Array<{ _id: string; purchaseOptions?: unknown[] }>
      if ((all.find((x) => x._id === id)?.purchaseOptions ?? []).length > 0) continue // already made by an earlier try of this step
      const r = await addPurchaseUnit(page, id, p.pack, p.supplier)
      note(`purchase unit ${p.pack.name} (${p.pack.qty}) on ${p.names[0]}: ${r}`)
    }
  }

  // ------------------------------------------------ 6. second prices, tomatoes
  const tomatoNames = ['עגבניות', 'עגבניה']
  if (STEPS.has('6')) {
    log('6. tomatoes: starter product into the diary product, then the second supplier price')
    const tomatoId = await findAny(token, tomatoNames)
    await openProductForm(page, tomatoId)
    const before = await page.locator('.chipe.supplier').count()
    const removed = await removeForeignSuppliers(page, [S1])
    await setUnit(page, 'ק"ג')
    await setName(page, 'עגבניות')
    await setSupplierPrice(page, S1, '8')
    note(`tomatoes: ${before} supplier prices on the starter product, ${removed} removed; unit changed to ק"ג then the S1 price retyped 8`)
    await saveProductForm(page)

    // potatoes S4 7.00 (and the tomatoes session below reads the form numbers)
    const potatoId = await findAny(token, ['תפוחי אדמה'])
    await openProductForm(page, potatoId)
    await addSupplierWithPrice(page, 'מזנון', S4, '7')
    await saveProductForm(page)

    await openProductForm(page, tomatoId)
    await openYieldTile(page)
    await setNumber(wasteInput(page), '20')
    readings['RS-D02-21'] = await page.locator('input.yield-factor-input').inputValue()
    readings['RS-D02-15'] = await netCost(page)
    await shot(page, '11-tomatoes-s1-only')
    await addSupplierWithPrice(page, 'מזנון', S4, '10')
    readings['RS-D02-16'] = await netCost(page)
    await shot(page, '12-tomatoes-s4-added')
    await saveProductForm(page)
    note(`tomatoes purchase unit: ${await addPurchaseUnit(page, tomatoId, { name: 'ארגז', key: 'crate', qty: '10' }, S1)}`)
    await openProductForm(page, tomatoId)
    await openYieldTile(page)
    readings['RS-D02-17'] = await netCost(page)
    await shot(page, '13-tomatoes-reopened')
  }

  // ------------------------------------------------ 7. trim and minimum stock
  if (STEPS.has('7')) {
    log('7. trim and minimum stock')
    const onionId = await findAny(token, ['בצל יבש'])
    await openProductForm(page, onionId)
    await openYieldTile(page)
    await setNumber(page.locator('input.yield-factor-input'), '0.9')
    readings['RS-D02-22'] = await wasteInput(page).inputValue()
    await saveProductForm(page)
    await openProductForm(page, onionId)
    await openYieldTile(page)
    readings['RS-D02-18'] = await netCost(page)

    const potatoId = await findAny(token, ['תפוחי אדמה'])
    await openProductForm(page, potatoId)
    await openYieldTile(page)
    await setNumber(wasteInput(page), '20')
    await saveProductForm(page)
    await openProductForm(page, potatoId)
    await openYieldTile(page)
    readings['RS-D02-19'] = await netCost(page)

    const chickenId = await findAny(token, ['חזה עוף טרי', 'חזה עוף'])
    await openProductForm(page, chickenId)
    const before = await page.locator('.chipe.supplier').count()
    const removed = await removeForeignSuppliers(page, [S2])
    note(`chicken: starter product "חזה עוף טרי" with ${before} supplier prices, ${removed} foreign removed`)
    await openYieldTile(page)
    await setNumber(wasteInput(page), '10')
    await setMinStock(page, '8')
    await saveProductForm(page)
    await openProductForm(page, chickenId)
    await openYieldTile(page)
    readings['RS-D02-20'] = await netCost(page)
    await shot(page, '14-chicken-reopened')

    const beefId = await findAny(token, ['בשר בקר טחון'])
    await openProductForm(page, beefId)
    const beefBefore = await page.locator('.chipe.supplier').count()
    const beefRemoved = await removeForeignSuppliers(page, [S2])
    note(`beef: starter product with ${beefBefore} supplier prices, ${beefRemoved} foreign removed`)
    await setMinStock(page, '10')
    await saveProductForm(page)

    const mins: Array<[string[], string]> = [[['עגבניות', 'עגבניה'], '10'], [['גבינת פרמזן'], '2'], [['ביצים L'], '60'], [['שמן זית'], '10'], [['לחמניות המבורגר'], '48']]
    for (const [names, v] of mins) {
      await openProductForm(page, await findAny(token, names))
      await setMinStock(page, v)
      await saveProductForm(page)
    }
  }

  // ------------------------------------------------ 8. trim test on cucumbers
  if (STEPS.has('8')) {
    log('8. trim test on cucumbers (not kept)')
    const cucumberId = await findAny(token, ['מלפפונים', 'מלפפון'])
    await openProductForm(page, cucumberId)
    const before = await page.locator('.chipe.supplier').count()
    const removed = await removeForeignSuppliers(page, [S1])
    await setUnit(page, 'ק"ג')
    await setName(page, 'מלפפונים')
    await setSupplierPrice(page, S1, '6')
    note(`cucumbers: starter product "מלפפון" with ${before} supplier prices, ${removed} foreign removed, renamed, price 6 retyped`)
    await saveProductForm(page)

    await openProductForm(page, cucumberId)
    await openYieldTile(page)
    await setNumber(wasteInput(page), '33.3')
    readings['RS-D02-23'] = await page.locator('input.yield-factor-input').inputValue()
    readings['RS-D02-25'] = await netCost(page)
    await shot(page, '15-cucumbers-waste-33')
    await saveProductForm(page)
    await openProductForm(page, cucumberId)
    await openYieldTile(page)
    readings['RS-D02-24'] = await wasteInput(page).inputValue()
    await setNumber(wasteInput(page), '0')
    await saveProductForm(page)
    await openProductForm(page, cucumberId)
    await openYieldTile(page)
    readings['RS-D02-26'] = `${await netCost(page)} (yield ${await page.locator('input.yield-factor-input').inputValue()})`
    await shot(page, '16-cucumbers-reset')
  }

  // ------------------------------------------------ 9. pages and totals
  if (STEPS.has('9')) {
    log('9. invoices, price history, lists, dashboard, settings')
    await page.goto('/inventory/invoices')
    await page.waitForTimeout(2000)
    const inv = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    await shot(page, '17-invoices')
    const invoiceRows = inv.match(/(\d{2}\/\d{2}\/\d{2})\s+(\d{5,})/g) ?? []
    readings['RS-D02-32'] = `${invoiceRows.length} — number ${inv.match(/\b40517\b/)?.[0] ?? '?'}, ${inv.includes(S1) ? S1 : '?'}`
    note(`invoices page: ${inv.slice(inv.indexOf('חשבוניות'), inv.indexOf('חשבוניות') + 260)}`)

    const tomatoId = await findAny(token, tomatoNames)
    await page.goto(`/inventory/price-history/${tomatoId}`)
    await page.waitForTimeout(2000)
    await shot(page, '18-price-history-tomatoes')
    const hist = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    const histRows = (hist.match(/\d\d\.\d\d\.\d\d\s+\S+\s+\S+\s+\S+\s+\S+/g) ?? []).map((r) => r.replace(/^\d\d\.\d\d\.\d\d\s+/, ''))
    readings['RS-D02-33'] = `${histRows.length} rows: ${histRows.join(' | ')}`
    note(`price history tomatoes (raw): ${hist.slice(hist.indexOf('היסטוריית'), hist.indexOf('היסטוריית') + 300)}`)

    await page.goto('/inventory/list')
    await page.waitForTimeout(2500)
    await shot(page, '19-products-list')
    const list = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    readings['RS-D02-27'] = list.match(/רשימת מוצרים\s+(\d[\d,]*)/)?.[1] ?? null

    await page.goto('/suppliers/list')
    await page.waitForTimeout(2000)
    const searchBox = page.getByRole('textbox', { name: 'חיפוש' })
    if ((await searchBox.count()) > 0) await searchBox.fill('')
    await page.waitForTimeout(800)
    await shot(page, '20-suppliers-list')
    const linked: string[] = []
    for (const [code, name] of [['S1', S1], ['S2', S2], ['S3', S3], ['S4', S4]] as const) {
      const row = page.locator('.c-list-row').filter({ has: page.locator('.col-name', { hasText: exactText(name) }) }).first()
      const cells = (await row.locator('.c-list-body-cell').allInnerTexts()).map((c) => c.replace(/\s+/g, ' ').trim())
      linked.push(`${code} ${cells[6] ?? '?'}`)
    }
    readings['RS-D02-28'] = linked.join(' · ')

    await page.goto('/dashboard')
    await page.waitForTimeout(3000)
    await shot(page, '21-dashboard')
    const dash = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    readings['RS-D02-29'] = dash.match(/מלאי נמוך\s+(\d+)/)?.[1] ?? null

    await page.goto('/settings')
    await page.getByRole('tab', { name: 'הגדרות עסק' }).click()
    await page.waitForTimeout(1000)
    const settings = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    readings['RS-D02-30'] = settings.match(/נוצלו \d+ מתוך \d+ קריאות AI · מתחדש ב-\d\d\/\d\d/)?.[0] ?? null
    readings['RS-D02-31'] = settings.match(/סריקות חשבוניות החודש: \d+ \(ללא הגבלה\)/)?.[0] ?? null
    await shot(page, '22-settings-usage')
  }

  const rows = loadTruth('D02')
  const results = compare(rows, readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, steps: [...STEPS], readings, results, notes, outages }, null, 2))
  writeFileSync(join(EVIDENCE, 'script-network.json'), JSON.stringify(traffic, null, 2))
  copyFileSync(INVOICE_A, join(EVIDENCE, 'invoice-a-40517.png'))
  const bad = results.filter((r) => r.result !== 'pass' && r.result !== 'not-read')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS rs-d02: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} not-read=${results.filter((r) => r.result === 'not-read').length} of ${results.length}`)
  expect(bad, 'every day-2 number matches the truth file').toEqual([])
})
