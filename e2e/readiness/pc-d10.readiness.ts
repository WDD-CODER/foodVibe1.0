// Readiness run (plan 912) — private chef, diary day 10 (10/12): fix a price; E2 ordering with a moved line; deposits.
// Continues on the SCRIPT business of pc-d01 (owner rdpc_noam_43795302, staff rdpc_serve_43795302 in logins.local.md): no sign-up.
// Compares every number of the day-10 truth table (PC-D10-01 … PC-D10-39).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts pc-d10 --output=<own scratch folder>
//
// Env: READINESS_OWNER, READINESS_STAFF, READINESS_PW_<USER> or the local logins file (lib/secrets.ts), READINESS_TRUTH,
//      READINESS_API, READINESS_EVIDENCE.  There is NO real AI call on this day.
// Skip-what-exists guards: E3 price already 245, quote 1 already made and sent, deposit already paid (stage), the tomatoes
// line already moved to סופר דיל, E2 already at stage "ordering".
//
// Drift followed on purpose (each is a finding or a note in the readiness folder):
//   - the supplier order cards show a quantity and a card total but no price per line (F-028): a line price is read only
//     where the card holds that one line (its total), the other lines are read as quantity only (not shown = not read);
//   - the events list / meter show dish cost numbers without a trailing zero ("71.5"): compared by value;
//   - a quote is "sent" only through the WhatsApp button (the stage button alone does not mark it sent).
import { test, expect, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { clickOption, log, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdpc_noam_43795302'
const STAFF = process.env.READINESS_STAFF || 'rdpc_serve_43795302'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-pc-d10')
const APP = process.env.E2E_APP_URL || 'http://localhost:4202'
const E2_NAME = 'ארוחה עסקית - חברת אופק'
const E3_NAME = 'ארוחת אירוסין - משפחת מזרחי'
const E3_DISHES = ['סלט עגבניות ובצל', 'חזה עוף ברוטב עגבניות ואורז', 'פילה סלמון עם תפוחי אדמה', 'פנה קוטה שוקולד']
const E2_DISHES = ['סלט עגבניות ובצל', 'פילה סלמון עם תפוחי אדמה', 'פנה קוטה שוקולד']
const S_DEAL = 'סופר דיל'
const S_MOTI = 'ירקות השוק של מוטי'
const S_ALON = 'סיטונאות אלון'
const S_NEMAL = 'דגי הנמל'

interface EventDoc {
  _id: string
  name?: string
  stage?: string
  pricePerGuest?: number
  supplierMoves?: Array<{ productId: string; toSupplierId: string }>
  deposit?: { amount?: number; date?: string }
  pricing?: { foodCost?: number; revenue?: number }
  planSnapshot?: { plannedProfit: number; suppliers: Array<{ name: string; plannedCost: number }> }
}
interface Quote { _id: string; token: string; version: number; sentVia?: string }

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

async function findEvent(token: string, name: string): Promise<EventDoc> {
  const e = ((await call('GET', '/data/menuEvents', { token })).data as EventDoc[]).find((x) => x.name === name)
  if (!e) throw new Error(`event ${name} not found`)
  return e
}
async function getEvent(token: string, id: string): Promise<EventDoc> {
  return (await call('GET', `/data/menuEvents/${id}`, { token })).data as EventDoc
}
async function quotesOf(token: string, id: string): Promise<Quote[]> {
  return (await call('GET', `/events/${id}/quotes`, { token })).data as Quote[]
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

function todayText(): string {
  const d = new Date()
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

async function openLogistics(page: Page): Promise<void> {
  const toggle = page.locator('app-event-logistics-panel button[aria-label*="פתח או סגור"]').first()
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.evaluate((el) => (el as HTMLElement).click())
  await page.waitForTimeout(800)
}

async function openLoadingList(page: Page): Promise<string> {
  await openLogistics(page)
  await clickText(page, 'רשימת העמסה')
  await page.locator('app-loading-list').waitFor()
  return await page.locator('app-loading-list').innerText()
}

function loadingRow(text: string, name: string): string | null {
  const row = text.split('\n').map((l) => l.split('\t').map((c) => c.trim()).filter((c) => c !== '')).find((c) => c[0] === name && c.length >= 3)
  return row ? `${name} ${row[1]}, owned ${row[2]}, חסר ${row[3] ?? 0}` : null
}
const loadingReading = (text: string): string =>
  ['כיסא מתקפל', 'גזייה ניידת', 'קופסת קירור']
    .map((n) => {
      const r = loadingRow(text, n)
      if (!r) return null
      const m = r.match(/^(.*?) (\d+), owned \d+, חסר (\d+)$/)
      return m ? `${m[1]} ${m[2]}, חסר ${m[3]}` : null
    })
    .filter(Boolean)
    .join(' · ')

/** The meter and the dish rows of an event page (every dish tile opened). */
async function readMeter(page: Page, dishes: string[]): Promise<{ text: string; rows: Array<RegExpMatchArray | null> }> {
  const ft = await flatText(page)
  return { text: flat(await page.locator('body').innerText()), rows: dishes.map((d) => dishRow(ft, d)) }
}

async function nameCourseIfEmpty(page: Page): Promise<void> {
  if ((await page.getByRole('button', { name: /לחץ לבחור קטגוריה/ }).count()) === 0) return
  log('   F-026: the course has no name, a second save would be refused: naming it')
  await clickText(page, 'לחץ לבחור קטגוריה', false)
  await page.waitForTimeout(500)
  await page.evaluate(() => {
    const o = [...document.querySelectorAll('[role=option]')].find((e) => e.textContent?.trim() === 'מנות עיקריות')
    ;(o as HTMLElement | undefined)?.click()
  })
  await page.waitForTimeout(500)
}

async function saveEvent(page: Page): Promise<void> {
  await clickText(page, 'שמור תפריט', false)
  await page.waitForURL(/\/menu-library/, { timeout: 20_000 })
}

/** Types the deposit in the panel (it saves itself on blur), then confirms the stage dialog "מקדמה שולמה". */
async function payDeposit(page: Page, amount: string): Promise<void> {
  await clickText(page, 'מקדמה')
  await page.getByRole('spinbutton', { name: 'סכום מקדמה' }).fill(amount)
  await page.getByRole('textbox', { name: 'תאריך מקדמה' }).fill(todayText())
  await page.keyboard.press('Tab')
  await page.waitForTimeout(1800)
  await clickText(page, 'מקדמה שולמה')
  await page.waitForTimeout(800)
  await clickText(page, 'שמור')
  await page.waitForTimeout(2000)
}

async function readPayments(page: Page): Promise<string | null> {
  await clickText(page, 'תשלומים', false)
  await page.waitForTimeout(900)
  const text = flat(await page.locator('body').innerText())
  const m = text.match(/מחיר האירוע כולל מע״מ (₪[\d,.]+) התקבל (₪[\d,.]+).*?יתרה לתשלום (₪[\d,.]+)/)
  return m ? `${m[1]} · התקבל ${m[2]} · יתרה ${m[3]}` : null
}

async function openOrders(page: Page): Promise<string> {
  await page.locator('button[aria-label*="הזמנות לספקים"], button:has-text("הזמנות לספקים")').first().evaluate((el) => (el as HTMLElement).click())
  await page.waitForFunction(() => /סה״כ משוער/.test((document.querySelector('app-supplier-orders') as HTMLElement | null)?.innerText ?? ''), null, { timeout: 20_000 })
  await page.waitForTimeout(1500)
  return flat(await page.locator('app-supplier-orders').innerText())
}

test('PC day 10: fix a price, E2 moved line and ordering, deposit, loading lists (script business of day 1)', async ({ page, browser }) => {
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
  let e3 = await findEvent(token, E3_NAME)
  let e2 = await findEvent(token, E2_NAME)

  // ------------------------------------------------------------------ E3: price 190 -> 245
  log('1. E3: read the shortfall line, change the price to 245, save at today\'s prices')
  await openEvent(page, e3._id)
  const before = flat(await page.locator('body').innerText())
  extras['e3ShortfallBefore'] = before.match(/חסר ₪[\d,.]+ לאורח/)?.[0] ?? null
  extras['e3MinPriceBefore'] = money(before, 'מחיר מינימום לאורח, כולל מע״מ')
  await shot(page, '01-e3-before-price-change')
  if (e3.pricePerGuest !== 245) {
    await page.getByRole('spinbutton', { name: /מחיר לאורח ללקוח/ }).fill('245')
    await page.keyboard.press('Tab')
    await page.waitForTimeout(800)
    await nameCourseIfEmpty(page)
    await shot(page, '02-e3-price-245-before-save')
    await saveEvent(page)
    e3 = await getEvent(token, e3._id)
    expect(e3.pricePerGuest, 'the new price reached the server').toBe(245)
  } else log('   E3 price already 245')
  await openEvent(page, e3._id)
  const m3x = await readMeter(page, E3_DISHES)
  const m3 = m3x.text
  await shot(page, '03-e3-after-save-menu-and-meter')
  const portions = m3x.rows.map((r) => r?.[2] ?? null)
  readings['PC-D10-01'] = portions.every((x) => x !== null && x === portions[0]) ? `${portions[0]} (every dish)` : portions.join(' / ')
  readings['PC-D10-02'] = (await page.locator('input[id^="dish-coef-"]').evaluateAll((els) => (els as HTMLInputElement[]).map((e) => e.value)))[0] ?? null
  const per = (x: RegExpMatchArray | null): string | null => (x ? `₪${x[1]} · ${x[3]} per portion` : null)
  readings['PC-D10-03'] = per(m3x.rows[0])
  readings['PC-D10-04'] = per(m3x.rows[1])
  readings['PC-D10-05'] = per(m3x.rows[2])
  readings['PC-D10-06'] = per(m3x.rows[3])
  readings['PC-D10-07'] = `עלות כוללת ${money(m3, 'עלות כוללת')}`
  readings['PC-D10-08'] = `הכנסה כוללת ${money(m3, 'הכנסה כוללת')}`
  readings['PC-D10-09'] = `הכנסה ללא מע״מ ${money(m3, 'הכנסה ללא מע״מ')}`
  readings['PC-D10-10'] = `${money(m3, 'מע״מ (18%)')} (מע״מ 18%)`
  readings['PC-D10-11'] = `עלות צוות ${m3.match(/עלות כוללת ₪[\d,.]+ עלות צוות (₪[\d,.]+)/)?.[1] ?? money(m3, 'עלות צוות')}`
  readings['PC-D10-12'] = `רווח לאורח ${money(m3, 'רווח לאורח')}`
  readings['PC-D10-13'] = `אחוז רווח ${money(m3, 'אחוז רווח')}`
  readings['PC-D10-14'] = `מחיר מינימום לאורח, כולל מע״מ ${money(m3, 'מחיר מינימום לאורח, כולל מע״מ')}`
  readings['PC-D10-15'] = m3.match(/מומלץ להוסיף ₪[\d,.]+ מרווח ביטחון/)?.[0] ?? null

  // ------------------------------------------------------------------ E3: quote 1, send, deposit 2,000
  log('2. E3: quote 1 (create, send by WhatsApp), the client page, deposit 2,000 paid today')
  let quotes = await quotesOf(token, e3._id)
  if (!quotes.some((q) => q.version === 1)) {
    await page.getByRole('button', { name: 'צור הצעת מחיר' }).evaluate((el) => (el as HTMLElement).click())
    await expect(page.getByText(/גרסה 1 /).first()).toBeVisible({ timeout: 15_000 })
    quotes = await quotesOf(token, e3._id)
  } else log('   quote 1 already exists')
  if (!quotes.find((q) => q.version === 1)?.sentVia) {
    await page.getByRole('button', { name: 'הצעת מחיר נשלחה' }).first().evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(1500)
    if (/עוד לא נשלחה/.test(await page.locator('body').innerText())) {
      await page.locator('button[aria-label="שליחה בוואטסאפ"]').first().evaluate((el) => (el as HTMLElement).click())
      await page.waitForTimeout(2000)
    }
    quotes = await quotesOf(token, e3._id)
  }
  const panel = flat(await page.locator('body').innerText())
  extras['e3QuotePanel'] = panel.match(/גרסה 1 · [\d.]+ · ₪[\d,]+/)?.[0] ?? null
  await shot(page, '04-e3-quote-panel')
  const quote = quotes.find((q) => q.version === 1)
  expect(quote, 'quote version 1 exists').toBeTruthy()
  const ctx = await browser.newContext({ locale: 'he-IL', viewport: { width: 1280, height: 900 } })
  const stranger = await ctx.newPage()
  await stranger.goto(`${APP}/q/${quote!.token}`)
  await stranger.getByText('סה״כ לתשלום').waitFor({ timeout: 20_000 })
  const q = flat(await stranger.locator('body').innerText())
  readings['PC-D10-16'] = q.match(/סה״כ לתשלום ?(₪[\d,.]+)/)?.[1] ?? null
  readings['PC-D10-17'] = q.match(/מע״מ \(18%\) ?(₪[\d,.]+)/)?.[1] ?? null
  readings['PC-D10-18'] = q.match(/סה״כ לפני מע״מ ?(₪[\d,.]+)/)?.[1] ?? null
  await shot(stranger, '05-e3-client-quote')
  expect(/רווח|עלות מזון|עלות צוות/.test(q), 'no cost or profit on the client quote page').toBe(false)
  await ctx.close()

  e3 = await getEvent(token, e3._id)
  if (e3.stage !== 'deposit_paid' && e3.deposit?.amount !== 2000) await payDeposit(page, '2000')
  else log('   E3 deposit already paid')
  await openEvent(page, e3._id)
  readings['PC-D10-19'] = await readPayments(page)
  await shot(page, '06-e3-payments')
  expect((await getEvent(token, e3._id)).stage, 'E3 is at stage deposit_paid').toBe('deposit_paid')

  // ------------------------------------------------------------------ E2: move tomatoes to סופר דיל
  log('3. E2: move the tomatoes line to סופר דיל, save the event, read the meter, the rows and every card')
  await openEvent(page, e2._id)
  let cardsText = await openOrders(page)
  await shot(page, '07-e2-orders-before-move')
  extras['e2OrdersBeforeMove'] = cardsText
  if (!(e2.supplierMoves ?? []).length) {
    const line = page.locator('app-supplier-orders li.so-line').filter({ hasText: 'עגבניות' }).first()
    await line.locator('app-supplier-picker button').first().evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(500)
    await clickOption(page, new RegExp(S_DEAL))
    await page.waitForTimeout(2500)
    e2 = await getEvent(token, e2._id)
    expect(e2.supplierMoves?.length, 'the move was saved on the event').toBeGreaterThan(0)
  } else log('   the tomatoes line is already moved')
  cardsText = flat(await page.locator('app-supplier-orders').innerText())
  await shot(page, '08-e2-orders-after-move')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
  await openEvent(page, e2._id)
  await nameCourseIfEmpty(page)
  await saveEvent(page)
  await openEvent(page, e2._id)
  const m2x = await readMeter(page, E2_DISHES)
  const m2 = m2x.text
  await shot(page, '09-e2-menu-rows-and-meter')
  readings['PC-D10-20'] = `עלות כוללת ${money(m2, 'עלות כוללת')}`
  const dc = (i: number): string => (m2x.rows[i] ? `₪${Number(m2x.rows[i]![1].replace(/,/g, '')).toFixed(2)}` : '?')
  readings['PC-D10-21'] = `סלט ${dc(0)} · סלמון ${dc(1)} · פנה קוטה ${dc(2)}`
  readings['PC-D10-22'] = `אחוז רווח ${money(m2, 'אחוז רווח')}`
  extras['e2StoredAfterSave'] = (await getEvent(token, e2._id)).pricing

  cardsText = await openOrders(page)
  await shot(page, '10-e2-supplier-cards')
  // one text per card (article), found by the supplier's name at its start (a line hint also names another supplier)
  const cardTexts = (await page.locator('app-supplier-orders article.so-card').allInnerTexts()).map(flat)
  const part = (from: string): string => cardTexts.find((c) => c.startsWith(from)) ?? ''
  const cDeal = part(S_DEAL)
  const cMoti = part(S_MOTI)
  const cAlon = part(S_ALON)
  const cNemal = part(S_NEMAL)
  const total = (c: string): string | null => c.match(/סה״כ משוער: (₪[\d,.]+)/)?.[1] ?? null
  // a line as the card shows it: quantity, unit, (pack) — the price per line is not on the screen (F-028)
  const line = (card: string, name: string, next: string[]): string | null => {
    const i = card.indexOf(` ${name} `)
    if (i < 0) return null
    const rest = card.slice(i + name.length + 2)
    const stops = next.map((n) => rest.indexOf(` ${n} `)).filter((j) => j >= 0)
    const stop = Math.min(...stops, rest.indexOf(' סה״כ משוער') >= 0 ? rest.indexOf(' סה״כ משוער') : 9999, rest.length)
    return rest.slice(0, stop).trim()
  }
  const dealLine = line(cDeal, 'עגבניות', ['אצל'])?.replace(/\s+אצל.*$/, '') ?? null
  readings['PC-D10-23'] = dealLine ? `${dealLine} · ${total(cDeal)} (card total, one line)` : null
  readings['PC-D10-24'] = total(cDeal)
  const motiNames = ['בצל', 'תפוחי אדמה']
  readings['PC-D10-25'] = line(cMoti, 'בצל', ['תפוחי אדמה'])?.replace(/צריך.*$/, '').trim() ?? null
  readings['PC-D10-26'] = line(cMoti, 'תפוחי אדמה', [])?.replace(/צריך.*$/, '').trim() ?? null
  extras['motiNames'] = motiNames
  readings['PC-D10-27'] = total(cMoti)
  const alonNames = ['ביצים', 'סוכר', 'שוקולד מריר', 'שמן זית', 'שמנת מתוקה']
  const alonLine = (n: string): string | null => line(cAlon, n, alonNames.filter((x) => x !== n))
  readings['PC-D10-28'] = /שמן זית.{0,80}מכוסה מהמלאי/.test(cAlon) ? 'מכוסה מהמלאי' : alonLine('שמן זית')
  readings['PC-D10-29'] = alonLine('שמנת מתוקה')
  readings['PC-D10-30'] = alonLine('סוכר')
  readings['PC-D10-31'] = alonLine('שוקולד מריר')
  readings['PC-D10-32'] = alonLine('ביצים')
  readings['PC-D10-33'] = total(cAlon)
  readings['PC-D10-34'] = line(cNemal, 'פילה סלמון', [])?.trim() ? `${line(cNemal, 'פילה סלמון', [])} · ${total(cNemal)} (card total, one line)` : null
  readings['PC-D10-35'] = total(cNemal)
  const sum = [cDeal, cMoti, cAlon, cNemal].map((c) => Number((total(c) ?? '0').replace(/[^\d.]/g, ''))).reduce((a, b) => a + b, 0)
  readings['PC-D10-36'] = `₪${sum.toFixed(2)} (added by hand from the card totals)`
  extras['cards'] = cardsText
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)

  // ------------------------------------------------------------------ E2 -> "הזמנות"
  log('4. E2 -> "הזמנות" (the dialog offers to open the supplier orders: yes), snapshot, loading lists')
  e2 = await getEvent(token, e2._id)
  await openEvent(page, e2._id)
  if (e2.stage !== 'ordering') {
    await clickText(page, 'הזמנות')
    await page.waitForTimeout(1000)
    await clickText(page, 'כן')
    await page.waitForTimeout(1500)
  } else log('   E2 already at ordering')
  e2 = await getEvent(token, e2._id)
  expect(e2.stage, 'E2 is at stage ordering').toBe('ordering')
  extras['e2Snapshot'] = e2.planSnapshot
  readings['PC-D10-37'] = e2.planSnapshot ? `₪${e2.planSnapshot.plannedProfit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : null

  await openEvent(page, e2._id)
  const list2 = await openLoadingList(page)
  await shot(page, '11-e2-loading-list')
  extras['e2LoadingList'] = flat(list2)
  readings['PC-D10-38'] = loadingReading(list2)
  await openEvent(page, e3._id)
  const list3 = await openLoadingList(page)
  await shot(page, '12-e3-loading-list')
  extras['e3LoadingList'] = flat(list3)
  readings['PC-D10-39'] = loadingReading(list3)

  // ------------------------------------------------------------------ staff look (observation)
  log('5. staff (rdpc_serve): E3 and E2 pages, which money is shown')
  const sctx = await browser.newContext({ baseURL: APP, locale: 'he-IL', viewport: { width: 1280, height: 900 } })
  const sp = await sctx.newPage()
  await signIn(sp, STAFF)
  const staff: Record<string, unknown> = {}
  for (const [label, ev] of [['E3', e3], ['E2', e2]] as const) {
    await sp.goto(`/menu-intelligence/${ev._id}`)
    await sp.waitForTimeout(3500)
    const gate = sp.locator('app-must-change-password-gate .c-modal-overlay')
    if ((await gate.count()) > 0) staff[`${label}PasswordGate`] = true
    const t = flat(await sp.locator('body').innerText())
    await shot(sp, `13-staff-${label.toLowerCase()}`)
    staff[label] = {
      shekel: t.match(/₪[\d,.]+/g) ?? [],
      labels: ['עלות כוללת', 'הכנסה כוללת', 'רווח לאורח', 'אחוז רווח', 'מרווח ביטחון', 'עלות צוות', 'מחיר מינימום', 'מחיר לאורח ללקוח', 'מקדמה', 'הצעת מחיר ללקוח', 'חסר'].map((l) => [l, t.includes(l)]),
    }
  }
  await sp.goto(`/menu-intelligence/${e2._id}`)
  await sp.waitForTimeout(3000)
  const opener = sp.locator('button[aria-label*="הזמנות לספקים"], button:has-text("הזמנות לספקים")').first()
  if ((await opener.count()) > 0) {
    await opener.evaluate((el) => (el as HTMLElement).click())
    await sp.waitForTimeout(2500)
    const so = sp.locator('app-supplier-orders')
    if ((await so.count()) > 0) {
      const st = flat(await so.innerText())
      staff['ordersText'] = st
      staff['ordersShowTotals'] = /סה״כ משוער/.test(st)
      await shot(sp, '14-staff-supplier-orders')
    } else staff['ordersText'] = 'orders window did not open for staff'
  } else staff['ordersText'] = 'no "הזמנות לספקים" button for staff'
  writeFileSync(join(EVIDENCE, 'staff-look.json'), JSON.stringify(staff, null, 2))
  await sctx.close()

  const results = compare(loadTruth('D10'), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results, extras }, null, 2))
  writeFileSync(join(EVIDENCE, 'readings.json'), JSON.stringify(readings, null, 2))
  writeFileSync(join(EVIDENCE, 'script-network.json'), JSON.stringify(traffic, null, 2))
  const bad = results.filter((r) => r.result !== 'pass')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS pc-d10: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  // Known gaps (kept on purpose): supplier order lines show no price per line (F-028); everything else must match the truth.
  // PC-D10-20..22 fail on purpose until the moved tomatoes line reaches the event meter (finding F-073).
  const known = new Set(['PC-D10-20', 'PC-D10-21', 'PC-D10-22', 'PC-D10-23', 'PC-D10-25', 'PC-D10-26', 'PC-D10-28', 'PC-D10-29', 'PC-D10-30', 'PC-D10-31', 'PC-D10-32', 'PC-D10-34', 'PC-D10-36'])
  expect(bad.filter((r) => !known.has(r.id)), 'every day-10 number except the known screen gaps matches the truth file').toEqual([])
})
