// Readiness run (plan 912) — catering, diary day 9 (Mon 11/01/2027): E2 and E5 cooked, paid and closed; prices rise (two supplier invoices, AI scans).
// Continues on the SCRIPT business of ct-d01 (suffix 912301): no sign-up. The same file can be pointed at the hand business with READINESS_OWNER=rdct_yael.
// Compares the 44 rows CT-D09-01 … 44 (the readings are also written to readings.json for scripts/readiness/check-truth.mjs, the stricter checker).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts ct-d09 --output=<own folder>/pw-out
//
// Env: READINESS_OWNER (default rdct_yael_912301), READINESS_STAFF (default rdct_roee_912301), READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE,
//      READINESS_AI_LOG, READINESS_SKIP_AI=1 (no real AI call: the invoice steps run only when the invoice is already saved, rows come from partial.json).
// Guards (each step first checks what already exists): payments already stored; invoice 31905 / 6120 already saved (they also gate the two AI scans);
// E2 / E5 already finished (the closing dialog is locked then: its figures come from partial.json, written right after the first read).
//
// Drift followed on purpose (findings in the readiness folder):
//   - F-017: the cook view has no factor and shows kilos / litres; F-039 / F-060 / F-028: planned supplier costs of the closing dialog ignore the stock and price eggs per gram;
//   - F-066: no per-supplier difference for a small overrun and no actual-cost total; F-062: deposit chip and order totals shown to staff;
//   - the event list shows the stored food cost as a percent (F-071), the dashboard card may list more rows than the truth (RM-04).
import { test, expect, type Page } from '@playwright/test'
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, parseTruth } from './lib/truth'
import { findProductId, log, readProduct, readRecipe, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdct_yael_912301'
const STAFF = process.env.READINESS_STAFF || (OWNER === 'rdct_yael' ? 'rdct_roee' : 'rdct_roee_912301')
const EVIDENCE = process.env.READINESS_EVIDENCE || join(READINESS_DIR, 'evidence', 'CT-D09', 'script-run-evidence')
const AI_LOG = process.env.READINESS_AI_LOG || join(READINESS_DIR, 'ai-calls.log')
const TRUTH = process.env.READINESS_TRUTH || join(READINESS_DIR, 'truth', 'catering.md')
const SKIP_AI = process.env.READINESS_SKIP_AI === '1'
const FIX = resolve(__dirname, 'fixtures')
const INVOICE_FARM = join(FIX, 'invoice-ct-31905.png')
const INVOICE_FISH = join(FIX, 'invoice-ct-6120.png')
const E2_NAME = 'ארוחת ערב חברה - מפעלי הגליל'
const E5_NAME = 'קבלת פנים - חברת נובה'
const E_LABELS: Record<string, string> = {
  'כנס רבעוני - טק-און': 'E1',
  [E2_NAME]: 'E2',
  'חתונה - נועה ואיתי': 'E3',
  'בר מצווה - משפחת אדרי': 'E4',
  [E5_NAME]: 'E5',
  'יום גיבוש - מרכז רפואי הדר': 'E6',
}
const S_FARM = 'ירקות הגליל - אחים כהן'
const S_EAST = 'סיטונאות המזרח'
const S_CHICKEN = 'משק הדר - עוף ובשר'
const S_FISH = 'דגי החוף'
// Rows read once (invoice previews, closing dialogs, cost chips that move with the new prices): a re-run takes them from partial.json.
const ONCE = [
  'CT-D09-03', 'CT-D09-06',
  ...['09', '10', '11', '12', '13', '14', '15'].map((n) => `CT-D09-${n}`),
  ...Array.from({ length: 16 }, (_, i) => `CT-D09-${String(25 + i).padStart(2, '0')}`),
  'CT-D09-41',
]
// rows that fail on purpose until the findings are fixed (by eye): F-017 (01, 02, 04, 05), F-066 (07 has no "באיחור ₪0.00" line, 29, 37, 35 no small-overrun
// difference), F-060 / F-028 (25, 26, 33, 34: planned supplier costs ignore the stock / eggs per gram), F-071 (43: the list shows a percent);
// 42 is a composite sentence (judged by eye: markers on E3, E4, E6 only = right); 44 on the script business reads 5 (it made 3 scans on day 2: two script
// tries, see CT-D02) — drift, not an app fail
const KNOWN_APP_FAILS: string[] = ['01', '02', '04', '05', '07', '25', '26', '29', '33', '34', '35', '37', '42', '43', ...(OWNER === 'rdct_yael' ? [] : ['44'])].map((n) => `CT-D09-${n}`)

interface EventDoc { _id: string; name?: string; stage?: string; payments?: Array<{ amount: number; paidDate?: string; dueDate?: string }>; pricing?: { foodCost?: number } }

const flat = (s: string): string => s.replace(/[‎‏‪-‮]/g, '').replace(/\s+/g, ' ').trim()
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const p2 = (n: number): string => String(n).padStart(2, '0')

function aiLog(what: string): void {
  const d = new Date()
  appendFileSync(AI_LOG, `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())} | CT-D09-script | ${what}\n`)
}

async function signIn(page: Page, user: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(user)
  await page.locator('#auth-password').fill(readinessPassword(user))
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
}

async function getEvents(token: string): Promise<EventDoc[]> {
  return (await call('GET', '/data/menuEvents', { token })).data as EventDoc[]
}
async function getEvent(token: string, name: string): Promise<EventDoc> {
  const e = (await getEvents(token)).find((x) => x.name === name)
  if (!e) throw new Error(`event ${name} not found`)
  return e
}

async function openEvent(page: Page, id: string): Promise<void> {
  await page.goto(`/menu-intelligence/${id}`)
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(3000)
}

async function clickButton(page: Page, text: string, scope = 'body', startsWith = false): Promise<void> {
  const ok = await page.evaluate(
    ({ text, scope, startsWith }) => {
      const root = document.querySelector(scope) ?? document.body
      const b = [...root.querySelectorAll('button')].filter((x) => (x as HTMLElement).offsetParent && (startsWith ? x.textContent?.trim().startsWith(text) : x.textContent?.trim() === text))[0]
      if (!b) return false
      ;(b as HTMLElement).click()
      return true
    },
    { text, scope, startsWith },
  )
  if (!ok) throw new Error(`no visible button "${text}" in ${scope}`)
}

/** The sticky price bar covers fields low on the page: focus the date box by script, type like a person, Tab commits it. */
async function typeDate(box: ReturnType<Page['locator']>, text: string): Promise<void> {
  await box.evaluate((el) => {
    ;(el as HTMLElement).scrollIntoView({ block: 'center' })
    ;(el as HTMLInputElement).focus()
  })
  await box.pressSequentially(text, { delay: 25 })
  await box.press('Tab')
}

async function readPaymentsPanel(page: Page): Promise<string> {
  return flat(await page.evaluate(() => document.body.innerText.match(/מחיר האירוע כולל מע״מ[\s\S]*?יתרה לתשלום\s*₪[\d,.]+/)?.[0] ?? ''))
}

async function waitPreview(page: Page, rows: number): Promise<void> {
  await expect(page.locator('[data-testid="import-row"]')).toHaveCount(rows, { timeout: 90_000 })
  await page.locator('[data-testid="import-matching"]').waitFor({ state: 'detached', timeout: 90_000 }).catch(() => undefined)
  await page.waitForTimeout(800)
}

async function chooseSupplier(page: Page, search: string, full: string): Promise<void> {
  const box = page.locator('[data-testid="import-supplier"] input').first()
  await box.click()
  await box.pressSequentially(search, { delay: 25 })
  const option = page.locator('[role=option]').filter({ hasText: new RegExp(`^\\s*${esc(full)}\\s*$`) }).first()
  await option.waitFor({ state: 'attached', timeout: 10_000 })
  await option.evaluate((el) => (el as HTMLElement).click())
}

/** "שמור הכל", then the "שינוי מחיר חריג" confirmation when it appears (its text is returned too). */
async function saveAll(page: Page): Promise<{ summary: string; confirm: string }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.locator('[data-testid="import-save"]').click()
    const confirm = page.getByRole('button', { name: 'לשמור את המחירים' })
    let confirmText = ''
    await confirm.waitFor({ state: 'visible', timeout: 4000 }).then(async () => {
      confirmText = flat(await page.locator('body').innerText()).match(/שינוי מחיר חריג.*?(?= ביטול)/)?.[0] ?? ''
      await shot(page, `confirm-${attempt}`)
      await confirm.click()
    }, () => undefined)
    try {
      const summary = page.locator('[data-testid="import-summary"]')
      await summary.waitFor({ state: 'visible', timeout: 20_000 })
      return { summary: flat(await summary.innerText()), confirm: confirmText }
    } catch {
      log(`   save attempt ${attempt + 1} did not finish (server away?), waiting 60 s`)
      await page.waitForTimeout(60_000)
    }
  }
  throw new Error('invoice could not be saved after 3 attempts')
}

