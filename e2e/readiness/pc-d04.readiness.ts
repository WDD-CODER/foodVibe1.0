// Readiness run (plan 912) — private chef, diary day 4 (04/12): a client writes in through the front desk; the first quote.
// Continues on the SCRIPT business of pc-d01 (owner rdpc_noam_43795302 in logins.local.md): no sign-up.
// Replays day 4 through the real screens and compares every number of the day-4 truth table (PC-D04-01 … PC-D04-17).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts pc-d04
//
// Env: READINESS_OWNER (default rdpc_noam_43795302), READINESS_SLUG (public page address, default noam-chef-script),
//      READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE (screenshot folder).
// Every step has a "skip what already exists" guard, so a re-run does not duplicate the page, the knowledge item, the request,
// the client, the event or the quote. No real AI call is made by this script (the assistant reply is judged by hand, see F-020).
//
// Drift followed on purpose (each one is a finding in the readiness findings folder):
//   - the front desk page is switched on by the platform admin (rd_padmin), not by the owner (F-022);
//   - the public form has no message box: the client's words go into the dietary box (F-020);
//   - the form accepts the diary date 14/12/2026 (yesterday); the owner moves the request to 14/01/2027 before approving (F-023);
//   - the approved request makes the client "אורית לוי" and an event: the client is renamed "משפחת לוי" (the diary's name);
//   - the quote is marked sent through "שליחה בוואטסאפ" (the stage button alone does not mark the quote sent).
import { test, expect, type Browser, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { API, call, login } from './lib/api'
import { compare, loadTruth } from './lib/truth'
import { clickOption, exactText, log, setEvidenceDir, shot } from './lib/ui'
import { readinessPassword } from './lib/secrets'

const OWNER = process.env.READINESS_OWNER || 'rdpc_noam_43795302'
const PASSWORD = readinessPassword('rdpc_noam')
const SLUG = process.env.READINESS_SLUG || 'noam-chef-script'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-pc-d04')
const EVENT_NAME = 'ארוחת שף - משפחת לוי'
const QUESTION = 'כמה עולה ארוחה אצלכם?'
const ANSWER = 'מחיר לאורח מתחיל ב-250 ש"ח כולל מע"מ, תלוי בתפריט'
const MESSAGE = 'שלום, אשמח להצעה לארוחת ערב ל-8 אנשים ב-14/12, מנה ראשונה, עיקרית וקינוח'

function jwtPayload(token: string): { businessId: string } {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'))
}

async function adminCall(businessId: string, status: string): Promise<number> {
  const admin = await login('rd_padmin', readinessPassword('rd_padmin'))
  const res = await fetch(`${API}/admin/businesses/${businessId}/front-desk`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${admin.data.token}` },
    body: JSON.stringify({ status, reason: 'readiness run PC-D04 script: switch the front desk page on' }),
  })
  return res.status
}

async function signIn(page: Page): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(OWNER)
  await page.locator('#auth-password').fill(PASSWORD)
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
}

/** The stranger's side: a separate, signed-out browser context sends the request through the public page. */
async function strangerSends(browser: Browser): Promise<void> {
  const ctx = await browser.newContext({ baseURL: process.env.E2E_APP_URL || 'http://localhost:4202', locale: 'he-IL', viewport: { width: 1280, height: 900 } })
  const page = await ctx.newPage()
  await page.goto(`/book/${SLUG}`)
  await page.getByText('אירוע', { exact: true }).first().click()
  await shot(page, '05-stranger-page')
  await page.getByRole('button', { name: 'המשך' }).click()
  await page.locator('#pb-date').fill('14/12/2026')
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'הגדל' }).click()
  await page.getByRole('textbox', { name: 'איפה יתקיים האירוע?' }).fill('הבית של משפחת לוי')
  await page.getByRole('textbox', { name: 'העדפות ומגבלות תזונה' }).fill(MESSAGE)
  await shot(page, '06-stranger-form')
  await page.getByRole('button', { name: 'המשך' }).click()
  await page.getByRole('textbox', { name: 'שם מלא' }).fill('אורית לוי')
  await page.getByRole('textbox', { name: 'טלפון' }).fill('052-9876543')
  await page.getByText(/אני מאשר\/ת/).first().click()
  await page.getByRole('button', { name: 'שליחת הבקשה' }).click()
  await expect(page.getByText('הבקשה נשלחה')).toBeVisible({ timeout: 20_000 })
  await shot(page, '07-stranger-submitted')
  await ctx.close()
}

async function eventIdByClientOrName(token: string): Promise<string | null> {
  const res = await call('GET', '/data/menuEvents', { token })
  const list = res.data as Array<{ _id: string; name?: string; nameHebrew?: string; title?: string; eventName?: string }>
  const label = (e: (typeof list)[number]) => e.name ?? e.nameHebrew ?? e.title ?? e.eventName ?? ''
  // the approved request names its event "<client name> <date>"
  return list.find((e) => label(e) === EVENT_NAME || label(e).startsWith('אורית לוי'))?._id ?? null
}

function meterValue(text: string, label: string): string | null {
  const m = text.match(new RegExp(`${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(-?₪?[\\d,]+(?:\\.\\d+)?%?)`))
  return m ? m[1] : null
}

test('PC day 4: front desk request, first event and quote (script business of day 1)', async ({ page, browser }) => {
  test.setTimeout(900_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = {}

  log('0. sign in as the script owner')
  const session = await login(OWNER, PASSWORD)
  const token = session.data.token as string
  expect(token, `${OWNER} can log in through the server`).toBeTruthy()
  const businessId = jwtPayload(token).businessId
  await signIn(page)

  log('1. front desk page: address, knowledge item, platform admin switches it on')
  await page.goto('/frontdesk/settings')
  await page.waitForTimeout(1500)
  if (!(await page.getByText('העתקת הקישור').first().isVisible().catch(() => false))) {
    await page.getByRole('button', { name: 'סוג העסק' }).click()
    await clickOption(page, exactText('שף פרטי'))
    await page.getByRole('textbox', { name: 'שם העסק כפי שהלקוחות מכירים אותו' }).fill('השף הפרטי - נועם ברלב')
    await page.getByRole('textbox', { name: 'שם בקישור' }).fill(SLUG)
    await page.getByRole('button', { name: 'יצירה' }).click()
    await expect(page.getByText('העתקת הקישור').first()).toBeVisible({ timeout: 15_000 })
  }
  await shot(page, '01-frontdesk-settings')
  log(`   admin sets status active: HTTP ${await adminCall(businessId, 'active')}`)
  await page.goto('/frontdesk/knowledge')
  await page.waitForTimeout(1500)
  if (!(await page.getByText(QUESTION).first().isVisible().catch(() => false))) {
    await page.getByRole('button', { name: 'הוספת פריט' }).first().click()
    await page.getByRole('textbox', { name: 'שאלה' }).fill(QUESTION)
    await page.getByRole('textbox', { name: 'תשובה' }).fill(ANSWER)
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await expect(page.getByText(ANSWER).first()).toBeVisible({ timeout: 15_000 })
  }
  await shot(page, '02-knowledge')

  log('2. the stranger sends the request (skipped when a client with that phone exists)')
  const clients = (await call('GET', '/data/clients', { token })).data as Array<{ name?: string; phone?: string }>
  const already = clients.some((c) => c.phone === '052-9876543' || c.name === 'משפחת לוי')
  if (!already) await strangerSends(browser)
  else log('   a client with this phone already exists: no second request')

  log('3. owner: requests, edit the date, approve; rename the client')
  await page.goto('/requests')
  await page.waitForTimeout(2000)
  await shot(page, '03-requests')
  const card = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  readings.requestCardText = card.match(/אורית לוי.{0,400}/)?.[0] ?? null
  if (await page.getByRole('button', { name: 'עריכה לפני אישור' }).first().isVisible().catch(() => false)) {
    await page.getByRole('button', { name: 'עריכה לפני אישור' }).first().click()
    await page.getByRole('textbox', { name: 'תאריך' }).fill('14/01/2027')
    await page.getByRole('textbox', { name: 'שעה' }).fill('19:00')
    await page.getByRole('button', { name: 'אישור', exact: true }).click()
    await page.waitForTimeout(2500)
  }
  await page.goto('/clients')
  await page.waitForTimeout(2000)
  if (await page.getByRole('link', { name: 'אורית לוי' }).first().isVisible().catch(() => false)) {
    await page.getByRole('link', { name: 'אורית לוי' }).first().click()
    await page.getByRole('button', { name: 'עריכה', exact: true }).click()
    await page.getByRole('textbox', { name: 'שם לקוח' }).fill('משפחת לוי')
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForTimeout(1500)
  }
  await shot(page, '04-client')

  log('4. the event: name, type, style, three dishes, price, labour, extra costs')
  const eventId = await eventIdByClientOrName(token)
  expect(eventId, 'the approved request made an event').not.toBeNull()
  await page.goto(`/menu-intelligence/${eventId}`)
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(1500)
  const nameBox = page.getByRole('textbox', { name: 'שם התפריט...' })
  if ((await nameBox.inputValue()) !== EVENT_NAME) {
    await nameBox.fill(EVENT_NAME)
    await page.getByRole('button', { name: 'סוג אירוע' }).click()
    await clickOption(page, exactText('פרטי'))
    // picking the type may open the style list by itself: open it only when its options are not there yet
    await page.waitForTimeout(600)
    const styleOption = page.locator('[role=option]').filter({ hasText: /מנות \/ קורסים/ })
    if ((await styleOption.count()) === 0) await page.getByRole('button', { name: 'סגנון הגשה' }).click()
    await page.waitForTimeout(400)
    if ((await styleOption.count()) === 0) await page.getByRole('button', { name: 'סגנון הגשה' }).click()
    await clickOption(page, exactText('מנות / קורסים'))
    await page.getByText('+ הוסף קורס').first().click()
    await page.getByText('+ הוסף מנה').first().click()
    for (const dish of ['סלט עגבניות ובצל', 'פילה סלמון עם תפוחי אדמה', 'פנה קוטה שוקולד']) {
      const combo = page.getByRole('combobox', { name: 'חפש מנה או הכנה...' })
      await combo.click()
      await combo.pressSequentially(dish, { delay: 25 })
      await clickOption(page, exactText(dish))
      await page.waitForTimeout(1200)
    }
    await page.getByRole('spinbutton', { name: /מחיר לאורח ללקוח/ }).fill('300')
    await page.getByRole('spinbutton', { name: 'עלויות נוספות' }).fill('100')
    await page.getByRole('button', { name: 'הוספת תפקיד' }).click()
    await page.getByRole('button', { name: 'הוספת תפקיד' }).click()
    await page.getByRole('button', { name: 'שף', exact: true }).nth(1).click()
    await clickOption(page, exactText('עוזר מטבח'))
    await page.getByRole('spinbutton', { name: 'שעות' }).fill('4')
    await page.keyboard.press('Tab')
    await shot(page, '05-event-before-save')
    await page.getByRole('button', { name: 'שמור תפריט' }).first().click()
    await page.waitForURL(/\/menu-library/, { timeout: 20_000 })
    await page.goto(`/menu-intelligence/${eventId}`)
    await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  }
  await page.waitForTimeout(2000)

  log('5. read the menu rows')
  const labels = ['סלט עגבניות ובצל', 'פילה סלמון עם תפוחי אדמה', 'פנה קוטה שוקולד']
  for (let i = 0; i < 3; i++) {
    await page.locator('[aria-label="הצג נתוני מנה"]').first().click().catch(() => undefined)
    await page.waitForTimeout(300)
  }
  const flat = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  const rowOf = (dish: string) => flat.match(new RegExp(`${dish} ₪? ?עלות מזון \\(₪\\) ?([\\d.,]+) ?כמות מנות ?\\d+ ?מקדם המנה ?מנות לאירוע: ?(\\d+) ?עלות למנה ?(₪[\\d.,]+)`))
  const r1 = rowOf(labels[0])
  const r2 = rowOf(labels[1])
  const r3 = rowOf(labels[2])
  readings['PC-D04-01'] = r1?.[2] ?? null
  readings['PC-D04-02'] = (await page.locator('input').evaluateAll((els) => (els as HTMLInputElement[]).map((e) => e.value).filter((v) => /^1\.\d+$/.test(v))))[0] ?? null
  readings['PC-D04-03'] = r1 ? `₪${r1[1]} · ${r1[3]}` : null
  readings['PC-D04-04'] = r2 ? `₪${r2[1]} · ${r2[3]}` : null
  readings['PC-D04-05'] = r3 ? `₪${r3[1]} · ${r3[3]}` : null
  await shot(page, '06-menu-rows')

  log('6. read the price meter')
  const meter = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['PC-D04-06'] = meterValue(meter, 'עלות כוללת')
  readings['PC-D04-07'] = meterValue(meter, 'הכנסה כוללת')
  readings['PC-D04-08'] = meterValue(meter, 'הכנסה ללא מע״מ')
  readings['PC-D04-09'] = meterValue(meter, 'מע״מ (18%)')
  readings['PC-D04-10'] = meterValue(meter, 'עלות צוות')
  readings['PC-D04-11'] = meterValue(meter, 'רווח לאורח')
  readings['PC-D04-12'] = meterValue(meter, 'אחוז רווח')
  readings['PC-D04-13'] = meterValue(meter, 'מחיר מינימום לאורח, כולל מע״מ')
  readings['PC-D04-14'] = meter.match(/מומלץ להוסיף (₪[\d,.]+) מרווח ביטחון/)?.[1] ?? null
  await shot(page, '07-price-meter')

  log('7. quote: create, stage, mark sent, read the client page')
  if (!/גרסה 1 /.test(meter)) {
    await page.getByRole('button', { name: 'צור הצעת מחיר' }).click()
    await expect(page.getByText(/גרסה 1 /).first()).toBeVisible({ timeout: 15_000 })
  }
  await page.getByRole('button', { name: 'הצעת מחיר נשלחה' }).first().click()
  await page.waitForTimeout(1500)
  if (/עוד לא נשלחה/.test(await page.locator('body').innerText())) {
    await page.locator('button[aria-label="שליחה בוואטסאפ"]').first().evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(2000)
  }
  const panel = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['PC-D04-15'] = panel.match(/גרסה 1 · [\d.]+ · (₪[\d,]+)/)?.[1] ?? null
  await shot(page, '08-quote-panel')
  const quotes = (await call('GET', `/events/${eventId}/quotes`, { token })).data as Array<{ token: string; version: number }>
  const quote = quotes.find((q) => q.version === 1)
  expect(quote, 'quote version 1 exists').toBeTruthy()
  const ctx = await browser.newContext({ locale: 'he-IL', viewport: { width: 1280, height: 900 } })
  const stranger = await ctx.newPage()
  await stranger.goto(`${process.env.E2E_APP_URL || 'http://localhost:4202'}/q/${quote!.token}`)
  await stranger.getByText('סה״כ לתשלום').waitFor({ timeout: 20_000 })
  const q = (await stranger.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['PC-D04-16'] = q.match(/מע״מ \(18%\) ?(₪[\d,.]+)/)?.[1] ?? null
  readings['PC-D04-17'] = q.match(/סה״כ לפני מע״מ ?(₪[\d,.]+)/)?.[1] ?? null
  await shot(stranger, '09-client-quote')
  expect(/רווח|עלות מזון|עלות צוות/.test(q), 'no cost or profit on the client quote page').toBe(false)
  await ctx.close()

  const results = compare(loadTruth('D04'), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results }, null, 2))
  const bad = results.filter((r) => r.result !== 'pass')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS pc-d04: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  expect(bad, 'every day-4 number matches the truth file').toEqual([])
})
