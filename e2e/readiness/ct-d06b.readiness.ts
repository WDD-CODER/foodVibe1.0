// Readiness run (plan 912) — catering, diary day 6 SECOND HALF (Fri 08/01/2027): the three deposits (E1, E2, E3) with the
// payments panels, then the stock count "by text" (real AI), closed as final, read as the owner and as staff.
// (The three new events, the edit of E2 and the quotes are CT-D06a.) Continues on the SCRIPT business of ct-d01
// (suffix 912301): no sign-up.
//
//   READINESS_SKIP_AI=1 npx playwright test -c e2e/readiness/playwright.readiness.config.ts ct-d06b
//
// Env: READINESS_OWNER (default rdct_yael_912301), READINESS_STAFF (default rdct_roee_912301), READINESS_TRUTH,
//      READINESS_API, READINESS_EVIDENCE, READINESS_SKIP_AI=1 (no real AI call: a count that does not exist yet is then
//      NOT made and rows 66-72 stay "not read"; a count that exists is simply read).
// Passwords only through lib/secrets.ts. Every step that creates something first checks whether it exists:
//   - a deposit whose event is already at "מקדמה שולמה" is only read;
//   - a final stock count of today (script business) is only read: the AI step is never reached.
// Every real AI call is appended to ai-calls.log BEFORE it is made.
//
// Drift followed on purpose (findings in the readiness findings folder):
//   - F-055: the deposit has two places ("מקדמה" boxes save by themselves, the stage moves with "מקדמה שולמה" + "שמור");
//   - F-040: the AI matches none of the five spoken products, so each is chosen from its chips;
//   - F-039: no line value of a closed count is on any screen: rows 66-70 are read from the saved count through the API
//     (the owner's GET /stock/counts?status=final), and say so in the evidence;
//   - the staff user's first visit shows the pilot terms and "בחירת סיסמה אישית" (new password = file value + "x").
import { test, expect, type Page } from '@playwright/test'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, parseTruth } from './lib/truth'
import { log, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdct_yael_912301'
const STAFF = process.env.READINESS_STAFF || 'rdct_roee_912301'
const EVIDENCE = process.env.READINESS_EVIDENCE || join(READINESS_DIR, 'evidence', 'CT-D06b', 'script-run-evidence')
const TRUTH = process.env.READINESS_TRUTH || join(READINESS_DIR, 'truth', 'catering.md')
const SKIP_AI = process.env.READINESS_SKIP_AI === '1'
const AI_LOG = join(READINESS_DIR, 'ai-calls.log')
const AI_TEXT = 'ספרתי: בצל שישה קילו, שמן זית שלושה פחים, אורז שק אחד, קמח שני שקים ותפוחי אדמה עשרים קילו'
const READINGS_FILE = join(EVIDENCE, 'script-readings.json')

const DEPOSITS: Array<{ key: 'E1' | 'E2' | 'E3'; name: string; amount: string; row: string }> = [
  { key: 'E1', name: 'כנס רבעוני - טק-און', amount: '5000', row: 'CT-D06-63' },
  { key: 'E2', name: 'ארוחת ערב חברה - מפעלי הגליל', amount: '4000', row: 'CT-D06-64' },
  { key: 'E3', name: 'חתונה - נועה ואיתי', amount: '15000', row: 'CT-D06-65' },
]
// product on the sheet -> the chip to press, then the base-unit text the sheet must show (rows 66-71)
const PRODUCTS: Array<{ name: string; row: string; value: string; unit: string }> = [
  { name: 'בצל', row: 'CT-D06-66', value: '₪24.00', unit: '' },
  { name: 'שמן זית', row: 'CT-D06-67', value: '₪420.00', unit: 'ליטר' },
  { name: 'אורז בסמטי', row: 'CT-D06-68', value: '₪225.00', unit: 'ק"ג' },
  { name: 'קמח', row: 'CT-D06-69', value: '₪200.00', unit: 'ק"ג' },
  { name: 'תפוחי אדמה', row: 'CT-D06-70', value: '₪100.00', unit: '' },
]

const ymd = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' })
const todayDmy = `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`

interface EventDoc { _id: string; name?: string; stage?: string; deposit?: { amount?: number; date?: string } }
interface CountLine { productId: string; quantity: number; unit: string; baseQuantity: number; value?: number }
interface Count { _id: string; status: string; countedAt: number; lines: CountLine[]; totalValue?: number; unpricedLines?: number }

function aiLog(what: string): void {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  appendFileSync(AI_LOG, `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())} | CT-D06b-script | ${what}\n`)
}

const flat = (s: string): string => s.replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim()

async function signIn(page: Page, user: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(user)
  await page.locator('#auth-password').fill(readinessPassword(user))
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
}

async function events(token: string): Promise<EventDoc[]> {
  return (await call('GET', '/data/menuEvents', { token })).data as EventDoc[]
}

async function finalCounts(token: string): Promise<Count[]> {
  const res = await call('GET', '/stock/counts?status=final', { token })
  return Array.isArray(res.data) ? (res.data as Count[]) : []
}

function todaysCount(all: Count[]): Count | undefined {
  return all.find((c) => new Date(c.countedAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }) === ymd)
}

