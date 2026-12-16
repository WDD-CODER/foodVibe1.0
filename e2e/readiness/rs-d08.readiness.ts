// Readiness run (plan 912) — restaurant, diary day 8: the first weekly price change (invoice B of ירקות השרון).
// Continues on the SCRIPT business of rs-d01 … rs-d07 (owner rdrs_owner_906225): no sign-up.
// Replays day 8 through the real screens and compares the day-8 truth rows RS-D08-01 … RS-D08-31.
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts rs-d08
//
// Real AI: ONE invoice scan (+ the hidden name-matching call that the scan makes, F-009). Both are logged in ai-calls.log
// BEFORE the scan. "Skip what already exists": when the S1 tomato price is already 8.80 the import is not played again
// (a second scan would be a second real AI call and could not change a number); the readings of the first run are kept in
// evidence/RS-D08/script-readings.json (outside test-results, which Playwright empties) and merged.
// Passwords only through ./lib/secrets.
//
// Drift followed on purpose (each one is a finding or a note in the readiness folder):
//   - the page is reached from INSIDE the app (recipe book, flame button, "ייבוא מוצרים"): opened by address the price-impact
//     card says "no dish or recipe got more expensive" (F-043);
//   - the printed "תפו״א" is not linked by the AI (row shows "חדש"): linked by hand by typing the product name (RS-D08-02);
//   - the credit-request dialog does not know the invoice quantities: 20 / 25 / 1 are typed into its "כמות שחויבה" boxes;
//   - the price history of the tomatoes also holds the day-2 rows of the starter-catalog unit change (F-008);
//   - the AI counter counts the hidden name-matching call (F-009) and not the simulator turns (RM-06).
import { test, expect, type Page } from '@playwright/test'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { findProductId, log, setEvidenceDir, shot } from './lib/ui'

process.env.READINESS_TRUTH ||= join(READINESS_DIR, 'truth', 'restaurant.md')

const OWNER = process.env.READINESS_OWNER || 'rdrs_owner_906225'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-rs-d08')
const AI_LOG = process.env.READINESS_AI_LOG || join(READINESS_DIR, 'ai-calls.log')
const READINGS_FILE = process.env.READINESS_READINGS || join(READINESS_DIR, 'evidence', 'RS-D08', 'script-readings.json')
const INVOICE_B = resolve(__dirname, 'fixtures', 'invoice-b-40688.png')

function norm(t: string): string {
  return t.replace(/[‎‏‪-‮]/g, '').replace(/\s+/g, ' ').trim()
}

function logAiCall(what: string): void {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  appendFileSync(AI_LOG, `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())} | RS-D08-script | ${what}\n`)
}

async function signIn(page: Page, user: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(user)
  await page.locator('#auth-password').fill(readinessPassword(user))
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
}

