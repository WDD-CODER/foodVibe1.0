// Readiness run (plan 912) — catering, diary day 10 (Tue 12/01/2027): E3 price 240 -> 255 with quote 2 and the second payment; E6 cancelled; waste; calendar.
// Continues on the SCRIPT business of ct-d01 (suffix 912301): no sign-up. The same file can be pointed at the hand business with READINESS_OWNER=rdct_yael.
// Compares the 29 rows CT-D10-01 … 29 (the readings are also written to readings.json for scripts/readiness/check-truth.mjs, the stricter checker).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts ct-d10 --output=<own folder>/pw-out
//
// Env: READINESS_OWNER (default rdct_yael_912301), READINESS_STAFF (default rdct_roee_912301), READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE.
// NO real AI call on this day. Skip-if-done guards: E3 price already 255, quote version 2 made and sent, second payment stored, E6 already "לא נסגר",
// each waste entry of today already logged.
//
// Drift followed on purpose (findings in the readiness folder):
//   - "הלקוח ביטל" is not in the fixed reason list of the "לא נסגר" dialog: reason "אחר" with that text (same as PC-D11);
//   - the waste page needs a reason per entry (diary names one only for the tomatoes): "התקלקל" for the tomatoes, "אחר" for the others; no date box (F-069);
//   - the payment's date box sits under the sticky price bar: focused by script (as CT-D08);
//   - the onion stock is read on the target-quantities page ("כמויות יעד", column "במלאי").
import { test, expect, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, parseTruth } from './lib/truth'
import { exactText, log, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdct_yael_912301'
const STAFF = process.env.READINESS_STAFF || (OWNER === 'rdct_yael' ? 'rdct_roee' : 'rdct_roee_912301')
const EVIDENCE = process.env.READINESS_EVIDENCE || join(READINESS_DIR, 'evidence', 'CT-D10', 'script-run-evidence')
const TRUTH = process.env.READINESS_TRUTH || join(READINESS_DIR, 'truth', 'catering.md')
const APP = process.env.E2E_APP_URL || 'http://localhost:4202'
const E3_NAME = 'חתונה - נועה ואיתי'
const E6_NAME = 'יום גיבוש - מרכז רפואי הדר'
const E_LABELS: Array<[string, string]> = [
  ['כנס רבעוני - טק-און', 'E1'],
  ['ארוחת ערב חברה - מפעלי הגליל', 'E2'],
  ['קבלת פנים - חברת נובה', 'E5'],
  [E3_NAME, 'E3'],
  ['בר מצווה - משפחת אדרי', 'E4'],
  [E6_NAME, 'E6'],
]
// no app fails on this day; row 23's expected cell carries the writer's gloss "(reason typed by the owner)" (right by eye: "לא נסגר (אחר · הלקוח ביטל)")
const KNOWN_APP_FAILS: string[] = ['CT-D10-23']

interface EventDoc { _id: string; name?: string; stage?: string; pricePerGuest?: number; payments?: Array<{ amount: number; paidDate?: string }> }
interface Quote { _id: string; token: string; version: number; sentAt?: number }
interface WasteEntry { itemName?: string; voidedAt?: number }

const flat = (s: string): string => s.replace(/[‎‏‪-‮]/g, '').replace(/\s+/g, ' ').trim()
const p2 = (n: number): string => String(n).padStart(2, '0')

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
const listQuotes = async (token: string, id: string): Promise<Quote[]> =>
  ((await call('GET', `/events/${id}/quotes`, { token })).data as Quote[]).slice().sort((a, b) => b.version - a.version)

async function openEvent(page: Page, id: string): Promise<void> {
  await page.goto(`/menu-intelligence/${id}`)
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(3000)
}

async function clickButton(page: Page, text: string, startsWith = false): Promise<void> {
  const ok = await page.evaluate(
    ({ text, startsWith }) => {
      const b = [...document.querySelectorAll('button')].filter((x) => (x as HTMLElement).offsetParent && (startsWith ? x.textContent?.trim().startsWith(text) : x.textContent?.trim() === text))[0]
      if (!b) return false
      ;(b as HTMLElement).click()
      return true
    },
    { text, startsWith },
  )
  if (!ok) throw new Error(`no visible button "${text}"`)
}

function meterValue(text: string, label: string): string | null {
  const m = text.match(new RegExp(`${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(-?₪?[\\d,]+(?:\\.\\d+)?%?)`))
  return m ? m[1] : null
}

/** Opens every dish row's numbers, reads the rows, the coefficient and the meter (same reader as CT-D06a). */
async function readEvent(page: Page): Promise<{ rows: Array<{ food: string; portions: string; per: string }>; coef: string | null; meter: Record<string, string | null> }> {
  await page.evaluate(() => document.querySelectorAll('[aria-label="הצג נתוני מנה"]').forEach((b) => (b as HTMLElement).click()))
  await page.waitForTimeout(1500)
  const text = flat(await page.locator('body').innerText())
  const re = /([^₪]*?) ₪? ?עלות מזון \(₪\) ?([\d.,]+) ?כמות מנות ?\d+ ?מקדם המנה ?מנות לאירוע: ?(\d+) ?עלות למנה ?(₪[\d.,]+)/g
  const rows: Array<{ food: string; portions: string; per: string }> = []
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) rows.push({ food: m[2], portions: m[3], per: m[4] })
  const coefBoxes = await page.locator('input[id^="dish-coef-"]').evaluateAll((els) => (els as HTMLInputElement[]).map((e) => e.value))
  const coef = coefBoxes[0] ?? (await page.locator('input').evaluateAll((els) => (els as HTMLInputElement[]).map((e) => e.value).filter((v) => /^[01]\.\d+$/.test(v))))[0] ?? null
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
  return { rows, coef, meter }
}

