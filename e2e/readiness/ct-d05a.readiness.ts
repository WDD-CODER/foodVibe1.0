// Readiness run (plan 912) — catering, diary day 5 FIRST HALF (Thu 07/01/2027): E3's price and quote, then E1 with its quote.
// (E2, the AI menu idea, menu design and the text menu are CT-D05b.)
// Continues on the SCRIPT business of ct-d01 (suffix 912301): no sign-up. READINESS_OWNER=rdct_yael plays the same screens
// on the hand-played business (the "assist" run).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts ct-d05a
//
// Env: READINESS_OWNER (default rdct_yael_912301), READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE,
//      READINESS_SKIP_AI=1 (accepted; this half makes NO real AI call at all).
// Passwords only through lib/secrets.ts. Every step that creates something first checks whether it exists.
//
// Drift followed on purpose (each is a finding in the readiness findings folder):
//   - F-045: the only buffet style has coefficient 1. The owner adds her own serving style "בופה / משפחתי" on the
//     metadata page (dialog, then the multiplier box 1.1, save) and E3 and E1 use it;
//   - F-047: the dish picker cannot find the own dish "מוס שוקולד": it is renamed for the add and renamed back;
//   - F-026: the course gets a category name before the first save;
//   - the quote is "sent" with the WhatsApp button (window.open is stubbed: nothing leaves the machine).
import { test, expect, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, parseTruth } from './lib/truth'
import { clickOption, exactText, log, recipeId, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdct_yael_912301'
const EVIDENCE = process.env.READINESS_EVIDENCE || join(READINESS_DIR, 'evidence', 'CT-D05a', 'script-run-evidence')
const TRUTH = process.env.READINESS_TRUTH || join(READINESS_DIR, 'truth', 'catering.md')
const STYLE = 'בופה / משפחתי'
const E3_NAME = 'חתונה - נועה ואיתי'
const E1_NAME = 'כנס רבעוני - טק-און'
const E1_CLIENT = 'טק-און בע"מ'
const E1_PHONE = '03-5551234'
const E1_VENUE = 'מרכז הכנסים אקספו - תל אביב'
const E1_DISHES = ['סלט ירקות קצוץ', 'חזה עוף ברוטב עגבניות', 'אורז לבן להגשה', 'מוס שוקולד']
const MOUSSE_TMP = 'קינוח - מוס שוקולד'

interface EventDoc {
  _id: string
  name?: string
  stage?: string
  pricePerGuest?: number
  servingTypeSnapshot?: { name?: string; coefficient?: number }
  sections?: Array<{ items?: unknown[] }>
  labour?: unknown[]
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

/** Create quote version 1 (once) and send it with the WhatsApp button (once); returns the quote. */
async function quoteAndSend(page: Page, token: string, eventId: string): Promise<Quote> {
  const list = async (): Promise<Quote[]> => (await call('GET', `/events/${eventId}/quotes`, { token })).data as Quote[]
  let quotes = await list()
  if (quotes.length === 0) {
    await page.locator('button:visible').filter({ hasText: exactText('צור הצעת מחיר') }).first().evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(3000)
    quotes = await list()
  }
  expect(quotes.length, 'quote version 1 exists').toBeGreaterThan(0)
  if (!quotes[0].sentAt) {
    await page.evaluate(() => {
      ;(window as unknown as { open: unknown }).open = () => null
    })
    await page.locator('[aria-label="שליחה בוואטסאפ"]').first().evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(3000)
    quotes = await list()
  }
  return quotes[0]
}

async function readClientQuote(page: Page, token: string, name: string): Promise<{ total: string | null; vat: string | null; net: string | null }> {
  await page.goto(`/q/${token}`)
  await page.getByText('סה״כ לתשלום').first().waitFor({ timeout: 20_000 })
  const flat = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  await shot(page, name)
  return {
    total: flat.match(/סה״כ לתשלום ₪?([\d,]+(?:\.\d+)?)/)?.[1] ? `₪${flat.match(/סה״כ לתשלום ₪?([\d,]+(?:\.\d+)?)/)![1]}` : null,
    vat: flat.match(/מע״מ \(18%\) (₪[\d,]+(?:\.\d+)?)/)?.[1] ?? null,
    net: flat.match(/סה״כ לפני מע״מ (₪[\d,]+(?:\.\d+)?)/)?.[1] ?? null,
  }
}

test('CT day 5 (first half): E3 price + quote, E1 with quote (script business of day 1)', async ({ page }) => {
  test.setTimeout(1_500_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  page.on('dialog', (d) => d.accept().catch(() => undefined))
  const readings: Record<string, string | null> = {}
  const recheck: Record<string, string | null> = {}

  log('0. sign in')
  const session = await login(OWNER, readinessPassword(OWNER))
  const token = session.data.token as string
  expect(token, `${OWNER} can log in`).toBeTruthy()
  await signIn(page)

  log('1. F-045 owner path: an own serving style with multiplier 1.1')
  const terms = JSON.stringify((await call('GET', '/data/taxonomyTerms', { token })).data)
  if (!terms.includes(STYLE)) {
    await page.goto('/dashboard?tab=metadata')
    await page.getByRole('button', { name: 'הוסף סוג תפריט' }).waitFor()
    await page.waitForTimeout(1500)
    await page.getByRole('button', { name: 'הוסף סוג תפריט' }).click()
    await page.getByRole('textbox', { name: 'סגנון הגשה' }).fill(STYLE)
    await page.locator('button:enabled:visible').filter({ hasText: exactText('שמור') }).last().click()
    await page.waitForTimeout(2500)
    const own = page.locator('input[aria-label="מקדם"]:not([disabled])').last()
    await own.fill('1.1')
    await own.press('Tab')
    await page.locator('button:enabled:visible').filter({ hasText: exactText('שמור') }).first().click()
    await page.waitForTimeout(2500)
  } else log('   style already exists')
  await shot(page, '01-metadata')

  log('2. E3: switch to the new style, re-read the day-4 rows (price 200), then price 240, save')
  let e3 = (await getEvents(token)).find((e) => e.name === E3_NAME)
  expect(e3, 'E3 exists (day 4)').toBeTruthy()
  if (e3!.servingTypeSnapshot?.name !== STYLE || e3!.pricePerGuest !== 240) {
    await openEvent(page, e3!._id)
    if (e3!.servingTypeSnapshot?.name !== STYLE) {
      await page.locator('#menu-focus-servingType').evaluate((el) => (el as HTMLElement).click())
      await pickOption(page, STYLE)
      await page.waitForTimeout(1500)
      if (e3!.pricePerGuest === 200) {
        await shot(page, '02-e3-price200')
        const r200 = await readEvent(page)
        for (let i = 0; i < 6; i++) recheck[`CT-D04-0${3 + i}`] = r200.rows[i] ? `₪${r200.rows[i]!.food} · ${r200.rows[i]!.per}` : null
        recheck['CT-D04-01'] = r200.rows[0]?.portions ?? null
        recheck['CT-D04-02'] = r200.coef
        recheck['CT-D04-09'] = r200.meter.cost
        recheck['CT-D04-10'] = r200.meter.revenue
        recheck['CT-D04-11'] = r200.meter.net
        recheck['CT-D04-12'] = r200.meter.vat
        recheck['CT-D04-13'] = r200.meter.labour
        recheck['CT-D04-14'] = r200.meter.perGuest
        recheck['CT-D04-15'] = r200.meter.pct
        recheck['CT-D04-16'] = r200.meter.min
        recheck['CT-D04-17'] = r200.meter.short
        recheck['CT-D04-18'] = r200.meter.margin
        writeFileSync(join(EVIDENCE, 'wedding-recheck.json'), JSON.stringify(recheck, null, 2))
      }
    }
    await page.getByRole('spinbutton', { name: /מחיר לאורח ללקוח/ }).fill('240')
    await page.keyboard.press('Tab')
    await page.waitForTimeout(800)
    await saveEvent(page)
  } else log('   E3 already on the new style and 240')
  e3 = (await getEvents(token)).find((e) => e.name === E3_NAME)

  log('3. E3: read the saved event, quote version 1, send it')
  await openEvent(page, e3!._id)
  const r3 = await readEvent(page)
  await shot(page, '03-e3-saved')
  readings['CT-D05-01'] = r3.rows[0]?.portions ?? null
  readings['CT-D05-02'] = r3.meter.cost
  readings['CT-D05-03'] = r3.meter.revenue
  readings['CT-D05-04'] = r3.meter.net
  readings['CT-D05-05'] = r3.meter.vat
  readings['CT-D05-06'] = r3.meter.labour
  readings['CT-D05-07'] = r3.meter.perGuest
  readings['CT-D05-08'] = r3.meter.pct
  readings['CT-D05-09'] = r3.meter.min
  readings['CT-D05-10'] = r3.meter.margin
  const q3 = await quoteAndSend(page, token, e3!._id)
  const c3 = await readClientQuote(page, q3.token, '04-e3-client-quote')
  readings['CT-D05-11'] = c3.total
  readings['CT-D05-12'] = c3.vat
  readings['CT-D05-13'] = c3.net

  log('4. E1: client, venue')
  const clients = (await call('GET', '/data/clients', { token })).data as Array<{ name?: string }>
  if (!clients.some((c) => c.name === E1_CLIENT)) {
    await page.goto('/clients')
    await page.getByRole('button', { name: 'הוסף לקוח חדש' }).click()
    await page.getByRole('textbox', { name: 'שם לקוח' }).fill(E1_CLIENT)
    await page.getByRole('textbox', { name: 'טלפון לקוח' }).fill(E1_PHONE)
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await expect(page.getByRole('link', { name: E1_CLIENT }).first()).toBeVisible({ timeout: 15_000 })
  }
  const venues = (await call('GET', '/data/venues', { token })).data as Array<{ nameHebrew?: string }>
  if (!venues.some((v) => v.nameHebrew === E1_VENUE)) {
    await page.goto('/venues/add')
    await page.getByRole('textbox', { name: 'שם', exact: true }).fill(E1_VENUE)
    await page.getByRole('textbox', { name: 'כתובת' }).fill('תל אביב')
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForURL(/\/venues\/list/, { timeout: 15_000 })
  }

  log('5. E1: the inquiry dialog, then the event page')
  let e1 = (await getEvents(token)).find((e) => e.name === E1_NAME)
  if (!e1) {
    await page.goto('/menu-library')
    await page.waitForTimeout(1500)
    await page.locator('button:visible').filter({ hasText: 'פנייה חדשה' }).first().evaluate((el) => (el as HTMLElement).click())
    const picker = page.getByRole('combobox', { name: 'שם או טלפון' })
    await picker.click()
    await picker.pressSequentially(E1_CLIENT, { delay: 25 })
    await clickOption(page, new RegExp(E1_CLIENT.replace('"', '.?')))
    await page.locator('#inquiry-event-name').fill(E1_NAME)
    await page.locator('#inquiry-date').fill('10/01/2027')
    await page.locator('#inquiry-guests').fill('200')
    await page.getByRole('textbox', { name: 'סוג אירוע' }).click()
    await clickOption(page, exactText('כנסים'))
    await shot(page, '05-inquiry-dialog')
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForTimeout(3000)
    e1 = (await getEvents(token)).find((e) => e.name === E1_NAME)
  }
  expect(e1, 'E1 exists').toBeTruthy()
  const built = (e1!.sections ?? []).flatMap((s) => s.items ?? []).length >= 4 && e1!.pricePerGuest === 105 && (e1!.labour ?? []).length >= 3
  if (!built) {
    const mousseId = await recipeId(token, 'מוס שוקולד')
    expect(mousseId, 'the mousse dish exists').not.toBeNull()
    await renameDish(page, mousseId!, MOUSSE_TMP)
    await openEvent(page, e1!._id)
    await page.locator('#menu-focus-servingType').evaluate((el) => (el as HTMLElement).click())
    await pickOption(page, STYLE)
    await page.getByRole('textbox', { name: 'בחר אתר' }).click()
    await pickOption(page, E1_VENUE)
    await page.getByText('+ הוסף קורס').first().click()
    await page.getByRole('button', { name: 'לחץ לבחור קטגוריה' }).click()
    await pickOption(page, 'מנות עיקריות')
    await page.getByText('+ הוסף מנה').first().click()
    for (const dish of E1_DISHES) {
      const name = dish === 'מוס שוקולד' ? MOUSSE_TMP : dish
      const combo = page.getByRole('combobox', { name: 'חפש מנה או הכנה...' }).first()
      await combo.click()
      await combo.pressSequentially(name, { delay: 25 })
      await pickOption(page, name)
      await page.waitForTimeout(1500)
    }
    await page.getByRole('spinbutton', { name: /מחיר לאורח ללקוח/ }).fill('105')
    await page.getByRole('spinbutton', { name: 'עלויות נוספות' }).fill('1500')
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'הוספת תפקיד' }).last().click()
    const roleButtons = (): ReturnType<Page['locator']> => page.locator('button[aria-haspopup=listbox]').filter({ hasText: /^\s*שף\s*$/ })
    await roleButtons().nth(1).click()
    await pickOption(page, 'עוזר מטבח')
    await roleButtons().nth(1).click()
    await pickOption(page, 'מלצר')
    const counts = page.getByRole('spinbutton', { name: 'כמות' })
    const hours = page.getByRole('spinbutton', { name: 'שעות' })
    await counts.nth(0).fill('2')
    await counts.nth(1).fill('4')
    await hours.nth(0).fill('8')
    await counts.nth(2).fill('8')
    await hours.nth(1).fill('6')
    await page.keyboard.press('Tab')
    await shot(page, '06-e1-before-save')
    await saveEvent(page)
    await renameDish(page, mousseId!, 'מוס שוקולד')
    e1 = (await getEvents(token)).find((e) => e.name === E1_NAME)
  } else log('   E1 already built')

  log('6. E1: read the saved event, quote version 1, send it')
  await openEvent(page, e1!._id)
  const r1 = await readEvent(page)
  await shot(page, '07-e1-saved')
  readings['CT-D05-14'] = r1.rows[0]?.portions ?? null
  readings['CT-D05-15'] = r1.coef
  for (let i = 0; i < 4; i++) readings[`CT-D05-${16 + i}`] = r1.rows[i] ? `₪${r1.rows[i]!.food} · ${r1.rows[i]!.per}` : null
  readings['CT-D05-20'] = r1.meter.cost
  readings['CT-D05-21'] = r1.meter.revenue
  readings['CT-D05-22'] = r1.meter.net
  readings['CT-D05-23'] = r1.meter.vat
  readings['CT-D05-24'] = r1.meter.labour
  readings['CT-D05-25'] = r1.meter.perGuest
  readings['CT-D05-26'] = r1.meter.pct
  readings['CT-D05-27'] = r1.meter.min
  readings['CT-D05-28'] = r1.meter.short
  readings['CT-D05-29'] = r1.meter.margin
  const q1 = await quoteAndSend(page, token, e1!._id)
  const c1 = await readClientQuote(page, q1.token, '08-e1-client-quote')
  readings['CT-D05-30'] = c1.total
  readings['CT-D05-31'] = c1.vat
  readings['CT-D05-32'] = c1.net

  const mine = parseTruth(readFileSync(TRUTH, 'utf8')).filter((r) => /-D05-(0[1-9]|[12]\d|3[0-2])$/.test(r.id))
  const results = compare(mine, readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, recheck, results }, null, 2))
  const bad = results.filter((r) => r.result !== 'pass' && r.result !== 'rule-missing')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS ct-d05a: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  expect(bad, 'every first-half day-5 number matches the truth file').toEqual([])
})
