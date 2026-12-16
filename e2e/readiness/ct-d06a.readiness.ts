// Readiness run (plan 912) — catering, diary day 6 FIRST HALF (Fri 08/01/2027): three more events (E5, E4, E6) with their
// quotes, then the edited event E2 (160 guests, 8 waiters) with quote version 2.
// (Deposits and the stock count are CT-D06b.) Continues on the SCRIPT business of ct-d01 (suffix 912301): no sign-up.
// READINESS_OWNER=rdct_yael plays the same screens on the hand-played business (the "assist" run).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts ct-d06a
//
// Env: READINESS_OWNER (default rdct_yael_912301), READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE,
//      READINESS_SKIP_AI=1 (accepted; this half makes NO real AI call at all),
//      READINESS_SKIP_EDIT=1 (the E2 edit is a client choice played by hand: the script leaves E2 alone).
// Passwords only through lib/secrets.ts. Every step that creates something first checks whether it exists.
//
// Drift followed on purpose (each is a finding in the readiness findings folder):
//   - F-045: the own serving style "בופה / משפחתי" (day 5) is used by E4;
//   - F-047: the dish picker cannot find the own dish "מוס שוקולד": it is renamed for the adds and renamed back;
//   - F-026: the course gets a category name before the first save;
//   - the quotes are "sent" with the WhatsApp button (window.open is stubbed: nothing leaves the machine).
import { test, expect, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, parseTruth } from './lib/truth'
import { clickOption, exactText, log, recipeId, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdct_yael_912301'
const EVIDENCE = process.env.READINESS_EVIDENCE || join(READINESS_DIR, 'evidence', 'CT-D06a', 'script-run-evidence')
const TRUTH = process.env.READINESS_TRUTH || join(READINESS_DIR, 'truth', 'catering.md')
const SKIP_EDIT = process.env.READINESS_SKIP_EDIT === '1'
const STYLE_BUFFET = 'בופה / משפחתי'
const STYLE_PLATED = 'מנות / קורסים'
const MOUSSE_TMP = 'קינוח - מוס שוקולד'
const E2_NAME = 'ארוחת ערב חברה - מפעלי הגליל'
const E4_VENUE = 'בית משפחת אדרי - רעננה'

interface Spec {
  key: 'E5' | 'E4' | 'E6'
  name: string
  client: string
  phone: string
  date: string
  guests: string
  type: string
  style: string
  dishes: string[]
  price: string
  extra: string
  chefs: string
  helpers: [string, string] // count, hours
  waiters: [string, string]
  venue?: string
}
const SPECS: Spec[] = [
  { key: 'E5', name: 'קבלת פנים - חברת נובה', client: 'חברת נובה', phone: '03-5559876', date: '11/01/2027', guests: '80', type: 'מסיבה', style: STYLE_PLATED, dishes: ['סלט ירקות קצוץ', 'צלי כתף בקר', 'מוס שוקולד'], price: '190', extra: '600', chefs: '1', helpers: ['2', '6'], waiters: ['4', '5'] },
  { key: 'E4', name: 'בר מצווה - משפחת אדרי', client: 'משפחת אדרי', phone: '054-7776655', date: '15/01/2027', guests: '104', type: 'פרטי', style: STYLE_BUFFET, dishes: ['סלט ירקות קצוץ', 'חזה עוף ברוטב עגבניות', 'אורז לבן להגשה', 'מוס שוקולד'], price: '230', extra: '1200', chefs: '1', helpers: ['3', '8'], waiters: ['6', '6'], venue: E4_VENUE },
  { key: 'E6', name: 'יום גיבוש - מרכז רפואי הדר', client: 'מרכז רפואי הדר', phone: '04-6001122', date: '13/01/2027', guests: '140', type: 'מסיבה', style: STYLE_PLATED, dishes: ['סלט ירקות קצוץ', 'חזה עוף ברוטב עגבניות', 'מוס שוקולד'], price: '120', extra: '700', chefs: '1', helpers: ['2', '6'], waiters: ['6', '5'] },
]

interface EventDoc {
  _id: string
  name?: string
  stage?: string
  guestCount?: number
  pricePerGuest?: number
  servingTypeSnapshot?: { name?: string; coefficient?: number }
  sections?: Array<{ items?: unknown[] }>
  labour?: Array<{ roleName?: string; count?: number; hours?: number }>
}
interface Quote {
  _id: string
  token: string
  version: number
  sentAt?: number
  snapshot?: { total?: number }
}

async function signIn(page: Page): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(OWNER)
  await page.locator('#auth-password').fill(readinessPassword(OWNER))
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
}