async function typeDate(box: ReturnType<Page['locator']>, text: string): Promise<void> {
  await box.evaluate((el) => {
    ;(el as HTMLElement).scrollIntoView({ block: 'center' })
    ;(el as HTMLInputElement).focus()
  })
  await box.pressSequentially(text, { delay: 25 })
  await box.press('Tab')
}

async function readPaymentsPanel(page: Page): Promise<string> {
  if ((await page.locator('dl.payments-summary').count()) === 0) {
    await clickButton(page, 'תשלומים', true)
    await page.waitForTimeout(900)
  }
  return flat(await page.evaluate(() => document.body.innerText.match(/מחיר האירוע כולל מע״מ[\s\S]*?יתרה לתשלום\s*₪[\d,.]+/)?.[0] ?? ''))
}

async function logWaste(page: Page, name: string, qty: string, reason: string): Promise<void> {
  const box = page.locator('input[aria-haspopup="listbox"]').first()
  await box.click()
  await box.fill('')
  await box.pressSequentially(name, { delay: 20 })
  const option = page.locator('[role=option]').filter({ hasText: exactText(name) }).first()
  await option.waitFor({ state: 'attached', timeout: 10_000 })
  await option.evaluate((el) => (el as HTMLElement).click())
  await page.locator('input[type=number]').first().fill(qty)
  await page.getByRole('button', { name: reason, exact: true }).click()
  await page.getByRole('button', { name: 'שמור פסולת' }).click()
  await page.waitForTimeout(1800)
}

