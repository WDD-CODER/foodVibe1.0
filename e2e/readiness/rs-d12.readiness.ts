// Readiness run (plan 912) — restaurant, diary day 12: the second weekly price change (invoice C of בשר הגליל, two pasted price lists).
// Continues on the SCRIPT business of rs-d01 … rs-d11 (owner rdrs_owner_906225): no sign-up.
// Replays day 12 through the real screens and compares the day-12 truth rows RS-D12-01 … RS-D12-33.
//
//   READINESS_EVIDENCE=<evidence>/RS-D12/script-run-evidence npx playwright test -c e2e/readiness/playwright.readiness.config.ts rs-d12 --output=<scratch>/pw-out
//
// Real AI: ONE invoice scan (POST /ai/invoices/read; no separate name-matching call was seen on invoice C) and TWO pasted price
// lists (POST /ai/parse-price-list each). Each is logged in ai-calls.log BEFORE the call.
// "Skip what already exists" guards, checked BEFORE every AI step: the S2 chicken price is already 39.60 -> invoice C is not
// scanned again; the S1 cucumber price is already 5.50 -> list S1 is not pasted again; the S4 tomato price is already 10.40 ->
// list S4 is not pasted again; the S2 order is already received -> the receipt is not saved again. Readings of the first run are
// kept in evidence/RS-D12/script-readings.json (outside test-results, which Playwright empties) and merged.
// Passwords only through ./lib/secrets. Network capture: writes (POST/PUT) only, never /api/v1/auth/ requests.
//
// Drift followed on purpose (each one is a finding or a note in the readiness folder):
//   - F-044: the printed "בשר הגליל בע״מ" is not matched to the supplier "בשר הגליל" (no tax id yet): picked by hand in the picker;
//   - F-010: the AI links "חזה עוף" to the starter product: linked to "חזה עוף טרי" by typing the name;
//   - F-065: the credit-request quantity boxes start empty: 13.5 and 3 are typed;
//   - F-037: the target levels are not kept after a reload: the seven targets are retyped on /inventory/par ("כל הימים" first, F-076);
//   - F-008: the tomato price history also holds the day-2 unit-change rows;
//   - the script business holds day 7 in the onion-rejected variant (cucumbers on hand 6, onion 9): reorder reads may differ in the covered list.
import { test, expect, type Page } from '@playwright/test'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { clickOption, exactText, findProductId, log, setEvidenceDir, shot } from './lib/ui'

process.env.READINESS_TRUTH ||= join(READINESS_DIR, 'truth', 'restaurant.md')

const OWNER = process.env.READINESS_OWNER || 'rdrs_owner_906225'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-rs-d12')
const AI_LOG = process.env.READINESS_AI_LOG || join(READINESS_DIR, 'ai-calls.log')
const READINGS_FILE = process.env.READINESS_READINGS || join(READINESS_DIR, 'evidence', 'RS-D12', 'script-readings.json')
const INVOICE_C = resolve(__dirname, 'fixtures', 'invoice-c-77310.png')

const TARGETS: Array<[string, string]> = [
  ['חזה עוף טרי', '25'],
  ['בשר בקר טחון', '15'],
  ['מלפפונים', '6'],
  ['עגבניות', '20'],
  ['תפוחי אדמה', '25'],
  ['בצל יבש', '10'],
  ['בזיליקום טרי', '1'],
]

interface Source {
  supplierId: string
  price: number
}
interface Product {
  _id: string
  nameHebrew: string
  sources?: Source[]
}
interface Order {
  _id: string
  supplierName: string
  status: string
  source?: string
  createdAt: number
  lines?: Array<{ name: string }>
}

function norm(t: string): string {
  return t.replace(/[‎‏‪-‮]/g, '').replace(/\s+/g, ' ').trim()
}

function logAiCall(what: string): void {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  appendFileSync(AI_LOG, `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())} | RS-D12-script | ${what}\n`)
}