async function supplierPrice(page: Page, supplier: string): Promise<string> {
  const label = page.locator('label').filter({ hasText: new RegExp(`^\\s*${supplier}\\s*$`) }).first()
  await label.waitFor({ state: 'attached', timeout: 10_000 })
  const forId = await label.getAttribute('for')
  const input = forId ? page.locator(`[id="${forId}"]`) : label.locator('xpath=following::input[1]')
  return input.inputValue()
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

test('restaurant day 8: invoice B, the price change, costs (script business of day 1)', async ({ page }) => {
  test.setTimeout(900_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  mkdirSync(join(READINESS_DIR, 'evidence', 'RS-D08'), { recursive: true })
  const readings: Record<string, string | null> = existsSync(READINGS_FILE) ? JSON.parse(readFileSync(READINGS_FILE, 'utf8')) : {}
  const put = (id: string, v: string | null) => {
    if (v !== null || !(id in readings)) readings[id] = v
    writeFileSync(READINGS_FILE, JSON.stringify(readings, null, 2))
  }
  const notes: string[] = []

  log(`0. sign in as ${OWNER}`)
  const session = await login(OWNER, readinessPassword(OWNER))
  const token = session.data.token as string
  expect(token, `${OWNER} can log in through the server`).toBeTruthy()
  const tomatoId = await findProductId(token, 'עגבניות')
  const potatoId = await findProductId(token, 'תפוחי אדמה')
  const basilId = await findProductId(token, 'בזיליקום טרי')
  expect(tomatoId && potatoId && basilId, 'the three products exist').toBeTruthy()
  const products = (await call('GET', '/data/products', { token })).data as Array<{ _id: string; sources?: Array<{ supplierId: string; price: number }> }>
  const suppliers = (await call('GET', '/data/suppliers', { token })).data as Array<{ _id: string; nameHebrew: string }>
  const s1 = suppliers.find((s) => s.nameHebrew === 'ירקות השרון')!
  const tomatoS1 = products.find((p) => p._id === tomatoId)?.sources?.find((s) => s.supplierId === s1._id)?.price
  await signIn(page, OWNER)

  // ---- step 1: invoice B (AI) -----------------------------------------------------------------------------------------
  if (tomatoS1 === 8.8) {
    log('1. the S1 tomato price is already 8.80: the invoice is not scanned again (readings of the first run are kept)')
  } else {
    log('1. [AI] invoice B scan, reached from inside the app')
    await page.goto('/recipe-book')
    await page.waitForTimeout(2500)
    await page.getByRole('link', { name: 'מלאי', exact: true }).first().click()
    await page.getByRole('button', { name: 'פעולות מהירות' }).click()
    await page.getByRole('button', { name: 'ייבוא מוצרים' }).first().click()
    await page.locator('[data-testid="import-text"]').waitFor()
    logAiCall('[AI] invoice B scan (image upload, no supplier chosen first), script business')
    logAiCall('(inside invoice B scan) AI product-name matching call')
    await page.locator('[data-testid="import-photo-upload-input"]').setInputFiles(INVOICE_B)
    await expect(page.locator('[data-testid="import-row"]')).toHaveCount(5, { timeout: 90_000 })
    await page.locator('[data-testid="import-matching"]').waitFor({ state: 'detached', timeout: 90_000 }).catch(() => undefined)
    await page.waitForTimeout(1000)
    await shot(page, '01-invoice-b-preview')
    const supplierBox = await page.locator('[data-testid="invoice-strip"] input').first().inputValue().catch(() => '')
    put('RS-D08-01', supplierBox || null)
    notes.push(`header strip: ${norm(await page.locator('[data-testid="invoice-strip"]').innerText())}`)
    const row1 = norm(await page.locator('[data-testid="import-row"]').nth(1).innerText())
    notes.push(`row 2 as read by the AI: ${row1}`)
    if (/חדש/.test(row1)) {
      notes.push('row 2 ("תפו״א") not linked by the AI (status "חדש"): linked by typing the product name')
      await page.locator('[data-testid="import-row"]').nth(1).locator('[data-testid="import-name"]').fill('תפוחי אדמה')
      await page.waitForTimeout(2500)
    }
    const row2 = await page.locator('[data-testid="import-row"]').nth(1).innerText()
    put('RS-D08-02', /קיים במלאי:\s*(תפוחי אדמה)/.exec(norm(row2))?.[1] ?? null)
    const rowText = async (i: number) => norm(await page.locator('[data-testid="import-row"]').nth(i).innerText())
    const changeOf = async (i: number) => {
      const t = await rowText(i)
      return `${t.match(/[+-]\d+\.\d%/)?.[0] ?? ''} ${t.match(/היה ₪[\d.]+ אצל [^+\-–]*/)?.[0] ?? ''}${/עליית מחיר/.test(t) ? ' עליית מחיר' : ''}`.trim()
    }
    put('RS-D08-03', String(await page.locator('[data-testid="import-flag-review"]').count()))
    put('RS-D08-04', await changeOf(0))
    put('RS-D08-05', await changeOf(1))
    put('RS-D08-06', await changeOf(4))
    const all = norm(await page.locator('body').innerText())
    const noChange = (all.match(/ללא שינוי/g) ?? []).length
    put('RS-D08-07', `${noChange} (${(await rowText(2)).match(/בצל יבש/) ? 'בצל יבש' : ''} ${(await rowText(3)).match(/מלפפונים/) ? 'מלפפונים' : ''})`.replace(/\s+/g, ' '))
    put('RS-D08-08', `${await page.locator('[data-testid="import-flag-rise"]').count()}`)
    await shot(page, '02-invoice-b-linked')

    await page.locator('[data-testid="import-save"]').click()
    const confirm = page.getByRole('button', { name: 'לשמור את המחירים' })
    await confirm.waitFor({ state: 'visible', timeout: 10_000 })
    const dialog = norm(await page.locator('body').innerText())
    put('RS-D08-09', String((dialog.match(/₪[\d.]+ ← ₪[\d.]+ \([+-][\d.]+%\)/g) ?? []).length))
    await shot(page, '03-confirm-dialog')
    await confirm.click()
    await page.getByText(/\d+ נוצרו, \d+ עודכנו/).first().waitFor({ timeout: 30_000 })
    await page.waitForTimeout(1500)
    const after = norm(await page.locator('body').innerText())
    notes.push(`save summary: ${after.match(/\d+ נוצרו, \d+ עודכנו, \d+ דולגו/)?.[0] ?? '?'}`)
    put('RS-D08-10', after.match(/\d+ פריטים חויבו מעל המחיר המוסכם/)?.[0] ?? null)
    const panel = page.locator('app-price-impact-panel')
    const panelText = (await panel.count()) ? norm(await panel.innerText()) : ''
    notes.push(`price-impact panel: ${panelText}`)
    const burger = page.locator('[data-testid="price-impact-suggestion"]').filter({ hasText: 'המבורגר הבית' }).first()
    put('RS-D08-27', (await burger.count()) ? norm(await burger.innerText()) : null)
    const others = await page.locator('[data-testid="price-impact-suggestion"]').allInnerTexts()
    const otherNames = ['סלט יווני', 'פסטה ברוטב עגבניות', 'שניצל עוף ותפוחי אדמה'].filter((n) => others.some((o) => o.includes(n)))
    put('RS-D08-28', panelText ? (otherNames.length ? `suggestions shown for: ${otherNames.join(', ')}` : 'no suggestion for salad, pasta, schnitzel') : null)
    put('RS-D08-29', panelText || null)
    await shot(page, '04-saved-strip-and-panel')

    // credit request (read only, never sent)
    await page.getByRole('button', { name: 'בקשת זיכוי' }).click()
    const boxes = page.getByRole('textbox', { name: 'כמות שחויבה' })
    await boxes.first().waitFor()
    await boxes.nth(0).fill('20')
    await boxes.nth(1).fill('25')
    await boxes.nth(2).fill('1')
    await page.waitForTimeout(800)
    const message = await page.locator('textarea').first().inputValue()
    const credits = [...message.matchAll(/=\s*₪([\d.]+)/g)].map((m) => `₪${m[1]}`)
    notes.push(`credit message: ${norm(message)}`)
    put('RS-D08-11', credits[0] ?? null)
    put('RS-D08-12', credits[1] ?? null)
    put('RS-D08-13', credits[2] ?? null)
    await shot(page, '05-credit-request')
    await page.getByRole('button', { name: 'סגור', exact: true }).click()
  }

  // ---- step 2: dashboard card, price history, product forms -------------------------------------------------------------
  await page.goto('/dashboard')
  await page.getByText('מחירים שעלו ב-60 הימים האחרונים').waitFor()
  await page.waitForTimeout(1500)
  const dash = norm(await page.locator('body').innerText())
  const card = dash.split('מחירים שעלו ב-60 הימים האחרונים')[1]?.split('הכנת לקוחות והזמנות')[0] ?? ''
  put('RS-D08-19', `${(card.match(/\+\d+\.\d%/g) ?? []).length} rows: ${card.trim()}`)
  await shot(page, '06-dashboard')

  await page.goto(`/inventory/price-history/${tomatoId}`)
  await page.getByText('היסטוריית מחירים').first().waitFor()
  await page.waitForTimeout(1500)
  const hist = norm(await page.locator('body').innerText())
  put('RS-D08-20', hist.split('היסטוריית מחירים')[1]?.trim() ?? null)
  await shot(page, '07-price-history')

  const form = async (id: string, shotName: string) => {
    await page.goto(`/inventory/edit/${id}`)
    await page.locator('input[placeholder="למשל: עגבניות מגי"]').waitFor()
    await page.waitForTimeout(1500)
    const price = await supplierPrice(page, 'ירקות השרון')
    const net = await netCost(page)
    await shot(page, shotName)
    return { price, net }
  }
  const t = await form(tomatoId!, '08-tomato-form')
  const p = await form(potatoId!, '09-potato-form')
  const b = await form(basilId!, '10-basil-form')
  put('RS-D08-14', t.price)
  put('RS-D08-15', p.price)
  put('RS-D08-16', b.price)
  put('RS-D08-17', t.net || null)
  put('RS-D08-18', p.net || null)

  // ---- step 3: the six costs ----------------------------------------------------------------------------------------------
  const costs: Array<[string, string, string]> = [
    ['RS-D08-21', 'רוטב עגבניות הבית', '11-sauce'],
    ['RS-D08-22', 'פסטו בזיליקום', '12-pesto'],
    ['RS-D08-23', 'פסטה ברוטב עגבניות', '13-pasta'],
    ['RS-D08-24', 'סלט יווני', '14-salad'],
    ['RS-D08-25', 'שניצל עוף ותפוחי אדמה', '15-schnitzel'],
    ['RS-D08-26', 'המבורגר הבית', '16-burger'],
  ]
  for (const [id, name, shotName] of costs) put(id, await recipeHeader(page, token, name, shotName))

  // ---- step 4: the bell and the counters ----------------------------------------------------------------------------------
  await page.goto('/dashboard')
  await page.waitForTimeout(2500)
  const badge = norm(await page.locator('[data-testid="notification-bell"]').innerText())
  await page.locator('[data-testid="notification-bell"]').click()
  await page.waitForTimeout(1200)
  const bell = norm(await page.locator('body').innerText())
  const alerts = (bell.split('סמן הכול כנקרא')[1]?.split('לוח בקרה')[0]?.match(/₪[\d.]+ ← ₪[\d.]+/g) ?? []).length
  notes.push(`bell: badge "${badge}", ${alerts} price alerts listed`)
  put('RS-D08-30', `${alerts} התראות (תג ${badge})`)
  await shot(page, '17-bell')

  await page.goto('/settings')
  await page.getByRole('tab', { name: 'הגדרות עסק' }).click()
  await page.waitForTimeout(2000)
  const settings = norm(await page.locator('body').innerText())
  put('RS-D08-31', `${settings.match(/נוצלו \d+ מתוך \d+/)?.[0] ?? ''} · ${settings.match(/סריקות חשבוניות החודש: \d+ \([^)]*\)/)?.[0] ?? ''}`)

  writeFileSync(join(EVIDENCE, 'notes-rs-d08.txt'), notes.join('\n'))
  for (const n of notes) log(`NOTE ${n}`)
  writeFileSync(READINGS_FILE, JSON.stringify(readings, null, 2))
  const results = compare(loadTruth('D08'), readings)
  writeFileSync(join(EVIDENCE, 'check-rs-d08.json'), JSON.stringify(results, null, 2))
  const pass = results.filter((r) => r.result === 'pass').length
  const fail = results.filter((r) => r.result === 'fail')
  for (const f of fail) log(`FAIL ${f.id}: expected "${f.expected}" shown "${f.shown ?? ''}" ${f.why}`)
  log(`CHECK: pass=${pass} fail=${fail.length} rule-missing=${results.filter((r) => r.result === 'rule-missing').length} not-read=${results.filter((r) => r.result === 'not-read').length}`)
  expect(results.filter((r) => r.result === 'not-read').length, 'every truth row was read').toBe(0)
})
