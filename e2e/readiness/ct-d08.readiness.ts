// Readiness run (plan 912) — catering, diary day 8 (Sun 10/01/2027): E1 is received, cooked, paid and closed; E2 and E5 go to ordering;
// the merged purchase view of E2 + E5. Continues on the SCRIPT business of ct-d01 (suffix 912301): no sign-up, no AI call on this day.
// Compares the 64 rows CT-D08-01 … 64 (the readings are also written to readings.json for scripts/readiness/check-truth.mjs, the stricter checker).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts ct-d08 --output=<own folder>/pw-out
//
// Env: READINESS_OWNER (default rdct_yael_912301), READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE. Passwords only through lib/secrets.ts.
// Guards (each step first checks what already exists): orders already sent / received; E1 stage execution or finished; the cook view is only
// read; payments already stored; E1 already finished (the closing dialog is locked then: its rows are read from the stored record); E2 / E5
// already at "ordering" or later (orders only read and saved when missing); the production unit made once (found by its event ids).
//
// Drift followed on purpose (findings in the readiness folder):
//   - F-042: the receiving page prints units in English ("8 carton", "7.425 crate": the market supplier sells no crates) and has one credit per order page;
//   - F-017: the cook view has no factor; kilos instead of grams; F-066: no per-supplier difference for a small overrun, no actual cost total;
//   - F-060: planned supplier costs ignore the stock (farm 59.40, east 1,921.24); F-028: eggs are priced per gram (176 units, 9680 g);
//   - F-039: order cards print no price per line (read from the saved order records); the merged purchase view prints no cost at all;
//   - RM-08 (open rule): the merged onion line, reported, not passed or failed.
import { test, expect, type Page, type Locator } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, parseTruth } from './lib/truth'
import { log, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdct_yael_912301'
const EVIDENCE = process.env.READINESS_EVIDENCE || join(READINESS_DIR, 'evidence', 'CT-D08', 'script-run-evidence')
const TRUTH = process.env.READINESS_TRUTH || join(READINESS_DIR, 'truth', 'catering.md')
const E1_NAME = 'כנס רבעוני - טק-און'
const E2_NAME = 'ארוחת ערב חברה - מפעלי הגליל'
const E5_NAME = 'קבלת פנים - חברת נובה'
const S_FARM = 'ירקות הגליל - אחים כהן'
const S_MARKET = 'השוק הסיטונאי - פתח תקווה'
const S_EAST = 'סיטונאות המזרח'
const S_CHICKEN = 'משק הדר - עוף ובשר'
const S_FISH = 'דגי החוף'
const UNIT_NAME = 'קנייה משותפת 11.1'
// rows that fail on purpose until the findings are fixed (by eye); a row outside this list that fails is a script or truth problem
const KNOWN_APP_FAILS = [
  '01', '02', '03', '05', '07', '08', '13', '14', '17', '29', '32', '35', '44', '47', '50', '52', '53', '54', '55', '56', '57', '58', '59', '60', '61', '62', '64',
].map((n) => `CT-D08-${n}`)

interface EventDoc { _id: string; name?: string; stage?: string; payments?: Array<{ amount: number; paidDate?: string; dueDate?: string }>; planSnapshot?: { plannedProfit: number; plannedProfitPct: number } }
interface PurchaseOrder { _id: string; supplierName: string; status: string; eventIds: string[]; lines: Array<{ name: string; expectedPrice?: number }> }

const flat = (s: string): string => s.replace(/[‎‏‪-‮]/g, '').replace(/\s+/g, ' ').trim()
const money = (n: number | undefined): string => (n === undefined ? '?' : `₪${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

async function signIn(page: Page, user: string, password = readinessPassword(user)): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(user)
  await page.locator('#auth-password').fill(password)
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
async function getOrders(token: string): Promise<PurchaseOrder[]> {
  return (await call('GET', '/data/purchaseOrders', { token })).data as PurchaseOrder[]
}

async function openEvent(page: Page, id: string): Promise<void> {
  await page.goto(`/menu-intelligence/${id}`)
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(3000)
}

async function clickButton(page: Page, text: string, scope = 'body'): Promise<void> {
  const ok = await page.evaluate(
    ({ text, scope }) => {
      const root = document.querySelector(scope) ?? document.body
      const b = [...root.querySelectorAll('button')].filter((x) => (x as HTMLElement).offsetParent && x.textContent?.trim() === text)[0]
      if (!b) return false
      ;(b as HTMLElement).click()
      return true
    },
    { text, scope },
  )
  if (!ok) throw new Error(`no visible button "${text}" in ${scope}`)
}

async function openOrders(page: Page): Promise<void> {
  await clickButton(page, 'הזמנות לספקים')
  await page.waitForFunction(() => /סה״כ משוער/.test((document.querySelector('app-supplier-orders') as HTMLElement | null)?.innerText ?? ''), null, { timeout: 20_000 })
  await page.waitForTimeout(1200)
}
const ordersText = async (page: Page): Promise<string> => flat(await page.locator('app-supplier-orders').innerText())

async function saveAllCards(page: Page, token: string, eventId: string, wanted: number): Promise<PurchaseOrder[]> {
  let pos = (await getOrders(token)).filter((o) => o.eventIds?.includes(eventId))
  if (pos.length < wanted) {
    const n = await page.locator('app-supplier-orders button', { hasText: 'שמירה כהזמנה' }).count()
    for (let i = 0; i < n; i++) {
      await page.locator('app-supplier-orders button', { hasText: 'שמירה כהזמנה' }).nth(i).evaluate((el) => (el as HTMLElement).click())
      await page.waitForTimeout(1800)
    }
    pos = (await getOrders(token)).filter((o) => o.eventIds?.includes(eventId))
  } else log('   orders already saved')
  return pos
}

/** Splits the flattened orders text into cards (a card starts with the supplier name and his phone number). */
function cardOf(text: string, from: string, all: string[]): string {
  const start = (n: string): number => text.search(new RegExp(`${esc(n)} \\d{2,3}-\\d{7}`))
  const i = start(from)
  if (i < 0) return ''
  const after = all.filter((n) => n !== from).map(start).filter((j) => j > i)
  return text.slice(i, after.length ? Math.min(...after) : undefined)
}
const total = (c: string): string | null => c.match(/סה״כ משוער: (₪[\d,.]+)/)?.[1] ?? null
const lineOf = (c: string, name: string, unit: string): string | null => c.match(new RegExp(`${esc(name)} ([\\d.]+ ${esc(unit)}(?: \\([^)]*\\))?)`))?.[1] ?? null
const isCovered = (c: string, name: string): boolean => new RegExp(`${esc(name)} 0 [^ ]+ (?:\\([^)]*\\) )?צריך [^|]*?להזמין 0 [^ ]+ מכוסה מהמלאי`).test(c)
function priceOf(pos: PurchaseOrder[], supplier: string, name: string): string {
  return money(pos.find((o) => o.supplierName === supplier)?.lines.find((l) => l.name === name)?.expectedPrice === undefined ? undefined : Number(pos.find((o) => o.supplierName === supplier)!.lines.find((l) => l.name === name)!.expectedPrice!.toFixed(2)))
}

function eventReadings(prefix: Record<string, string>, text: string, pos: PurchaseOrder[], suppliers: string[]): Record<string, string | null> {
  const r: Record<string, string | null> = {}
  const card = (s: string): string => cardOf(text, s, suppliers)
  const withPrice = (s: string, name: string, unit: string): string | null => {
    const l = lineOf(card(s), name, unit)
    return l ? `${l} · ${priceOf(pos, s, name)}` : null
  }
  const coveredOr = (s: string, name: string, unit: string): string | null =>
    isCovered(card(s), name) ? `${lineOf(card(s), name, unit)} · ${card(s).match(new RegExp(`${esc(name)} 0 [^ ]+ (?:\\([^)]*\\) )?(צריך [^|]*?מכוסה מהמלאי)`))?.[1]}` : withPrice(s, name, unit)
  for (const [id, spec] of Object.entries(prefix)) {
    const [kind, supplier, name, unit] = spec.split('|')
    if (kind === 'line') r[id] = withPrice(supplier, name, unit)
    else if (kind === 'covered') r[id] = coveredOr(supplier, name, unit)
    else if (kind === 'total') r[id] = total(card(supplier))
  }
  return r
}

async function readPaymentsPanel(page: Page): Promise<string> {
  return flat(await page.evaluate(() => document.body.innerText.match(/מחיר האירוע כולל מע״מ[\s\S]*?(?=מקדמה)/)?.[0] ?? ''))
}

async function dismissClosing(page: Page): Promise<void> {
  await page.evaluate(() => ([...document.querySelectorAll('.closing-card button')].find((b) => b.textContent?.trim() === 'סגור') as HTMLElement | undefined)?.click())
  await page.waitForTimeout(500)
}

/** The sticky price bar covers fields low on the page: focus the date box by script, type like a person, Tab commits it. */
async function typeDate(box: Locator, text: string): Promise<void> {
  await box.evaluate((el) => {
    ;(el as HTMLElement).scrollIntoView({ block: 'center' })
    ;(el as HTMLInputElement).focus()
  })
  await box.pressSequentially(text, { delay: 25 })
  await box.press('Tab')
}

test('CT-D08: receiving, cook view, payments, closing E1; E2 and E5 to ordering; merged purchase', async ({ page }) => {
  test.setTimeout(1_500_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = {}
  const notes: Record<string, unknown> = {}
  page.on('dialog', (d) => d.accept().catch(() => undefined))

  log('0. sign in as the owner')
  const token = (await login(OWNER, readinessPassword(OWNER))).data.token as string
  expect(token, `${OWNER} can log in`).toBeTruthy()
  await signIn(page, OWNER)
  const today = new Date()
  const p2 = (n: number): string => String(n).padStart(2, '0')
  const todayText = `${p2(today.getDate())}/${p2(today.getMonth() + 1)}/${today.getFullYear()}`
  let e1 = await getEvent(token, E1_NAME)
  const wasFinished = e1.stage === 'finished'
  notes.e1AlreadyFinished = wasFinished

  log('1. E1 orders: mark the market, farm and chicken orders as sent, then receive them')
  const e1Orders = (): Promise<PurchaseOrder[]> => getOrders(token).then((l) => l.filter((o) => o.eventIds?.includes(e1._id)))
  const byName = (l: PurchaseOrder[], s: string): PurchaseOrder => l.find((o) => o.supplierName === s)!
  let pos1 = await e1Orders()
  expect(pos1.length, 'E1 has its four saved orders (ct-d07)').toBeGreaterThanOrEqual(4)
  const draftTrio = [S_MARKET, S_FARM, S_CHICKEN].filter((s) => byName(pos1, s).status === 'draft')
  if (draftTrio.length > 0 && !wasFinished) {
    await openEvent(page, e1._id)
    await openOrders(page)
    for (let i = 0; i < draftTrio.length; i++) {
      await page.locator('app-supplier-orders button', { hasText: 'סימון כנשלחה' }).first().evaluate((el) => (el as HTMLElement).click())
      await page.waitForTimeout(1800)
    }
    pos1 = await e1Orders()
  } else log('   orders already sent')
  const receivingRead = async (supplier: string, rejected: string | null, shotName: string): Promise<string | null> => {
    const o = byName(await e1Orders(), supplier)
    await page.goto(`/receiving/${o._id}`)
    await page.getByRole('button', { name: 'ביטול' }).waitFor({ timeout: 20_000 }).catch(() => undefined)
    await page.waitForTimeout(1500)
    if (o.status === 'received') {
      const t = flat(await page.locator('body').innerText())
      await shot(page, shotName)
      return t.match(/קבלות קודמות.*$/)?.[0] ?? null
    }
    const head = flat(await page.locator('body').innerText())
    const ordered = head.match(/הוזמן: ([\d.]+ \w+)/)?.[1] ?? '?'
    const price = head.match(/מחיר בהזמנה: ([\d.]+)/)?.[1] ?? '?'
    const received = await page.getByRole('textbox', { name: 'התקבל', exact: true }).first().inputValue()
    let credit = 'none'
    if (rejected) {
      await page.evaluate(() => ([...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'בעיה') as HTMLElement).click())
      await page.getByRole('textbox', { name: 'פגום / הוחזר' }).fill(rejected)
      await page.keyboard.press('Tab')
      await page.waitForTimeout(800)
      credit = flat(await page.locator('body').innerText()).match(/זיכוי לקבל: ([\d.]+)/)?.[1] ?? 'none'
    }
    await shot(page, shotName)
    await page.evaluate(() => ([...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'שמור קבלה') as HTMLElement).click())
    await page.waitForURL(/\/menu-intelligence\//, { timeout: 20_000 })
    return `הוזמן: ${ordered} · מחיר בהזמנה: ${price} · התקבל ${received} · פגום / הוחזר ${rejected ?? 0} · זיכוי לקבל: ${credit}`
  }
  const rChicken = await receivingRead(S_CHICKEN, '1', '01-receiving-chicken')
  const rOnion = await receivingRead(S_FARM, '0.85', '02-receiving-onion')
  const rTomato = await receivingRead(S_MARKET, null, '03-receiving-tomatoes')
  notes.receiving = { rChicken, rOnion, rTomato }
  readings['CT-D08-01'] = rChicken
  readings['CT-D08-02'] = rOnion
  readings['CT-D08-03'] = rTomato
  // the pages are separate (one per order): the credits are added by hand, the sum is not on a screen
  const credits = [rChicken, rOnion, rTomato].map((t) => Number(t?.match(/זיכוי לקבל: ([\d.]+)/)?.[1] ?? 0))
  readings['CT-D08-04'] = `${money(Number(credits.reduce((a, b) => a + b, 0).toFixed(2)))} (by hand, one credit per page)`
  // a re-run finds the orders already received: the receiving rows keep the values read in the first run (partial.json)
  const partialFile = join(EVIDENCE, 'partial.json')
  const prior: Record<string, string | null> = existsSync(partialFile) ? JSON.parse(readFileSync(partialFile, 'utf8')) : {}
  const keepPrior = (id: string): void => {
    if (prior[id] !== undefined) readings[id] = prior[id]
  }
  pos1 = await e1Orders()
  readings['CT-D08-05'] = [S_MARKET, S_FARM, S_CHICKEN].every((s) => byName(pos1, s).status === 'received') ? 'התקבלה on all three' : `statuses: ${pos1.map((o) => o.status).join(',')}`

  for (const id of ['CT-D08-01', 'CT-D08-02', 'CT-D08-03', 'CT-D08-04', 'CT-D08-05']) {
    if (!existsSync(partialFile)) continue
    keepPrior(id)
  }
  if (!existsSync(partialFile)) writeFileSync(partialFile, JSON.stringify(readings, null, 2))
  log('2. E1 stage ביצוע and the cook view of the chicken dish for 198 portions')
  e1 = await getEvent(token, E1_NAME)
  if (e1.stage === 'ordering') {
    await openEvent(page, e1._id)
    await clickButton(page, 'ביצוע')
    await page.waitForTimeout(2000)
    expect((await getEvent(token, E1_NAME)).stage, 'E1 is at stage execution').toBe('execution')
  }
  const dishes = (await call('GET', '/data/dishes', { token })).data as Array<{ _id: string; nameHebrew: string; seeded?: boolean; legacyImport?: boolean }>
  const chicken = dishes.find((d) => d.nameHebrew === 'חזה עוף ברוטב עגבניות' && !d.seeded && !d.legacyImport)
  expect(chicken, 'the chicken dish exists').toBeTruthy()
  await page.goto(`/cook/${chicken!._id}`)
  await page.getByRole('spinbutton').first().waitFor()
  await page.waitForTimeout(1500)
  const portions = page.getByRole('spinbutton').first()
  await portions.fill('198')
  await portions.press('Tab')
  await page.waitForTimeout(1500)
  const cookText = flat(await page.locator('body').innerText())
  await shot(page, '04-cook-chicken-198')
  notes.cook = cookText.slice(0, 600)
  readings['CT-D08-07'] = cookText.match(/×\s?\d+\.\d\d/)?.[0] ?? null // the preset chips "1×" are not a factor badge: F-017, the factor is never printed
  const am = cookText.match(/חזה עוף ([\d.¼½¾ ]+ ק"ג) רוטב עגבניות ובצל ([\d.¼½¾ ]+ ק"ג) שמן זית ([\d.¼½¾ ]+ ליטר)/)
  readings['CT-D08-08'] = am ? `חזה עוף ${am[1]} · רוטב עגבניות ובצל ${am[2]} · שמן זית ${am[3]}` : null
  readings['CT-D08-09'] = cookText.match(/₪[\d,]+/)?.[0] ?? null

  log('3. E1 payments: a second payment (paid today) and a planned payment due 10/12/2026')
  e1 = await getEvent(token, E1_NAME)
  if (!wasFinished && (e1.payments ?? []).length < 2) {
    await openEvent(page, e1._id)
    await page.evaluate(() => ([...document.querySelectorAll('button')].find((b) => (b as HTMLElement).offsetParent && b.textContent?.trim().startsWith('תשלומים')) as HTMLElement).click())
    await page.waitForTimeout(800)
    const addRow = async (amount: string, field: 'לתשלום עד' | 'שולם בתאריך', date: string): Promise<void> => {
      await page.evaluate(() => ([...document.querySelectorAll('button')].find((b) => (b as HTMLElement).offsetParent && b.textContent?.includes('הוסף תשלום')) as HTMLElement).click())
      await page.waitForTimeout(600)
      await page.getByRole('textbox', { name: 'סכום', exact: true }).last().fill(amount)
      await typeDate(page.getByRole('textbox', { name: field, exact: true }).last(), date)
      await page.waitForTimeout(500)
      await clickButton(page, 'שמור')
      await page.waitForTimeout(2500)
    }
    await addRow('10000', 'שולם בתאריך', todayText)
    await addRow('6000', 'לתשלום עד', '10/12/2026')
    e1 = await getEvent(token, E1_NAME)
    expect((e1.payments ?? []).some((p) => p.dueDate === '2026-12-10'), 'the planned payment kept its due date').toBe(true)
  }
  await openEvent(page, e1._id)
  await page.evaluate(() => ([...document.querySelectorAll('button')].find((b) => (b as HTMLElement).offsetParent && b.textContent?.trim().startsWith('תשלומים')) as HTMLElement).click())
  await page.waitForTimeout(800)
  readings['CT-D08-10'] = await readPaymentsPanel(page)
  await shot(page, '05-payments-panel')

  log('4. E1 closing dialog: paid per supplier, extra purchase, read every figure, finish')
  let closing = ''
  if (!wasFinished) {
    await clickButton(page, 'סגירת אירוע')
    await page.locator('.closing-card').waitFor()
    await page.waitForTimeout(1500)
    const first = flat(await page.locator('.closing-card').innerText())
    const names = [S_MARKET, S_FARM, S_CHICKEN, S_EAST].sort((a, b) => first.indexOf(a) - first.indexOf(b))
    const paid: Record<string, string> = { [S_MARKET]: '900', [S_FARM]: '40', [S_EAST]: '1500', [S_CHICKEN]: '2240' }
    const boxes = page.locator('.closing-card').getByRole('spinbutton', { name: 'שולם בפועל' })
    for (let i = 0; i < names.length; i++) {
      await boxes.nth(i).fill(paid[names[i]])
      await boxes.nth(i).press('Tab')
    }
    await clickButton(page, 'הוסף קנייה', '.closing-card')
    await page.locator('.closing-card').getByRole('textbox', { name: 'חנות' }).fill('קנייה נוספת')
    await page.locator('.closing-card').getByRole('spinbutton', { name: 'סכום' }).fill('120')
    await page.keyboard.press('Tab')
    await clickButton(page, 'הוסף', '.closing-card')
    await page.waitForTimeout(1500)
    closing = flat(await page.locator('.closing-card').innerText())
    await shot(page, '06-closing-dialog')
    await clickButton(page, 'סיים אירוע', '.closing-card')
    await page.waitForTimeout(3000)
    expect((await getEvent(token, E1_NAME)).stage, 'E1 is finished').toBe('finished')
    writeFileSync(partialFile, JSON.stringify({ ...JSON.parse(readFileSync(partialFile, 'utf8')), __closing: closing }, null, 2))
  } else {
    closing = String(prior.__closing ?? '')
    log('   E1 already finished: the closing text of the first run is taken from partial.json')
  }
  notes.closingText = closing
  const row = (name: string): string | null => {
    const m = closing.match(new RegExp(`${esc(name)} (₪[\\d,.]+)(?: (-?[\\d.]+% \\(₪-?[\\d,.]+\\)))?`))
    return m ? `${m[1]} planned${m[2] ? ' · ' + m[2] : ' (no difference shown)'}` : null
  }
  const paidOf: Record<string, string> = { [S_MARKET]: '900', [S_FARM]: '40', [S_EAST]: '1500', [S_CHICKEN]: '2240' }
  const closingRow = (n: string): string | null => (closing ? `${row(n)} · paid ${paidOf[n]}` : null)
  readings['CT-D08-11'] = closing.match(/התקבל עד כה \(ללא מע״מ\): (₪[\d,.]+)/)?.[1] ?? null
  readings['CT-D08-12'] = closingRow(S_MARKET)
  readings['CT-D08-13'] = closingRow(S_FARM)
  readings['CT-D08-14'] = closingRow(S_EAST)
  readings['CT-D08-15'] = closingRow(S_CHICKEN)
  readings['CT-D08-16'] = closing.match(/רווח מתוכנן (₪[\d,.]+ · [\d.]+%)/)?.[1] ?? null
  readings['CT-D08-17'] = null // no actual-cost total on any screen (F-066)
  readings['CT-D08-18'] = closing.match(/רווח בפועל (?:חלקית )?(₪[\d,.]+ · [\d.]+%)/)?.[1] ?? null
  readings['CT-D08-19'] = closing.match(/הפרש (₪-?[\d,.]+)/)?.[1] ?? null
  readings['CT-D08-20'] = closing.match(/דיוק התמחור \(נקודות אחוז\) (-?[\d.]+%)/)?.[1] ?? null

  log('5. E2 and E5: save at today\'s prices, stage "הזמנות", read and save the orders')
  const work = async (name: string, suppliers: string[], want: number): Promise<{ text: string; pos: PurchaseOrder[]; ev: EventDoc }> => {
    let ev = await getEvent(token, name)
    if (!['ordering', 'execution', 'finished'].includes(ev.stage ?? '')) {
      await openEvent(page, ev._id)
      await clickButton(page, 'שמור תפריט')
      await page.waitForURL(/\/menu-library/, { timeout: 20_000 })
      await openEvent(page, ev._id)
      await clickButton(page, 'הזמנות')
      await page.waitForTimeout(1200)
      await clickButton(page, 'כן')
      await page.waitForFunction(() => /סה״כ משוער/.test((document.querySelector('app-supplier-orders') as HTMLElement | null)?.innerText ?? ''), null, { timeout: 20_000 })
      await page.waitForTimeout(1500)
    } else {
      await openEvent(page, ev._id)
      await openOrders(page)
    }
    const text = await ordersText(page)
    const pos = await saveAllCards(page, token, ev._id, want)
    ev = await getEvent(token, name)
    expect(['ordering', 'execution'], `${name} is at ordering`).toContain(ev.stage)
    return { text, pos, ev }
  }
  const e2 = await work(E2_NAME, [S_FISH, S_FARM, S_EAST], 3)
  await shot(page, '07-e2-orders')
  const e2r = eventReadings(
    {
      'CT-D08-21': `line|${S_FARM}|עגבניות|ק"ג`, 'CT-D08-22': `covered|${S_FARM}|בצל|ק"ג`, 'CT-D08-23': `line|${S_FARM}|תפוחי אדמה|ק"ג`, 'CT-D08-24': `line|${S_FARM}|גזר|ק"ג`,
      'CT-D08-25': `total|${S_FARM}`, 'CT-D08-26': `covered|${S_EAST}|שמן זית|ליטר`, 'CT-D08-27': `line|${S_EAST}|מלח|ק"ג`, 'CT-D08-28': `line|${S_EAST}|שמנת מתוקה|ליטר`,
      'CT-D08-29': `line|${S_EAST}|ביצים|יח'`, 'CT-D08-30': `line|${S_EAST}|סוכר|ק"ג`, 'CT-D08-31': `line|${S_EAST}|שוקולד מריר|ק"ג`, 'CT-D08-32': `total|${S_EAST}`,
      'CT-D08-33': `line|${S_FISH}|פילה סלמון|ק"ג`, 'CT-D08-34': `total|${S_FISH}`,
    },
    e2.text,
    e2.pos,
    [S_FISH, S_FARM, S_EAST],
  )
  Object.assign(readings, e2r)
  const sum = (t: string, ss: string[]): string => money(Number(ss.map((s) => Number((total(cardOf(t, s, ss)) ?? '0').replace(/[^\d.]/g, ''))).reduce((a, b) => a + b, 0).toFixed(2)))
  readings['CT-D08-35'] = `${sum(e2.text, [S_FISH, S_FARM, S_EAST])} (by hand: the card totals added)`
  const e5 = await work(E5_NAME, [S_FARM, S_EAST, S_CHICKEN], 3)
  await shot(page, '08-e5-orders')
  const e5r = eventReadings(
    {
      'CT-D08-37': `line|${S_FARM}|עגבניות|ק"ג`, 'CT-D08-38': `line|${S_FARM}|בצל|ק"ג`, 'CT-D08-39': `line|${S_FARM}|גזר|ק"ג`, 'CT-D08-40': `total|${S_FARM}`,
      'CT-D08-41': `covered|${S_EAST}|שמן זית|ליטר`, 'CT-D08-42': `line|${S_EAST}|מלח|ק"ג`, 'CT-D08-43': `line|${S_EAST}|שמנת מתוקה|ליטר`, 'CT-D08-44': `line|${S_EAST}|ביצים|יח'`,
      'CT-D08-45': `line|${S_EAST}|סוכר|ק"ג`, 'CT-D08-46': `line|${S_EAST}|שוקולד מריר|ק"ג`, 'CT-D08-47': `total|${S_EAST}`, 'CT-D08-48': `line|${S_CHICKEN}|כתף בקר|ק"ג`, 'CT-D08-49': `total|${S_CHICKEN}`,
    },
    e5.text,
    e5.pos,
    [S_FARM, S_EAST, S_CHICKEN],
  )
  Object.assign(readings, e5r)
  readings['CT-D08-50'] = `${sum(e5.text, [S_FARM, S_EAST, S_CHICKEN])} (by hand: the card totals added)`
  // stock of onions after the receiving (row 06): the E5 card says "במלאי 14 ק"ג"
  readings['CT-D08-06'] = cardOf(e5.text, S_FARM, [S_FARM, S_EAST, S_CHICKEN]).match(/בצל [\d.]+ ק"ג צריך [\d.]+ ק"ג · (במלאי [\d.]+ ק"ג)/)?.[1] ?? null
  log('6. merged purchase view of E2 + E5 (a production unit: the only screen that merges)')
  const ev2 = await getEvent(token, E2_NAME)
  const ev5 = await getEvent(token, E5_NAME)
  await page.goto('/production-units')
  await page.getByRole('textbox', { name: 'שם' }).waitFor()
  await page.waitForTimeout(1500)
  const existing = (await call('GET', '/data/productionUnits', { token })).data as Array<{ _id: string; name?: string; eventIds?: string[] }> | unknown
  const found = Array.isArray(existing) ? existing.find((u) => (u.eventIds ?? []).includes(ev2._id) && (u.eventIds ?? []).includes(ev5._id)) : undefined
  if (found) {
    await page.goto(`/production-units/${found._id}`)
  } else {
    await page.getByRole('textbox', { name: 'שם' }).fill(UNIT_NAME)
    await page.getByRole('checkbox', { name: new RegExp(esc(E2_NAME)) }).check()
    await page.getByRole('checkbox', { name: new RegExp(esc(E5_NAME)) }).check()
    await clickButton(page, 'שמור')
    await page.waitForURL(/\/production-units\/[\w-]+/, { timeout: 20_000 })
  }
  await page.waitForTimeout(2500)
  const merged = flat(await page.locator('body').innerText())
  await shot(page, '11-merged-purchase')
  notes.merged = merged
  const mpart = (s: string, all: string[]): string => cardOf(merged.replace(/ שליחה בוואטסאפ העתקה/g, ''), s, all)
  const mText = merged.replace(/ שליחה בוואטסאפ העתקה/g, '')
  const mline = (name: string, unit: string, s?: string): string | null => {
    const t = s ? mText.slice(mText.indexOf(s)) : mText
    return t.match(new RegExp(`${esc(name)} ([\\d.]+ ${esc(unit)}(?: \\([^)]*\\))?)`))?.[1] ?? null
  }
  void mpart
  readings['CT-D08-52'] = mline('עגבניות', 'ק"ג', S_FARM)
  readings['CT-D08-53'] = mline('תפוחי אדמה', 'ק"ג', S_FARM)
  readings['CT-D08-54'] = mline('גזר', 'ק"ג', S_FARM)
  readings['CT-D08-55'] = mline('שמן זית', 'ליטר', S_EAST)
  readings['CT-D08-56'] = mline('מלח', 'ק"ג', S_EAST)
  readings['CT-D08-57'] = mline('שמנת מתוקה', 'ליטר', S_EAST)
  readings['CT-D08-58'] = mline('ביצים', "יח'", S_EAST)
  readings['CT-D08-59'] = mline('סוכר', 'ק"ג', S_EAST)
  readings['CT-D08-60'] = mline('שוקולד מריר', 'ק"ג', S_EAST)
  readings['CT-D08-61'] = mline('פילה סלמון', 'ק"ג', S_FISH)
  readings['CT-D08-62'] = mline('כתף בקר', 'ק"ג', S_CHICKEN)
  readings['CT-D08-63'] = mline('בצל', 'ק"ג', S_FARM)
  readings['CT-D08-64'] = null // no card total and no cost anywhere on the merged view (F-039 family)

  log('7. evening: E2 and E5 to "ביצוע"')
  for (const name of [E2_NAME, E5_NAME]) {
    const ev = await getEvent(token, name)
    if (ev.stage === 'ordering') {
      await openEvent(page, ev._id)
      await clickButton(page, 'ביצוע')
      await page.waitForTimeout(2000)
    }
    expect((await getEvent(token, name)).stage, `${name} is at execution`).toBe('execution')
  }

  // plan snapshots (closing dialog of the event, read without typing; the button exists from the stage "ביצוע" on)
  const snapReading = async (name: string, shotName: string): Promise<string | null> => {
    const ev = await getEvent(token, name)
    await openEvent(page, ev._id)
    await clickButton(page, 'סגירת אירוע')
    await page.locator('.closing-card').waitFor()
    await page.waitForTimeout(1200)
    const t = flat(await page.locator('.closing-card').innerText())
    await shot(page, shotName)
    await dismissClosing(page)
    return t.match(/רווח מתוכנן (₪[\d,.]+ · [\d.]+%)/)?.[1] ?? null
  }
  readings['CT-D08-36'] = await snapReading(E2_NAME, '09-e2-closing-snapshot')
  readings['CT-D08-51'] = await snapReading(E5_NAME, '10-e5-closing-snapshot')

  writeFileSync(join(EVIDENCE, 'readings.json'), JSON.stringify(readings, null, 2))
  const truthRows = parseTruth(readFileSync(TRUTH, 'utf8')).filter((r) => r.id.includes('-D08-'))
  const results = compare(truthRows, readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results, notes }, null, 2))
  const bad = results.filter((r) => r.result !== 'pass')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS ct-d08: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  expect(
    bad.filter((r) => r.result === 'fail' && !KNOWN_APP_FAILS.includes(r.id)),
    'every day-8 number except the known app fails (F-017, F-028, F-039, F-042, F-060, F-066) matches the truth file',
  ).toEqual([])
})
