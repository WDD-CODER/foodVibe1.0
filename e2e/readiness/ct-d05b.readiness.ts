// Readiness run (plan 912) — catering, diary day 5 SECOND HALF (Thu 07/01/2027): event E2 with its quote (CT-D05-33..49).
// (The menu idea from the AI, menu design and the text menu are added further down once they are played; see the
// "AI AND DESIGN STEPS" block.) Continues on the SCRIPT business of ct-d01 (suffix 912301): no sign-up.
// READINESS_OWNER=rdct_yael plays the same screens on the hand-played business (the "assist" run).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts ct-d05b
//
// Env: READINESS_OWNER (default rdct_yael_912301), READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE,
//      READINESS_SKIP_AI=1 (skips every real AI call), READINESS_ONLY=e2 (E2 only).
// Passwords only through lib/secrets.ts. Every step that creates something first checks whether it exists.
//
// Drift followed on purpose (each is a finding in the readiness findings folder):
//   - F-045: the own serving style "בופה / משפחתי" (day 5 first half) is not needed by E2 (style מנות / קורסים);
//   - F-047: the dish picker cannot find the own dish "מוס שוקולד": it is renamed for the add and renamed back;
//   - F-026: the course gets a category name before the first save;
//   - the quote is "sent" with the WhatsApp button (window.open is stubbed: nothing leaves the machine).
import { test, expect, type Page } from '@playwright/test'
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

