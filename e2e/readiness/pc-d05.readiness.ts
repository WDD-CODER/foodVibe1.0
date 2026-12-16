// Readiness run (plan 912) — private chef, diary day 5 (05/12): second client, a menu idea from the AI, quote 1.
// Continues on the SCRIPT business of pc-d01 (owner rdpc_noam_43795302 in logins.local.md): no sign-up.
// Replays day 5 through the real screens and compares every number of the day-5 truth table (PC-D05-01 … PC-D05-17).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts pc-d05
//
// Env: READINESS_OWNER (default rdpc_noam_43795302), READINESS_PW_<USER> or the local logins file for the password
//      (lib/secrets.ts), READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE (screenshot folder),
//      READINESS_SKIP_AI=1 (leave the one real AI call out).
// Every step has a "skip what already exists" guard (client, venue, event, quote). The AI step runs only when the event
// does not exist yet, and writes its line to ai-calls.log BEFORE it calls the model.
//
// Drift followed on purpose (each one is a finding in the readiness findings folder):
//   - the AI menu button on a new menu opens the EDIT dialog until the empty first course is deleted; the script deletes it
//     to reach the CREATE dialog (F-024), judges the answer and closes the dialog without applying (the chef keeps nothing);
//   - the owner's "פנייה חדשה" dialog creates the event for a client (name, date, guests, type); the style, venue, dishes,
//     price, extra costs and labour are then typed on the event page;
//   - the quote is marked sent through "שליחה בוואטסאפ" (the stage button alone does not mark the quote sent).
import { test, expect, type Page } from '@playwright/test'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { clickOption, exactText, log, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdpc_noam_43795302'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-pc-d05')
const AI_LOG = process.env.READINESS_AI_LOG || join(READINESS_DIR, 'ai-calls.log')
const CLIENT = 'משפחת כהן'
const PHONE = '054-1112233'
const VENUE = 'בית משפחת כהן - הרצליה פיתוח'
const EVENT_NAME = 'יום הולדת 40 - משפחת כהן'
const AI_TEXT = 'תפריט ערב חגיגי ל-12 אורחים: מנה ראשונה סלט, עיקרית עוף או דג, קינוח שוקולד'
const DISHES = ['סלט עגבניות ובצל', 'חזה עוף ברוטב עגבניות ואורז', 'פנה קוטה שוקולד']

interface EventDoc {
  _id: string
  name?: string
  sections?: Array<{ items?: unknown[] }>
  pricePerGuest?: number
  labour?: unknown[]
}

async function signIn(page: Page): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(OWNER)
  await page.locator('#auth-password').fill(readinessPassword(OWNER))
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
}

function meterValue(text: string, label: string): string | null {
  const m = text.match(new RegExp(`${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(-?₪?[\\d,]+(?:\\.\\d+)?%?)`))
  return m ? m[1] : null
}

async function findEvent(token: string): Promise<EventDoc | null> {
  const res = await call('GET', '/data/menuEvents', { token })
  return (res.data as EventDoc[]).find((e) => e.name === EVENT_NAME) ?? null
}

/** The visible copy of a button (the page also holds hidden duplicates for small screens). */
function visibleButton(page: Page, name: string | RegExp) {
  return page.locator('button:visible').filter({ hasText: name }).first()
}