async function openEvent(page: Page, id: string): Promise<void> {
  await page.goto(`/menu-intelligence/${id}`)
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(3000)
}

async function readPayments(page: Page): Promise<string | null> {
  let text = flat(await page.locator('body').innerText())
  if (!/יתרה לתשלום/.test(text)) {
    await page.locator('button:visible').filter({ hasText: /^\s*תשלומים/ }).first().click()
    await page.waitForTimeout(1200)
    text = flat(await page.locator('body').innerText())
  }
  const m = text.match(/מחיר האירוע כולל מע״מ (₪[\d,.]+) התקבל (₪[\d,.]+) מתוכנן ועדיין לא שולם ₪[\d,.]+ יתרה לתשלום (₪[\d,.]+)/)
  return m ? `מחיר האירוע כולל מע״מ ${m[1]} · התקבל ${m[2]} · יתרה לתשלום ${m[3]}` : null
}

async function agreeTermsAndPickPassword(page: Page, user: string): Promise<string | null> {
  let newPassword: string | null = null
  const agree = page.getByRole('button', { name: 'אני מסכים/ה' })
  if (await agree.isVisible({ timeout: 4000 }).catch(() => false)) {
    await page.evaluate(() => {
      document.querySelectorAll<HTMLElement>('*').forEach((el) => {
        const o = getComputedStyle(el).overflowY
        if ((o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight + 20) el.scrollTop = el.scrollHeight
      })
    })
    await page.waitForTimeout(600)
    await agree.click()
    await page.waitForTimeout(1500)
  }
  const box = page.getByRole('textbox', { name: 'סיסמה חדשה' })
  if (await box.isVisible({ timeout: 3000 }).catch(() => false)) {
    newPassword = `${readinessPassword(user)}x`
    log(`${user} picks a personal password (file value plus "x"): record it in logins.local.md`)
    await box.fill(newPassword)
    await page.getByRole('textbox', { name: 'אשר סיסמה' }).fill(newPassword)
    await page.getByRole('button', { name: 'שמירה והמשך' }).click()
    await page.waitForTimeout(2000)
  }
  return newPassword
}

test('CT-D06b: three deposits, the payments panels, the stock count by text, staff sees no value', async ({ page, browser }) => {
  test.setTimeout(1_200_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = existsSync(READINGS_FILE) ? JSON.parse(readFileSync(READINGS_FILE, 'utf8')) : {}
  const notes: Record<string, unknown> = {}
  const put = (id: string, v: string | null) => {
    if (v !== null || !(id in readings)) readings[id] = v
    writeFileSync(READINGS_FILE, JSON.stringify(readings, null, 2))
  }

  log(`0. sign in as ${OWNER}`)
  const session = await login(OWNER, readinessPassword(OWNER))
  const token = session.data.token as string
  expect(token, `${OWNER} can log in through the server`).toBeTruthy()
  await signIn(page, OWNER)

  // ---- step 3: the deposits --------------------------------------------------------------------------------------
  const evs = await events(token)
  for (const d of DEPOSITS) {
    const ev = evs.find((e) => e.name === d.name)
    expect(ev, `${d.key} exists (days 4-5)`).toBeTruthy()
    const done = ev!.stage === 'deposit_paid' && ev!.deposit?.amount === Number(d.amount)
    if (!done) {
      log(`3. ${d.key}: deposit ${d.amount} paid ${todayDmy}`)
      await openEvent(page, ev!._id)
      await page.locator('button.stage-link').filter({ hasText: /^\s*מקדמה/ }).first().click()
      await page.getByRole('spinbutton', { name: 'סכום מקדמה' }).fill(d.amount)
      await page.getByRole('textbox', { name: 'תאריך מקדמה' }).fill(todayDmy)
      await page.keyboard.press('Tab')
      await page.waitForTimeout(1500)
      await shot(page, `0${DEPOSITS.indexOf(d) + 1}-${d.key}-deposit-typed-stage-still-quote-sent`)
      await page.locator('button.stage-tab').filter({ hasText: 'מקדמה שולמה' }).first().click()
      await page.waitForTimeout(1200)
      await shot(page, `0${DEPOSITS.indexOf(d) + 1}-${d.key}-stage-dialog`)
      await page.locator('button:visible').filter({ hasText: /^\s*שמור\s*$/ }).first().evaluate((el) => (el as HTMLElement).click())
      await page.waitForTimeout(2500)
    } else log(`3. ${d.key}: already at "מקדמה שולמה" with the deposit: only read`)
    await openEvent(page, ev!._id)
    put(d.row, await readPayments(page))
    await shot(page, `0${DEPOSITS.indexOf(d) + 1}-${d.key}-payments`)
    const after = (await events(token)).find((e) => e._id === ev!._id)
    notes[`${d.key}Stage`] = after?.stage
    notes[`${d.key}Deposit`] = after?.deposit
  }

  // ---- step 4: the stock count by text ------------------------------------------------------------------------------
  let counts = await finalCounts(token)
  let count = todaysCount(counts)
  if (count) {
    log('4. a final count of today exists: skipped (no AI step); read only')
  } else if (SKIP_AI) {
    log('4. READINESS_SKIP_AI=1 and no count yet: the count is NOT made; rows 66-72 stay not read')
  } else {
    await page.goto('/inventory/count')
    await page.getByRole('textbox', { name: 'תאריך הספירה' }).waitFor()
    await page.waitForTimeout(1500)
    aiLog('[AI] stock count by text (POST /ai/stock/extract), 5 products, script business')
    await page.getByRole('button', { name: 'ספירה בקול או בטקסט' }).first().click()
    await page.locator('textarea').fill(AI_TEXT)
    await page.getByRole('button', { name: 'ספירה בקול או בטקסט' }).last().click()
    await page.waitForTimeout(9000)
    await shot(page, '04-count-ai-result')
    const unmatchedBefore = (await page.locator('body').innerText()).includes('לא זוהו')
    notes.aiUnmatchedLinesBeforeChips = unmatchedBefore
    // the five products the AI left unmatched: pick the diary's product from its chips (exact name)
    for (const p of PRODUCTS) {
      await page.evaluate((name) => {
        const labels = [...document.querySelectorAll('label.c-chip')].filter((x) => (x.textContent ?? '').trim() === name && x.querySelector('input[type=radio]'))
        if (labels.length) (labels[0] as HTMLElement).click()
      }, p.name)
      await page.waitForTimeout(1200)
    }
    await shot(page, '05-count-draft-five-lines')
    const sheet = flat(await page.locator('body').innerText())
    const base = (unit: string): string | null => sheet.match(new RegExp(`(?:${unit} [\\d.]+|[\\d.]+ ${unit})`))?.[0] ?? null
    notes.sheetBaseTexts = { oil: base('ליטר'), kg: sheet.match(/(?:ק"ג [\d.]+|[\d.]+ ק"ג)/g)?.slice(0, 6) ?? null }
    await page.locator('button:visible').filter({ hasText: 'סיום ספירה' }).first().click()
    await page.waitForTimeout(3000)
    await shot(page, '06-after-finish')
    counts = await finalCounts(token)
    count = todaysCount(counts)
  }

  if (count) {
    const products = (await call('GET', '/data/products', { token })).data as Array<{ _id: string; nameHebrew: string }>
    const lineOf = (n: string) => count!.lines.find((l) => l.productId === products.find((p) => p.nameHebrew === n)?._id)
    // rows 66-70: no line value on any screen (F-039): the saved count, read through the API as the owner
    for (const p of PRODUCTS) {
      const v = lineOf(p.name)?.value
      put(p.row, v === undefined ? null : `₪${v.toFixed(2)}`)
    }
    // row 71: the base quantities (the sheet showed "ליטר 15 / ק"ג 25 / ק"ג 50" when the count was typed; the saved count has them)
    const q = (n: string) => lineOf(n)?.baseQuantity
    put('CT-D06-71', `${q('שמן זית')?.toFixed(2)} ליטר · ${q('אורז בסמטי')?.toFixed(2)} ק"ג · ${q('קמח')?.toFixed(2)} ק"ג`)
    notes.countLines = count.lines.map((l) => ({ name: products.find((p) => p.nameHebrew && p._id === l.productId)?.nameHebrew, quantity: l.quantity, unit: l.unit, base: l.baseQuantity, value: l.value }))
    notes.countTotal = count.totalValue
    notes.countUnpriced = count.unpricedLines
    // row 72: the total on "ספירות קודמות", with its tooltip
    await page.goto('/inventory/count')
    await page.getByRole('textbox', { name: 'תאריך הספירה' }).waitFor()
    await page.getByRole('button', { name: 'ספירות קודמות' }).click()
    await page.waitForTimeout(2000)
    const totalBox = page.locator('[data-testid=stk-past-value]').first()
    const total = (await totalBox.innerText()).trim()
    await totalBox.hover()
    await page.waitForTimeout(800)
    const tip = flat(await page.locator('body').innerText()).includes('לפי המחיר הזול ביותר של כל מוצר ביום הסגירה')
    notes.totalTooltipShown = tip
    await shot(page, '07-previous-counts-total')
    put('CT-D06-72', total)
    const rowText = flat(await page.locator('body').innerText())
    notes.pastRowText = rowText.match(/ספירות קודמות.{0,120}/)?.[0] ?? null
    notes.lineValuesOnScreen = (rowText.match(/₪/g) ?? []).length > 1

    // ---- staff: no value ---------------------------------------------------------------------------------------------
    const staffCtx = await browser.newContext({ locale: 'he-IL', timezoneId: 'Asia/Jerusalem', baseURL: process.env.E2E_APP_URL || 'http://localhost:4202' })
    const sp = await staffCtx.newPage()
    await signIn(sp, STAFF)
    await sp.goto('/inventory/count')
    await sp.waitForTimeout(2500)
    const fresh = await agreeTermsAndPickPassword(sp, STAFF)
    if (fresh) notes.staffNewPassword = 'chosen: file value plus "x" (record it)'
    await sp.getByRole('button', { name: 'ספירות קודמות' }).click()
    await sp.waitForTimeout(2000)
    const staffText = await sp.locator('body').innerText()
    await shot(sp, '08-staff-previous-counts')
    const noShekel = !staffText.includes('₪')
    notes.staffSeesShekel = !noShekel
    const staffToken = (await login(STAFF, fresh ?? readinessPassword(STAFF))).data.token
    if (staffToken) {
      const sc = todaysCount(await finalCounts(staffToken))
      notes.staffApiHasValue = !!sc && (sc.totalValue !== undefined || sc.lines.some((l) => l.value !== undefined))
    }
    put('CT-D06-73', noShekel ? 'no ₪ value shown for any line or total' : `staff sees: ${flat(staffText).match(/.{0,30}₪.{0,30}/)?.[0]}`)
    await staffCtx.close()
  }

  writeFileSync(READINGS_FILE, JSON.stringify(readings, null, 2))
  const mine = parseTruth(readFileSync(TRUTH, 'utf8')).filter((r) => /-D06-\d\d$/.test(r.id) && Number(r.id.slice(-2)) >= 63)
  const results = compare(mine, readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, notes, results }, null, 2))
  const bad = results.filter((r) => r.result !== 'pass' && r.result !== 'rule-missing')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS ct-d06b: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  expect(bad, 'every second-half day-6 number matches the truth file').toEqual([])
})