const rowText = async (page: Page, i: number): Promise<string> => flat(await page.locator('[data-testid="import-row"]').nth(i).innerText())

/** The credit strip after a save: opens "בקשת זיכוי", types the billed quantity, reads the total line of the message. */
async function creditTotal(page: Page, qty: string, shotName: string): Promise<{ strip: string; total: string | null; message: string }> {
  const strip = flat(await page.locator('body').innerText()).match(/\d+ פריטים חויבו מעל המחיר המוסכם/)?.[0] ?? ''
  await page.getByRole('button', { name: 'בקשת זיכוי' }).first().click()
  const box = page.getByRole('textbox', { name: 'כמות שחויבה' })
  await box.waitFor()
  const before = flat(await page.locator('textarea').first().inputValue())
  await box.fill(qty)
  await page.waitForTimeout(600)
  const message = flat(await page.locator('textarea').first().inputValue())
  await shot(page, shotName)
  const total = message.match(/סה״כ לזיכוי: (₪[\d,.]+)/)?.[1] ?? null
  writeFileSync(join(EVIDENCE, `${shotName}-message.txt`), `BEFORE typing the quantity:\n${before}\n\nAFTER typing ${qty}:\n${message}\n`)
  await page.getByRole('button', { name: 'סגור', exact: true }).click()
  return { strip, total, message }
}