test('PC day 5: second client, AI menu idea, event E1 and quote 1 (script business of day 1)', async ({ page, browser }) => {
  test.setTimeout(900_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = {}
  // leaving a menu with an unsaved draft raises the browser's "leave page?" box: accept it, or the page never changes
  page.on('dialog', (d) => d.accept().catch(() => undefined))

  log('0. sign in as the script owner')
  const session = await login(OWNER, readinessPassword(OWNER))
  const token = session.data.token as string
  expect(token, `${OWNER} can log in through the server`).toBeTruthy()
  await signIn(page)

  log('1. client משפחת כהן')
  const clients = (await call('GET', '/data/clients', { token })).data as Array<{ name?: string; phone?: string }>
  if (!clients.some((c) => c.name === CLIENT)) {
    await page.goto('/clients')
    await page.getByRole('button', { name: 'הוסף לקוח חדש' }).click()
    await page.getByRole('textbox', { name: 'שם לקוח' }).fill(CLIENT)
    await page.getByRole('textbox', { name: 'טלפון לקוח' }).fill(PHONE)
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await expect(page.getByRole('link', { name: CLIENT }).first()).toBeVisible({ timeout: 15_000 })
  } else log('   client already exists')
  await shot(page, '01-clients')

  log('2. venue')
  const venues = (await call('GET', '/data/venues', { token })).data as Array<{ nameHebrew?: string }>
  if (!venues.some((v) => v.nameHebrew === VENUE)) {
    await page.goto('/venues/add')
    await page.getByRole('textbox', { name: 'שם', exact: true }).fill(VENUE)
    await page.getByRole('textbox', { name: 'כתובת' }).fill('הרצליה פיתוח')
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForURL(/\/venues\/list/, { timeout: 15_000 })
  } else log('   venue already exists')
  await shot(page, '02-venues')

  let event = await findEvent(token)

  log('3. [AI] menu idea (only when the event does not exist yet; judged, then closed without applying)')
  if (!event && process.env.READINESS_SKIP_AI !== '1') {
    await page.goto('/menu-intelligence')
    await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
    // a new menu opens with one empty course, which makes the AI dialog an EDIT dialog (F-024): delete the course first
    await page.locator('button.section-remove').first().click()
    await page.getByRole('button', { name: 'פעולות מהירות' }).click()
    await page.getByRole('button', { name: 'AI תפריט' }).first().click()
    const box = page.getByRole('textbox', { name: /תאר את האירוע/ })
    await expect(box, 'the CREATE dialog is shown once the empty course is gone').toBeVisible()
    await box.fill(AI_TEXT)
    appendFileSync(AI_LOG, `${new Date().toISOString().slice(0, 10)} ${new Date().toTimeString().slice(0, 5)} | PC-D05-script | menu idea from the AI (create dialog, generate-menu)\n`)
    await page.getByRole('button', { name: 'צור תפריט' }).click()
    await expect(page.getByRole('button', { name: 'החל' })).toBeVisible({ timeout: 60_000 })
    const answer = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    await shot(page, '03-ai-menu-answer')
    writeFileSync(join(EVIDENCE, 'ai-menu-answer.txt'), answer)
    // quality: a starter, a main and a dessert, no prices
    expect(/ראשונות/.test(answer) && /עיקריות/.test(answer) && /קינוחים/.test(answer), 'AI menu has starter, main and dessert groups').toBe(true)
    expect(/₪\s?\d/.test(answer.split('ראשונות')[1] ?? ''), 'AI menu lists no prices').toBe(false)
    // nothing is applied: the chef builds the event from his own dishes; leaving the page drops the draft
    await page.goto('/menu-library')
  } else log('   skipped (event exists or READINESS_SKIP_AI=1)')

  log('4. event E1 from "פנייה חדשה": client, name, date, guests, type')
  if (!event) {
    await page.goto('/menu-library')
    await page.waitForTimeout(1500)
    // the top bar sits over this button for a real mouse click (see notes/PC-D05.md): click it through the page
    await visibleButton(page, 'פנייה חדשה').evaluate((el) => (el as HTMLElement).click())
    const picker = page.getByRole('combobox', { name: 'שם או טלפון' })
    await picker.click()
    await picker.pressSequentially(CLIENT, { delay: 25 })
    await clickOption(page, new RegExp(CLIENT))
    await page.locator('#inquiry-event-name').fill(EVENT_NAME)
    await page.locator('#inquiry-date').fill('08/12/2026')
    await page.locator('#inquiry-guests').fill('12')
    await page.getByRole('textbox', { name: 'סוג אירוע' }).click()
    await clickOption(page, exactText('פרטי'))
    await shot(page, '04-inquiry-dialog')
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForTimeout(2500)
    event = await findEvent(token)
  }
  expect(event, 'the event exists').not.toBeNull()
  const eventId = event!._id

  log('5. event page: style, venue, course, dishes, price, extra costs, labour')
  await page.goto(`/menu-intelligence/${eventId}`)
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(1500)
  const built = (event!.sections ?? []).flatMap((s) => s.items ?? []).length >= 3 && event!.pricePerGuest === 250 && (event!.labour ?? []).length >= 3
  if (!built) {
    await page.getByRole('button', { name: 'סגנון הגשה' }).click()
    await clickOption(page, exactText('מנות / קורסים'))
    await page.getByRole('textbox', { name: 'בחר אתר' }).click()
    await clickOption(page, exactText(VENUE))
    await page.getByText('+ הוסף קורס').first().click()
    await page.getByText('+ הוסף מנה').first().click()
    for (const dish of DISHES) {
      const combo = page.getByRole('combobox', { name: 'חפש מנה או הכנה...' })
      await combo.click()
      await combo.pressSequentially(dish, { delay: 25 })
      await clickOption(page, exactText(dish))
      await page.waitForTimeout(1200)
    }
    await page.getByRole('spinbutton', { name: /מחיר לאורח ללקוח/ }).fill('250')
    await page.getByRole('spinbutton', { name: 'עלויות נוספות' }).fill('150')
    // labour: the first role line is the chef (₪800 per event); line 2 becomes the kitchen assistant, line 3 the waiter
    await page.getByRole('button', { name: 'הוספת תפקיד' }).click()
    await page.getByRole('button', { name: 'הוספת תפקיד' }).click()
    await page.getByRole('button', { name: 'הוספת תפקיד' }).click()
    await page.getByRole('button', { name: 'שף', exact: true }).nth(1).click()
    await clickOption(page, exactText('עוזר מטבח'))
    await page.getByRole('button', { name: 'שף', exact: true }).nth(1).click()
    await clickOption(page, exactText('מלצר'))
    const hours = page.getByRole('spinbutton', { name: 'שעות' })
    await hours.nth(0).fill('5')
    await hours.nth(0).press('Tab')
    await hours.nth(1).fill('4')
    await hours.nth(1).press('Tab')
    await shot(page, '05-event-before-save')
    await visibleButton(page, 'שמור תפריט').click()
    await page.waitForURL(/\/menu-library/, { timeout: 20_000 })
    await page.goto(`/menu-intelligence/${eventId}`)
    await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  } else log('   event already built')
  await page.waitForTimeout(2000)

  log('6. read the menu rows')
  await page.locator('[aria-label="הצג נתוני מנה"]').evaluateAll((els) => els.forEach((e) => (e as HTMLElement).click()))
  await page.waitForTimeout(600)
  const flat = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  const rowOf = (dish: string) => flat.match(new RegExp(`${dish} ₪? ?עלות מזון \\(₪\\) ?([\\d.,]+) ?כמות מנות ?\\d+ ?מקדם המנה ?מנות לאירוע: ?(\\d+) ?עלות למנה ?(₪[\\d.,]+)`))
  const [r1, r2, r3] = DISHES.map(rowOf)
  readings['PC-D05-01'] = r1?.[2] ?? null
  readings['PC-D05-02'] = (await page.locator('input').evaluateAll((els) => (els as HTMLInputElement[]).map((e) => e.value).filter((v) => /^1\.\d+$/.test(v))))[0] ?? null
  readings['PC-D05-03'] = r1 ? `₪${r1[1]} · ${r1[3]}` : null
  readings['PC-D05-04'] = r2 ? `₪${r2[1]} · ${r2[3]}` : null
  readings['PC-D05-05'] = r3 ? `₪${r3[1]} · ${r3[3]}` : null
  await shot(page, '06-menu-rows')

  log('7. read the price meter')
  const meter = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['PC-D05-06'] = meterValue(meter, 'עלות כוללת')
  readings['PC-D05-07'] = meterValue(meter, 'הכנסה כוללת')
  readings['PC-D05-08'] = meterValue(meter, 'הכנסה ללא מע״מ')
  readings['PC-D05-09'] = meterValue(meter, 'מע״מ (18%)')
  readings['PC-D05-10'] = meterValue(meter, 'עלות צוות')
  readings['PC-D05-11'] = meterValue(meter, 'רווח לאורח')
  readings['PC-D05-12'] = meterValue(meter, 'אחוז רווח')
  readings['PC-D05-13'] = meterValue(meter, 'מחיר מינימום לאורח, כולל מע״מ')
  readings['PC-D05-14'] = meter.match(/מומלץ להוסיף (₪[\d,.]+) מרווח ביטחון/)?.[1] ?? null
  await shot(page, '07-price-meter')

  log('8. quote 1: create, stage, mark sent, read the client page')
  if (!/גרסה 1 /.test(meter)) {
    // the sticky price bar covers this button on a 900 px high window: click it through the page
    await page.getByRole('button', { name: 'צור הצעת מחיר' }).evaluate((el) => (el as HTMLElement).click())
    await expect(page.getByText(/גרסה 1 /).first()).toBeVisible({ timeout: 15_000 })
  }
  await page.getByRole('button', { name: 'הצעת מחיר נשלחה' }).first().evaluate((el) => (el as HTMLElement).click())
  await page.waitForTimeout(1500)
  if (/עוד לא נשלחה/.test(await page.locator('body').innerText())) {
    await page.locator('button[aria-label="שליחה בוואטסאפ"]').first().evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(2000)
  }
  const panel = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['PC-D05-15'] = panel.match(/גרסה 1 · [\d.]+ · (₪[\d,]+)/)?.[1] ?? null
  await shot(page, '08-quote-panel')
  const quotes = (await call('GET', `/events/${eventId}/quotes`, { token })).data as Array<{ token: string; version: number }>
  const quote = quotes.find((q) => q.version === 1)
  expect(quote, 'quote version 1 exists').toBeTruthy()
  const ctx = await browser.newContext({ locale: 'he-IL', viewport: { width: 1280, height: 900 } })
  const stranger = await ctx.newPage()
  await stranger.goto(`${process.env.E2E_APP_URL || 'http://localhost:4202'}/q/${quote!.token}`)
  await stranger.getByText('סה״כ לתשלום').waitFor({ timeout: 20_000 })
  const q = (await stranger.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['PC-D05-16'] = q.match(/מע״מ \(18%\) ?(₪[\d,.]+)/)?.[1] ?? null
  readings['PC-D05-17'] = q.match(/סה״כ לפני מע״מ ?(₪[\d,.]+)/)?.[1] ?? null
  await shot(stranger, '09-client-quote')
  expect(/רווח|עלות מזון|עלות צוות/.test(q), 'no cost or profit on the client quote page').toBe(false)
  await ctx.close()

  log('9. calendar: E1 shows on 8 December 2026')
  await page.goto('/events-calendar')
  await page.waitForTimeout(1500)
  for (let i = 0; i < 24 && !(await page.locator('body').innerText()).includes('דצמבר 2026'); i++) {
    await page.getByRole('button', { name: 'הבא' }).click()
    await page.waitForTimeout(300)
  }
  await shot(page, '10-calendar')
  const calendar = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  expect(/\b8 יום הולדת 40 - משפחת כהן/.test(calendar), 'E1 is on 8 December in the calendar').toBe(true)

  const results = compare(loadTruth('D05'), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results }, null, 2))
  const bad = results.filter((r) => r.result !== 'pass')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS pc-d05: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  expect(bad, 'every day-5 number matches the truth file').toEqual([])
})