async function pickOption(page: Page, text: string): Promise<void> {
  const option = page.locator('[role=option]').filter({ hasText: exactText(text) }).first()
  await option.waitFor({ state: 'attached', timeout: 10_000 })
  await option.evaluate((el) => (el as HTMLElement).click())
}

function meterValue(text: string, label: string): string | null {
  const m = text.match(new RegExp(`${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(-?₪?[\\d,]+(?:\\.\\d+)?%?)`))
  return m ? m[1] : null
}

async function renameDish(page: Page, id: string, name: string): Promise<void> {
  await page.goto(`/recipe-builder/${id}`)
  const box = page.getByRole('textbox', { name: 'שם המנה...' })
  await box.waitFor()
  await page.waitForTimeout(2800)
  await box.fill(name)
  await box.press('Tab')
  // the app answers "אנא המתן לסיום האימות" (wait for the validation) when saved right after a change: wait, retry
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(3500)
    await page.getByRole('button', { name: 'שמור מנה' }).click()
    await page.waitForTimeout(1500)
    const confirm = page.getByRole('button', { name: 'אשר', exact: true })
    await confirm.waitFor({ state: 'visible', timeout: 2000 }).then(() => confirm.click()).catch(() => undefined)
    if (await page.waitForURL(/\/recipe-book/, { timeout: 4000 }).then(() => true, () => false)) break
  }
  await page.waitForURL(/\/recipe-book/, { timeout: 15_000 })
}

async function getEvents(token: string): Promise<EventDoc[]> {
  return (await call('GET', '/data/menuEvents', { token })).data as EventDoc[]
}

async function saveEvent(page: Page): Promise<void> {
  await page.locator('button:visible').filter({ hasText: exactText('שמור תפריט') }).first().evaluate((el) => (el as HTMLElement).click())
  await page.waitForURL(/\/menu-library/, { timeout: 20_000 })
}

async function openEvent(page: Page, id: string): Promise<void> {
  await page.goto(`/menu-intelligence/${id}`)
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(3000)
}

/** Opens every dish row's numbers, reads the rows (food cost, portions, per portion), the coefficient boxes and the meter. */
async function readEvent(page: Page): Promise<{
  rows: Array<{ food: string; portions: string; per: string } | null>
  coef: string | null
  meter: Record<string, string | null>
}> {
  await page.evaluate(() => document.querySelectorAll('[aria-label="הצג נתוני מנה"]').forEach((b) => (b as HTMLElement).click()))
  await page.waitForTimeout(1500)
  const flat = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  const re = /([^₪]*?) ₪? ?עלות מזון \(₪\) ?([\d.,]+) ?כמות מנות ?\d+ ?מקדם המנה ?מנות לאירוע: ?(\d+) ?עלות למנה ?(₪[\d.,]+)/g
  const rows: Array<{ name: string; food: string; portions: string; per: string }> = []
  let m: RegExpExecArray | null
  while ((m = re.exec(flat))) rows.push({ name: m[1], food: m[2], portions: m[3], per: m[4] })
  const coef = (await page.locator('input').evaluateAll((els) => (els as HTMLInputElement[]).map((e) => e.value).filter((v) => /^[01]\.\d+$/.test(v))))[0] ?? null
  const meter: Record<string, string | null> = {
    cost: meterValue(flat, 'עלות כוללת'),
    revenue: meterValue(flat, 'הכנסה כוללת'),
    net: meterValue(flat, 'הכנסה ללא מע״מ'),
    vat: meterValue(flat, 'מע״מ (18%)'),
    labour: meterValue(flat, 'עלות צוות'),
    perGuest: meterValue(flat, 'רווח לאורח'),
    pct: meterValue(flat, 'אחוז רווח'),
    min: meterValue(flat, 'מחיר מינימום לאורח, כולל מע״מ'),
    short: flat.match(/חסר ₪[\d.,]+ לאורח/)?.[0] ?? null,
    margin: flat.match(/מומלץ להוסיף (₪[\d,.]+) מרווח ביטחון/)?.[1] ?? null,
  }
  return { rows: rows.map((r) => ({ food: r.food, portions: r.portions, per: r.per })), coef, meter }
}

const listQuotes = async (token: string, eventId: string): Promise<Quote[]> =>
  ((await call('GET', `/events/${eventId}/quotes`, { token })).data as Quote[]).slice().sort((a, b) => b.version - a.version)