test('CT-D09: cook view, payments, two invoices (AI), price rises, closing E2 and E5', async ({ page, browser }) => {
  test.setTimeout(1_500_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = {}
  const extras: Record<string, unknown> = {}
  const traffic: Array<{ method: string; path: string; status?: number; body?: string }> = []
  page.on('dialog', (d) => d.accept().catch(() => undefined))
  page.on('request', (req) => {
    const u = new URL(req.url())
    if (!u.pathname.startsWith('/api/v1/') || u.pathname.startsWith('/api/v1/auth/') || req.method() === 'GET') return
    traffic.push({ method: req.method(), path: u.pathname, body: (req.postData() ?? '').slice(0, 1200) })
  })
  page.on('response', (res) => {
    const u = new URL(res.url())
    if (!u.pathname.startsWith('/api/v1/') || u.pathname.startsWith('/api/v1/auth/') || res.request().method() === 'GET') return
    const hit = [...traffic].reverse().find((t) => t.path === u.pathname && t.status === undefined)
    if (hit) hit.status = res.status()
  })

  const partialFile = join(EVIDENCE, 'partial.json')
  const prior: Record<string, string | null> = existsSync(partialFile) ? JSON.parse(readFileSync(partialFile, 'utf8')) : {}
  const keepOnce = (): void => {
    for (const id of ONCE) {
      if (prior[id] != null) readings[id] = prior[id]
      else if (readings[id] != null) prior[id] = readings[id]
    }
    writeFileSync(partialFile, JSON.stringify(prior, null, 2))
  }

  log('0. sign in as the owner')
  const token = (await login(OWNER, readinessPassword(OWNER))).data.token as string
  expect(token, `${OWNER} can log in`).toBeTruthy()
  await signIn(page, OWNER)
  const today = new Date()
  const todayText = `${p2(today.getDate())}/${p2(today.getMonth() + 1)}/${today.getFullYear()}`
  const e2 = await getEvent(token, E2_NAME)
  const e5 = await getEvent(token, E5_NAME)
  const e2WasFinished = e2.stage === 'finished'
  const e5WasFinished = e5.stage === 'finished'
  extras.e2AlreadyFinished = e2WasFinished
  extras.e5AlreadyFinished = e5WasFinished

  log('1. cook view of E2 (176 portions) and E5 (88 portions)')
  const dishes = (await call('GET', '/data/dishes', { token })).data as Array<{ _id: string; nameHebrew: string; seeded?: boolean; legacyImport?: boolean }>
  const cook = async (dishName: string, qty: string, ids: [string, string, string], shotName: string): Promise<void> => {
    const dish = dishes.find((d) => d.nameHebrew === dishName && !d.seeded && !d.legacyImport)
    expect(dish, `${dishName} exists`).toBeTruthy()
    await page.goto(`/cook/${dish!._id}`)
    await page.getByRole('spinbutton').first().waitFor()
    await page.waitForTimeout(1500)
    const portions = page.getByRole('spinbutton').first()
    await portions.fill(qty)
    await portions.press('Tab')
    await page.waitForTimeout(1500)
    const text = flat(await page.locator('body').innerText())
    await shot(page, shotName)
    readings[ids[0]] = text.match(/×\s?\d+\.\d\d/)?.[0] ?? null // the preset chips "1×" are not a factor badge: F-017, the factor is never printed
    const seg = text.match(/הוסף יחידה חדשה (.*?) רשימת הכנות/)?.[1] ?? null
    readings[ids[1]] = seg
    readings[ids[2]] = text.match(/₪[\d,]+/)?.[0] ?? null
    extras[`cook-${dishName}`] = text.slice(0, 700)
  }
  await cook('פילה סלמון עם ירקות', '176', ['CT-D09-01', 'CT-D09-02', 'CT-D09-03'], '01-cook-e2-salmon-176')
  await cook('צלי כתף בקר', '88', ['CT-D09-04', 'CT-D09-05', 'CT-D09-06'], '02-cook-e5-beef-88')
  keepOnce()

  log('2. payments: E2 second payment (paid today) + planned payment due 20/01/2027; E5 paid in full')
  const addPayments = async (name: string, wanted: number, rows: Array<{ amount: string; field: 'לתשלום עד' | 'שולם בתאריך'; date: string }>): Promise<void> => {
    const ev = await getEvent(token, name)
    if ((ev.payments ?? []).length >= wanted) return log(`   ${name}: payments already stored`)
    await openEvent(page, ev._id)
    await clickButton(page, 'תשלומים', 'body', true)
    await page.waitForTimeout(800)
    for (const r of rows) {
      await clickButton(page, 'הוסף תשלום', 'body', true)
      await page.waitForTimeout(600)
      await page.getByRole('textbox', { name: 'סכום', exact: true }).last().fill(r.amount)
      await typeDate(page.getByRole('textbox', { name: r.field, exact: true }).last(), r.date)
      await page.waitForTimeout(500)
      await clickButton(page, 'שמור')
      await page.waitForTimeout(2500)
    }
  }
  if (!e2WasFinished) await addPayments(E2_NAME, 2, [{ amount: '12000', field: 'שולם בתאריך', date: todayText }, { amount: '12000', field: 'לתשלום עד', date: '20/01/2027' }])
  if (!e5WasFinished) await addPayments(E5_NAME, 1, [{ amount: '15200', field: 'שולם בתאריך', date: todayText }])
  const panel = async (name: string, shotName: string): Promise<string> => {
    const ev = await getEvent(token, name)
    await openEvent(page, ev._id)
    await clickButton(page, 'תשלומים', 'body', true)
    await page.waitForTimeout(800)
    const t = await readPaymentsPanel(page)
    await shot(page, shotName)
    return t
  }
  readings['CT-D09-07'] = await panel(E2_NAME, '03-e2-payments-panel')
  readings['CT-D09-08'] = await panel(E5_NAME, '04-e5-payments-panel')
  keepOnce()

  log('3. [AI] two invoices: ירקות הגליל 31905 and דגי החוף 6120')
  const invoices = (await call('GET', '/data/invoices', { token })).data as Array<{ invoiceNumber?: string }>
  const has = (no: string): boolean => invoices.some((i) => i.invoiceNumber === no)
  const header = async (): Promise<string> => flat(await page.locator('body').innerText()).match(/פרטי החשבונית.*?(?= שם יחידה)/)?.[0] ?? ''
  const net = (t: string): string => t.match(/₪[\d,.]+ ללא מע״מ/)?.[0] ?? ''
  const pct = (t: string): string => t.match(/[+-]\d+(?:\.\d+)?%/)?.[0] ?? ''
  if (!has('31905') && !SKIP_AI) {
    await page.goto('/inventory/import')
    await page.locator('[data-testid="import-text"]').waitFor()
    await chooseSupplier(page, 'הגליל', S_FARM)
    aiLog(`[AI] invoice scan, supplier ${S_FARM} no.31905 (image upload), ${OWNER}`)
    aiLog('(inside invoice 31905 scan) AI product-name matching call')
    await page.locator('[data-testid="import-photo-upload-input"]').setInputFiles(INVOICE_FARM)
    await waitPreview(page, 3)
    await shot(page, '05-invoice-31905-preview')
    extras.invoice31905Header = await header()
    const t0 = await rowText(page, 0)
    const t1 = await rowText(page, 1)
    const t2 = await rowText(page, 2)
    extras.invoice31905Rows = [t0, t1, t2]
    readings['CT-D09-09'] = net(t0)
    const saved = await saveAll(page)
    readings['CT-D09-10'] = `${pct(t0)} ${t0.includes('עליית מחיר') ? 'עליית מחיר' : ''} | ${saved.confirm}`.trim()
    readings['CT-D09-11'] = `${net(t1)} ${t1.includes('ללא שינוי') ? 'ללא שינוי' : ''} | ${net(t2)} ${t2.includes('ללא שינוי') ? 'ללא שינוי' : ''} | ${saved.summary}`
    await shot(page, '06-invoice-31905-saved')
    const credit = await creditTotal(page, '400', '07-credit-31905')
    readings['CT-D09-12'] = credit.total ? `סה״כ לזיכוי: ${credit.total}` : null
    extras.credit31905 = credit
    keepOnce()
  } else log('   invoice 31905 already saved or AI skipped: scan not made (rows 09-12 from partial.json)')
  if (!has('6120') && !SKIP_AI) {
    await page.goto('/inventory/import')
    await page.locator('[data-testid="import-text"]').waitFor()
    await chooseSupplier(page, 'דגי', S_FISH)
    aiLog(`[AI] invoice scan, supplier ${S_FISH} no.6120 (image upload), ${OWNER}`)
    aiLog('(inside invoice 6120 scan) AI product-name matching call')
    await page.locator('[data-testid="import-photo-upload-input"]').setInputFiles(INVOICE_FISH)
    await waitPreview(page, 1)
    await shot(page, '08-invoice-6120-preview')
    extras.invoice6120Header = await header()
    const t0 = await rowText(page, 0)
    extras.invoice6120Rows = [t0]
    readings['CT-D09-13'] = net(t0)
    const saved = await saveAll(page)
    readings['CT-D09-14'] = `${pct(t0)} ${t0.includes('עליית מחיר') ? 'עליית מחיר' : ''} | ${saved.confirm}`.trim()
    extras.invoice6120Saved = saved
    await shot(page, '09-invoice-6120-saved')
    const credit = await creditTotal(page, '40', '10-credit-6120')
    readings['CT-D09-15'] = credit.total ? `סה״כ לזיכוי: ${credit.total}` : null
    extras.credit6120 = credit
    keepOnce()
  } else log('   invoice 6120 already saved or AI skipped: scan not made (rows 13-15 from partial.json)')

  log('4. price history, dashboard card, products and recipes')
  const tomatoId = (await findProductId(token, 'עגבניות')) as string
  const salmonId = (await findProductId(token, 'פילה סלמון')) as string
  await page.goto(`/inventory/price-history/${tomatoId}`)
  await page.getByText('היסטוריית מחירים').first().waitFor()
  await page.waitForTimeout(1500)
  const hist = flat(await page.locator('body').innerText())
  const all = [...hist.matchAll(new RegExp(`${esc(S_FARM)} תאריך מחיר קודם מחיר חדש שינוי מקור (?:(\\d\\d\\.\\d\\d\\.\\d\\d) ?(\\d+\\.\\d\\d) ?(\\d+\\.\\d\\d) ?([+-]\\d+(?:\\.\\d+)?%))`, 'g'))]
  const h = all.find((m) => m[3] === '8.00') ?? all[0]
  readings['CT-D09-16'] = h ? `${h[3]} ${h[2]} ${h[4]} (${S_FARM}: מחיר חדש, מחיר קודם, שינוי; תאריך ${h[1]})` : null
  extras.priceHistoryText = hist.slice(0, 1500)
  await shot(page, '11-price-history-tomatoes')
  await page.goto('/dashboard')
  await page.getByText('מחירים שעלו ב-60 הימים האחרונים').waitFor({ timeout: 30_000 })
  await page.waitForTimeout(1500)
  const dash = flat(await page.locator('body').innerText())
  const card = dash.slice(dash.indexOf('מחירים שעלו ב-60 הימים האחרונים'), dash.indexOf('מחירים שעלו ב-60 הימים האחרונים') + 900)
  const rise = (name: string): string | null => card.match(new RegExp(`${name} .*?([+-]\\d+(?:\\.\\d+)?%)`))?.[1] ?? null
  readings['CT-D09-17'] = ['עגבניות', 'פילה סלמון', 'אורז בסמטי', 'סוכר'].map((n) => (rise(n) ? `${n} ${rise(n)}` : null)).filter(Boolean).join(' | ')
  extras.dashboardCard = card
  await shot(page, '12-dashboard-card')
  readings['CT-D09-18'] = (await readProduct(page, tomatoId, '13-product-tomatoes')).net
  readings['CT-D09-19'] = (await readProduct(page, salmonId, '14-product-salmon')).net
  readings['CT-D09-20'] = (await readRecipe(page, token, 'רוטב עגבניות ובצל', '15-recipe-sauce')).header
  readings['CT-D09-21'] = (await readRecipe(page, token, 'סלט ירקות קצוץ', '16-recipe-salad')).header
  readings['CT-D09-22'] = (await readRecipe(page, token, 'חזה עוף ברוטב עגבניות', '17-recipe-chicken')).header
  readings['CT-D09-23'] = (await readRecipe(page, token, 'פילה סלמון עם ירקות', '18-recipe-salmon')).header
  readings['CT-D09-24'] = (await readRecipe(page, token, 'מוס שוקולד', '19-recipe-mousse')).header

  log('5. closing E2 and E5')
  const closeEvent = async (name: string, finished: boolean, suppliers: string[], paid: Record<string, string>, extra: string | null, labour: string | null, ids: Record<string, string>, shotName: string): Promise<void> => {
    let closing = ''
    if (!finished) {
      const ev = await getEvent(token, name)
      await openEvent(page, ev._id)
      await clickButton(page, 'סגירת אירוע')
      await page.locator('.closing-card').waitFor()
      await page.waitForTimeout(1500)
      const first = flat(await page.locator('.closing-card').innerText())
      const names = [...suppliers].sort((a, b) => first.indexOf(a) - first.indexOf(b))
      const boxes = page.locator('.closing-card').getByRole('spinbutton', { name: 'שולם בפועל' })
      expect(await boxes.count(), `${name}: one paid box per supplier`).toBe(suppliers.length)
      for (let i = 0; i < names.length; i++) {
        await boxes.nth(i).fill(paid[names[i]])
        await boxes.nth(i).press('Tab')
      }
      if (extra) {
        await clickButton(page, 'הוסף קנייה', '.closing-card')
        await page.locator('.closing-card').getByRole('textbox', { name: 'חנות' }).fill('קנייה נוספת')
        await page.locator('.closing-card').getByRole('spinbutton', { name: 'סכום' }).fill(extra)
        await page.keyboard.press('Tab')
        await clickButton(page, 'הוסף', '.closing-card')
        await page.waitForTimeout(800)
      }
      if (labour) {
        const lb = page.locator('.closing-card').getByRole('spinbutton', { name: 'עלות צוות בפועל' })
        await lb.fill(labour)
        await lb.press('Tab')
      }
      await page.waitForTimeout(1500)
      closing = flat(await page.locator('.closing-card').innerText())
      await shot(page, shotName)
      writeFileSync(join(EVIDENCE, `${shotName}.txt`), closing)
      await clickButton(page, 'סיים אירוע', '.closing-card')
      await page.waitForTimeout(3000)
      expect((await getEvent(token, name)).stage, `${name} is finished`).toBe('finished')
    } else log(`   ${name} already finished: closing figures come from partial.json`)
    if (!closing) return
    const row = (s: string): string | null => {
      const m = closing.match(new RegExp(`${esc(s)} (₪[\\d,.]+)(.*?) הגיע`))
      return m ? `${m[1]} planned · paid ${paid[s]} · ${m[2].trim() || 'no difference shown'}` : null
    }
    for (const [id, spec] of Object.entries(ids)) {
      if (spec.startsWith('row|')) readings[id] = row(spec.slice(4))
      else if (spec === 'plan') readings[id] = closing.match(/רווח מתוכנן (₪[\d,.]+ · [\d.]+%)/)?.[1] ?? null
      else if (spec === 'total') readings[id] = null // no actual-cost total on any screen (F-066)
      else if (spec === 'actual') readings[id] = closing.match(/רווח בפועל (?:חלקית )?(₪[\d,.]+ · [\d.]+%)/)?.[1] ?? null
      else if (spec === 'diff') readings[id] = closing.match(/הפרש (\S+)/)?.[1] ?? null
      else if (spec === 'acc') readings[id] = closing.match(/דיוק התמחור \(נקודות אחוז\) (\S+)/)?.[1] ?? null
      else if (spec === 'recv') readings[id] = closing.match(/התקבל עד כה \(ללא מע״מ\): (₪[\d,.]+)/)?.[1] ?? null
    }
    extras[`closing-${name}`] = closing
  }
  await closeEvent(
    E2_NAME, e2WasFinished, [S_FISH, S_FARM, S_EAST], { [S_FARM]: '505', [S_EAST]: '1150', [S_FISH]: '3120' }, '60', '4950',
    { 'CT-D09-25': `row|${S_FARM}`, 'CT-D09-26': `row|${S_EAST}`, 'CT-D09-27': `row|${S_FISH}`, 'CT-D09-28': 'plan', 'CT-D09-29': 'total', 'CT-D09-30': 'actual', 'CT-D09-31': 'diff', 'CT-D09-32': 'acc', 'CT-D09-41': 'recv' },
    '20-e2-closing-dialog',
  )
  await closeEvent(
    E5_NAME, e5WasFinished, [S_FARM, S_EAST, S_CHICKEN], { [S_FARM]: '193.6', [S_EAST]: '560', [S_CHICKEN]: '1900' }, null, null,
    { 'CT-D09-33': `row|${S_FARM}`, 'CT-D09-34': `row|${S_EAST}`, 'CT-D09-35': `row|${S_CHICKEN}`, 'CT-D09-36': 'plan', 'CT-D09-37': 'total', 'CT-D09-38': 'actual', 'CT-D09-39': 'diff', 'CT-D09-40': 'acc' },
    '21-e5-closing-dialog',
  )
  keepOnce()

  log('6. events list: price markers, stored food cost of E3; settings: scans')
  await page.goto('/menu-library')
  await page.locator('[role=row]').first().waitFor()
  await page.waitForTimeout(2500)
  const marked = await page.locator('[data-testid="event-price-stale"]').evaluateAll((els) => els.map((e) => (e.closest('[role=row]') as HTMLElement).innerText.split('\n')[0].trim()))
  let tip = ''
  if (marked.length) {
    await page.locator('[data-testid="event-price-stale"]').first().focus()
    await page.waitForTimeout(700)
    tip = flat(await page.locator('body').innerText()).match(/מחיר של חומר גלם בתפריט עלה מאז השמירה[^|]*?כדי לעדכן\./)?.[0] ?? ''
  }
  const lab = (n: string): string => E_LABELS[n] ?? n
  const six = Object.keys(E_LABELS)
  readings['CT-D09-42'] = `${marked.map(lab).sort().join(' ')} marked; ${six.filter((n) => !marked.includes(n)).map(lab).sort().join(' ')} none: ${tip}`
  extras.markedEvents = marked
  const e3Row = page.locator('[role=row]').filter({ hasText: 'חתונה - נועה ואיתי' }).first()
  readings['CT-D09-43'] = flat(await e3Row.locator('.col-cost .c-chip').first().innerText().catch(() => ''))
  extras.storedFoodCostE3 = (await getEvent(token, 'חתונה - נועה ואיתי')).pricing?.foodCost ?? null
  await shot(page, '22-events-list')
  await page.goto('/settings')
  await page.getByRole('tab', { name: 'הגדרות עסק' }).click()
  await page.waitForTimeout(1200)
  const settings = flat(await page.locator('body').innerText())
  readings['CT-D09-44'] = settings.match(/סריקות חשבוניות החודש: \d+ \(ללא הגבלה\)/)?.[0] ?? null
  extras.aiAllowanceLine = settings.match(/נוצלו \d+ מתוך \d+ קריאות AI · מתחדש ב-\d\d\/\d\d/)?.[0] ?? null
  await shot(page, '23-settings')

  log('7. staff look (observation): which money does the kitchen lead see on E2')
  try {
    const ctx = await browser.newContext({ baseURL: process.env.E2E_APP_URL || 'http://localhost:4202' })
    const sp = await ctx.newPage()
    await signIn(sp, STAFF)
    await sp.goto(`/menu-intelligence/${e2._id}`)
    await sp.waitForTimeout(3500)
    const staffE2 = flat(await sp.locator('body').innerText())
    await sp.screenshot({ path: join(EVIDENCE, '24-staff-e2.png'), fullPage: true })
    writeFileSync(join(EVIDENCE, 'staff-e2.json'), JSON.stringify({ shekel: staffE2.match(/₪[\d,.]+/g) ?? [], deposit: /מקדמה ₪/.test(staffE2), labels: ['סגירת אירוע', 'תשלומים', 'עלות כוללת', 'הכנסה כוללת'].map((l) => [l, staffE2.includes(l)]) }, null, 2))
    await ctx.close()
  } catch (e) {
    log(`   staff look skipped: ${String(e).slice(0, 120)}`)
  }

  keepOnce()
  writeFileSync(join(EVIDENCE, 'readings.json'), JSON.stringify(readings, null, 2))
  const results = compare(parseTruth(readFileSync(TRUTH, 'utf8')).filter((r) => r.id.includes('-D09-')), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results, extras }, null, 2))
  writeFileSync(join(EVIDENCE, 'script-network.json'), JSON.stringify(traffic, null, 2))
  copyFileSync(INVOICE_FARM, join(EVIDENCE, 'invoice-ct-31905.png'))
  copyFileSync(INVOICE_FISH, join(EVIDENCE, 'invoice-ct-6120.png'))
  const bad = results.filter((r) => r.result !== 'pass')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS ct-d09: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  expect(
    bad.filter((r) => r.result === 'fail' && !KNOWN_APP_FAILS.includes(r.id)),
    'every day-9 number except the known app fails matches the truth file',
  ).toEqual([])
})
