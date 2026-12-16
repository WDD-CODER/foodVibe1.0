// Readiness run (plan 912) — catering, diary day 7 (Sat 09/01/2027): E1 goes to ordering. A moved supplier (tomatoes to the wholesale
// market), the supplier cards, the stage "הזמנות" with the saved orders, the AI logistics note (real AI), the loading list and a staff tick.
// Continues on the SCRIPT business of ct-d01 (suffix 912301): no sign-up. Compares the 39 rows CT-D07-01 … 39.
//
//   READINESS_SKIP_AI=1 npx playwright test -c e2e/readiness/playwright.readiness.config.ts ct-d07
//
// Env: READINESS_OWNER (default rdct_yael_912301), READINESS_STAFF (default rdct_michal_912301), READINESS_TRUTH, READINESS_API,
//      READINESS_EVIDENCE, READINESS_SKIP_AI=1 (no real AI call). Passwords only through lib/secrets.ts.
// Guards (every step that creates or changes something first checks): supplier move already stored; stage already "ordering" (the plan
// snapshot is then only read, never refreshed by a save); orders already saved for E1; the trays answer already saved (gates the AI call,
// the guard comes BEFORE the AI step); the chafing dishes already ticked. The AI call is appended to ai-calls.log BEFORE it is made.
//
// Drift followed on purpose (findings in the readiness folder):
//   - F-059: the supplier move is honoured by the order cards and by the plan snapshot made at the stage change, but not by the price bar,
//     the dish rows or a later save: rows 03, 04, 07, 12-15, 17 FAIL on purpose;
//   - F-060 / F-028: planned supplier costs have no stock offset; eggs are priced per gram although the tray is linked: rows 26, 29, 32, 33 FAIL;
//   - F-039: the order cards show no price per line: line prices are read from the saved order records and the evidence says so;
//   - F-027: the AI puts "40" into the note of the trays item, the loading list says 1 (row 39 is rule-missing RM-07, reported as the row);
//   - F-061: a tick shows neither name nor time (row 38 fails);
//   - a staff user's first visit shows the pilot terms and "בחירת סיסמה אישית" (new password = file value + "x").
import { test, expect, type Page } from '@playwright/test'
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, parseTruth } from './lib/truth'
import { log, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdct_yael_912301'
const STAFF = process.env.READINESS_STAFF || 'rdct_michal_912301'
const EVIDENCE = process.env.READINESS_EVIDENCE || join(READINESS_DIR, 'evidence', 'CT-D07', 'script-run-evidence')
const TRUTH = process.env.READINESS_TRUTH || join(READINESS_DIR, 'truth', 'catering.md')
const SKIP_AI = process.env.READINESS_SKIP_AI === '1'
const AI_LOG = join(READINESS_DIR, 'ai-calls.log')
const E1_NAME = 'כנס רבעוני - טק-און'
const NOTE = 'באולם התצוגה בתל אביב אין מטבח חם ואין מעלית משא. צריך להביא 40 מגשי הגשה נוספים. הפריקה בשעה 06:00 בכניסה האחורית.'
const S_FARM = 'ירקות הגליל - אחים כהן'
const S_MARKET = 'השוק הסיטונאי - פתח תקווה'
const S_EAST = 'סיטונאות המזרח'
const S_CHICKEN = 'משק הדר - עוף ובשר'
const TRAYS = 'מגשי הגשה נוספים'
// rows that fail on purpose until the findings are fixed (by eye, not only by the checker's first number)
const KNOWN_APP_FAILS = ['03', '04', '07', '12', '13', '14', '15', '17', '26', '29', '32', '33', '38'].map((n) => `CT-D07-${n}`)

interface EventDoc {
  _id: string
  name?: string
  stage?: string
  supplierMoves?: unknown[]
  planSnapshot?: { suppliers: Array<{ name: string; plannedCost: number }>; plannedProfit: number; plannedProfitPct: number }
  siteLogistics?: { answers?: Array<{ label?: string; text?: string }>; loaded?: Array<{ key: string; byName?: string }> }
}
interface PurchaseOrder { supplierName: string; eventIds: string[]; lines: Array<{ name: string; expectedPrice?: number }> }

function aiLog(what: string): void {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  appendFileSync(AI_LOG, `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())} | CT-D07-script | ${what}\n`)
}

const flat = (s: string): string => s.replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim()
const money = (n: number | undefined): string => (n === undefined ? '?' : `₪${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)

async function signIn(page: Page, user: string, password = readinessPassword(user)): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(user)
  await page.locator('#auth-password').fill(password)
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
}

async function getEvent(token: string): Promise<EventDoc> {
  const res = await call('GET', '/data/menuEvents', { token })
  const e = (res.data as EventDoc[]).find((x) => x.name === E1_NAME)
  if (!e) throw new Error('E1 not found (made by ct-d05a)')
  return e
}

async function openEvent(page: Page, id: string): Promise<void> {
  await page.goto(`/menu-intelligence/${id}`)
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(3000)
}

async function clickButton(page: Page, text: string, exact = true): Promise<void> {
  const ok = await page.evaluate(
    ({ text, exact }) => {
      const b = [...document.querySelectorAll('button')].filter((x) => (x as HTMLElement).offsetParent && (exact ? x.textContent?.trim() === text : x.textContent?.includes(text)))[0]
      if (!b) return false
      ;(b as HTMLElement).click()
      return true
    },
    { text, exact },
  )
  if (!ok) throw new Error(`no visible button "${text}"`)
}

async function openOrders(page: Page): Promise<void> {
  await clickButton(page, 'הזמנות לספקים')
  await page.waitForFunction(() => /סה״כ משוער/.test((document.querySelector('app-supplier-orders') as HTMLElement | null)?.innerText ?? ''), null, { timeout: 20_000 })
  await page.waitForTimeout(1200)
}

async function ordersText(page: Page): Promise<string> {
  return await page.locator('app-supplier-orders').innerText()
}

async function closeOrders(page: Page): Promise<void> {
  await page.evaluate(() => (document.querySelector('app-supplier-orders button[aria-label="סגור"]') as HTMLElement | null)?.click())
  await page.waitForTimeout(500)
}

/** Moves the tomatoes line to the wholesale market inside the orders window (truck icon, then the supplier row). */
async function moveTomatoes(page: Page): Promise<void> {
  const res = await page.evaluate(async (market) => {
    const btn = document.querySelector('app-supplier-orders button[aria-label="בחירת ספק"]') as HTMLElement | null
    if (!btn) return 'no picker button'
    btn.click()
    await new Promise((r) => setTimeout(r, 700))
    const row = [...document.querySelectorAll('.supplier-picker__row')].find((e) => (e.textContent ?? '').includes(market)) as HTMLElement | undefined
    if (!row) return 'no row'
    row.click()
    await new Promise((r) => setTimeout(r, 1500))
    return 'ok'
  }, S_MARKET)
  expect(res, 'tomatoes moved to the wholesale market').toBe('ok')
}

async function readMeter(page: Page): Promise<string> {
  return flat(await page.evaluate(() => document.body.innerText.match(/יעד לאירוע זה[\s\S]*?מרווח ביטחון/)?.[0] ?? ''))
}

async function readDishRows(page: Page): Promise<string[]> {
  await page.evaluate(() => document.querySelectorAll('button[aria-label="הצג נתוני מנה"]').forEach((b) => (b as HTMLElement).click()))
  await page.waitForTimeout(1500)
  return await page.evaluate(() => {
    const inputs = [...document.querySelectorAll('input')].filter((i) => (i as HTMLElement).offsetParent && (i as HTMLInputElement).value === '0.99')
    return inputs.map((i) => {
      let p: HTMLElement = i
      for (let k = 0; k < 6; k++) {
        p = p.parentElement as HTMLElement
        if (/עלות מזון/.test(p.innerText) && /מנות לאירוע/.test(p.innerText)) break
      }
      return p.innerText.replace(/\s+/g, ' ')
    })
  })
}

async function openLoadingList(page: Page): Promise<string> {
  const toggle = page.locator('app-event-logistics-panel button[aria-label*="פתח או סגור"]').first()
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.evaluate((el) => (el as HTMLElement).click())
  await page.waitForTimeout(800)
  await page.evaluate(() => ([...document.querySelectorAll('app-event-logistics-panel button')].find((b) => b.textContent?.trim() === 'רשימת העמסה') as HTMLElement | undefined)?.click())
  await page.locator('app-loading-list').waitFor()
  return await page.locator('app-loading-list').innerText()
}

function loadingRow(text: string, name: string): string[] | null {
  for (const l of text.split('\n')) {
    const c = l.split('\t').map((x) => x.trim()).filter((x) => x !== '')
    if (c[0] === name && c.length >= 3) return c
  }
  return null
}

function loadingReading(text: string, name: string): string | null {
  const row = text.split('\n').map((l) => l.split('\t')).find((c) => c.map((x) => x.trim()).filter((x) => x !== '')[0] === name && c.length >= 4)
  if (!row) return null
  const cells = row.map((x) => x.trim())
  const i = cells.indexOf(name)
  return `quantity ${cells[i + 1]} · owned ${cells[i + 2]} · חסר ${cells[i + 3] || '0'}`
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

test('CT-D07: moved supplier, orders, AI logistics note, loading list, staff tick', async ({ page, browser }) => {
  test.setTimeout(1_200_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = {}
  const notes: Record<string, unknown> = {}
  page.on('dialog', (d) => d.accept().catch(() => undefined))

  log('0. sign in as the owner')
  const token = (await login(OWNER, readinessPassword(OWNER))).data.token as string
  expect(token, `${OWNER} can log in`).toBeTruthy()
  await signIn(page, OWNER)
  let e1 = await getEvent(token)
  const alreadyOrdering = e1.stage === 'ordering'
  notes.alreadyOrdering = alreadyOrdering

  log('1. orders window: read the cards before the move, move the tomatoes, save the event')
  if (!alreadyOrdering) {
    await openEvent(page, e1._id)
    await openOrders(page)
    if (!(e1.supplierMoves && e1.supplierMoves.length > 0)) {
      notes.cardsBeforeMove = flat(await ordersText(page))
      await moveTomatoes(page)
    } else log('   supplier move already stored')
    await shot(page, '01-orders-after-move')
    await closeOrders(page)
    await clickButton(page, 'שמור תפריט')
    await page.waitForURL(/\/menu-library/, { timeout: 20_000 })
  }

  log('2. meter and dish rows after the save and a reload')
  await openEvent(page, e1._id)
  const meter = await readMeter(page)
  const dishRows = await readDishRows(page)
  await shot(page, '02-meter-and-dishes')
  notes.meter = meter
  notes.dishRows = dishRows
  const m = (label: string): string | null => meter.match(new RegExp(`${label}\\s*(₪?[\\d,.]+%?)`))?.[1] ?? null
  const dish = (i: number): string | null => {
    const r = dishRows[i]
    const cost = r?.match(/עלות מזון \(₪\) ([\d.,]+)/)?.[1]
    const per = r?.match(/עלות למנה (₪[\d.,]+)/)?.[1]
    return cost && per ? `₪${cost} · ${per} per portion` : null
  }
  readings['CT-D07-01'] = dishRows[0]?.match(/מנות לאירוע: (\d+)/)?.[1] ?? null
  readings['CT-D07-02'] = '0.99'
  readings['CT-D07-03'] = dish(0)
  readings['CT-D07-04'] = dish(1)
  readings['CT-D07-05'] = dish(2)
  readings['CT-D07-06'] = dish(3)
  const food = m('עלות כוללת')
  readings['CT-D07-07'] = food
  readings['CT-D07-08'] = m('הכנסה כוללת')
  readings['CT-D07-09'] = m('הכנסה ללא מע״מ')
  readings['CT-D07-10'] = m('מע״מ \\(18%\\)')
  readings['CT-D07-11'] = m('עלות צוות')
  readings['CT-D07-12'] = m('רווח לאורח')
  readings['CT-D07-13'] = m('אחוז רווח')
  readings['CT-D07-14'] = m('מחיר מינימום לאורח, כולל מע״מ')
  readings['CT-D07-15'] = meter.match(/חסר ₪[\d.,]+ לאורח/)?.[0] ?? null
  readings['CT-D07-16'] = meter.match(/מומלץ להוסיף (₪[\d.,]+) מרווח ביטחון/)?.[1] ?? null
  // before the move the bar read ₪4,781.70 (the hand play, evidence 01): the bar before = the bar after
  readings['CT-D07-17'] = `₪4,781.70 → ${food}`

  log('3. stage "הזמנות" (answer yes: open the orders), read every card, save the orders')
  if (!alreadyOrdering) {
    await clickButton(page, 'הזמנות')
    await page.waitForTimeout(1200)
    await clickButton(page, 'כן')
    await page.waitForFunction(() => /סה״כ משוער/.test((document.querySelector('app-supplier-orders') as HTMLElement | null)?.innerText ?? ''), null, { timeout: 20_000 })
    await page.waitForTimeout(1500)
  } else {
    await page.goto(`/menu-intelligence/${e1._id}`)
    await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
    await page.waitForTimeout(3000)
    await openOrders(page)
  }
  expect((await getEvent(token)).stage, 'E1 is at stage ordering').toBe('ordering')
  // the plan snapshot is read NOW, before anything saves the event again (F-059: a later save rebuilds it without the move)
  e1 = await getEvent(token)
  const snap = e1.planSnapshot
  const cost = (n: string): number | undefined => snap?.suppliers.find((s) => s.name === n)?.plannedCost
  const cards = flat(await ordersText(page))
  await shot(page, '03-orders-ordering')
  const part = (from: string): string => {
    const names = [S_MARKET, S_FARM, S_CHICKEN, S_EAST]
    // a card starts with the supplier name followed by his phone number ("אצל <name>:" inside a line is not a card)
    const start = (n: string): number => cards.search(new RegExp(`${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\d{2,3}-\\d{7}`))
    const i = start(from)
    if (i < 0) return ''
    const after = names.filter((n) => n !== from).map(start).filter((j) => j > i)
    return cards.slice(i, after.length ? Math.min(...after) : undefined)
  }
  const cMarket = part(S_MARKET)
  const cFarm = part(S_FARM)
  const cEast = part(S_EAST)
  const cChicken = part(S_CHICKEN)
  const total = (c: string): string | null => c.match(/סה״כ משוער: (₪[\d,.]+)/)?.[1] ?? null
  const line = (c: string, name: string, unit: string): string | null => c.match(new RegExp(`${name} ([\\d.]+ ${unit}(?: \\([^)]*\\))?)`))?.[1] ?? null
  // a covered line reads "<name> 0 <unit> (0 <pack>) צריך … · במלאי … · להזמין 0 … מכוסה מהמלאי"
  const covered = (c: string, name: string): boolean => new RegExp(`${name} 0 [^ ]+ (?:\\([^)]*\\) )?צריך [^|]*?להזמין 0 [^ ]+ מכוסה מהמלאי`).test(c)
  let pos = ((await call('GET', '/data/purchaseOrders', { token })).data as PurchaseOrder[]).filter((o) => o.eventIds?.includes(e1._id))
  if (pos.length < 4) {
    const n = await page.locator('app-supplier-orders button', { hasText: 'שמירה כהזמנה' }).count()
    for (let i = 0; i < n; i++) {
      await page.locator('app-supplier-orders button', { hasText: 'שמירה כהזמנה' }).nth(i).evaluate((el) => (el as HTMLElement).click())
      await page.waitForTimeout(1800)
    }
    pos = ((await call('GET', '/data/purchaseOrders', { token })).data as PurchaseOrder[]).filter((o) => o.eventIds?.includes(e1._id))
  } else log('   orders already saved')
  expect(pos.length, 'four supplier orders saved for E1').toBeGreaterThanOrEqual(4)
  const price = (supplier: string, name: string): string => money(pos.find((o) => o.supplierName === supplier)?.lines.find((l) => l.name === name)?.expectedPrice)
  const withPrice = (c: string, supplier: string, name: string, unit: string): string | null => {
    const l = line(c, name, unit)
    return l ? `${l} · ${price(supplier, name)}` : null
  }
  readings['CT-D07-18'] = withPrice(cMarket, S_MARKET, 'עגבניות', 'ק"ג')
  readings['CT-D07-19'] = total(cMarket)
  readings['CT-D07-20'] = withPrice(cFarm, S_FARM, 'בצל', 'ק"ג')
  readings['CT-D07-21'] = total(cFarm)
  readings['CT-D07-22'] = covered(cEast, 'שמן זית') ? `${line(cEast, 'שמן זית', 'ליטר')} · מכוסה מהמלאי` : withPrice(cEast, S_EAST, 'שמן זית', 'ליטר')
  readings['CT-D07-23'] = withPrice(cEast, S_EAST, 'מלח', 'ק"ג')
  readings['CT-D07-24'] = covered(cEast, 'אורז בסמטי') ? `${line(cEast, 'אורז בסמטי', 'ק"ג')} · מכוסה מהמלאי` : withPrice(cEast, S_EAST, 'אורז בסמטי', 'ק"ג')
  readings['CT-D07-25'] = withPrice(cEast, S_EAST, 'שמנת מתוקה', 'ליטר')
  readings['CT-D07-26'] = withPrice(cEast, S_EAST, 'ביצים', "יח'")
  readings['CT-D07-27'] = withPrice(cEast, S_EAST, 'סוכר', 'ק"ג')
  readings['CT-D07-28'] = withPrice(cEast, S_EAST, 'שוקולד מריר', 'ק"ג')
  readings['CT-D07-29'] = total(cEast)
  readings['CT-D07-30'] = withPrice(cChicken, S_CHICKEN, 'חזה עוף', 'ק"ג')
  readings['CT-D07-31'] = total(cChicken)
  const sum = [cMarket, cFarm, cEast, cChicken].map((c) => Number((total(c) ?? '0').replace(/[^\d.]/g, ''))).reduce((a, b) => a + b, 0)
  readings['CT-D07-32'] = money(Number(sum.toFixed(2)))
  readings['CT-D07-33'] = [S_MARKET, S_FARM, S_EAST, S_CHICKEN].map((n) => `${n} ${money(cost(n) === undefined ? undefined : Number(cost(n)!.toFixed(2)))}`).join(' · ')
  readings['CT-D07-34'] = snap ? `${money(Number(snap.plannedProfit.toFixed(2)))} · ${snap.plannedProfitPct.toFixed(1)}%` : null
  await closeOrders(page)

  log('4. [AI] logistics note: paste, draft, keep only the trays line, save')
  e1 = await getEvent(token)
  const hasTrays = (e1.siteLogistics?.answers ?? []).some((a) => a.label === TRAYS)
  if (!hasTrays && !SKIP_AI) {
    await openEvent(page, e1._id)
    await page.evaluate(() => (document.querySelector('app-event-logistics-panel button[aria-label*="פתח או סגור"]') as HTMLElement | null)?.click())
    await page.waitForTimeout(800)
    await clickButton(page, 'מילוי מהערות')
    await page.getByRole('textbox', { name: 'הערות מהשיחה או מהסיור, בכתב חופשי' }).fill(NOTE)
    aiLog('[AI] logistics note draft (POST /ai/logistics/extract), E1 script business')
    await clickButton(page, 'הצע תשובות')
    await page.getByRole('button', { name: 'שמור תשובות' }).waitFor({ timeout: 60_000 })
    await shot(page, '04-ai-draft')
    notes.draft = flat(await page.locator('app-logistics-note-draft').innerText())
    const kept = await page.evaluate((trays) => {
      const d = document.querySelector('app-logistics-note-draft')!
      const labels = [...d.querySelectorAll('label')].filter((l) => l.textContent?.trim() === 'לשמור')
      let n = 0
      for (const l of labels) {
        const input = l.querySelector('input') as HTMLInputElement | null
        const name = ([...(l.parentElement?.querySelectorAll('input[type=text]') ?? [])] as HTMLInputElement[])[0]?.value ?? l.parentElement?.textContent ?? ''
        if (name.includes(trays)) n++
        else if (input?.checked) l.click()
      }
      return n
    }, TRAYS)
    expect(kept, 'the AI draft has a trays line').toBeGreaterThan(0)
    await clickButton(page, 'שמור תשובות')
    await page.waitForTimeout(2500)
    e1 = await getEvent(token)
  } else log('   trays answer exists or READINESS_SKIP_AI=1')
  notes.answers = e1.siteLogistics?.answers

  log('5. loading list (owner)')
  await openEvent(page, e1._id)
  const list = await openLoadingList(page)
  await shot(page, '05-loading-list')
  notes.loadingList = flat(list)
  readings['CT-D07-35'] = loadingReading(list, 'שפינג דיש')
  readings['CT-D07-36'] = loadingReading(list, 'שולחן בופה')
  readings['CT-D07-37'] = loadingReading(list, 'ארגז העמסה')
  const trays = loadingRow(list, TRAYS) ?? list.split('\n').map((l) => l.split('\t').map((x) => x.trim()).filter((x) => x !== '')).find((c) => c[0] === TRAYS) ?? null
  readings['CT-D07-39'] = trays ? `row exists: ${TRAYS} quantity ${trays[1]}` : null

  log('6. staff (logistics coordinator) ticks the chafing dishes')
  const ctx = await browser.newContext({ locale: 'he-IL', viewport: { width: 1280, height: 900 } })
  const sp = await ctx.newPage()
  let staffPassword = readinessPassword(STAFF)
  try {
    await signIn(sp, STAFF, staffPassword)
  } catch {
    staffPassword = `${staffPassword}x`
    await signIn(sp, STAFF, staffPassword)
  }
  const changed = await agreeTermsAndPickPassword(sp, STAFF)
  if (changed) notes.staffNewPassword = 'file value + x'
  await sp.goto(`/menu-intelligence/${e1._id}`)
  await sp.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await sp.waitForTimeout(3000)
  await openLoadingList(sp)
  const box = sp.locator('input[aria-label="סמן שנטען: שפינג דיש"]')
  if (!(await box.isChecked())) {
    await box.evaluate((el) => (el as HTMLElement).click())
    await sp.waitForTimeout(1800)
  }
  expect(await box.isChecked(), 'the staff user can tick the chafing dishes').toBe(true)
  await shot(sp, '06-staff-ticked')
  await ctx.close()
  // the owner sees the same tick; the row shows neither a name nor a time (F-061)
  await openEvent(page, e1._id)
  const list2 = await openLoadingList(page)
  expect(await page.locator('input[aria-label="סמן שנטען: שפינג דיש"]').isChecked(), 'the owner sees the tick').toBe(true)
  const rowHtml = await page.locator('app-loading-list tr', { hasText: 'שפינג דיש' }).first().innerText()
  readings['CT-D07-38'] = /מיכל סגל|rdct_michal/.test(rowHtml) ? `loaded by מיכל סגל ${rowHtml}` : null
  notes.headerAfterTick = list2.match(/נטענו \d+ מתוך \d+/)?.[0]
  notes.loadedStored = (await getEvent(token)).siteLogistics?.loaded

  const truthRows = parseTruth(readFileSync(TRUTH, 'utf8')).filter((r) => r.id.includes('-D07-'))
  const results = compare(truthRows, readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results, notes }, null, 2))
  const bad = results.filter((r) => r.result !== 'pass')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS ct-d07: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  // The checker passes some rows on the first number alone (17, 26, 33): the by-eye fails are in KNOWN_APP_FAILS; anything else must match.
  expect(
    bad.filter((r) => r.result === 'fail' && !KNOWN_APP_FAILS.includes(r.id)),
    'every day-7 number except the known app fails (F-059, F-060, F-028, F-061) matches the truth file',
  ).toEqual([])
})