async function signIn(page: Page, user: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(user)
  await page.locator('#auth-password').fill(readinessPassword(user))
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
}

function parRow(page: Page, name: string) {
  return page.locator('[data-testid=par-row]').filter({ has: page.locator('[role=cell]').first().getByText(name, { exact: true }) }).first()
}

async function typeTarget(page: Page, name: string, value: string): Promise<void> {
  await page.getByRole('textbox', { name: 'חיפוש לפי שם' }).fill(name)
  await page.waitForTimeout(1000)
  const box = parRow(page, name).getByTestId('par-target')
  await box.fill(value)
  await box.press('Tab')
  await page.waitForTimeout(900)
}

async function onHand(page: Page, name: string): Promise<string | null> {
  await page.getByRole('textbox', { name: 'חיפוש לפי שם' }).fill(name)
  await page.waitForTimeout(1200)
  const txt = norm(await parRow(page, name).innerText())
  const m = txt.match(/(\d+(?:\.\d+)?)\s*(ק"ג|יחידה|ליטר|גרם)\s*·\s*נספר/)
  return m ? `${m[1]} ${m[2]}` : null
}

async function netCost(page: Page): Promise<string> {
  await page.waitForTimeout(600)
  const text = await page.locator('body').innerText()
  return text.match(/עלות נטו מחושבת \(לאחר פחת\):\s*(₪[\d,]+\.\d+)/)?.[1] ?? ''
}

async function recipeHeader(page: Page, token: string, name: string, shotName: string): Promise<string> {
  let id: string | null = null
  for (const type of ['dishes', 'recipes']) {
    const list = (await call('GET', `/data/${type}`, { token })).data as Array<{ _id: string; nameHebrew: string; seeded?: boolean; legacyImport?: boolean }>
    const hit = list.find((x) => x.nameHebrew === name && !x.seeded && !x.legacyImport)
    if (hit) { id = hit._id; break }
  }
  expect(id, `recipe ${name} exists`).not.toBeNull()
  await page.goto(`/recipe-builder/${id}`)
  await page.locator('.metric-group-weight-volume').waitFor()
  await page.waitForTimeout(1800)
  const header = (await page.locator('body').innerText()).match(/₪[\d,]+\.\d\d/)?.[0] ?? ''
  await shot(page, shotName)
  return header
}

/** Pick a supplier in the "ספק (רשות)" picker of the import page. */
async function pickImportSupplier(page: Page, supplier: string): Promise<void> {
  await page.getByRole('textbox', { name: 'ללא ספק' }).first().click()
  await clickOption(page, exactText(supplier))
  await page.waitForTimeout(1800)
}

async function openImportInApp(page: Page): Promise<void> {
  await page.goto('/recipe-book')
  await page.waitForTimeout(2000)
  await page.getByRole('link', { name: 'מלאי', exact: true }).first().click()
  await page.getByRole('button', { name: 'פעולות מהירות' }).click()
  await page.getByRole('button', { name: 'ייבוא מוצרים' }).first().click()
  await page.locator('[data-testid="import-text"]').waitFor()
}

async function pasteList(page: Page, text: string): Promise<void> {
  await page.locator('[data-testid="import-text"]').fill(text)
  await page.getByRole('button', { name: 'נתח' }).click()
  await expect(page.locator('[data-testid="import-row"]').first()).toBeVisible({ timeout: 60_000 })
  await page.waitForTimeout(1200)
}

const rowText = async (page: Page, i: number) => norm(await page.locator('[data-testid="import-row"]').nth(i).innerText())

function changeOf(t: string): string {
  return `${t.match(/[+-]\d+\.\d%/)?.[0] ?? ''} ${t.match(/היה ₪[\d.]+ אצל [^+\-–]*/)?.[0] ?? ''}${/עליית מחיר/.test(t) ? ' עליית מחיר' : ' (ללא תג עליית מחיר)'}`.trim()
}

test('restaurant day 12: invoice C, two price lists, the receipt, costs and alerts (script business of day 1)', async ({ page }) => {
  test.setTimeout(1_200_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  mkdirSync(join(READINESS_DIR, 'evidence', 'RS-D12'), { recursive: true })
  const readings: Record<string, string | null> = existsSync(READINGS_FILE) ? JSON.parse(readFileSync(READINGS_FILE, 'utf8')) : {}
  const put = (id: string, v: string | null) => {
    if (v !== null || !(id in readings)) readings[id] = v
    writeFileSync(READINGS_FILE, JSON.stringify(readings, null, 2))
  }
  const notes: string[] = []
  const traffic: string[] = []
  page.on('response', (res) => {
    const req = res.request()
    const u = req.url()
    if (!u.includes('/api/v1/') || u.includes('/api/v1/auth/')) return
    if (req.method() === 'GET') return
    traffic.push(`${req.method()} ${u.replace(/^.*\/api\/v1/, '')} -> ${res.status()}`)
  })

  log(`0. sign in as ${OWNER}`)
  const session = await login(OWNER, readinessPassword(OWNER))
  const token = session.data.token as string
  expect(token, `${OWNER} can log in through the server`).toBeTruthy()
  const suppliers = (await call('GET', '/data/suppliers', { token })).data as Array<{ _id: string; nameHebrew: string }>
  const supplierId = (name: string) => suppliers.find((s) => s.nameHebrew === name)!._id
  const priceOf = async (product: string, supplier: string): Promise<number | undefined> => {
    const products = (await call('GET', '/data/products', { token })).data as Product[]
    return products.find((p) => p.nameHebrew === product)?.sources?.find((s) => s.supplierId === supplierId(supplier))?.price
  }
  const stockOrders = async (): Promise<Order[]> =>
    ((await call('GET', '/data/purchaseOrders', { token })).data as Order[]).filter((o) => o.source === 'stock')
  const tomatoId = await findProductId(token, 'עגבניות')
  expect(tomatoId, 'tomatoes exist').toBeTruthy()
  await signIn(page, OWNER)

  // ---- step 1: invoice C (AI) --------------------------------------------------------------------------------------------------
  if ((await priceOf('חזה עוף טרי', 'בשר הגליל')) === 39.6) {
    log('1. the S2 chicken price is already 39.60: invoice C is not scanned again (readings of the first run are kept)')
  } else {
    log('1. [AI] invoice C scan, reached from inside the app')
    await openImportInApp(page)
    logAiCall('[AI] invoice C scan (image upload, no supplier chosen first), script business')
    await page.locator('[data-testid="import-photo-upload-input"]').setInputFiles(INVOICE_C)
    await expect(page.locator('[data-testid="import-row"]')).toHaveCount(2, { timeout: 90_000 })
    await page.locator('[data-testid="import-matching"]').waitFor({ state: 'detached', timeout: 90_000 }).catch(() => undefined)
    await page.waitForTimeout(1500)
    await shot(page, '01-invoice-c-preview')
    const strip = norm(await page.locator('[data-testid="invoice-strip"]').innerText())
    const printed = await page.locator('[data-testid="invoice-strip"] input').first().inputValue().catch(() => '')
    notes.push(`header strip: ${strip}; printed supplier box: ${printed}`)
    const unmatched = await page.getByText('ספק לא קיים').first().isVisible().catch(() => false)
    put('RS-D12-01', `${printed}${unmatched ? ' (chip: ספק לא קיים; the app did not match the existing supplier בשר הגליל, picked by hand)' : ' (matched)'}`)
    notes.push(`row 1 as read by the AI: ${await rowText(page, 0)}`)
    if (unmatched) await pickImportSupplier(page, 'בשר הגליל')
    notes.push(`row 1 after the supplier pick: ${await rowText(page, 0)}`)
    if (!/קיים במלאי:\s*חזה עוף טרי/.test(await rowText(page, 0))) {
      notes.push('row 1 linked to the starter "חזה עוף" (F-010): linked to "חזה עוף טרי" by typing the name')
      await page.locator('[data-testid="import-row"]').first().locator('[data-testid="import-name"]').fill('חזה עוף טרי')
      await page.waitForTimeout(2500)
    }
    put('RS-D12-02', changeOf(await rowText(page, 0)))
    put('RS-D12-03', changeOf(await rowText(page, 1)))
    await shot(page, '02-invoice-c-linked')

    await page.locator('[data-testid="import-save"]').click()
    const confirm = page.getByRole('button', { name: 'לשמור את המחירים' })
    await confirm.waitFor({ state: 'visible', timeout: 10_000 })
    notes.push(`confirm dialog: ${norm(await page.locator('body').innerText()).match(/שינוי מחיר חריג.{0,200}/)?.[0] ?? ''}`)
    await confirm.click()
    await page.getByText(/\d+ נוצרו, \d+ עודכנו/).first().waitFor({ timeout: 30_000 })
    await page.waitForTimeout(1500)
    const after = norm(await page.locator('body').innerText())
    notes.push(`save summary: ${after.match(/\d+ נוצרו, \d+ עודכנו, \d+ דולגו/)?.[0] ?? '?'}`)
    put('RS-D12-04', after.match(/\d+ פריטים חויבו מעל המחיר המוסכם/)?.[0] ?? null)
    const burger = page.locator('[data-testid="price-impact-suggestion"]').filter({ hasText: 'המבורגר הבית' }).first()
    const burgerText = (await burger.count()) ? norm(await burger.innerText()) : ''
    const sug = burgerText.match(/₪([\d.]+)\s*להעלות ב־\s*₪([\d.]+)/)
    put('RS-D12-28', sug ? `₪${sug[1]}, להעלות ב־₪${sug[2]} (panel after saving invoice C)` : burgerText || null)
    notes.push(`price-impact: ${norm(await page.locator('app-price-impact-panel').innerText().catch(() => ''))}`)
    await shot(page, '03-invoice-c-saved')

    await page.getByRole('button', { name: 'בקשת זיכוי' }).click()
    const boxes = page.getByRole('textbox', { name: 'כמות שחויבה' })
    await boxes.first().waitFor()
    await boxes.nth(0).fill('13.5')
    await boxes.nth(1).fill('3')
    await page.waitForTimeout(800)
    const message = await page.locator('textarea').first().inputValue()
    const credits = [...message.matchAll(/=\s*₪([\d.]+)/g)].map((m) => `₪${m[1]}`)
    notes.push(`credit message: ${norm(message)}`)
    put('RS-D12-05', credits[0] ?? null)
    put('RS-D12-06', credits[1] ?? null)
    await shot(page, '04-credit-request')
    await page.getByRole('button', { name: 'סגור', exact: true }).click()
  }

  // ---- step 2: the two price lists (AI) ------------------------------------------------------------------------------------------
  if ((await priceOf('מלפפונים', 'ירקות השרון')) === 5.5) {
    log('2a. the S1 cucumber price is already 5.50: list S1 is not pasted again')
  } else {
    log('2a. [AI] price list S1')
    await page.goto('/inventory/import')
    await page.locator('[data-testid="import-text"]').waitFor()
    logAiCall('[AI] price list S1 (ירקות השרון, cucumbers 5.50) paste + parse, script business')
    await pasteList(page, 'ירקות השרון — מלפפונים — ₪5.50 לק״ג')
    await pickImportSupplier(page, 'ירקות השרון')
    const t = await rowText(page, 0)
    notes.push(`S1 row: ${t}`)
    await shot(page, '05-s1-list-preview')
    await page.locator('[data-testid="import-save"]').click()
    const confirm = page.getByRole('button', { name: 'לשמור את המחירים' })
    const asked = await confirm.waitFor({ state: 'visible', timeout: 8000 }).then(() => true).catch(() => false)
    put('RS-D12-07', `${changeOf(t)}; הדיאלוג שינוי מחיר חריג ${asked ? 'מבקש אישור (ביטול / לשמור את המחירים)' : 'לא הופיע'}`)
    await shot(page, '06-s1-confirm')
    if (asked) await confirm.click()
    await page.getByText(/\d+ נוצרו, \d+ עודכנו/).first().waitFor({ timeout: 30_000 })
    await page.waitForTimeout(1500)
    const after = norm(await page.locator('body').innerText())
    notes.push(`S1 save: ${after.match(/\d+ נוצרו, \d+ עודכנו, \d+ דולגו/)?.[0] ?? '?'}; overcharge strip: ${after.match(/\d+ פריטים חויבו מעל המחיר המוסכם/)?.[0] ?? 'none'}`)
  }
  if ((await priceOf('עגבניות', 'מזנון הסיטונאי')) === 10.4) {
    log('2b. the S4 tomato price is already 10.40: list S4 is not pasted again')
  } else {
    log('2b. [AI] price list S4')
    await page.goto('/inventory/import')
    await page.locator('[data-testid="import-text"]').waitFor()
    logAiCall('[AI] price list S4 (מזנון הסיטונאי, tomatoes 10.40 + potatoes 7.00) paste + parse, script business')
    await pasteList(page, 'מזנון הסיטונאי — עגבניות — ₪10.40 לק״ג\nמזנון הסיטונאי — תפוחי אדמה — ₪7.00 לק״ג')
    await pickImportSupplier(page, 'מזנון הסיטונאי')
    const rows = [await rowText(page, 0), await rowText(page, 1)]
    notes.push(`S4 rows: ${rows.join(' | ')}`)
    await shot(page, '07-s4-list-preview')
    await page.locator('[data-testid="import-save"]').click()
    await page.waitForTimeout(2500)
    const asked = await page.getByRole('button', { name: 'לשמור את המחירים' }).isVisible().catch(() => false)
    put('RS-D12-08', `${changeOf(rows[0])}; ${asked ? 'ביקש אישור' : 'נשמר בלי אישור'}`)
    put('RS-D12-09', /ללא שינוי/.test(rows[1]) ? 'ללא שינוי' : rows[1])
    if (asked) await page.getByRole('button', { name: 'לשמור את המחירים' }).click()
    await page.getByText(/\d+ נוצרו, \d+ עודכנו/).first().waitFor({ timeout: 30_000 })
    await page.waitForTimeout(1500)
    const after = norm(await page.locator('body').innerText())
    const summary = after.match(/\d+ נוצרו, \d+ עודכנו, \d+ דולגו/)?.[0] ?? '?'
    put('RS-D12-09', `${/ללא שינוי/.test(rows[1]) ? 'ללא שינוי' : rows[1]}; ${summary}`)
    put('RS-D12-10', after.match(/\d+ פריטים חויבו מעל המחיר המוסכם/)?.[0] ?? 'אין פס חיוב יתר')
    await shot(page, '08-s4-saved')
  }

  // ---- step 3: the receipt of the S2 order --------------------------------------------------------------------------------------
  const s2All = (await stockOrders()).filter((o) => o.supplierName === 'בשר הגליל' && (o.status === 'sent' || o.status === 'received')).sort((a, b) => b.createdAt - a.createdAt)
  const s2 = s2All[0]
  expect(s2, 'the S2 order of day 11 exists').toBeTruthy()
  const receivingUrl = `/receiving/${s2._id}`
  const lineNames = (((await call('GET', `/receiving/orders/${s2._id}`, { token })).data as { order: Order }).order.lines ?? []).map((l) => l.name)
  const priceFor = (n: string) => (n === 'חזה עוף טרי' ? '39.60' : '63.00')
  if (s2.status === 'sent') {
    log('3. receiving the S2 order with the invoice prices')
    await page.goto(receivingUrl)
    await page.getByRole('button', { name: 'שמור קבלה' }).waitFor()
    const paid = page.getByRole('textbox', { name: 'מחיר בחשבונית' })
    for (let i = 0; i < lineNames.length; i++) await paid.nth(i).fill(priceFor(lineNames[i]))
    await page.waitForTimeout(800)
    const live = norm(await page.locator('body').innerText())
    const per = [...live.matchAll(/יקר ב־([\d.]+)/g)].map((m) => `יקר ב־${m[1]}`)
    notes.push(`receiving, lines in order ${lineNames.join(' / ')}; live lines: ${per.join(' / ')}`)
    put('RS-D12-15', `live line per unit only: ${lineNames.map((n, i) => `${n} ${per[i] ?? '?'}`).join(', ')} (מחיר בהזמנה 36.00 / 60.00); totals only after saving`)
    await shot(page, '09-receiving-filled')
    await page.getByRole('button', { name: 'שמור קבלה' }).click()
    await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
  } else {
    log('3. the S2 order is already received: not received again')
  }
  await page.goto(receivingUrl)
  await page.getByText('קבלות קודמות').waitFor()
  await page.waitForTimeout(1500)
  notes.push(`receiving after: ${norm(await page.locator('body').innerText())}`)
  await shot(page, '10-receiving-after')
  const reqBtn = page.getByRole('button', { name: 'בקשת זיכוי' })
  if (await reqBtn.count()) {
    await reqBtn.first().click()
    await page.locator('textarea').first().waitFor()
    const msg = await page.locator('textarea').first().inputValue()
    const totals = [...msg.matchAll(/=\s*₪([\d.]+)/g)].map((m) => `₪${m[1]}`)
    notes.push(`receipt credit message: ${norm(msg)}`)
    const old = readings['RS-D12-15'] ?? ''
    if (totals.length) put('RS-D12-15', `${old.replace(/; (?:totals only after saving|the totals).*$/, '')}; the totals ${totals.join(' · ')} appear in the credit request of the saved receipt`)
    await shot(page, '11-receipt-credit-request')
    await page.getByRole('button', { name: 'סגור', exact: true }).click().catch(() => undefined)
  }

  // ---- step 4a: the tomato form, price history, par ---------------------------------------------------------------------------
  await page.goto(`/inventory/edit/${tomatoId}`)
  await page.locator('input[placeholder="למשל: עגבניות מגי"]').waitFor()
  await page.waitForTimeout(1500)
  put('RS-D12-11', (await netCost(page)) || null)
  await shot(page, '12-tomato-form')

  await page.goto(`/inventory/price-history/${tomatoId}`)
  await page.getByText('היסטוריית מחירים').first().waitFor()
  await page.waitForTimeout(1500)
  const hist = norm(await page.locator('body').innerText())
  const histBody = hist.split('היסטוריית מחירים')[1]?.split('התראות על שינויי מחיר חריגים')[0]?.trim() ?? ''
  const histRows = (histBody.match(/\d\d\.\d\d\.\d\d\s+(?:—|[\d.]+)\s+[\d.]+/g) ?? []).length
  put('RS-D12-12', `${histRows} rows: ${histBody}`)
  await shot(page, '13-price-history')

  await page.goto('/inventory/par')
  await page.getByTestId('par-day-all').click()
  await page.waitForTimeout(800)
  put('RS-D12-13', await onHand(page, 'חזה עוף טרי'))
  put('RS-D12-14', await onHand(page, 'בשר בקר טחון'))
  await shot(page, '14-par-onhand')

  // ---- step 4b: costs --------------------------------------------------------------------------------------------------------------
  const costs: Array<[string, string, string]> = [
    ['RS-D12-16', 'רוטב עגבניות הבית', '15-sauce'],
    ['RS-D12-17', 'פסטה ברוטב עגבניות', '16-pasta'],
    ['RS-D12-18', 'סלט יווני', '17-salad'],
    ['RS-D12-19', 'שניצל עוף ותפוחי אדמה', '18-schnitzel'],
    ['RS-D12-20', 'המבורגר הבית', '19-burger'],
    ['RS-D12-21', 'פסטו בזיליקום', '20-pesto'],
  ]
  for (const [id, name, shotName] of costs) put(id, await recipeHeader(page, token, name, shotName))

  // ---- step 4c: the restaurant menu hints and the burger dialog ---------------------------------------------------------------------
  await page.goto('/restaurant-menu')
  await page.locator('[data-testid=menu-dish-row]').first().waitFor()
  await page.waitForTimeout(1500)
  const hint = async (dish: string): Promise<string | null> => {
    const cell = page.locator('[data-testid=menu-dish-row]').filter({ hasText: dish }).first().locator('.rm-row__cell--name')
    await cell.hover()
    await page.waitForTimeout(1300)
    const t = norm(await page.locator('body').innerText())
    const found = [...t.matchAll(/העלות השתנתה מ־₪[\d.]+ ל־₪[\d.]+, הרווח מ־₪[\d.]+ ל־₪[\d.]+/g)].map((m) => m[0])
    await page.mouse.move(0, 0)
    return found[0] ?? null
  }
  put('RS-D12-22', await hint('סלט יווני'))
  put('RS-D12-23', await hint('פסטה ברוטב עגבניות'))
  put('RS-D12-24', await hint('שניצל עוף ותפוחי אדמה'))
  put('RS-D12-25', await hint('המבורגר הבית'))
  await shot(page, '21-menu')
  await page.locator('[data-testid=menu-dish-row]').filter({ hasText: 'המבורגר הבית' }).first().locator('[data-testid=menu-dish-price]').click()
  await page.locator('[data-testid=menu-dish-live]').waitFor()
  await page.waitForTimeout(600)
  const live = norm(await page.locator('[data-testid=menu-dish-live]').innerText())
  notes.push(`burger dialog live line: ${live}`)
  put('RS-D12-26', live.match(/עלות מזון\s*([\d.]+%)/)?.[1] ?? null)
  put('RS-D12-27', /מעל היעד/.test(live) || (await page.locator('[data-testid=menu-dish-live-over-target]').count()) > 0 ? 'מעל היעד' : 'אין תג')
  await shot(page, '22-burger-dialog')
  await page.getByRole('button', { name: 'ביטול' }).first().click()

  // ---- step 4d: dashboard card, waste, bell -----------------------------------------------------------------------------------------
  await page.goto('/dashboard')
  await page.getByText('מחירים שעלו ב-60 הימים האחרונים').waitFor()
  await page.waitForTimeout(1500)
  const dash = norm(await page.locator('body').innerText())
  const card = dash.split('מחירים שעלו ב-60 הימים האחרונים')[1]?.split('הכנת לקוחות והזמנות')[0] ?? ''
  put('RS-D12-29', `${(card.match(/[+-]\d+\.\d%/g) ?? []).length} rows: ${card.replace('לכל החשבוניות', '').trim()}`)
  await shot(page, '23-dashboard')

  await page.goto('/inventory/waste')
  await page.waitForTimeout(2000)
  await page.getByRole('button', { name: '30 יום', exact: true }).click()
  await page.waitForTimeout(2000)
  put('RS-D12-30', norm(await page.locator('body').innerText()).match(/עלות כוללת:\s*(₪[\d,.]+)\s*לפי מחירים של היום/)?.[1] ?? null)
  await shot(page, '24-waste-30d')

  await page.goto('/dashboard')
  await page.waitForTimeout(2500)
  const badge = norm(await page.locator('[data-testid="notification-bell"]').innerText())
  await page.locator('[data-testid="notification-bell"]').click()
  await page.waitForTimeout(1500)
  const bell = norm(await page.locator('body').innerText())
  const list = bell.split('סמן הכול כנקרא')[1]?.split('לוח בקרה')[0] ?? ''
  const priceAlerts = ['חזה עוף טרי', 'בשר בקר טחון', 'מלפפונים'].filter((n) => new RegExp(`${n}: ₪[\\d.]+ ← ₪[\\d.]+ \\([+-]\\d+\\.\\d%\\) אצל`).test(list) && list.includes(n))
  const dishAlerts = ['₪12.55', '₪5.26', '₪5.38', '₪16.80'].filter((v) => list.includes(`← ${v},`)).length
  const total = (list.match(/\) אצל|העלות לפורציה/g) ?? []).length // one per alert (a dish alert carries two arrows)
  notes.push(`bell: badge "${badge}", ${total} entries listed: ${list}`)
  put('RS-D12-31', `${total} התראות (תג ${badge}); מאז יום 8: ${priceAlerts.length} התראות מחיר (${priceAlerts.join(', ')}) ו־${dishAlerts} התראות עלות מנה`)
  await shot(page, '25-bell')

  // ---- step 4e: reorder page ------------------------------------------------------------------------------------------------------------
  await page.goto('/inventory/par')
  await page.getByTestId('par-day-all').click()
  await page.waitForTimeout(800)
  for (const [n, v] of TARGETS) await typeTarget(page, n, v)
  await page.getByRole('link', { name: 'הזמנה לפי המלאי' }).click()
  await page.waitForTimeout(4000)
  const toggle = page.getByText(/^מכוסה:/).first()
  if (await toggle.isVisible().catch(() => false)) await toggle.click()
  await page.waitForTimeout(800)
  const reorder = norm(await page.locator('body').innerText())
  put('RS-D12-32', /הכול מכוסה — אין מה להזמין היום/.test(reorder) ? 'הכול מכוסה — אין מה להזמין היום' : `${reorder.match(/סה״כ משוער:\s*₪[\d,.]+/)?.[0] ?? 'יש מה להזמין'}`)
  notes.push(`reorder: ${reorder.slice(0, 700)}`)
  await shot(page, '26-reorder')

  // ---- step 4f: the counters -----------------------------------------------------------------------------------------------------------------
  await page.goto('/settings')
  await page.getByRole('tab', { name: 'הגדרות עסק' }).click()
  await page.waitForTimeout(2000)
  const settings = norm(await page.locator('body').innerText())
  put('RS-D12-33', `${settings.match(/נוצלו \d+ מתוך \d+/)?.[0] ?? ''} · ${settings.match(/סריקות חשבוניות החודש: \d+ \([^)]*\)/)?.[0] ?? ''}`)
  await shot(page, '27-settings-usage')

  writeFileSync(join(EVIDENCE, 'network-writes-rs-d12.txt'), traffic.join('\n'))
  writeFileSync(join(EVIDENCE, 'notes-rs-d12.txt'), notes.join('\n'))
  for (const n of notes) log(`NOTE ${n.slice(0, 400)}`)
  writeFileSync(READINGS_FILE, JSON.stringify(readings, null, 2))
  const results = compare(loadTruth('D12'), readings)
  writeFileSync(join(EVIDENCE, 'check-rs-d12.json'), JSON.stringify(results, null, 2))
  const pass = results.filter((r) => r.result === 'pass').length
  const fail = results.filter((r) => r.result === 'fail')
  for (const f of fail) log(`FAIL ${f.id}: expected "${f.expected}" shown "${f.shown ?? ''}" ${f.why}`)
  log(`CHECK: pass=${pass} fail=${fail.length} rule-missing=${results.filter((r) => r.result === 'rule-missing').length} not-read=${results.filter((r) => r.result === 'not-read').length}`)
  expect(results.filter((r) => r.result === 'not-read').length, 'every truth row was read').toBe(0)
})
