// Readiness run (plan 912) — catering, diary day 11 (Wed 13/01/2027): second stock count (typed), a dry-goods invoice (real AI),
// E4 deposit + crew list, E3 and E4 to "הזמנות" with their supplier orders, the merged purchase view, the loading lists.
// Continues on the SCRIPT business of ct-d01 (suffix 912301): no sign-up. The same file can be pointed at the hand business with READINESS_OWNER=rdct_yael
// (every step first checks what already exists, so a hand-played business is only read).
// Compares the 71 rows CT-D11-01 … 71 (the readings are also written to readings.json for scripts/readiness/check-truth.mjs, the stricter checker).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts ct-d11 --output=<own folder>/pw-out
//
// Env: READINESS_OWNER (default rdct_yael_912301), READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE, READINESS_AI_LOG, READINESS_SKIP_AI=1.
// Skip-if-done guards: a final count of 496 already stored; invoice 77410 already saved (also gates the one AI scan); E4 deposit / crew / stages;
// orders already saved; the production unit found by its two event ids.
//
// Drift followed on purpose (findings in the readiness folder):
//   - F-039: no line value on the count screens (read from the stored count), no price per order line (read from the saved orders), no cost on the merged view;
//   - F-028: eggs are priced per gram (east cards ₪27 / ₪18 lower than the truth), the merged view prints no tray count for eggs;
//   - F-060 / F-073: the stored plan snapshot ignores stock in its supplier costs (the planned profit itself is exact);
//   - R-D03: the merged view must round packs once: the cream line shows 6 cartons (4 + 2) instead of 5 (new finding in the notes).
import { test, expect, type Page } from '@playwright/test'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, parseTruth } from './lib/truth'
import { exactText, log, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdct_yael_912301'
const EVIDENCE = process.env.READINESS_EVIDENCE || join(READINESS_DIR, 'evidence', 'CT-D11', 'script-run-evidence')
const TRUTH = process.env.READINESS_TRUTH || join(READINESS_DIR, 'truth', 'catering.md')
const AI_LOG = process.env.READINESS_AI_LOG || join(READINESS_DIR, 'ai-calls.log')
const SKIP_AI = process.env.READINESS_SKIP_AI === '1'
const FIX = join(__dirname, 'fixtures')
const INVOICE = join(FIX, 'invoice-ct-77410.png')
const E3_NAME = 'חתונה - נועה ואיתי'
const E4_NAME = 'בר מצווה - משפחת אדרי'
const S_FARM = 'ירקות הגליל - אחים כהן'
const S_EAST = 'סיטונאות המזרח'
const S_CHICKEN = 'משק הדר - עוף ובשר'
const UNIT_NAME = 'קנייה משותפת 11.2'
const COUNT = [
  { name: 'בצל', qty: '4', unit: '' },
  { name: 'שמן זית', qty: '2', unit: 'פח' },
  { name: 'אורז בסמטי', qty: '10', unit: '' },
  { name: 'קמח', qty: '20', unit: '' },
  { name: 'תפוחי אדמה', qty: '6', unit: '' },
]
const CREW: Array<[string, string]> = [
  ['דני כהן', 'שף'],
  ['אבי לוי', 'עוזר מטבח'],
  ['רון ביטון', 'עוזר מטבח'],
  ['שי אדרי', 'עוזר מטבח'],
  ['משה לוי', 'מלצר'],
  ['יוסי כץ', 'מלצר'],
  ['נועם פרץ', 'מלצר'],
  ['אורן דהן', 'מלצר'],
  ['גל מזרחי', 'מלצר'],
  ['תומר אזולאי', 'מלצר'],
]
// rows that fail on purpose until the findings are fixed (by eye); a row outside this list that fails is a script or truth problem.
// 22 / 26 / 48 / 51: the east cards total ₪27.00 / ₪18.00 less than the truth because the eggs are priced per gram, not per tray (F-028 line).
// 08 on the script business only: it already counted 5 scans before today (two script tries on day 2), so it reads 6 instead of 4 (drift, as CT-D09-44).
const KNOWN_APP_FAILS: string[] = ['CT-D11-22', 'CT-D11-26', 'CT-D11-48', 'CT-D11-51', ...(OWNER.endsWith('_912301') ? ['CT-D11-08'] : [])]
const ONCE = ['CT-D11-07']

interface EventDoc {
  _id: string
  name?: string
  stage?: string
  deposit?: { amount: number; date?: string }
  crew?: unknown[]
  planSnapshot?: { plannedProfit: number; plannedProfitPct: number }
}
interface PurchaseOrder { _id: string; supplierName: string; status: string; eventIds: string[]; lines: Array<{ name: string; expectedPrice?: number }> }
interface CountDoc { _id: string; countedAt: number; totalValue: number; lines: Array<{ productId: string; value?: number; baseQuantity?: number }> }

const flat = (s: string): string => s.replace(/[‎‏‪-‮]/g, '').replace(/\s+/g, ' ').trim()
const p2 = (n: number): string => String(n).padStart(2, '0')
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const money = (n: number | undefined): string => (n === undefined ? '?' : `₪${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)

function aiLog(what: string): void {
  const d = new Date()
  appendFileSync(AI_LOG, `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())} | CT-D11-script | ${what}\n`)
}

async function signIn(page: Page, user: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(user)
  await page.locator('#auth-password').fill(readinessPassword(user))
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
}

const getEvents = async (token: string): Promise<EventDoc[]> => (await call('GET', '/data/menuEvents', { token })).data as EventDoc[]
async function getEvent(token: string, name: string): Promise<EventDoc> {
  const e = (await getEvents(token)).find((x) => x.name === name)
  if (!e) throw new Error(`event ${name} not found`)
  return e
}
const getOrders = async (token: string): Promise<PurchaseOrder[]> => (await call('GET', '/data/purchaseOrders', { token })).data as PurchaseOrder[]
const finalCounts = async (token: string): Promise<CountDoc[]> => {
  const res = await call('GET', '/stock/counts?status=final', { token })
  return Array.isArray(res.data) ? (res.data as CountDoc[]) : []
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
  const v = pos.find((o) => o.supplierName === supplier)?.lines.find((l) => l.name === name)?.expectedPrice
  return money(v === undefined ? undefined : Number(v.toFixed(2)))
}

function eventReadings(spec: Record<string, string>, text: string, pos: PurchaseOrder[], suppliers: string[]): Record<string, string | null> {
  const r: Record<string, string | null> = {}
  const card = (s: string): string => cardOf(text, s, suppliers)
  const withPrice = (s: string, name: string, unit: string): string | null => {
    const l = lineOf(card(s), name, unit)
    return l ? `${l} · ${priceOf(pos, s, name)}` : null
  }
  const coveredOr = (s: string, name: string, unit: string): string | null =>
    isCovered(card(s), name) ? `${lineOf(card(s), name, unit)} · ${card(s).match(new RegExp(`${esc(name)} 0 [^ ]+ (?:\\([^)]*\\) )?(צריך [^|]*?מכוסה מהמלאי)`))?.[1]}` : withPrice(s, name, unit)
  for (const [id, one] of Object.entries(spec)) {
    const [kind, supplier, name, unit] = one.split('|')
    if (kind === 'line') r[id] = withPrice(supplier, name, unit)
    else if (kind === 'covered') r[id] = coveredOr(supplier, name, unit)
    else if (kind === 'total') r[id] = total(card(supplier))
  }
  return r
}

function meterValue(text: string, label: string): string | null {
  const m = text.match(new RegExp(`${esc(label)}\\s*(-?₪?[\\d,]+(?:\\.\\d+)?%?)`))
  return m ? m[1] : null
}

/** Opens every dish row's numbers, reads the rows, the coefficient and the meter (same reader as CT-D10). */
async function readEvent(page: Page): Promise<{ portions: string[]; meter: Record<string, string | null> }> {
  await page.evaluate(() => document.querySelectorAll('[aria-label="הצג נתוני מנה"]').forEach((b) => (b as HTMLElement).click()))
  await page.waitForTimeout(1500)
  const text = flat(await page.locator('body').innerText())
  const re = /([^₪]*?) ₪? ?עלות מזון \(₪\) ?([\d.,]+) ?כמות מנות ?\d+ ?מקדם המנה ?מנות לאירוע: ?(\d+) ?עלות למנה ?(₪[\d.,]+)/g
  const portions: string[] = []
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) portions.push(m[3])
  const meter: Record<string, string | null> = {
    cost: meterValue(text, 'עלות כוללת'),
    revenue: meterValue(text, 'הכנסה כוללת'),
    net: meterValue(text, 'הכנסה ללא מע״מ'),
    vat: meterValue(text, 'מע״מ (18%)'),
    labour: text.match(/עלות כוללת ₪[\d,.]+ עלות צוות (₪[\d,.]+)/)?.[1] ?? meterValue(text, 'עלות צוות'),
    perGuest: meterValue(text, 'רווח לאורח'),
    pct: meterValue(text, 'אחוז רווח'),
    min: meterValue(text, 'מחיר מינימום לאורח, כולל מע״מ'),
    margin: text.match(/מומלץ להוסיף ₪[\d,.]+ מרווח ביטחון/)?.[0] ?? null,
  }
  return { portions, meter }
}

async function openLoadingList(page: Page): Promise<string> {
  const toggle = page.locator('app-event-logistics-panel button[aria-label*="פתח או סגור"]').first()
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.evaluate((el) => (el as HTMLElement).click())
  await page.waitForTimeout(800)
  await page.evaluate(() => ([...document.querySelectorAll('app-event-logistics-panel button')].find((b) => b.textContent?.trim() === 'רשימת העמסה') as HTMLElement | undefined)?.click())
  await page.locator('app-loading-list').waitFor()
  return await page.locator('app-loading-list').innerText()
}
function loadingReading(text: string, name: string): string | null {
  const row = text.split('\n').map((l) => l.split('\t')).find((c) => c.map((x) => x.trim()).filter((x) => x !== '')[0] === name && c.length >= 4)
  if (!row) return null
  const cells = row.map((x) => x.trim())
  const i = cells.indexOf(name)
  return `quantity ${cells[i + 1]} · owned ${cells[i + 2]} · חסר ${cells[i + 3] || '0'}`
}

async function chooseSupplier(page: Page, search: string, full: string): Promise<void> {
  const box = page.locator('[data-testid="import-supplier"] input').first()
  await box.click()
  await box.pressSequentially(search, { delay: 25 })
  const option = page.locator('[role=option]').filter({ hasText: new RegExp(`^\\s*${esc(full)}\\s*$`) }).first()
  await option.waitFor({ state: 'attached', timeout: 10_000 })
  await option.evaluate((el) => (el as HTMLElement).click())
}

/** Types the five counted quantities on the count page (search, number box, unit list for the oil), then "סיום ספירה". */
async function typeCount(page: Page): Promise<void> {
  await page.goto('/inventory/count')
  await page.getByRole('textbox', { name: 'תאריך הספירה' }).waitFor()
  await page.waitForTimeout(1500)
  const search = page.getByRole('textbox', { name: 'חיפוש' }).first()
  for (const it of COUNT) {
    await search.fill(it.name)
    await page.waitForTimeout(1300)
    const idx = await page.locator('.c-list-row').evaluateAll(
      (rows, name) => rows.findIndex((r) => (r as HTMLElement).innerText.split('\n').map((s) => s.trim()).filter(Boolean)[0] === name),
      it.name,
    )
    expect(idx, `${it.name} row found on the count page`).toBeGreaterThanOrEqual(0)
    const row = page.locator('.c-list-row').nth(idx)
    if (it.unit) {
      await row.locator('button[aria-expanded]').first().evaluate((el) => (el as HTMLElement).click())
      await page.waitForTimeout(500)
      await row.getByRole('option', { name: it.unit, exact: true }).evaluate((el) => (el as HTMLElement).click())
      await page.waitForTimeout(400)
    }
    const box = row.locator('input.value-input')
    await box.fill(it.qty)
    await box.press('Tab')
    await page.waitForTimeout(600)
  }
  await page.locator('button[aria-label="ניקוי חיפוש"]').first().evaluate((el) => (el as HTMLElement).click())
  await page.waitForTimeout(800)
  await clickButton(page, 'סיום ספירה')
  await page.waitForTimeout(3000)
}

async function retry<T>(what: string, fn: () => Promise<T>): Promise<T> {
  for (let i = 0; i < 3; i++) {
    try {
      return await fn()
    } catch (e) {
      log(`   ${what} failed (${String(e).slice(0, 100)}); waiting 60 s`)
      await new Promise((r) => setTimeout(r, 60_000))
    }
  }
  return await fn()
}

async function toOrdering(page: Page, token: string, name: string): Promise<void> {
  let ev = await getEvent(token, name)
  if (['ordering', 'execution', 'finished'].includes(ev.stage ?? '')) return log(`   ${name} already at "${ev.stage}"`)
  await openEvent(page, ev._id)
  await clickButton(page, 'שמור תפריט')
  await page.waitForURL(/\/menu-library/, { timeout: 20_000 })
  await openEvent(page, ev._id)
  await page.locator('button.stage-tab').filter({ hasText: exactText('הזמנות') }).first().evaluate((el) => (el as HTMLElement).click())
  await page.waitForTimeout(1200)
  await clickButton(page, 'כן')
  await page.waitForFunction(() => /סה״כ משוער/.test((document.querySelector('app-supplier-orders') as HTMLElement | null)?.innerText ?? ''), null, { timeout: 20_000 })
  await page.waitForTimeout(1500)
  ev = await getEvent(token, name)
  expect(ev.stage, `${name} is at ordering`).toBe('ordering')
}

test('CT-D11: second count, invoice (AI), E4 deposit + crew, E3 and E4 to ordering, orders, merged purchase, loading lists', async ({ page }) => {
  test.setTimeout(1_800_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = {}
  const extras: Record<string, unknown> = {}
  const traffic: Array<{ method: string; path: string; status?: number; body?: string }> = []
  page.on('dialog', (d) => d.accept().catch(() => undefined))
  page.on('request', (req) => {
    const u = new URL(req.url())
    if (!u.pathname.startsWith('/api/v1/') || u.pathname.startsWith('/api/v1/auth/') || req.method() === 'GET') return
    traffic.push({ method: req.method(), path: u.pathname, body: (req.postData() ?? '').slice(0, 800) })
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
  const token = (await retry('login', () => login(OWNER, readinessPassword(OWNER)))).data.token as string
  expect(token, `${OWNER} can log in`).toBeTruthy()
  await signIn(page, OWNER)
  const todayText = `${p2(new Date().getDate())}/${p2(new Date().getMonth() + 1)}/${new Date().getFullYear()}`

  log('1. second stock count typed by hand (no AI): onion 4, oil 2 tins, rice 10, flour 20, potatoes 6')
  let counts = await finalCounts(token)
  let count = counts.find((c) => Math.abs(c.totalValue - 496) < 0.01 && c.lines.length === 5)
  if (!count) {
    await typeCount(page)
    await shot(page, '01-count-finished')
    counts = await finalCounts(token)
    count = counts.find((c) => Math.abs(c.totalValue - 496) < 0.01 && c.lines.length === 5)
  } else log('   the count of 496 already exists')
  expect(count, 'the second count is stored').toBeTruthy()
  const products = (await call('GET', '/data/products', { token })).data as Array<{ _id: string; nameHebrew: string }>
  const valueOf = (n: string): string | null => {
    const ids = new Set(products.filter((p) => p.nameHebrew === n).map((p) => p._id))
    const l = count!.lines.find((x) => ids.has(x.productId))
    return l?.value === undefined ? null : `₪${l.value.toFixed(2)}`
  }
  readings['CT-D11-01'] = valueOf('בצל')
  readings['CT-D11-02'] = valueOf('שמן זית')
  readings['CT-D11-03'] = valueOf('אורז בסמטי')
  readings['CT-D11-04'] = valueOf('קמח')
  readings['CT-D11-05'] = valueOf('תפוחי אדמה')
  await page.goto('/inventory/count')
  await page.getByRole('textbox', { name: 'תאריך הספירה' }).waitFor()
  await page.getByRole('button', { name: 'ספירות קודמות' }).click()
  await page.waitForTimeout(2000)
  const pastValues = await page.locator('[data-testid=stk-past-value]').allInnerTexts()
  extras.pastValues = pastValues.map((x) => x.trim())
  readings['CT-D11-06'] = pastValues.map((x) => x.trim()).find((x) => x === money(count!.totalValue)) ?? pastValues[0]?.trim() ?? null
  await shot(page, '02-previous-counts')

  log('2. [AI] invoice 77410 (סיטונאות המזרח, no VAT sentence)')
  const invoices = (await call('GET', '/data/invoices', { token })).data as Array<{ invoiceNumber?: string }>
  if (!invoices.some((i) => i.invoiceNumber === '77410') && !SKIP_AI) {
    await page.goto('/inventory/import')
    await page.locator('[data-testid="import-text"]').waitFor()
    await chooseSupplier(page, 'המזרח', S_EAST)
    aiLog(`[AI] invoice scan, supplier ${S_EAST} no.77410 (image upload), ${OWNER}`)
    aiLog('(inside invoice 77410 scan) AI product-name matching call')
    await page.locator('[data-testid="import-photo-upload-input"]').setInputFiles(INVOICE)
    await expect(page.locator('[data-testid="import-row"]')).toHaveCount(3, { timeout: 90_000 })
    await page.locator('[data-testid="import-matching"]').waitFor({ state: 'detached', timeout: 90_000 }).catch(() => undefined)
    await page.waitForTimeout(800)
    await shot(page, '03-invoice-77410-preview')
    const rowsTxt: string[] = []
    for (let i = 0; i < 3; i++) {
      const r = page.locator('[data-testid="import-row"]').nth(i)
      const price = await r.locator('input').evaluateAll((els) => (els as HTMLInputElement[]).map((e) => e.value).find((v) => /^\d+(?:\.\d+)?$/.test(v)) ?? '')
      const t = flat(await r.innerText())
      rowsTxt.push(`${money(Number(price))} ${t.includes('ללא שינוי') ? 'ללא שינוי' : t.match(/[+-]\d+(?:\.\d+)?%/)?.[0] ?? '?'}`)
    }
    extras.invoiceHeader = flat(await page.locator('body').innerText()).match(/פרטי החשבונית.*?(?= שם יחידה)/)?.[0] ?? ''
    await page.locator('[data-testid="import-save"]').click()
    const confirm = page.getByRole('button', { name: 'לשמור את המחירים' })
    await confirm.waitFor({ state: 'visible', timeout: 4000 }).then(() => confirm.click(), () => undefined)
    const summary = page.locator('[data-testid="import-summary"]')
    await summary.waitFor({ state: 'visible', timeout: 30_000 })
    const sum = flat(await summary.innerText())
    await shot(page, '04-invoice-77410-saved')
    readings['CT-D11-07'] = `${rowsTxt.join(' · ')} · ${sum.match(/\d+ נוצרו, \d+ עודכנו, \d+ דולגו/)?.[0] ?? sum}`
    keepOnce()
  } else log('   invoice 77410 already saved or AI skipped: scan not made (row 07 from partial.json)')

  log('3. settings: invoice scans this month')
  await page.goto('/settings')
  await page.getByRole('tab', { name: 'הגדרות עסק' }).click()
  await page.waitForTimeout(1200)
  const settings = flat(await page.locator('body').innerText())
  readings['CT-D11-08'] = settings.match(/סריקות חשבוניות החודש: \d+ \(ללא הגבלה\)/)?.[0] ?? null
  extras.aiAllowanceLine = settings.match(/נוצלו \d+ מתוך \d+ קריאות AI · מתחדש ב-\d\d\/\d\d/)?.[0] ?? null
  await shot(page, '05-settings')

  log('4. E4: deposit 8,000 paid today, the crew list (10 names), copy to the staff lines, save, "הזמנות"')
  let e4 = await getEvent(token, E4_NAME)
  if (!['deposit_paid', 'ordering', 'execution', 'finished'].includes(e4.stage ?? '')) {
    await openEvent(page, e4._id)
    await page.locator('button.stage-link').filter({ hasText: /^\s*מקדמה/ }).first().click()
    await page.getByRole('spinbutton', { name: 'סכום מקדמה' }).fill('8000')
    await page.getByRole('textbox', { name: 'תאריך מקדמה' }).fill(todayText)
    await page.keyboard.press('Tab')
    await page.waitForTimeout(1500)
    await page.locator('button.stage-tab').filter({ hasText: 'מקדמה שולמה' }).first().click()
    await page.waitForTimeout(1200)
    // the stage dialog asks for the deposit again (amount empty, date prefilled): type the amount there too
    const dialogAmount = page.locator('input[aria-label="סכום מקדמה"], [role=dialog] input').last()
    if ((await dialogAmount.inputValue().catch(() => 'x')) === '') await dialogAmount.fill('8000')
    await page.waitForTimeout(500)
    await shot(page, '05b-e4-stage-dialog')
    await page.locator('button:visible').filter({ hasText: /^\s*שמור\s*$/ }).first().evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(2500)
    e4 = await getEvent(token, E4_NAME)
  } else log(`   E4 already at "${e4.stage}" with the deposit`)
  expect(['deposit_paid', 'ordering', 'execution', 'finished'], 'E4 deposit stage').toContain(e4.stage)
  if ((e4.crew ?? []).length < CREW.length && e4.stage === 'deposit_paid') {
    await openEvent(page, e4._id)
    const lab0 = (await readEvent(page)).meter.labour
    for (let i = 0; i < CREW.length; i++) {
      await page.locator('[data-testid=crew-add]').evaluate((el) => (el as HTMLElement).click())
      await page.waitForTimeout(600)
      await page.locator(`input[data-testid=crew-name-${i}]`).fill(CREW[i][0])
      await page.keyboard.press('Tab')
      await page.evaluate(
        async ({ i, role }) => {
          const c = document.querySelector(`[data-testid=crew-role-${i}]`) as HTMLElement
          const pick = (): HTMLElement | undefined => [...c.querySelectorAll('button')].filter((b) => b.innerText.trim() === role)[0] as HTMLElement | undefined
          if (!pick()) (c.querySelector('button') as HTMLElement).click()
          await new Promise((r) => setTimeout(r, 700))
          pick()?.click()
        },
        { i, role: CREW[i][1] },
      )
      await page.waitForTimeout(500)
    }
    await shot(page, '06-e4-crew-typed')
    await page.locator('[data-testid=crew-feed]').evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(1500)
    extras.labourBeforeCopy = lab0
    await shot(page, '07-e4-crew-copied')
  } else log('   E4 crew list already stored (or event already ordered)')
  await toOrdering(page, token, E4_NAME)
  e4 = await getEvent(token, E4_NAME)
  extras.e4Crew = (e4.crew ?? []).length

  log('5. E3: save at today\'s prices, "הזמנות"')
  await toOrdering(page, token, E3_NAME)
  const e3 = await getEvent(token, E3_NAME)

  log('6. supplier orders of E3 and E4 (read, then saved)')
  const work = async (ev: EventDoc, want: number): Promise<{ text: string; pos: PurchaseOrder[] }> => {
    await openEvent(page, ev._id)
    await openOrders(page)
    const text = await ordersText(page)
    const pos = await saveAllCards(page, token, ev._id, want)
    return { text, pos }
  }
  const o3 = await work(e3, 3)
  await shot(page, '08-e3-orders')
  const S3 = [S_FARM, S_EAST, S_CHICKEN]
  Object.assign(
    readings,
    eventReadings(
      {
        'CT-D11-10': `line|${S_FARM}|עגבניות|ק"ג`, 'CT-D11-11': `line|${S_FARM}|בצל|ק"ג`, 'CT-D11-12': `line|${S_FARM}|גזר|ק"ג`, 'CT-D11-13': `total|${S_FARM}`,
        'CT-D11-14': `line|${S_EAST}|שמן זית|ליטר`, 'CT-D11-15': `line|${S_EAST}|מלח|ק"ג`, 'CT-D11-16': `line|${S_EAST}|אורז בסמטי|ק"ג`, 'CT-D11-17': `line|${S_EAST}|שמנת מתוקה|ליטר`,
        'CT-D11-18': `line|${S_EAST}|ביצים|יח'`, 'CT-D11-19': `line|${S_EAST}|סוכר|ק"ג`, 'CT-D11-20': `line|${S_EAST}|שוקולד מריר|ק"ג`, 'CT-D11-21': `covered|${S_EAST}|קמח|ק"ג`,
        'CT-D11-22': `total|${S_EAST}`, 'CT-D11-23': `line|${S_CHICKEN}|חזה עוף|ק"ג`, 'CT-D11-24': `line|${S_CHICKEN}|כתף בקר|ק"ג`, 'CT-D11-25': `total|${S_CHICKEN}`,
      },
      o3.text,
      o3.pos,
      S3,
    ),
  )
  const sum = (t: string, ss: string[]): string => money(Number(ss.map((s) => Number((total(cardOf(t, s, ss)) ?? '0').replace(/[^\d.]/g, ''))).reduce((a, b) => a + b, 0).toFixed(2)))
  readings['CT-D11-26'] = `${sum(o3.text, S3)} (by hand: the card totals added)`
  const o4 = await work(e4, 3)
  await shot(page, '09-e4-orders')
  Object.assign(
    readings,
    eventReadings(
      {
        'CT-D11-38': `line|${S_FARM}|עגבניות|ק"ג`, 'CT-D11-39': `line|${S_FARM}|בצל|ק"ג`, 'CT-D11-40': `total|${S_FARM}`,
        'CT-D11-41': `covered|${S_EAST}|שמן זית|ליטר`, 'CT-D11-42': `line|${S_EAST}|מלח|ק"ג`, 'CT-D11-43': `line|${S_EAST}|אורז בסמטי|ק"ג`, 'CT-D11-44': `line|${S_EAST}|שמנת מתוקה|ליטר`,
        'CT-D11-45': `line|${S_EAST}|ביצים|יח'`, 'CT-D11-46': `line|${S_EAST}|סוכר|ק"ג`, 'CT-D11-47': `line|${S_EAST}|שוקולד מריר|ק"ג`, 'CT-D11-48': `total|${S_EAST}`,
        'CT-D11-49': `line|${S_CHICKEN}|חזה עוף|ק"ג`, 'CT-D11-50': `total|${S_CHICKEN}`,
      },
      o4.text,
      o4.pos,
      S3,
    ),
  )
  readings['CT-D11-51'] = `${sum(o4.text, S3)} (by hand: the card totals added)`
  extras.ordersE3 = o3.text
  extras.ordersE4 = o4.text

  log('7. plan snapshots (stored record; the closing dialog exists from "ביצוע" on, day 12 / 13)')
  const snap = (ev: EventDoc): string | null => (ev.planSnapshot ? `${money(Number(ev.planSnapshot.plannedProfit.toFixed(2)))} · ${ev.planSnapshot.plannedProfitPct.toFixed(1)}%` : null)
  readings['CT-D11-27'] = snap(await getEvent(token, E3_NAME))
  readings['CT-D11-52'] = snap(await getEvent(token, E4_NAME))

  log('8. E4 meter (after the save at the day-9 prices) and labour after the crew copy')
  await openEvent(page, e4._id)
  const m4 = await readEvent(page)
  await shot(page, '10-e4-meter')
  readings['CT-D11-28'] = m4.portions.length === 4 && m4.portions.every((x) => x === m4.portions[0]) ? m4.portions[0] : m4.portions.join(' / ')
  Object.assign(readings, {
    'CT-D11-29': m4.meter.cost, 'CT-D11-30': m4.meter.revenue, 'CT-D11-31': m4.meter.net, 'CT-D11-32': m4.meter.vat, 'CT-D11-33': m4.meter.labour,
    'CT-D11-34': m4.meter.perGuest, 'CT-D11-35': m4.meter.pct, 'CT-D11-36': m4.meter.min, 'CT-D11-37': m4.meter.margin, 'CT-D11-09': m4.meter.labour,
  })

  log('9. merged purchase view of E3 + E4 (a production unit; read only, nothing ordered from it)')
  const units = (await call('GET', '/data/productionUnits', { token })).data as Array<{ _id: string; name?: string; eventIds?: string[] }> | unknown
  const found = Array.isArray(units) ? units.find((u) => (u.eventIds ?? []).includes(e3._id) && (u.eventIds ?? []).includes(e4._id)) : undefined
  if (found) await page.goto(`/production-units/${found._id}`)
  else {
    await page.goto('/production-units')
    await page.getByRole('textbox', { name: 'שם' }).waitFor()
    await page.waitForTimeout(1500)
    await page.getByRole('textbox', { name: 'שם' }).fill(UNIT_NAME)
    await page.getByRole('checkbox', { name: new RegExp(esc(E3_NAME)) }).check()
    await page.getByRole('checkbox', { name: new RegExp(esc(E4_NAME)) }).check()
    await clickButton(page, 'שמור')
    await page.waitForURL(/\/production-units\/[\w-]+/, { timeout: 20_000 })
  }
  await page.waitForTimeout(2500)
  const merged = flat(await page.locator('body').innerText()).replace(/ שליחה בוואטסאפ העתקה/g, '')
  await shot(page, '11-merged-purchase')
  extras.merged = merged
  const mline = (name: string, unit: string, s: string): string | null => {
    const t = merged.slice(merged.indexOf(s))
    return t.match(new RegExp(`${esc(name)} ([\\d.]+ ${esc(unit)}(?: \\([^)]*\\))?)`))?.[1] ?? null
  }
  Object.assign(readings, {
    'CT-D11-53': mline('עגבניות', 'ק"ג', S_FARM), 'CT-D11-54': mline('בצל', 'ק"ג', S_FARM), 'CT-D11-55': mline('גזר', 'ק"ג', S_FARM),
    'CT-D11-56': mline('שמן זית', 'ליטר', S_EAST), 'CT-D11-57': mline('מלח', 'ק"ג', S_EAST), 'CT-D11-58': mline('אורז בסמטי', 'ק"ג', S_EAST),
    'CT-D11-59': mline('שמנת מתוקה', 'ליטר', S_EAST), 'CT-D11-60': mline('ביצים', "יח'", S_EAST), 'CT-D11-61': mline('סוכר', 'ק"ג', S_EAST),
    'CT-D11-62': mline('שוקולד מריר', 'ק"ג', S_EAST), 'CT-D11-63': mline('קמח', 'ק"ג', S_EAST), 'CT-D11-64': mline('חזה עוף', 'ק"ג', S_CHICKEN),
    'CT-D11-65': mline('כתף בקר', 'ק"ג', S_CHICKEN),
  })

  log('10. loading lists of E3 and E4')
  await openEvent(page, e3._id)
  const l3 = await openLoadingList(page)
  await shot(page, '12-e3-loading-list')
  await openEvent(page, e4._id)
  const l4 = await openLoadingList(page)
  await shot(page, '13-e4-loading-list')
  for (const [id, name] of [['66', 'שפינג דיש'], ['67', 'שולחן בופה'], ['68', 'ארגז העמסה']] as const) readings[`CT-D11-${id}`] = loadingReading(l3, name)
  for (const [id, name] of [['69', 'שפינג דיש'], ['70', 'שולחן בופה'], ['71', 'ארגז העמסה']] as const) readings[`CT-D11-${id}`] = loadingReading(l4, name)

  keepOnce()
  writeFileSync(join(EVIDENCE, 'readings.json'), JSON.stringify(readings, null, 2))
  const results = compare(parseTruth(readFileSync(TRUTH, 'utf8')).filter((x) => x.id.includes('-D11-')), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results, extras }, null, 2))
  writeFileSync(join(EVIDENCE, 'script-network.json'), JSON.stringify(traffic, null, 2))
  const bad = results.filter((x) => x.result !== 'pass')
  for (const x of bad) console.log(`${x.result.toUpperCase()} ${x.id}: expected "${x.expected}" shown "${x.shown ?? ''}" ${x.why}`)
  console.log(`READINESS ct-d11: pass=${results.filter((x) => x.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  expect(
    bad.filter((x) => x.result === 'fail' && !KNOWN_APP_FAILS.includes(x.id)),
    'every day-11 number matches the truth file except the known app fails',
  ).toEqual([])
})
