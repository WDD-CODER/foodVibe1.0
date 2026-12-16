// Readiness run (plan 912) — catering, diary day 4 (Wed 06/01/2027): a wedding inquiry through the front desk; the first event.
// Continues on the SCRIPT business of ct-d01 (suffix 912301, owner rdct_yael_912301, days 1-3 complete): no sign-up.
// Replays day 4 through the real screens and compares every number of the day-4 truth table (CT-D04-01 ... CT-D04-19).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts ct-d04
//
// Env: READINESS_OWNER (default rdct_yael_912301), READINESS_SLUG (default almog-catering-script), READINESS_TRUTH,
//      READINESS_API, READINESS_EVIDENCE, READINESS_SKIP_AI=1 (accepted; this script makes NO real AI call at all:
//      the assistant turns are judged by hand, see F-020 — the guard is therefore trivially met).
// Passwords only through lib/secrets.ts. Every step that creates something first checks whether it exists.
//
// Drift followed on purpose (each is a finding in the readiness findings folder):
//   - the platform admin (rd_padmin) switches the page on (F-022);
//   - the stranger's "סוג האירוע" list is empty until the owner types options (F-046): the script types them;
//   - the public form has no message box: the diary words go in the dietary box (F-020);
//   - the buffet style has coefficient 1, not 1.1 (F-045): the rows CT-D04-01/02/03..09/14..17 are EXPECTED to fail;
//   - the dish picker cannot find the own dish "מוס שוקולד" (F-047): it is renamed for the add and renamed back.
import { test, expect, type Browser, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { API, call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, parseTruth } from './lib/truth'
import { exactText, log, recipeId, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdct_yael_912301'
const SLUG = process.env.READINESS_SLUG || 'almog-catering-script'
const EVIDENCE = process.env.READINESS_EVIDENCE || join(READINESS_DIR, 'evidence', 'CT-D04', 'script-run-evidence')
const APP = process.env.E2E_APP_URL || 'http://localhost:4202'
const TRUTH = process.env.READINESS_TRUTH || join(READINESS_DIR, 'truth', 'catering.md')
const EVENT_NAME ='חתונה - נועה ואיתי'
const CLIENT_NAME = 'נועה לוי ואיתי שמש'
const PHONE = '052-3334455'
const DISHES = ['סלט ירקות קצוץ', 'חזה עוף ברוטב עגבניות', 'צלי כתף בקר', 'אורז לבן להגשה', 'לחמניות הבית', 'מוס שוקולד']
const MOUSSE_TMP = 'קינוח - מוס שוקולד'

function jwtPayload(token: string): { businessId: string } {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'))
}

async function adminActive(businessId: string): Promise<number> {
  const admin = await login('rd_padmin', readinessPassword('rd_padmin'))
  const res = await fetch(`${API}/admin/businesses/${businessId}/front-desk`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${admin.data.token}` },
    body: JSON.stringify({ status: 'active', reason: 'readiness run CT-D04 script: switch the front desk page on' }),
  })
  return res.status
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

async function strangerSends(browser: Browser): Promise<void> {
  const ctx = await browser.newContext({ baseURL: APP, locale: 'he-IL', viewport: { width: 1280, height: 900 } })
  const page = await ctx.newPage()
  await page.goto(`/book/${SLUG}`)
  await page.getByText('אירוע', { exact: true }).first().click()
  await page.getByRole('button', { name: 'המשך' }).click()
  await page.getByRole('textbox', { name: 'תאריך' }).fill('14/01/2027')
  await page.locator('input[type=number]').first().evaluate((el) => {
    const i = el as HTMLInputElement
    i.focus()
    i.value = '250'
    i.dispatchEvent(new Event('input', { bubbles: true }))
    i.dispatchEvent(new Event('change', { bubbles: true }))
    i.blur()
  })
  await page.getByRole('button', { name: 'סוג האירוע' }).click()
  await pickOption(page, 'חתונה')
  await page.getByRole('textbox', { name: 'מקום האירוע (אולם או כתובת)' }).fill('אולם פנינה בקיסריה')
  await page.getByRole('button', { name: 'סגנון הגשה' }).click()
  await pickOption(page, 'fd_opt_buffet')
  await page.getByRole('textbox', { name: 'העדפות ומגבלות תזונה' }).fill('שלום, אנחנו מתחתנים ב-14/01 באולם פנינה בקיסריה, בערך 250 אורחים, בופה. אשמח להצעת מחיר')
  await shot(page, '05-stranger-form')
  await page.getByRole('button', { name: 'המשך' }).click()
  await page.getByRole('textbox', { name: 'שם מלא' }).fill('נועה לוי')
  await page.getByRole('textbox', { name: 'טלפון' }).fill(PHONE)
  await page.getByText(/אני מאשר\/ת/).first().click()
  await page.getByRole('button', { name: 'שליחת הבקשה' }).click()
  await expect(page.getByText('הבקשה נשלחה')).toBeVisible({ timeout: 20_000 })
  await shot(page, '06-stranger-submitted')
  await ctx.close()
}

async function renameDish(page: Page, id: string, name: string): Promise<void> {
  await page.goto(`/recipe-builder/${id}`)
  const box = page.getByRole('textbox', { name: 'שם המנה...' })
  await box.waitFor()
  await page.waitForTimeout(800)
  await page.waitForTimeout(2000)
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

function meterValue(text: string, label: string): string | null {
  const m = text.match(new RegExp(`${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(-?₪?[\\d,]+(?:\\.\\d+)?%?)`))
  return m ? m[1] : null
}

test('CT day 4: front desk request, first event (script business of day 1)', async ({ page, browser }) => {
  test.setTimeout(1_200_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = {}

  log('0. sign in')
  const session = await login(OWNER, readinessPassword(OWNER))
  const token = session.data.token as string
  expect(token, `${OWNER} can log in`).toBeTruthy()
  const businessId = jwtPayload(token).businessId
  await signIn(page)

  log('1. front desk page, admin switch, event types, two knowledge items')
  await page.goto('/frontdesk/settings')
  await page.waitForTimeout(1500)
  if (!(await page.getByText('העתקת הקישור').first().isVisible().catch(() => false))) {
    await page.getByRole('button', { name: 'סוג העסק' }).click()
    await pickOption(page, 'קייטרינג ואירועים')
    await page.getByRole('textbox', { name: 'שם העסק כפי שהלקוחות מכירים אותו' }).fill('קייטרינג אלמוג - יעל ברק')
    await page.getByRole('textbox', { name: 'שם בקישור' }).fill(SLUG)
    await page.getByRole('button', { name: 'יצירה' }).click()
    await expect(page.getByText('העתקת הקישור').first()).toBeVisible({ timeout: 15_000 })
  }
  log(`   admin sets status active: HTTP ${await adminActive(businessId)}`)
  const pub = await call('GET', `/public/${SLUG}`)
  const eventKind = (pub.data as { kinds: Array<{ kind: string; questions: Array<{ key: string; options?: string[] }> }> }).kinds.find((k) => k.kind === 'event')
  const typeOptions = eventKind?.questions.find((q) => q.key === 'event_type')?.options ?? []
  log(`   event-type options on the public page: ${typeOptions.length}`)
  if (typeOptions.length === 0) {
    const box = page.getByRole('textbox', { name: 'אפשרויות (Enter להוספה)' }).first()
    for (const t of ['חתונה', 'בר מצווה', 'אירוע חברה', 'כנס']) {
      await box.fill(t)
      await box.press('Enter')
    }
    await page.getByRole('button', { name: 'שמירה' }).click()
    await page.waitForTimeout(2500)
  }
  await shot(page, '01-frontdesk-settings')
  await page.goto('/frontdesk/knowledge')
  await page.waitForTimeout(1500)
  for (const [q, a] of [
    ['כמה עולה אירוע?', 'מחיר לאורח מתחיל ב-180 ש"ח כולל מע"מ, לפי התפריט ומספר האורחים'],
    ['מה המינימום לאורחים?', 'אנחנו מכינים אירועים מ-80 אורחים'],
  ]) {
    if (await page.getByText(q, { exact: true }).first().isVisible().catch(() => false)) continue
    await page.getByRole('button', { name: 'הוספת פריט' }).first().click()
    await page.getByRole('textbox', { name: 'שאלה' }).fill(q)
    await page.getByRole('textbox', { name: 'תשובה' }).fill(a)
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await expect(page.getByText(a).first()).toBeVisible({ timeout: 15_000 })
  }
  await shot(page, '02-knowledge')

  log('2. the stranger sends the wedding request (skipped when the phone is already a client)')
  const clients = (await call('GET', '/data/clients', { token })).data as Array<{ name?: string; phone?: string }>
  const already = clients.some((c) => c.phone === PHONE || c.name === CLIENT_NAME)
  if (!already) await strangerSends(browser)

  log('3. (the [AI] draft is not playable on a web request, F-020; no AI call in this script)')

  log('4. owner: approve the request, rename the client, add the venue, build the event')
  if (!already) {
    await page.goto('/requests')
    await page.waitForTimeout(2500)
    for (let i = 0; i < 3; i++) {
      const stillPending = await page.getByText(PHONE).first().isVisible().catch(() => false)
      if (!stillPending) break
      await page.getByRole('button', { name: 'אישור', exact: true }).first().click()
      await page.waitForTimeout(4000)
    }
  }
  await shot(page, '03-requests-after-approve')
  const clientsNow = (await call('GET', '/data/clients', { token })).data as Array<{ _id: string; name?: string; phone?: string }>
  const client = clientsNow.find((c) => c.phone === PHONE)
  expect(client, 'the approved request made the client').toBeTruthy()
  if (client!.name !== CLIENT_NAME) {
    await page.goto(`/clients/${client!._id}`)
    await page.getByRole('button', { name: 'עריכה', exact: true }).click()
    await page.getByRole('textbox', { name: 'שם לקוח' }).fill(CLIENT_NAME)
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForTimeout(1500)
  }
  const venues = (await call('GET', '/data/venues', { token })).data as Array<{ name?: string; nameHebrew?: string }>
  if (!venues.some((v) => (v.name ?? v.nameHebrew) === 'אולם פנינה - קיסריה')) {
    await page.goto('/venues/add')
    await page.getByRole('textbox', { name: 'שם' }).first().fill('אולם פנינה - קיסריה')
    await page.getByRole('textbox', { name: 'כתובת' }).fill('קיסריה')
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForURL(/\/venues\/list/, { timeout: 15_000 })
  }
  const events = (await call('GET', '/data/menuEvents', { token })).data as Array<{ _id: string; name: string; clientId?: string; sections?: Array<{ items: unknown[] }> }>
  const ev = events.find((e) => e.clientId === client!._id)
  expect(ev, 'the approved request made an event').toBeTruthy()
  const eventId = ev!._id
  const built = (ev!.sections ?? []).some((s) => s.items.length >= 6)
  if (!built) {
    const mousseId = await recipeId(token, 'מוס שוקולד')
    expect(mousseId, 'the mousse dish exists').not.toBeNull()
    await renameDish(page, mousseId!, MOUSSE_TMP)
    await page.goto(`/menu-intelligence/${eventId}`)
    const nameBox = page.getByRole('textbox', { name: 'שם התפריט...' })
    await nameBox.waitFor()
    await page.waitForTimeout(1500)
    await nameBox.fill(EVENT_NAME)
    await page.locator('#menu-focus-servingType').evaluate((el) => (el as HTMLElement).click())
    await pickOption(page, 'buffet_familycc')
    await page.getByRole('textbox', { name: 'בחר אתר' }).click()
    await pickOption(page, 'אולם פנינה - קיסריה')
    await page.getByText('+ הוסף קורס').first().click()
    await page.getByRole('button', { name: 'לחץ לבחור קטגוריה' }).click()
    await pickOption(page, 'מנות עיקריות')
    await page.getByText('+ הוסף מנה').first().click()
    for (const dish of DISHES) {
      const name = dish === 'מוס שוקולד' ? MOUSSE_TMP : dish
      const combo = page.getByRole('combobox', { name: 'חפש מנה או הכנה...' }).first()
      await combo.click()
      await combo.pressSequentially(name, { delay: 25 })
      await pickOption(page, name)
      await page.waitForTimeout(1500)
    }
    await page.getByRole('spinbutton', { name: /מחיר לאורח ללקוח/ }).fill('200')
    await page.getByRole('spinbutton', { name: 'עלויות נוספות' }).fill('4000')
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'הוספת תפקיד' }).last().click()
    const roleButtons = (): ReturnType<Page['locator']> => page.locator('button[aria-haspopup=listbox]').filter({ hasText: /^\s*שף\s*$/ })
    // three role lines: שף (default), עוזר מטבח, מלצר
    await roleButtons().nth(1).click()
    await pickOption(page, 'עוזר מטבח')
    await roleButtons().nth(1).click()
    await pickOption(page, 'מלצר')
    const counts = page.getByRole('spinbutton', { name: 'כמות' })
    const hours = page.getByRole('spinbutton', { name: 'שעות' })
    await counts.nth(0).fill('2')
    await counts.nth(1).fill('8')
    await hours.nth(0).fill('10')
    await counts.nth(2).fill('16')
    await hours.nth(1).fill('7')
    await page.keyboard.press('Tab')
    await shot(page, '04-event-before-save')
    await page.getByRole('button', { name: 'שמור תפריט' }).first().click()
    await page.waitForURL(/\/menu-library/, { timeout: 20_000 })
    await renameDish(page, mousseId!, 'מוס שוקולד')
  }

  log('5. read the saved event: dish rows and the price meter')
  await page.goto(`/menu-intelligence/${eventId}`)
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(3000)
  await page.evaluate(() => document.querySelectorAll('[aria-label="הצג נתוני מנה"]').forEach((b) => (b as HTMLElement).click()))
  await page.waitForTimeout(1500)
  const flat = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  const rowOf = (dish: string) => flat.match(new RegExp(`${dish} ₪? ?עלות מזון \\(₪\\) ?([\\d.,]+) ?כמות מנות ?\\d+ ?מקדם המנה ?מנות לאירוע: ?(\\d+) ?עלות למנה ?(₪[\\d.,]+)`))
  const rows = DISHES.map(rowOf)
  readings['CT-D04-01'] = rows[0]?.[2] ?? null
  readings['CT-D04-02'] = (await page.locator('input').evaluateAll((els) => (els as HTMLInputElement[]).map((e) => e.value).filter((v) => /^1\.\d+$/.test(v))))[0] ?? null
  for (let i = 0; i < 6; i++) readings[`CT-D04-0${3 + i}`] = rows[i] ? `₪${rows[i]![1]} · ${rows[i]![3]}` : null
  await shot(page, '05-menu-rows')
  const meter = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['CT-D04-09'] = meterValue(meter, 'עלות כוללת')
  readings['CT-D04-10'] = meterValue(meter, 'הכנסה כוללת')
  readings['CT-D04-11'] = meterValue(meter, 'הכנסה ללא מע״מ')
  readings['CT-D04-12'] = meterValue(meter, 'מע״מ (18%)')
  readings['CT-D04-13'] = meterValue(meter, 'עלות צוות')
  readings['CT-D04-14'] = meterValue(meter, 'רווח לאורח')
  readings['CT-D04-15'] = meterValue(meter, 'אחוז רווח')
  readings['CT-D04-16'] = meterValue(meter, 'מחיר מינימום לאורח, כולל מע״מ')
  readings['CT-D04-17'] = meter.match(/חסר ₪[\d.,]+ לאורח/)?.[0] ?? null
  readings['CT-D04-18'] = meter.match(/מומלץ להוסיף (₪[\d,.]+) מרווח ביטחון/)?.[1] ?? null
  await shot(page, '06-price-meter')

  log('6. settings: the usage card')
  await page.goto('/settings?tab=business')
  await page.waitForTimeout(2500)
  readings['CT-D04-19'] = (await page.locator('body').innerText()).replace(/\s+/g, ' ').match(/נוצלו \d+ מתוך \d+ קריאות AI[^ ]* ?· ?מתחדש ב-\d\d\/\d\d/)?.[0] ?? null
  await shot(page, '07-usage')

  const results = compare(parseTruth(readFileSync(TRUTH, 'utf8')).filter((r) => r.id.includes('-D04-')), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results }, null, 2))
  const bad = results.filter((r) => r.result !== 'pass' && r.result !== 'rule-missing')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS ct-d04: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} rule-missing=${results.filter((r) => r.result === 'rule-missing').length} of ${results.length}`)
  expect(bad, 'every day-4 number matches the truth file (F-045 makes 13 rows fail)').toEqual([])
})
