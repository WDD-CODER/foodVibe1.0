// Readiness run (plan 912) — private chef, diary day 9 (09/12): prices rise — two supplier invoices (AI scans).
// Continues on the SCRIPT business of pc-d01 (owner rdpc_noam_43795302, staff rdpc_serve_43795302 in logins.local.md): no sign-up.
// Compares every number of the day-9 truth table (PC-D09-01 … PC-D09-33).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts pc-d09 --output=<own scratch folder>
//
// Env: READINESS_OWNER, READINESS_STAFF, READINESS_PW_<USER> or the local logins file (lib/secrets.ts), READINESS_TRUTH,
//      READINESS_API, READINESS_EVIDENCE, READINESS_AI_LOG.
// Skip-what-exists guards (they also gate the two AI scans): an invoice 7731 / 2209 already saved for the business
// (GET /data/invoices) is not scanned again; its rows are then not-read (the preview only exists before the save).
// The invoice images are made from the diary text (fixtures/invoice-pc-7731.png, invoice-pc-2209.png).
//
// Drift followed on purpose (each is a finding or a note in the readiness folder):
//   - E2's course was never named (F-026): the page refuses a second save, so the script names it "מנות עיקריות" first;
//   - the events list shows the stored food cost as a percent of net revenue, not in shekels (PC-D09-18 reads the percent);
//   - the credit-request dialog does not fill the billed quantity: the script types the invoice quantity (20 / 10);
//   - the dashboard card also lists the day-2 sugar row (+99900.0%, F-008): it is read, not hidden.
import { test, expect, type Page } from '@playwright/test'
import { appendFileSync, copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { log, setEvidenceDir, shot } from './lib/ui'
import { readProduct, readRecipe, findProductId } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdpc_noam_43795302'
const STAFF = process.env.READINESS_STAFF || 'rdpc_serve_43795302'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-pc-d09')
const AI_LOG = process.env.READINESS_AI_LOG || join(READINESS_DIR, 'ai-calls.log')
const FIX = resolve(__dirname, 'fixtures')
const INVOICE_MOTI = join(FIX, 'invoice-pc-7731.png')
const INVOICE_NEMAL = join(FIX, 'invoice-pc-2209.png')
const S_MOTI = 'ירקות השוק של מוטי'
const S_NEMAL = 'דגי הנמל'
const E2_NAME = 'ארוחה עסקית - חברת אופק'
const E_NAMES: Record<string, string> = {
  E2: E2_NAME,
  E3: 'ארוחת אירוסין - משפחת מזרחי',
  E4: 'ארוחת שף - משפחת לוי',
  E1: 'יום הולדת 40 - משפחת כהן',
}
const DISHES = ['סלט עגבניות ובצל', 'פילה סלמון עם תפוחי אדמה', 'פנה קוטה שוקולד']

interface EventDoc {
  _id: string
  name?: string
  stage?: string
  pricing?: { foodCost?: number; revenue?: number }
}

function aiLog(what: string): void {
  const d = new Date()
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  appendFileSync(AI_LOG, `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${hm} | PC-D09-script | ${what}\n`)
}

async function signIn(page: Page, user: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(user)
  await page.locator('#auth-password').fill(readinessPassword(user))
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
}

/** A visible button by its text, clicked through the page (the sticky price bar covers some buttons for a real mouse click). */
async function clickText(page: Page, text: string, exact = true, scope = 'body'): Promise<void> {
  const found = await page.evaluate(
    ({ text, exact, scope }) => {
      const root = document.querySelector(scope) ?? document.body
      const b = [...root.querySelectorAll('button')].filter((x) => (x as HTMLElement).offsetParent && (exact ? x.textContent?.trim() === text : x.textContent?.trim().startsWith(text)))[0]
      if (!b) return false
      ;(b as HTMLElement).click()
      return true
    },
    { text, exact, scope },
  )
  if (!found) throw new Error(`no visible button "${text}" in ${scope}`)
}

const flat = (s: string): string => s.replace(/\s+/g, ' ').trim()

async function allEvents(token: string): Promise<EventDoc[]> {
  return (await call('GET', '/data/menuEvents', { token })).data as EventDoc[]
}

async function openEvent(page: Page, id: string): Promise<void> {
  await page.goto(`/menu-intelligence/${id}`)
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(2500)
}

function money(text: string, label: string): string | null {
  const m = text.match(new RegExp(`${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(-?₪?-?[\\d,]+(?:\\.\\d+)?%?)`))
  return m ? m[1] : null
}

/** Opens every dish's data tile and returns the page text, flattened. */
async function flatText(page: Page): Promise<string> {
  await page.locator('[aria-label="הצג נתוני מנה"]').evaluateAll((els) => els.forEach((e) => (e as HTMLElement).click()))
  await page.waitForTimeout(600)
  return flat(await page.locator('body').innerText())
}

function dishRow(text: string, dish: string): RegExpMatchArray | null {
  return text.match(new RegExp(`${dish} ₪? ?עלות מזון \\(₪\\) ?([\\d.,]+) ?כמות מנות ?\\d+ ?מקדם המנה ?מנות לאירוע: ?(\\d+) ?עלות למנה ?(₪[\\d.,]+)`))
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
  const option = page.locator('[role=option]').filter({ hasText: new RegExp(`^\\s*${full}\\s*$`) }).first()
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
const rowName = async (page: Page, i: number): Promise<string> => page.locator('[data-testid="import-row"]').nth(i).locator('[data-testid="import-name"]').inputValue()

/** The credit strip after a save: opens "בקשת זיכוי", types the billed quantity, reads the total line of the message. */
async function creditTotal(page: Page, qty: string, shotName: string): Promise<{ strip: string; total: string | null; message: string }> {
  const strip = flat(await page.locator('body').innerText()).match(/\d+ פריטים חויבו מעל המחיר המוסכם/)?.[0] ?? ''
  await page.getByRole('button', { name: 'בקשת זיכוי' }).click()
  const box = page.getByRole('textbox', { name: 'כמות שחויבה' })
  await box.waitFor()
  // the dialog comes first in the page: its message box is the first textarea (the paste box of the import page is the last)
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

test('PC day 9: two supplier invoices (AI), price rises everywhere (script business of day 1)', async ({ page, browser }) => {
  test.setTimeout(900_000)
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

  log('0. sign in as the owner')
  const token = (await login(OWNER, readinessPassword(OWNER))).data.token as string
  expect(token, `${OWNER} can log in`).toBeTruthy()
  await signIn(page, OWNER)
  const invoices = (await call('GET', '/data/invoices', { token })).data as Array<{ invoiceNumber?: string }>
  const has = (no: string): boolean => invoices.some((i) => i.invoiceNumber === no)

  // ------------------------------------------------------------------ invoice 1: מוטי 7731
  if (!has('7731')) {
    log('1. [AI] invoice 7731 — ירקות השוק של מוטי')
    await page.goto('/inventory/import')
    await page.locator('[data-testid="import-text"]').waitFor()
    await chooseSupplier(page, 'מוטי', S_MOTI)
    aiLog('[AI] invoice scan, supplier ירקות השוק של מוטי no.7731 (image upload), script business')
    aiLog('(inside invoice 7731 scan) AI product-name matching call')
    await page.locator('[data-testid="import-photo-upload-input"]').setInputFiles(INVOICE_MOTI)
    await waitPreview(page, 3)
    await shot(page, '01-invoice-7731-preview')
    const header = flat(await page.locator('body').innerText()).match(/פרטי החשבונית.*?(?= שם יחידה)/)?.[0] ?? ''
    extras['invoice7731Header'] = header
    extras['invoice7731Names'] = [await rowName(page, 0), await rowName(page, 1), await rowName(page, 2)]
    const t0 = await rowText(page, 0)
    const t1 = await rowText(page, 1)
    const t2 = await rowText(page, 2)
    const net = (t: string): string => t.match(/₪[\d,.]+ ללא מע״מ/)?.[0] ?? ''
    const pct = (t: string): string => t.match(/[+-]\d+(?:\.\d+)?%/)?.[0] ?? ''
    readings['PC-D09-01'] = net(t0)
    const saved = await saveAll(page)
    readings['PC-D09-02'] = `${pct(t0)} ${t0.includes('עליית מחיר') ? 'עליית מחיר' : ''} | ${saved.confirm}`.trim()
    readings['PC-D09-03'] = `${net(t1)} ${t1.includes('ללא שינוי') ? 'ללא שינוי' : ''} | ${net(t2)} ${t2.includes('ללא שינוי') ? 'ללא שינוי' : ''} | ${saved.summary}`
    extras['invoice7731Rows'] = [t0, t1, t2]
    await shot(page, '02-invoice-7731-saved')
    const credit = await creditTotal(page, '20', '03-credit-7731')
    readings['PC-D09-04'] = credit.total ? `סה״כ לזיכוי: ${credit.total}` : null
    extras['credit7731'] = credit
  } else log('1. invoice 7731 already imported: scan skipped (PC-D09-01..04 not read)')

  // ------------------------------------------------------------------ invoice 2: דגי הנמל 2209
  if (!has('2209')) {
    log('2. [AI] invoice 2209 — דגי הנמל')
    await page.goto('/inventory/import')
    await page.locator('[data-testid="import-text"]').waitFor()
    await chooseSupplier(page, 'דגי', S_NEMAL)
    aiLog('[AI] invoice scan, supplier דגי הנמל no.2209 (image upload), script business')
    aiLog('(inside invoice 2209 scan) AI product-name matching call')
    await page.locator('[data-testid="import-photo-upload-input"]').setInputFiles(INVOICE_NEMAL)
    await waitPreview(page, 1)
    await shot(page, '04-invoice-2209-preview')
    const header = flat(await page.locator('body').innerText()).match(/פרטי החשבונית.*?(?= שם יחידה)/)?.[0] ?? ''
    extras['invoice2209Header'] = header
    const t0 = await rowText(page, 0)
    extras['invoice2209Rows'] = [t0]
    readings['PC-D09-05'] = t0.match(/₪[\d,.]+ ללא מע״מ/)?.[0] ?? ''
    readings['PC-D09-06'] = `${t0.match(/[+-]\d+(?:\.\d+)?%/)?.[0] ?? ''} ${t0.includes('עליית מחיר') ? 'עליית מחיר' : ''}`.trim()
    const saved = await saveAll(page)
    extras['invoice2209Saved'] = saved
    await shot(page, '05-invoice-2209-saved')
    const credit = await creditTotal(page, '10', '06-credit-2209')
    readings['PC-D09-07'] = credit.total ? `סה״כ לזיכוי: ${credit.total}` : null
    extras['credit2209'] = credit
  } else log('2. invoice 2209 already imported: scan skipped (PC-D09-05..07 not read)')

  // ------------------------------------------------------------------ price history, dashboard card
  log('3. price history of tomatoes, dashboard card')
  const tomatoId = (await findProductId(token, 'עגבניות')) as string
  const salmonId = (await findProductId(token, 'פילה סלמון')) as string
  await page.goto(`/inventory/price-history/${tomatoId}`)
  await page.getByText('היסטוריית מחירים').first().waitFor()
  await page.waitForTimeout(1500)
  const hist = flat(await page.locator('body').innerText())
  const h = hist.match(new RegExp(`${S_MOTI} תאריך מחיר קודם מחיר חדש שינוי מקור (\\d\\d\\.\\d\\d\\.\\d\\d) ?(\\d+\\.\\d\\d) ?(\\d+\\.\\d\\d) ?([+-]\\d+(?:\\.\\d+)?%)`))
  readings['PC-D09-08'] = h ? `${h[3]} ${h[2]} ${h[4]} (${S_MOTI}: מחיר חדש, מחיר קודם, שינוי; תאריך ${h[1]})` : null
  await shot(page, '07-price-history-tomatoes')

  await page.goto('/dashboard')
  await page.getByText('מחירים שעלו ב-60 הימים האחרונים').waitFor({ timeout: 30_000 })
  await page.waitForTimeout(1500)
  const dash = flat(await page.locator('body').innerText())
  const card = dash.slice(dash.indexOf('מחירים שעלו ב-60 הימים האחרונים'), dash.indexOf('מחירים שעלו ב-60 הימים האחרונים') + 700)
  const rise = (name: string): string | null => card.match(new RegExp(`${name} .*?([+-]\\d+(?:\\.\\d+)?%)`))?.[1] ?? null
  readings['PC-D09-09'] = ['עגבניות', 'פילה סלמון', 'סוכר'].map((n) => (rise(n) ? `${n} ${rise(n)}` : null)).filter(Boolean).join(' | ')
  extras['dashboardCard'] = card
  await shot(page, '08-dashboard-card')

  // ------------------------------------------------------------------ products and recipes
  log('4. products and recipes reopened')
  readings['PC-D09-10'] = (await readProduct(page, tomatoId, '09-product-tomatoes')).net
  readings['PC-D09-11'] = (await readProduct(page, salmonId, '10-product-salmon')).net
  const sauce = await readRecipe(page, token, 'רוטב עגבניות', '11-recipe-sauce')
  readings['PC-D09-12'] = sauce.header
  const salad = await readRecipe(page, token, 'סלט עגבניות ובצל', '12-recipe-salad')
  readings['PC-D09-13'] = salad.header
  const chicken = await readRecipe(page, token, 'חזה עוף ברוטב עגבניות ואורז', '13-recipe-chicken')
  readings['PC-D09-14'] = chicken.header
  const salmonDish = await readRecipe(page, token, 'פילה סלמון עם תפוחי אדמה', '14-recipe-salmon')
  readings['PC-D09-15'] = salmonDish.header
  const panna = await readRecipe(page, token, 'פנה קוטה שוקולד', '15-recipe-panna')
  readings['PC-D09-16'] = panna.header

  // ------------------------------------------------------------------ events list: markers and stored cost of E3
  log('5. events list: "price rose since saving" markers, stored food cost of E3')
  const events = await allEvents(token)
  const byName = (n: string): EventDoc => events.find((e) => e.name === n) as EventDoc
  await page.goto('/menu-library')
  await page.locator('[role=row]').first().waitFor()
  await page.waitForTimeout(2500)
  const marked = await page.locator('[data-testid="event-price-stale"]').evaluateAll((els) => els.map((e) => (e.closest('[role=row]') as HTMLElement).innerText.split('\n')[0].trim()))
  const label = (n: string): string => Object.entries(E_NAMES).find(([, v]) => v === n)?.[0] ?? n
  let tip = ''
  if (marked.length) {
    await page.locator('[data-testid="event-price-stale"]').first().focus()
    await page.waitForTimeout(700)
    tip = flat(await page.locator('body').innerText()).match(/מחיר של חומר גלם בתפריט עלה מאז השמירה[^|]*?כדי לעדכן\./)?.[0] ?? ''
  }
  const notMarked = Object.values(E_NAMES).filter((n) => !marked.includes(n)).map(label)
  readings['PC-D09-17'] = `${marked.map(label).sort().join(' ')} marked; ${notMarked.join(' ')} none: ${tip}`
  extras['markedEvents'] = marked
  const e3Row = page.locator('[role=row]').filter({ hasText: E_NAMES.E3 }).first()
  readings['PC-D09-18'] = flat(await e3Row.locator('.col-cost .c-chip').first().innerText())
  extras['storedFoodCostE3'] = byName(E_NAMES.E3).pricing?.foodCost ?? null
  await shot(page, '16-events-list-before-resave')

  // ------------------------------------------------------------------ E2 re-saved at the new prices
  log('6. E2: open, (name the course, F-026), save without changes, read the menu rows and the meter')
  const e2 = byName(E2_NAME)
  await openEvent(page, e2._id)
  await page.waitForTimeout(600)
  if ((await page.getByRole('button', { name: /לחץ לבחור קטגוריה/ }).count()) > 0) {
    log('   F-026: the course has no name, the second save would be refused: naming it')
    await clickText(page, 'לחץ לבחור קטגוריה', false)
    await page.waitForTimeout(500)
    await page.evaluate(() => {
      const o = [...document.querySelectorAll('[role=option]')].find((e) => e.textContent?.trim() === 'מנות עיקריות')
      ;(o as HTMLElement | undefined)?.click()
    })
    await page.waitForTimeout(500)
  }
  await clickText(page, 'שמור תפריט', false)
  await page.waitForURL(/\/menu-library/, { timeout: 20_000 })
  const e2After = (await call('GET', `/data/menuEvents/${e2._id}`, { token })).data as EventDoc
  extras['e2StoredAfterSave'] = e2After.pricing
  await openEvent(page, e2._id)
  const ft = await flatText(page)
  const rows = DISHES.map((d) => dishRow(ft, d))
  await shot(page, '17-e2-menu-rows-and-meter')
  const portions = rows.map((r) => r?.[2] ?? null)
  readings['PC-D09-19'] = portions.map((p) => `מנות לאירוע: ${p}`).join(' | ')
  const coefs = await page.locator('input[id^="dish-coef-"]').evaluateAll((els) => (els as HTMLInputElement[]).map((e) => e.value))
  readings['PC-D09-20'] = `מקדם המנה ${coefs.join(' | ')}`
  const per = (d: string, r: RegExpMatchArray | null): string | null => (r ? `${d} ₪ עלות מזון (₪) ${r[1]} כמות מנות 1 מקדם המנה מנות לאירוע: ${r[2]} עלות למנה ${r[3]}` : null)
  readings['PC-D09-21'] = per(DISHES[0], rows[0])
  readings['PC-D09-22'] = per(DISHES[1], rows[1])
  readings['PC-D09-23'] = per(DISHES[2], rows[2])
  const m = flat(await page.locator('body').innerText())
  readings['PC-D09-24'] = `עלות כוללת ${money(m, 'עלות כוללת')}`
  readings['PC-D09-25'] = `הכנסה כוללת ${money(m, 'הכנסה כוללת')}`
  readings['PC-D09-26'] = `הכנסה ללא מע״מ ${money(m, 'הכנסה ללא מע״מ')}`
  readings['PC-D09-27'] = `${money(m, 'מע״מ (18%)')} (מע״מ 18%)`
  readings['PC-D09-28'] = `עלות צוות ${m.match(/עלות כוללת ₪[\d,.]+ עלות צוות (₪[\d,.]+)/)?.[1] ?? money(m, 'עלות צוות')}`
  readings['PC-D09-29'] = `רווח לאורח ${money(m, 'רווח לאורח')}`
  readings['PC-D09-30'] = `אחוז רווח ${money(m, 'אחוז רווח')}`
  readings['PC-D09-31'] = `מחיר מינימום לאורח, כולל מע״מ ${money(m, 'מחיר מינימום לאורח, כולל מע״מ')}`
  readings['PC-D09-32'] = m.match(/מומלץ להוסיף ₪[\d,.]+ מרווח ביטחון/)?.[0] ?? null

  await page.goto('/menu-library')
  await page.locator('[role=row]').first().waitFor()
  await page.waitForTimeout(2000)
  extras['markedAfterE2Resave'] = await page.locator('[data-testid="event-price-stale"]').evaluateAll((els) => els.map((e) => (e.closest('[role=row]') as HTMLElement).innerText.split('\n')[0].trim()))
  await shot(page, '18-events-list-after-resave')

  // ------------------------------------------------------------------ settings
  log('7. settings: scans this month')
  await page.goto('/settings')
  await page.getByRole('tab', { name: 'הגדרות עסק' }).click()
  await page.waitForTimeout(1200)
  const settings = flat(await page.locator('body').innerText())
  readings['PC-D09-33'] = settings.match(/סריקות חשבוניות החודש: \d+ \(ללא הגבלה\)/)?.[0] ?? null
  extras['aiAllowanceLine'] = settings.match(/נוצלו \d+ מתוך \d+ קריאות AI · מתחדש ב-\d\d\/\d\d/)?.[0] ?? null
  await shot(page, '19-settings')

  // ------------------------------------------------------------------ staff look (observation)
  log('8. staff opens E2: which money is shown')
  const ctx = await browser.newContext({ baseURL: process.env.E2E_APP_URL || 'http://localhost:4202' })
  const sp = await ctx.newPage()
  await signIn(sp, STAFF)
  await sp.goto(`/menu-intelligence/${e2._id}`)
  await sp.waitForTimeout(3500)
  const staffE2 = flat(await sp.locator('body').innerText())
  await shot(sp, '20-staff-e2')
  writeFileSync(
    join(EVIDENCE, 'staff-e2.json'),
    JSON.stringify(
      {
        shekel: staffE2.match(/₪[\d,.]+/g) ?? [],
        labels: ['עלות כוללת', 'הכנסה כוללת', 'רווח לאורח', 'אחוז רווח', 'מרווח ביטחון', 'עלות צוות', 'מחיר מינימום', 'מחיר לאורח ללקוח', 'מקדמה'].map((l) => [l, staffE2.includes(l)]),
      },
      null,
      2,
    ),
  )
  await ctx.close()

  const results = compare(loadTruth('D09'), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results, extras }, null, 2))
  writeFileSync(join(EVIDENCE, 'readings.json'), JSON.stringify(readings, null, 2))
  writeFileSync(join(EVIDENCE, 'script-network.json'), JSON.stringify(traffic, null, 2))
  copyFileSync(INVOICE_MOTI, join(EVIDENCE, 'invoice-pc-7731.png'))
  copyFileSync(INVOICE_NEMAL, join(EVIDENCE, 'invoice-pc-2209.png'))
  const bad = results.filter((r) => r.result !== 'pass')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS pc-d09: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  // Known gaps are kept on purpose: PC-D09-17 (composite expected text, judged by eye) and PC-D09-18 (the list shows a percent).
  const known = new Set(['PC-D09-17', 'PC-D09-18'])
  expect(bad.filter((r) => !known.has(r.id)), 'every day-9 number except the known screen gaps matches the truth file').toEqual([])
})