/** Make sure quote version `version` exists (create when missing) and is sent with the WhatsApp button; returns it. */
async function quoteAndSend(page: Page, token: string, eventId: string, version: number): Promise<Quote> {
  let quotes = await listQuotes(token, eventId)
  if (!quotes.some((q) => q.version === version)) {
    await page.locator('button:visible').filter({ hasText: exactText('צור הצעת מחיר') }).first().evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(3000)
    quotes = await listQuotes(token, eventId)
  }
  let q = quotes.find((x) => x.version === version)
  expect(q, `quote version ${version} exists`).toBeTruthy()
  if (!q!.sentAt) {
    await page.evaluate(() => {
      ;(window as unknown as { open: unknown }).open = () => null
    })
    await page.locator('[aria-label="שליחה בוואטסאפ"]').first().evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(3000)
    quotes = await listQuotes(token, eventId)
    q = quotes.find((x) => x.version === version)
  }
  return q!
}

async function readClientQuote(page: Page, token: string, name: string): Promise<{ total: string | null; vat: string | null; net: string | null; flat: string }> {
  await page.goto(`/q/${token}`)
  await page.getByText('סה״כ לתשלום').first().waitFor({ timeout: 20_000 })
  const flat = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  await shot(page, name)
  return {
    total: flat.match(/סה״כ לתשלום ₪?([\d,]+(?:\.\d+)?)/)?.[1] ? `₪${flat.match(/סה״כ לתשלום ₪?([\d,]+(?:\.\d+)?)/)![1]}` : null,
    vat: flat.match(/מע״מ \(18%\) (₪[\d,]+(?:\.\d+)?)/)?.[1] ?? null,
    net: flat.match(/סה״כ לפני מע״מ (₪[\d,]+(?:\.\d+)?)/)?.[1] ?? null,
    flat,
  }
}

const isBuilt = (e: EventDoc, s: Spec): boolean =>
  (e.sections ?? []).flatMap((x) => x.items ?? []).length >= s.dishes.length && e.pricePerGuest === Number(s.price) && (e.labour ?? []).length >= 3