/** Every real AI call is logged BEFORE it is made (readiness brain file, section 2 rule 8). */
function logAi(what: string, lines = 1): void {
  const stamp = new Date().toLocaleString('sv-SE', { hour12: false }).slice(0, 16).replace('T', ' ')
  for (let i = 0; i < lines; i++) {
    appendFileSync(join(READINESS_DIR, 'ai-calls.log'), `${stamp} | CT-D05b | ${what}${lines > 1 ? ` (model call ${i + 1} of ${lines})` : ''} [kept script]\n`)
  }
}
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, parseTruth } from './lib/truth'
import { clickOption, exactText, log, recipeId, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdct_yael_912301'
const EVIDENCE = process.env.READINESS_EVIDENCE || join(READINESS_DIR, 'evidence', 'CT-D05b', 'script-run-evidence')
const TRUTH = process.env.READINESS_TRUTH || join(READINESS_DIR, 'truth', 'catering.md')
const E2_NAME = 'ארוחת ערב חברה - מפעלי הגליל'
const E2_CLIENT = 'מפעלי הגליל'
const E2_PHONE = '04-6667788'
const E2_DISHES = ['סלט ירקות קצוץ', 'פילה סלמון עם ירקות', 'מוס שוקולד']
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

test('CT day 5 (second half): E2 with its quote (script business of day 1)', async ({ page }) => {
  test.setTimeout(1_500_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  page.on('dialog', (d) => d.accept().catch(() => undefined))
  const readings: Record<string, string | null> = {}

  log('0. sign in')
  const session = await login(OWNER, readinessPassword(OWNER))
  const token = session.data.token as string
  expect(token, `${OWNER} can log in`).toBeTruthy()
  await signIn(page)

  log('1. E2: client')
  const clients = (await call('GET', '/data/clients', { token })).data as Array<{ name?: string }>
  if (!clients.some((c) => c.name === E2_CLIENT)) {
    await page.goto('/clients')
    await page.getByRole('button', { name: 'הוסף לקוח חדש' }).click()
    await page.getByRole('textbox', { name: 'שם לקוח' }).fill(E2_CLIENT)
    await page.getByRole('textbox', { name: 'טלפון לקוח' }).fill(E2_PHONE)
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await expect(page.getByRole('link', { name: E2_CLIENT }).first()).toBeVisible({ timeout: 15_000 })
  }

  log('2. E2: the inquiry dialog, then the event page')
  let e2 = (await getEvents(token)).find((e) => e.name === E2_NAME)
  if (!e2) {
    await page.goto('/menu-library')
    await page.waitForTimeout(1500)
    await page.locator('button:visible').filter({ hasText: 'פנייה חדשה' }).first().evaluate((el) => (el as HTMLElement).click())
    const picker = page.getByRole('combobox', { name: 'שם או טלפון' })
    await picker.click()
    await picker.pressSequentially(E2_CLIENT, { delay: 25 })
    await clickOption(page, new RegExp(`^\\s*${E2_CLIENT}\\s*·`))
    await page.locator('#inquiry-event-name').fill(E2_NAME)
    await page.locator('#inquiry-date').fill('11/01/2027')
    await page.locator('#inquiry-guests').fill('120')
    await page.getByRole('textbox', { name: 'סוג אירוע' }).click()
    await clickOption(page, exactText('עסקי'))
    await shot(page, '01-inquiry-dialog')
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForTimeout(3000)
    e2 = (await getEvents(token)).find((e) => e.name === E2_NAME)
  }
  expect(e2, 'E2 exists').toBeTruthy()
  const built = (e2!.sections ?? []).flatMap((s) => s.items ?? []).length >= 3 && e2!.pricePerGuest === 175 && (e2!.labour ?? []).length >= 3
  if (!built) {
    const mousseId = await recipeId(token, 'מוס שוקולד')
    expect(mousseId, 'the mousse dish exists').not.toBeNull()
    await renameDish(page, mousseId!, MOUSSE_TMP)
    await openEvent(page, e2!._id)
    await page.locator('#menu-focus-servingType').evaluate((el) => (el as HTMLElement).click())
    await pickOption(page, 'מנות / קורסים')
    await page.getByText('+ הוסף קורס').first().click()
    await page.getByRole('button', { name: 'לחץ לבחור קטגוריה' }).click()
    await pickOption(page, 'מנות עיקריות')
    await page.getByText('+ הוסף מנה').first().click()
    for (const dish of E2_DISHES) {
      const name = dish === 'מוס שוקולד' ? MOUSSE_TMP : dish
      const combo = page.getByRole('combobox', { name: 'חפש מנה או הכנה...' }).first()
      await combo.click()
      await combo.pressSequentially(name, { delay: 25 })
      await pickOption(page, name)
      await page.waitForTimeout(1500)
    }
    await page.getByRole('spinbutton', { name: /מחיר לאורח ללקוח/ }).fill('175')
    await page.getByRole('spinbutton', { name: 'עלויות נוספות' }).fill('900')
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'הוספת תפקיד' }).last().click()
    const roleButtons = (): ReturnType<Page['locator']> => page.locator('button[aria-haspopup=listbox]').filter({ hasText: /^\s*שף\s*$/ })
    await roleButtons().nth(1).click()
    await pickOption(page, 'עוזר מטבח')
    await roleButtons().nth(1).click()
    await pickOption(page, 'מלצר')
    const counts = page.getByRole('spinbutton', { name: 'כמות' })
    const hours = page.getByRole('spinbutton', { name: 'שעות' })
    await counts.nth(0).fill('1')
    await counts.nth(1).fill('3')
    await hours.nth(0).fill('7')
    await counts.nth(2).fill('6')
    await hours.nth(1).fill('5')
    await page.keyboard.press('Tab')
    await shot(page, '02-e2-before-save')
    await saveEvent(page)
    await renameDish(page, mousseId!, 'מוס שוקולד')
    e2 = (await getEvents(token)).find((e) => e.name === E2_NAME)
  } else log('   E2 already built')

  log('3. E2: read the saved event, quote version 1, send it')
  await openEvent(page, e2!._id)
  const r2 = await readEvent(page)
  await shot(page, '03-e2-saved')
  readings['CT-D05-33'] = r2.rows[0]?.portions ?? null
  readings['CT-D05-34'] = r2.coef
  for (let i = 0; i < 3; i++) readings[`CT-D05-${35 + i}`] = r2.rows[i] ? `₪${r2.rows[i]!.food} · ${r2.rows[i]!.per}` : null
  readings['CT-D05-38'] = r2.meter.cost
  readings['CT-D05-39'] = r2.meter.revenue
  readings['CT-D05-40'] = r2.meter.net
  readings['CT-D05-41'] = r2.meter.vat
  readings['CT-D05-42'] = r2.meter.labour
  readings['CT-D05-43'] = r2.meter.perGuest
  readings['CT-D05-44'] = r2.meter.pct
  readings['CT-D05-45'] = r2.meter.min
  readings['CT-D05-46'] = r2.meter.margin
  const q2 = await quoteAndSend(page, token, e2!._id)
  const c2 = await readClientQuote(page, q2.token, '04-e2-client-quote')
  readings['CT-D05-47'] = c2.total
  readings['CT-D05-48'] = c2.vat
  readings['CT-D05-49'] = c2.net

  // ---------------------------------------------------------------- AI AND DESIGN STEPS ----------------
  const skipAi = process.env.READINESS_SKIP_AI === '1'
  const e3Doc = (await getEvents(token)).find((e) => e.name === 'חתונה - נועה ואיתי')
  const E1_DISH_NAMES = ['סלט ירקות קצוץ', 'חזה עוף ברוטב עגבניות', 'אורז לבן להגשה', 'מוס שוקולד']
  const DESIGN = 'עיצוב אלמוג - חתונה'
  const notes: Record<string, string> = {}
  const designs = async (): Promise<Array<{ _id: string; name?: string }>> => (await call('GET', '/data/menuDesigns', { token })).data as Array<{ _id: string; name?: string }>

  // Picture AI is off per user until the platform admin turns it on (plan 808, IMAGE_AI_OFF): the admin does it here.
  async function enablePictureAi(): Promise<void> {
    const padmin = await login('rd_padmin', readinessPassword('rd_padmin'))
    const at = padmin.data.token as string
    const users = (await call('GET', '/admin/users', { token: at })).data as unknown
    const list = (Array.isArray(users) ? users : (users as { users: unknown[] }).users) as Array<{ _id: string; name?: string; imageAiEnabled?: boolean }>
    const me = list.find((u) => u.name === OWNER)
    expect(me, 'owner found by the platform admin').toBeTruthy()
    if (!me!.imageAiEnabled) await call('PUT', `/admin/users/${me!._id}/image-ai`, { token: at, body: { imageAiEnabled: true } })
  }

  log('4. menu design: AI look from words, fonts, logo, texts, save, default')
  if (!(await designs()).some((d) => d.name === DESIGN)) {
    if (skipAi) log('   AI skipped (READINESS_SKIP_AI=1): design not made')
    else {
      await enablePictureAi()
      await page.goto('/menu-design/new')
      await page.getByRole('textbox', { name: 'שם העיצוב' }).fill(DESIGN)
      await page.getByText('תיארו במילים', { exact: true }).first().click()
      await page.getByRole('textbox', { name: 'תיארו במילים' }).fill('תפריט חתונה אלגנטי בגווני שמנת וזהב עם מסגרת דקה')
      logAi('menu designer AI from-words press (2 look + 2 picture calls)', 4)
      await page.getByRole('button', { name: 'הצעת עיצובים' }).click()
      const pick = page.getByRole('button', { name: 'בחירה', exact: true })
      await pick.first().waitFor({ state: 'visible', timeout: 120_000 })
      await shot(page, '10-design-variants')
      notes.designVariants = String(await pick.count())
      await pick.last().click()
      await page.waitForTimeout(2500)
      await page.getByRole('button', { name: 'כוונון' }).click()
      const fonts = ['Bellefair', 'David Libre', 'Assistant']
      for (let i = 0; i < 3; i++) {
        await page.getByRole('combobox', { name: 'חיפוש גופן' }).nth(i).click()
        await page.getByRole('option', { name: fonts[i], exact: true }).click()
        await page.waitForTimeout(500)
      }
      await page.getByRole('radio', { name: 'גדול' }).evaluate((el) => (el as HTMLElement).click())
      await page.getByRole('textbox', { name: 'שם העסק' }).fill('קייטרינג אלמוג')
      await page.getByRole('textbox', { name: 'שורת יצירת קשר' }).fill('יעל 050-1234567')
      await shot(page, '11-design-set')
      await page.getByRole('button', { name: 'שמירה', exact: true }).click()
      await page.waitForURL(/\/menu-design$/, { timeout: 20_000 })
    }
  } else log('   design already exists')
  const design = (await designs()).find((d) => d.name === DESIGN)
  if (design) {
    const defaultId = async (): Promise<string | undefined> => ((await call('GET', '/business', { token })).data as { menuDesign?: { defaultDesignId?: string } }).menuDesign?.defaultDesignId
    if ((await defaultId()) !== design._id) {
      await page.goto('/menu-design')
      await page.getByRole('button', { name: 'קביעה כברירת מחדל' }).first().waitFor()
      await page.getByRole('button', { name: 'קביעה כברירת מחדל' }).first().click()
      await page.waitForTimeout(2500)
      notes.defaultAfterFirstPress = String((await defaultId()) === design._id)
      if ((await defaultId()) !== design._id) {
        await page.reload()
        await page.getByRole('button', { name: 'קביעה כברירת מחדל' }).first().click()
        await page.waitForTimeout(2500)
      }
    }
    expect(await defaultId(), 'the wedding design is the default').toBe(design._id)

    log('5. E3 wears the design: subtitle, bottom note, save; then print-view check (no prices)')
    await openEvent(page, e3Id())
    await page.locator('app-menu-design-switcher button').first().click()
    const opt = page.getByRole('option', { name: DESIGN, exact: true })
    if (await opt.count()) await opt.click()
    await page.getByRole('textbox', { name: 'כותרת משנה' }).fill('ערב חתונה - נועה ואיתי')
    await page.getByRole('textbox', { name: 'הערה בתחתית התפריט' }).fill('בתיאבון!')
    await page.waitForTimeout(800)
    await shot(page, '12-e3-wedding-design')
    await saveEvent(page)
    await openEvent(page, e3Id())
    await page.emulateMedia({ media: 'print' })
    const printText = (await page.locator('.paper').first().innerText()).replace(/\s+/g, ' ')
    notes.printHasShekel = String(/₪/.test(printText))
    notes.printText = printText.slice(0, 400)
    await page.emulateMedia({ media: 'screen' })
  }
  function e3Id(): string {
    return e3Doc!._id
  }

  log('6. a new menu wears the default design (row 52)')
  await page.goto('/menu-intelligence')
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(2500)
  const switcherText = (await page.locator('app-menu-design-switcher').first().innerText()).replace(/\s+/g, ' ').trim()
  readings['CT-D05-52'] = switcherText
  await shot(page, '13-new-menu-default-design')

  if (!skipAi) {
    log('7. AI menu idea (create dialog appears only after deleting the empty first course: F-024)')
    {
      await page.goto('/menu-intelligence')
      await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
      await page.waitForTimeout(2500)
      await page.locator('.section-remove').first().click()
      await page.locator('.fab-main').click()
      await page.getByRole('button', { name: 'AI תפריט' }).click()
      await page.getByRole('textbox', { name: /תאר את האירוע/ }).fill('תפריט לארוחת חג חברה ל-120 אורחים: מנה ראשונה סלט, עיקרית דג או בשר, קינוח שוקולד')
      logAi('menu idea AI generate-menu')
      await page.getByRole('button', { name: 'צור תפריט' }).click()
      await page.getByRole('button', { name: 'החל' }).waitFor({ timeout: 60_000 })
      await page.waitForTimeout(1000)
      const whole = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
      notes.aiMenuIdea = whole.slice(Math.max(0, whole.indexOf('צור תפריט עם AI')), whole.indexOf('צור תפריט עם AI') + 900)
      await shot(page, '14-ai-menu-idea')
      await page.keyboard.press('Escape')
    }
    log('8. menu from text (closest road: library "צור עם AI")')
    const hasText = ((await call('GET', '/data/menuEvents', { token })).data as EventDoc[]).some((e) => /בר מצווה/.test(e.name ?? '') && e.name !== 'בר מצווה - משפחת אדרי')
    if (!hasText) {
      await page.goto('/menu-library')
      await page.waitForTimeout(2000)
      await page.locator('.fab-main').click()
      await page.getByRole('button', { name: 'צור עם AI' }).click()
      await page.getByRole('textbox', { name: /תאר את האירוע/ }).fill('תפריט לבר מצווה: סלט ירקות קצוץ, חזה עוף ברוטב עגבניות, אורז לבן להגשה, מוס שוקולד, ופירות העונה')
      logAi('menu from text AI generate-menu')
      await page.getByRole('button', { name: 'צור תפריט' }).click()
      await page.getByRole('button', { name: 'החל' }).waitFor({ timeout: 60_000 })
      await shot(page, '15-text-menu-result')
      await page.getByText('הוסף כמנה חדשה (לא מקושרת)').last().click()
      await page.getByRole('button', { name: 'החל' }).click()
      await page.waitForURL(/\/menu-intelligence\/[0-9a-f-]+/, { timeout: 20_000 })
      await page.waitForTimeout(3000)
      await shot(page, '16-text-menu-applied')
      const body = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
      readings['CT-D05-51'] = `מקושרות: ${E1_DISH_NAMES.filter((n) => body.includes(n)).length} מתוך 4; פירות העונה ${/פירות העונה/.test(body) && /לא מקושר/.test(body) ? 'לא מקושר' : 'מקושר'}`
    } else log('   text menu already exists')
  }
  // row 50 (the customer menu file): no export of a customer menu exists in this build (plans 768/776 are open)
  readings['CT-D05-50'] = null
  writeFileSync(join(EVIDENCE, 'extra-notes.json'), JSON.stringify(notes, null, 2))

  const mine = parseTruth(readFileSync(TRUTH, 'utf8')).filter((r) => /-D05-(3[3-9]|4\d|5[0-2])$/.test(r.id))
  const results = compare(mine, readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results }, null, 2))
  const bad = results.filter((r) => r.result !== 'pass' && r.result !== 'rule-missing')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS ct-d05b: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  // rows 50-52 are text rows read by eye (row 50 has no export in this build); the numbers must all match
  expect(bad.filter((r) => !/-D05-5[0-2]$/.test(r.id)), 'every E2 day-5 number matches the truth file').toEqual([])
  if (!skipAi) expect(String(readings['CT-D05-52'] ?? ''), 'a new menu wears the default design').toContain(DESIGN)
})