test('CT-D10: E3 price + quote 2 + payment, E6 cancelled, waste, calendar', async ({ page, browser }) => {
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
    traffic.push({ method: req.method(), path: u.pathname, body: (req.postData() ?? '').slice(0, 800) })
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
  const d = new Date()
  const todayText = `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`
  let e3 = await getEvent(token, E3_NAME)

  log('1. E3: price 240 -> 255, save at today\'s prices')
  if (e3.pricePerGuest !== 255) {
    await openEvent(page, e3._id)
    await shot(page, '01-e3-before-price-change')
    await page.getByRole('spinbutton', { name: /מחיר לאורח ללקוח/ }).fill('255')
    await page.keyboard.press('Tab')
    await page.waitForTimeout(800)
    await clickButton(page, 'שמור תפריט')
    await page.waitForURL(/\/menu-library/, { timeout: 20_000 })
    e3 = await getEvent(token, E3_NAME)
    expect(e3.pricePerGuest, 'the new price reached the server').toBe(255)
  } else log('   E3 price already 255')
  await openEvent(page, e3._id)
  const r = await readEvent(page)
  await shot(page, '02-e3-saved-rows-and-meter')
  const per = (i: number): string | null => (r.rows[i] ? `₪${r.rows[i].food} · ${r.rows[i].per}` : null)
  const portions = r.rows.map((x) => x.portions)
  readings['CT-D10-01'] = portions.length === 6 && portions.every((x) => x === portions[0]) ? portions[0] : portions.join(' / ')
  readings['CT-D10-02'] = r.coef
  for (let i = 0; i < 6; i++) readings[`CT-D10-${p2(3 + i)}`] = per(i)
  Object.assign(readings, {
    'CT-D10-09': r.meter.cost, 'CT-D10-10': r.meter.revenue, 'CT-D10-11': r.meter.net, 'CT-D10-12': r.meter.vat, 'CT-D10-13': r.meter.labour,
    'CT-D10-14': r.meter.perGuest, 'CT-D10-15': r.meter.pct, 'CT-D10-16': r.meter.min, 'CT-D10-17': r.meter.margin,
  })

  log('2. E3: quote version 2 (create, send with the WhatsApp button), client page')
  let quotes = await listQuotes(token, e3._id)
  if (!quotes.some((q) => q.version === 2)) {
    await page.locator('button:visible').filter({ hasText: exactText('צור הצעת מחיר') }).first().evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(3000)
    quotes = await listQuotes(token, e3._id)
  } else log('   quote 2 already exists')
  let q2 = quotes.find((q) => q.version === 2)
  expect(q2, 'quote version 2 exists').toBeTruthy()
  if (!q2!.sentAt) {
    await page.evaluate(() => {
      ;(window as unknown as { open: unknown }).open = () => null
    })
    await page.locator('[aria-label="שליחה בוואטסאפ"]').first().evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(3000)
    quotes = await listQuotes(token, e3._id)
    q2 = quotes.find((q) => q.version === 2)
  }
  await shot(page, '03-e3-quote-panel')
  extras.quotePanel = flat(await page.locator('body').innerText()).match(/גרסה 2 · [^ ]+ · ₪[\d,]+ · [^ ]+ [^ ]+( [^ ]+)?/)?.[0] ?? null
  const stranger = await browser.newContext({ locale: 'he-IL', timezoneId: 'Asia/Jerusalem', baseURL: APP })
  const sp = await stranger.newPage()
  await sp.goto(`/q/${q2!.token}`)
  await sp.getByText('סה״כ לתשלום').first().waitFor({ timeout: 20_000 })
  const cq = flat(await sp.locator('body').innerText())
  await sp.screenshot({ path: join(EVIDENCE, '04-e3-client-quote-v2.png'), fullPage: true })
  readings['CT-D10-18'] = cq.match(/סה״כ לתשלום ₪?([\d,]+(?:\.\d+)?)/)?.[1] ? `₪${cq.match(/סה״כ לתשלום ₪?([\d,]+(?:\.\d+)?)/)![1]}` : null
  readings['CT-D10-19'] = cq.match(/מע״מ \(18%\) (₪[\d,]+(?:\.\d+)?)/)?.[1] ?? null
  readings['CT-D10-20'] = cq.match(/סה״כ לפני מע״מ (₪[\d,]+(?:\.\d+)?)/)?.[1] ?? null
  extras.strangerSeesCostOrProfit = /רווח|עלות מזון|עלות צוות|עלות כוללת/.test(cq)
  await stranger.close()
  const all = await listQuotes(token, e3._id)
  readings['CT-D10-21'] = all.length ? `version ${all[0].version} (the quote of version ${all[all.length - 1].version} stays)` : null

  log('3. E3: second payment 10,000 paid today')
  e3 = await getEvent(token, E3_NAME)
  if (!(e3.payments ?? []).some((p) => p.amount === 10000)) {
    await openEvent(page, e3._id)
    await clickButton(page, 'תשלומים', true)
    await page.waitForTimeout(800)
    await clickButton(page, 'הוסף תשלום', true)
    await page.waitForTimeout(600)
    await page.getByRole('textbox', { name: 'סכום', exact: true }).last().fill('10000')
    await typeDate(page.getByRole('textbox', { name: 'שולם בתאריך', exact: true }).last(), todayText)
    await page.waitForTimeout(500)
    await clickButton(page, 'שמור')
    await page.waitForTimeout(2500)
  } else log('   payment 10,000 already stored')
  await openEvent(page, e3._id)
  readings['CT-D10-22'] = await readPaymentsPanel(page)
  await shot(page, '05-e3-payments')

  log('4. E6: "לא נסגר", reason "אחר" with the text "הלקוח ביטל"')
  let e6 = await getEvent(token, E6_NAME)
  if (e6.stage !== 'not_closed') {
    await openEvent(page, e6._id)
    await clickButton(page, 'לא נסגר')
    await page.waitForTimeout(800)
    await page.locator('label').filter({ hasText: exactText('אחר') }).first().evaluate((el) => (el as HTMLElement).click())
    await page.getByRole('textbox', { name: 'פרטים נוספים (לא חובה)' }).fill('הלקוח ביטל')
    await page.waitForTimeout(400)
    await shot(page, '06-e6-lost-dialog')
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].filter((x) => x.textContent?.trim() === 'שמור' && (x as HTMLElement).offsetParent)
      ;(b[b.length - 1] as HTMLElement).click()
    })
    await page.waitForTimeout(2500)
  } else log('   E6 already "לא נסגר"')
  e6 = await getEvent(token, E6_NAME)
  expect(e6.stage, 'E6 is "לא נסגר"').toBe('not_closed')
  await openEvent(page, e6._id)
  const hdr = flat(await page.locator('body').innerText())
  const reason = hdr.match(/לא נסגר (אחר · [^ ]+(?: [^ ]+)?)/)?.[1] ?? ''
  readings['CT-D10-23'] = `${/לא נסגר/.test(hdr) ? 'לא נסגר' : null} (${reason})`
  await shot(page, '07-e6-not-closed')

  log('5. waste page: tomatoes 5 (התקלקל), onion 2, potatoes 4 (אחר)')
  const startOfToday = new Date(new Date().setHours(0, 0, 0, 0)).getTime()
  const wasteToday = ((await call('GET', `/waste?from=${startOfToday}&to=${Date.now() + 86_400_000}`, { token })).data as WasteEntry[]) ?? []
  const had = (n: string): boolean => wasteToday.some((w) => w.itemName === n && !w.voidedAt)
  await page.goto('/inventory/waste')
  await page.waitForTimeout(2500)
  for (const [name, qty, reasonText] of [['עגבניות', '5', 'התקלקל'], ['בצל', '2', 'אחר'], ['תפוחי אדמה', '4', 'אחר']] as const) {
    if (had(name)) log(`   waste ${name} already logged today`)
    else await logWaste(page, name, qty, reasonText)
  }
  await page.waitForTimeout(800)
  await shot(page, '08-waste-today')
  const wt = flat(await page.locator('body').innerText())
  const rep = wt.split('הנזרקים ביותר')[1] ?? ''
  const cost = (n: string): string | null => rep.match(new RegExp(`${n} הסיבה הנפוצה: [^₪]*(₪[\\d,.]+)`))?.[1] ?? null
  readings['CT-D10-24'] = cost('עגבניות')
  readings['CT-D10-25'] = cost('בצל')
  readings['CT-D10-26'] = cost('תפוחי אדמה')
  readings['CT-D10-27'] = wt.match(/עלות כוללת: (₪[\d,.]+ לפי מחירים של היום)/)?.[1] ?? null
  extras.wasteReport = wt.split('פסולת היום')[1]?.slice(0, 700) ?? null

  log('6. onion stock on the target-quantities page')
  await page.goto('/inventory/par')
  await page.getByPlaceholder(/חיפוש/).first().waitFor()
  await page.getByPlaceholder(/חיפוש/).first().fill('בצל')
  await page.waitForTimeout(1500)
  const par = flat(await page.locator('body').innerText())
  readings['CT-D10-28'] = par.match(/שם יעד במלאי חסר בצל ק"ג (\d+(?:\.\d+)?) ק"ג/)?.[1] ? `${par.match(/שם יעד במלאי חסר בצל ק"ג (\d+(?:\.\d+)?) ק"ג/)![1]} ק"ג` : null
  await shot(page, '09-par-onion')

  log('7. events calendar, January 2027')
  await page.goto('/events-calendar?view=month&date=2027-01-16')
  await page.waitForTimeout(2500)
  const cal = flat(await page.locator('body').innerText())
  const grid = cal.slice(cal.indexOf('שבת') + 3)
  const onDay: Record<string, string[]> = {}
  let day = ''
  const names = E_LABELS.map(([n]) => n).sort((a, b) => b.length - a.length)
  const tokens = [...grid.matchAll(new RegExp(`(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})|\\b(\\d{1,2})\\b`, 'g'))]
  let afterFirstOfMonth = false
  for (const t of tokens) {
    if (t[2]) {
      if (t[2] === '1' && !afterFirstOfMonth) afterFirstOfMonth = true
      day = t[2]
    } else if (afterFirstOfMonth) {
      const label = E_LABELS.find(([n]) => n === t[1])![1]
      ;(onDay[day] ??= []).push(label)
    }
  }
  extras.calendarByDay = onDay
  const shown = new Set(Object.values(onDay).flat())
  const parts = Object.entries(onDay).sort((a, b) => Number(a[0]) - Number(b[0])).map(([dd, ev]) => `${ev.sort().join(' and ')} on ${p2(Number(dd))}/01`)
  readings['CT-D10-29'] = `${parts.join('; ')}${shown.has('E6') ? '; E6 shown' : '; E6 (13/01) not shown as an open event'}`
  await shot(page, '10-calendar-jan')

  log('8. staff look (observation): what the kitchen lead sees and may change')
  try {
    const ctx = await browser.newContext({ baseURL: APP, locale: 'he-IL', viewport: { width: 1280, height: 900 } })
    const st = await ctx.newPage()
    await signIn(st, STAFF)
    const staff: Record<string, unknown> = {}
    for (const [label, ev] of [['E3', e3], ['E6', e6]] as const) {
      await st.goto(`/menu-intelligence/${ev._id}`)
      await st.waitForTimeout(3500)
      const t = flat(await st.locator('body').innerText())
      await st.screenshot({ path: join(EVIDENCE, `11-staff-${label.toLowerCase()}.png`), fullPage: true })
      staff[label] = { shekel: t.match(/₪[\d,.]+/g) ?? [], labels: ['סגירת אירוע', 'תשלומים', 'עלות כוללת', 'הכנסה כוללת', 'מרווח ביטחון', 'הצעת מחיר ללקוח'].filter((l) => t.includes(l)) }
    }
    await st.goto('/inventory/waste')
    await st.waitForTimeout(3000)
    const w = flat(await st.locator('body').innerText())
    staff.waste = { shekel: w.match(/₪[\d,.]+/g) ?? [], entriesVisible: /בצל/.test(w) }
    await st.goto('/dashboard?tab=metadata')
    await st.waitForTimeout(3000)
    // observation only (nothing is saved here): is the add box of the dish-type card enabled for staff? (F-077)
    staff.metadataAddEnabled = await st.locator('input[placeholder="הוסף סוגי מנות..."]').isEnabled().catch(() => null)
    writeFileSync(join(EVIDENCE, 'staff-look.json'), JSON.stringify(staff, null, 2))
    await ctx.close()
  } catch (e) {
    log(`   staff look skipped: ${String(e).slice(0, 120)}`)
  }

  writeFileSync(join(EVIDENCE, 'readings.json'), JSON.stringify(readings, null, 2))
  const results = compare(parseTruth(readFileSync(TRUTH, 'utf8')).filter((x) => x.id.includes('-D10-')), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results, extras }, null, 2))
  writeFileSync(join(EVIDENCE, 'script-network.json'), JSON.stringify(traffic, null, 2))
  const bad = results.filter((x) => x.result !== 'pass')
  for (const x of bad) console.log(`${x.result.toUpperCase()} ${x.id}: expected "${x.expected}" shown "${x.shown ?? ''}" ${x.why}`)
  console.log(`READINESS ct-d10: pass=${results.filter((x) => x.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  expect(
    bad.filter((x) => x.result === 'fail' && !KNOWN_APP_FAILS.includes(x.id)),
    'every day-10 number matches the truth file',
  ).toEqual([])
})