test('CT day 6 (first half): E5, E4, E6 with quotes, E2 edited with quote 2 (script business of day 1)', async ({ page, browser }) => {
  test.setTimeout(2_400_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  page.on('dialog', (d) => d.accept().catch(() => undefined))
  const readings: Record<string, string | null> = {}
  const notes: Record<string, unknown> = {}

  log('0. sign in')
  const session = await login(OWNER, readinessPassword(OWNER))
  const token = session.data.token as string
  expect(token, `${OWNER} can log in`).toBeTruthy()
  await signIn(page)

  log('1. clients and the venue')
  const clients = (await call('GET', '/data/clients', { token })).data as Array<{ name?: string }>
  for (const s of SPECS) {
    if (clients.some((c) => c.name === s.client)) continue
    await page.goto('/clients')
    await page.getByRole('button', { name: 'הוסף לקוח חדש' }).click()
    await page.getByRole('textbox', { name: 'שם לקוח' }).fill(s.client)
    await page.getByRole('textbox', { name: 'טלפון לקוח' }).fill(s.phone)
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await expect(page.getByRole('link', { name: s.client }).first()).toBeVisible({ timeout: 15_000 })
  }
  const venues = (await call('GET', '/data/venues', { token })).data as Array<{ nameHebrew?: string }>
  if (!venues.some((v) => v.nameHebrew === E4_VENUE)) {
    await page.goto('/venues/add')
    await page.getByRole('textbox', { name: 'שם', exact: true }).fill(E4_VENUE)
    await page.getByRole('textbox', { name: 'כתובת' }).fill('רעננה')
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForURL(/\/venues\/list/, { timeout: 15_000 })
  }

  log('2. the three events: inquiry dialog, then the event page')
  let events = await getEvents(token)
  for (const s of SPECS) {
    let ev = events.find((e) => e.name === s.name)
    if (!ev) {
      await page.goto('/menu-library')
      await page.waitForTimeout(1500)
      await page.locator('button:visible').filter({ hasText: 'פנייה חדשה' }).first().evaluate((el) => (el as HTMLElement).click())
      const picker = page.getByRole('combobox', { name: 'שם או טלפון' })
      await picker.click()
      await picker.pressSequentially(s.client, { delay: 25 })
      await clickOption(page, new RegExp(`^\\s*${s.client}\\s*·`))
      await page.locator('#inquiry-event-name').fill(s.name)
      await page.locator('#inquiry-date').fill(s.date)
      await page.locator('#inquiry-guests').fill(s.guests)
      await page.getByRole('textbox', { name: 'סוג אירוע' }).click()
      await clickOption(page, exactText(s.type))
      await shot(page, `01-${s.key}-inquiry-dialog`)
      await page.getByRole('button', { name: 'שמור', exact: true }).click()
      await page.waitForTimeout(3000)
      events = await getEvents(token)
      ev = events.find((e) => e.name === s.name)
    }
    expect(ev, `${s.key} exists`).toBeTruthy()
  }
  const toBuild = SPECS.filter((s) => !isBuilt(events.find((e) => e.name === s.name)!, s))
  if (toBuild.length) {
    const mousseId = await recipeId(token, 'מוס שוקולד')
    expect(mousseId, 'the mousse dish exists').not.toBeNull()
    await renameDish(page, mousseId!, MOUSSE_TMP)
    for (const s of toBuild) {
      const ev = events.find((e) => e.name === s.name)!
      await openEvent(page, ev._id)
      await page.locator('#menu-focus-servingType').evaluate((el) => (el as HTMLElement).click())
      await pickOption(page, s.style)
      if (s.venue) {
        await page.getByRole('textbox', { name: 'בחר אתר' }).click()
        await pickOption(page, s.venue)
      }
      await page.getByText('+ הוסף קורס').first().click()
      await page.getByRole('button', { name: 'לחץ לבחור קטגוריה' }).click()
      await pickOption(page, 'מנות עיקריות')
      await page.getByText('+ הוסף מנה').first().click()
      for (const dish of s.dishes) {
        const name = dish === 'מוס שוקולד' ? MOUSSE_TMP : dish
        const combo = page.getByRole('combobox', { name: 'חפש מנה או הכנה...' }).first()
        await combo.click()
        await combo.pressSequentially(name, { delay: 25 })
        await pickOption(page, name)
        await page.waitForTimeout(1500)
      }
      await page.getByRole('spinbutton', { name: /מחיר לאורח ללקוח/ }).fill(s.price)
      await page.getByRole('spinbutton', { name: 'עלויות נוספות' }).fill(s.extra)
      for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'הוספת תפקיד' }).last().click()
      const roleButtons = (): ReturnType<Page['locator']> => page.locator('button[aria-haspopup=listbox]').filter({ hasText: /^\s*שף\s*$/ })
      await roleButtons().nth(1).click()
      await pickOption(page, 'עוזר מטבח')
      await roleButtons().nth(1).click()
      await pickOption(page, 'מלצר')
      const counts = page.getByRole('spinbutton', { name: 'כמות' })
      const hours = page.getByRole('spinbutton', { name: 'שעות' })
      await counts.nth(0).fill(s.chefs)
      await counts.nth(1).fill(s.helpers[0])
      await hours.nth(0).fill(s.helpers[1])
      await counts.nth(2).fill(s.waiters[0])
      await hours.nth(1).fill(s.waiters[1])
      await page.keyboard.press('Tab')
      await shot(page, `02-${s.key}-before-save`)
      await saveEvent(page)
    }
    await renameDish(page, mousseId!, 'מוס שוקולד')
    events = await getEvents(token)
  } else log('   all three events already built')

  log('3. read each saved event, quote version 1, send it, read the client page')
  const rowsOf = (r: Awaited<ReturnType<typeof readEvent>>, i: number): string | null => (r.rows[i] ? `₪${r.rows[i]!.food} · ${r.rows[i]!.per}` : null)
  for (const s of SPECS) {
    const ev = events.find((e) => e.name === s.name)!
    await openEvent(page, ev._id)
    const r = await readEvent(page)
    await shot(page, `03-${s.key}-saved`)
    const q = await quoteAndSend(page, token, ev._id, 1)
    const c = await readClientQuote(page, q.token, `04-${s.key}-client-quote`)
    if (s.key === 'E5') {
      Object.assign(readings, {
        'CT-D06-01': r.rows[0]?.portions ?? null, 'CT-D06-02': r.meter.cost, 'CT-D06-03': r.meter.revenue, 'CT-D06-04': r.meter.net,
        'CT-D06-05': r.meter.vat, 'CT-D06-06': r.meter.labour, 'CT-D06-07': r.meter.perGuest, 'CT-D06-08': r.meter.pct,
        'CT-D06-09': r.meter.min, 'CT-D06-10': r.meter.margin, 'CT-D06-11': c.total, 'CT-D06-12': c.vat, 'CT-D06-13': c.net,
      })
    } else if (s.key === 'E4') {
      Object.assign(readings, {
        'CT-D06-14': r.rows[0]?.portions ?? null, 'CT-D06-15': r.coef,
        'CT-D06-16': rowsOf(r, 0), 'CT-D06-17': rowsOf(r, 1), 'CT-D06-18': rowsOf(r, 2), 'CT-D06-19': rowsOf(r, 3),
        'CT-D06-20': r.meter.cost, 'CT-D06-21': r.meter.revenue, 'CT-D06-22': r.meter.net, 'CT-D06-23': r.meter.vat,
        'CT-D06-24': r.meter.labour, 'CT-D06-25': r.meter.perGuest, 'CT-D06-26': r.meter.pct, 'CT-D06-27': r.meter.min,
        'CT-D06-28': r.meter.margin, 'CT-D06-29': c.total, 'CT-D06-30': c.vat, 'CT-D06-31': c.net,
      })
    } else {
      Object.assign(readings, {
        'CT-D06-32': r.rows[0]?.portions ?? null, 'CT-D06-33': r.meter.cost, 'CT-D06-34': r.meter.revenue, 'CT-D06-35': r.meter.net,
        'CT-D06-36': r.meter.vat, 'CT-D06-37': r.meter.labour, 'CT-D06-38': r.meter.perGuest, 'CT-D06-39': r.meter.pct,
        'CT-D06-40': r.meter.min, 'CT-D06-41': r.meter.margin, 'CT-D06-42': c.total, 'CT-D06-43': c.vat, 'CT-D06-44': c.net,
      })
    }
  }

  if (!SKIP_EDIT) {
    log('4. E2: 120 -> 160 guests and 6 -> 8 waiters, save')
    const e2 = events.find((e) => e.name === E2_NAME)
    expect(e2, 'E2 exists (day 5)').toBeTruthy()
    const waiters = (e2!.labour ?? []).find((l) => l.roleName === 'מלצר')
    if (e2!.guestCount !== 160 || waiters?.count !== 8) {
      await openEvent(page, e2!._id)
      await shot(page, '05-e2-before-edit')
      await page.locator('#menu-focus-guestCount').fill('160')
      await page.getByRole('spinbutton', { name: 'כמות' }).nth(2).fill('8')
      await page.keyboard.press('Tab')
      await page.waitForTimeout(800)
      await shot(page, '06-e2-edited-before-save')
      await saveEvent(page)
    } else log('   E2 already edited')
    events = await getEvents(token)
    const e2b = events.find((e) => e.name === E2_NAME)!
    await openEvent(page, e2b._id)
    const r = await readEvent(page)
    await shot(page, '07-e2-edited-saved')
    const q2 = await quoteAndSend(page, token, e2b._id, 2)
    const all = await listQuotes(token, e2b._id)
    notes.e2QuoteVersions = all.map((q) => q.version)
    // the client page as a stranger (a context with no sign-in)
    const stranger = await browser.newContext({ locale: 'he-IL', timezoneId: 'Asia/Jerusalem', baseURL: process.env.E2E_APP_URL || 'http://localhost:4202' })
    const sp = await stranger.newPage()
    const c = await readClientQuote(sp, q2.token, '08-e2-client-quote-stranger')
    notes.strangerSeesCostOrProfit = /רווח|עלות מזון|עלות צוות|עלות כוללת/.test(c.flat)
    notes.strangerValidity = c.flat.match(/ההצעה בתוקף עד [\d.]+/)?.[0] ?? null
    await stranger.close()
    Object.assign(readings, {
      'CT-D06-45': r.rows[0]?.portions ?? null, 'CT-D06-46': r.coef,
      'CT-D06-47': rowsOf(r, 0), 'CT-D06-48': rowsOf(r, 1), 'CT-D06-49': rowsOf(r, 2),
      'CT-D06-50': r.meter.cost, 'CT-D06-51': r.meter.revenue, 'CT-D06-52': r.meter.net, 'CT-D06-53': r.meter.vat,
      'CT-D06-54': r.meter.labour, 'CT-D06-55': r.meter.perGuest, 'CT-D06-56': r.meter.pct, 'CT-D06-57': r.meter.min,
      'CT-D06-58': r.meter.margin, 'CT-D06-59': c.total, 'CT-D06-60': c.vat, 'CT-D06-61': c.net,
      'CT-D06-62': all.length ? `version ${all[0].version} (the 120-guest quote stays as version ${all[all.length - 1].version})` : null,
    })
  }

  const mine = parseTruth(readFileSync(TRUTH, 'utf8')).filter((r) => {
    const n = Number(r.id.slice(-2))
    return /-D06-\d\d$/.test(r.id) && n >= 1 && n <= (SKIP_EDIT ? 44 : 62)
  })
  const results = compare(mine, readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, notes, results }, null, 2))
  const bad = results.filter((r) => r.result !== 'pass' && r.result !== 'rule-missing')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS ct-d06a: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  expect(bad, 'every first-half day-6 number matches the truth file').toEqual([])
})
