// Readiness run (plan 912) — private chef, diary day 6 (06/12): an edited event, a second quote, a deposit, a business client.
// Continues on the SCRIPT business of pc-d01 (owner rdpc_noam_43795302 in logins.local.md): no sign-up.
// Replays day 6 through the real screens and compares every number of the day-6 truth table (PC-D06-01 … PC-D06-37).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts pc-d06
//
// Env: READINESS_OWNER (default rdpc_noam_43795302), READINESS_PW_<USER> or the local logins file for the password
//      (lib/secrets.ts), READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE (screenshot folder),
//      READINESS_SKIP_AI=1 (accepted for symmetry; day 6 makes no AI call at all).
// Every step has a "skip what already exists" guard (guests already 14, quote 2, deposit, client, E2, quote 1 of E2).
//
// Drift followed on purpose (each one is a finding or a note in the readiness folder):
//   - E1 was built in day 5 with a course nobody named; a SECOND save of an event with an unnamed course is refused
//     ("חסרים שדות חובה: שם מקטע", F-026), so the script names the course through the category list before saving the edit;
//   - the deposit panel saves by itself when the box loses focus; the stage button "מקדמה שולמה" then opens a small dialog
//     (date + amount, prefilled) that must be confirmed with "שמור" before the stage changes;
//   - E2 is made like E1 (through "פנייה חדשה"), its course is left unnamed on the first save (it is accepted), and the
//     script then repeats the second save to record the F-026 refusal.
import { test, expect, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { clickOption, exactText, log, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdpc_noam_43795302'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-pc-d06')
const APP = process.env.E2E_APP_URL || 'http://localhost:4202'
const E1_NAME = 'יום הולדת 40 - משפחת כהן'
const E2_NAME = 'ארוחה עסקית - חברת אופק'
const CLIENT2 = 'חברת אופק'
const CLIENT2_PHONE = '03-7778899'
const E1_DISHES = ['סלט עגבניות ובצל', 'חזה עוף ברוטב עגבניות ואורז', 'פנה קוטה שוקולד']
const E2_DISHES = ['סלט עגבניות ובצל', 'פילה סלמון עם תפוחי אדמה', 'פנה קוטה שוקולד']

interface EventDoc {
  _id: string
  name?: string
  guestCount?: number
  stage?: string
  pricePerGuest?: number
  sections?: Array<{ name?: string; items?: unknown[] }>
  labour?: unknown[]
  deposit?: { amount?: number; date?: string }
}

interface Quote {
  token: string
  version: number
  sentVia?: string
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

function meterValue(text: string, label: string): string | null {
  const m = text.match(new RegExp(`${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(-?₪?[\\d,]+(?:\\.\\d+)?%?)`))
  return m ? m[1] : null
}

/** A visible button by its text, clicked through the page (the sticky price bar covers some buttons for a real mouse click). */
async function clickText(page: Page, text: string, exact = true): Promise<void> {
  const found = await page.evaluate(
    ({ text, exact }) => {
      const b = [...document.querySelectorAll('button')].filter((x) => (x as HTMLElement).offsetParent && (exact ? x.textContent?.trim() === text : x.textContent?.includes(text)))[0]
      if (!b) return false
      ;(b as HTMLElement).click()
      return true
    },
    { text, exact },
  )
  if (!found) throw new Error(`no visible button "${text}"`)
}

async function findEvent(token: string, name: string): Promise<EventDoc | null> {
  const res = await call('GET', '/data/menuEvents', { token })
  return (res.data as EventDoc[]).find((e) => e.name === name) ?? null
}

async function getEvent(token: string, id: string): Promise<EventDoc> {
  return (await call('GET', `/data/menuEvents/${id}`, { token })).data as EventDoc
}

async function quotesOf(token: string, id: string): Promise<Quote[]> {
  return (await call('GET', `/events/${id}/quotes`, { token })).data as Quote[]
}

async function openEvent(page: Page, id: string): Promise<void> {
  await page.goto(`/menu-intelligence/${id}`)
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(2000)
}

/** Opens every dish's data tile and returns the page text, flattened. */
async function flatText(page: Page, openDishes: boolean): Promise<string> {
  if (openDishes) {
    await page.locator('[aria-label="הצג נתוני מנה"]').evaluateAll((els) => els.forEach((e) => (e as HTMLElement).click()))
    await page.waitForTimeout(600)
  }
  return (await page.locator('body').innerText()).replace(/\s+/g, ' ')
}

function dishRow(flat: string, dish: string): RegExpMatchArray | null {
  return flat.match(new RegExp(`${dish} ₪? ?עלות מזון \\(₪\\) ?([\\d.,]+) ?כמות מנות ?\\d+ ?מקדם המנה ?מנות לאירוע: ?(\\d+) ?עלות למנה ?(₪[\\d.,]+)`))
}

async function coefficient(page: Page): Promise<string | null> {
  return (await page.locator('input').evaluateAll((els) => (els as HTMLInputElement[]).map((e) => e.value).filter((v) => /^1\.\d+$/.test(v))))[0] ?? null
}

async function nameCourseIfEmpty(page: Page): Promise<void> {
  const unnamed = await page.getByRole('button', { name: /לחץ לבחור קטגוריה/ }).count()
  if (unnamed === 0) return
  await clickText(page, 'לחץ לבחור קטגוריה', false)
  await page.waitForTimeout(500)
  await page.evaluate(() => {
    const o = [...document.querySelectorAll('[role=option]')].find((e) => e.textContent?.trim() === 'מנות עיקריות')
    if (!o) throw new Error('no category option')
    ;(o as HTMLElement).click()
  })
  await page.waitForTimeout(500)
}

async function saveEvent(page: Page): Promise<void> {
  await clickText(page, 'שמור תפריט', false)
  await page.waitForURL(/\/menu-library/, { timeout: 20_000 })
}

function todayText(): string {
  const d = new Date()
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

/** Types the deposit in the panel (it saves itself on blur), then confirms the stage dialog "מקדמה שולמה". */
async function payDeposit(page: Page, amount: string): Promise<void> {
  await clickText(page, 'מקדמה')
  await page.getByRole('spinbutton', { name: 'סכום מקדמה' }).fill(amount)
  await page.getByRole('textbox', { name: 'תאריך מקדמה' }).fill(todayText())
  await page.keyboard.press('Tab')
  await page.waitForTimeout(1800)
  await clickText(page, 'מקדמה שולמה')
  await page.waitForTimeout(800)
  await clickText(page, 'שמור')
  await page.waitForTimeout(2000)
}

async function readPayments(page: Page): Promise<{ price: string; received: string; balance: string } | null> {
  await clickText(page, 'תשלומים', false)
  await page.waitForTimeout(900)
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  const m = text.match(/מחיר האירוע כולל מע״מ (₪[\d,.]+) התקבל (₪[\d,.]+).*?יתרה לתשלום (₪[\d,.]+)/)
  return m ? { price: m[1], received: m[2], balance: m[3] } : null
}

test('PC day 6: edit E1, quote 2, deposit, business client E2 (script business of day 1)', async ({ page, browser }) => {
  test.setTimeout(900_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = {}
  page.on('dialog', (d) => d.accept().catch(() => undefined))

  log('0. sign in as the script owner')
  const session = await login(OWNER, readinessPassword(OWNER))
  const token = session.data.token as string
  expect(token, `${OWNER} can log in through the server`).toBeTruthy()
  await signIn(page)

  // ---------------------------------------------------------------- E1
  const e1 = await findEvent(token, E1_NAME)
  expect(e1, 'E1 exists (made by pc-d05)').not.toBeNull()
  const e1Id = e1!._id

  log('1. E1: guests 12 -> 14 (the unnamed course is named first, F-026)')
  await openEvent(page, e1Id)
  if ((await getEvent(token, e1Id)).guestCount !== 14) {
    await page.getByRole('spinbutton', { name: 'אורחים' }).fill('14')
    await page.keyboard.press('Tab')
    await page.waitForTimeout(800)
    await nameCourseIfEmpty(page)
    await saveEvent(page)
    expect((await getEvent(token, e1Id)).guestCount, 'the edit reached the server').toBe(14)
    await openEvent(page, e1Id)
  } else log('   guests already 14')
  const f1 = await flatText(page, true)
  const rows1 = E1_DISHES.map((d) => dishRow(f1, d))
  readings['PC-D06-01'] = rows1[0]?.[2] ?? null
  readings['PC-D06-02'] = await coefficient(page)
  readings['PC-D06-03'] = rows1[0] ? `₪${rows1[0][1]} · ${rows1[0][3]}` : null
  readings['PC-D06-04'] = rows1[1] ? `₪${rows1[1][1]} · ${rows1[1][3]}` : null
  readings['PC-D06-05'] = rows1[2] ? `₪${rows1[2][1]} · ${rows1[2][3]}` : null
  const m1 = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['PC-D06-06'] = meterValue(m1, 'עלות כוללת')
  readings['PC-D06-07'] = meterValue(m1, 'הכנסה כוללת')
  readings['PC-D06-08'] = meterValue(m1, 'הכנסה ללא מע״מ')
  readings['PC-D06-09'] = meterValue(m1, 'מע״מ (18%)')
  readings['PC-D06-10'] = meterValue(m1, 'עלות צוות')
  readings['PC-D06-11'] = meterValue(m1, 'רווח לאורח')
  readings['PC-D06-12'] = meterValue(m1, 'אחוז רווח')
  readings['PC-D06-13'] = meterValue(m1, 'מחיר מינימום לאורח, כולל מע״מ')
  readings['PC-D06-14'] = m1.match(/מומלץ להוסיף (₪[\d,.]+) מרווח ביטחון/)?.[1] ?? null
  await shot(page, '01-e1-menu-rows-and-meter')

  log('2. E1: quote 2 (create, send by WhatsApp), the client page')
  let quotes1 = await quotesOf(token, e1Id)
  if (!quotes1.some((q) => q.version === 2)) {
    await clickText(page, 'צור הצעת מחיר')
    await expect(page.getByText(/גרסה 2 /).first()).toBeVisible({ timeout: 15_000 })
    quotes1 = await quotesOf(token, e1Id)
  } else log('   quote 2 already exists')
  if (!quotes1.find((q) => q.version === 2)?.sentVia) {
    await page.locator('button[aria-label="שליחה בוואטסאפ"]').first().evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(2000)
    quotes1 = await quotesOf(token, e1Id)
  }
  const panel1 = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  const v2 = panel1.match(/גרסה 2 · ([\d.]+) · (₪[\d,]+)/)
  const v1 = panel1.match(/גרסה 1 · [\d.]+ · (₪[\d,]+)/)
  readings['PC-D06-18'] = v2 && v1 ? `גרסה 2 · ${v2[1]} · ${v2[2]} (גרסה 1 · ${v1[1]} stays in the list)` : null
  await shot(page, '02-e1-quote-panel')
  const quote2 = quotes1.find((q) => q.version === 2)
  expect(quote2, 'quote version 2 exists').toBeTruthy()
  expect(quotes1.some((q) => q.version === 1), 'the 12-guest quote stays as version 1').toBe(true)
  const ctx = await browser.newContext({ locale: 'he-IL', viewport: { width: 1280, height: 900 } })
  const stranger = await ctx.newPage()
  await stranger.goto(`${APP}/q/${quote2!.token}`)
  await stranger.getByText('סה״כ לתשלום').waitFor({ timeout: 20_000 })
  const q2 = (await stranger.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['PC-D06-15'] = q2.match(/סה״כ לתשלום ?(₪[\d,.]+)/)?.[1] ?? null
  readings['PC-D06-16'] = q2.match(/מע״מ \(18%\) ?(₪[\d,.]+)/)?.[1] ?? null
  readings['PC-D06-17'] = q2.match(/סה״כ לפני מע״מ ?(₪[\d,.]+)/)?.[1] ?? null
  await shot(stranger, '03-e1-client-quote-2')
  expect(/רווח|עלות מזון|עלות צוות/.test(q2), 'no cost or profit on the client quote page').toBe(false)
  expect(/ההצעה בתוקף עד/.test(q2), 'the client page states a validity date').toBe(true)
  const oldQuote = quotes1.find((q) => q.version === 1)!
  await stranger.goto(`${APP}/q/${oldQuote.token}`)
  await stranger.getByText('סה״כ לתשלום').waitFor({ timeout: 20_000 })
  const q1 = (await stranger.locator('body').innerText()).replace(/\s+/g, ' ')
  expect(/קיימת גרסה חדשה יותר של ההצעה/.test(q1), 'the old quote page says a newer version exists').toBe(true)
  await ctx.close()

  log('3. E1: deposit 1,000 paid today -> stage "מקדמה שולמה"')
  await openEvent(page, e1Id)
  if ((await getEvent(token, e1Id)).stage !== 'deposit_paid') await payDeposit(page, '1000')
  else log('   E1 already at deposit_paid')
  await openEvent(page, e1Id)
  const pay1 = await readPayments(page)
  readings['PC-D06-19'] = pay1 ? `מחיר האירוע כולל מע״מ ${pay1.price} · התקבל ${pay1.received} · יתרה לתשלום ${pay1.balance}` : null
  await shot(page, '04-e1-payments')
  expect((await getEvent(token, e1Id)).stage, 'E1 is at stage deposit_paid').toBe('deposit_paid')

  // ---------------------------------------------------------------- E2
  log('4. client חברת אופק')
  const clients = (await call('GET', '/data/clients', { token })).data as Array<{ name?: string }>
  if (!clients.some((c) => c.name === CLIENT2)) {
    await page.goto('/clients')
    await page.getByRole('button', { name: 'הוסף לקוח חדש' }).click()
    await page.getByRole('textbox', { name: 'שם לקוח' }).fill(CLIENT2)
    await page.getByRole('textbox', { name: 'טלפון לקוח' }).fill(CLIENT2_PHONE)
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await expect(page.getByRole('link', { name: CLIENT2 }).first()).toBeVisible({ timeout: 15_000 })
  } else log('   client already exists')
  await shot(page, '05-clients')

  log('5. E2 from "פנייה חדשה": client, name, date 11/12/2026, 20 guests, type עסקי')
  let e2 = await findEvent(token, E2_NAME)
  if (!e2) {
    await page.goto('/menu-library')
    await page.waitForTimeout(1500)
    await clickText(page, 'פנייה חדשה', false)
    const picker = page.getByRole('combobox', { name: 'שם או טלפון' })
    await picker.click()
    await picker.pressSequentially(CLIENT2, { delay: 25 })
    await clickOption(page, new RegExp(CLIENT2))
    await page.locator('#inquiry-event-name').fill(E2_NAME)
    await page.locator('#inquiry-date').fill('11/12/2026')
    await page.locator('#inquiry-guests').fill('20')
    await page.getByRole('textbox', { name: 'סוג אירוע' }).click()
    await clickOption(page, exactText('עסקי'))
    await shot(page, '06-inquiry-dialog')
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForTimeout(2500)
    e2 = await findEvent(token, E2_NAME)
  }
  expect(e2, 'E2 exists').not.toBeNull()
  const e2Id = e2!._id

  log('6. E2 event page: style, course, dishes, price 240, extra 200, labour')
  await openEvent(page, e2Id)
  const built = (e2!.sections ?? []).flatMap((s) => s.items ?? []).length >= 3 && e2!.pricePerGuest === 240 && (e2!.labour ?? []).length >= 3
  if (!built) {
    await page.getByRole('button', { name: 'סגנון הגשה' }).click()
    await clickOption(page, exactText('מנות / קורסים'))
    await page.getByText('+ הוסף קורס').first().click()
    await page.getByText('+ הוסף מנה').first().click()
    for (const dish of E2_DISHES) {
      const combo = page.getByRole('combobox', { name: 'חפש מנה או הכנה...' })
      await combo.click()
      await combo.pressSequentially(dish, { delay: 25 })
      await clickOption(page, exactText(dish))
      await page.waitForTimeout(1200)
    }
    await page.getByRole('spinbutton', { name: /מחיר לאורח ללקוח/ }).fill('240')
    await page.getByRole('spinbutton', { name: 'עלויות נוספות' }).fill('200')
    await page.getByRole('button', { name: 'הוספת תפקיד' }).click()
    await page.getByRole('button', { name: 'הוספת תפקיד' }).click()
    await page.getByRole('button', { name: 'הוספת תפקיד' }).click()
    await page.getByRole('button', { name: 'שף', exact: true }).nth(1).click()
    await clickOption(page, exactText('עוזר מטבח'))
    await page.getByRole('button', { name: 'שף', exact: true }).nth(1).click()
    await clickOption(page, exactText('מלצר'))
    const hours = page.getByRole('spinbutton', { name: 'שעות' })
    await hours.nth(0).fill('6')
    await hours.nth(0).press('Tab')
    await hours.nth(1).fill('5')
    await hours.nth(1).press('Tab')
    // the waiter line: two waiters (the third "כמות" box is the waiter line's count)
    const counts = page.getByRole('spinbutton', { name: 'כמות', exact: true })
    await counts.nth(2).fill('2')
    await counts.nth(2).press('Tab')
    await shot(page, '07-e2-before-save')
    await saveEvent(page)
    await openEvent(page, e2Id)
  } else log('   E2 already built')

  log('7. E2: read menu rows and price meter')
  const f2 = await flatText(page, true)
  const rows2 = E2_DISHES.map((d) => dishRow(f2, d))
  readings['PC-D06-20'] = rows2[0]?.[2] ?? null
  readings['PC-D06-21'] = await coefficient(page)
  readings['PC-D06-22'] = rows2[0] ? `₪${rows2[0][1]} · ${rows2[0][3]}` : null
  readings['PC-D06-23'] = rows2[1] ? `₪${rows2[1][1]} · ${rows2[1][3]}` : null
  readings['PC-D06-24'] = rows2[2] ? `₪${rows2[2][1]} · ${rows2[2][3]}` : null
  const m2 = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['PC-D06-25'] = meterValue(m2, 'עלות כוללת')
  readings['PC-D06-26'] = meterValue(m2, 'הכנסה כוללת')
  readings['PC-D06-27'] = meterValue(m2, 'הכנסה ללא מע״מ')
  readings['PC-D06-28'] = meterValue(m2, 'מע״מ (18%)')
  readings['PC-D06-29'] = meterValue(m2, 'עלות צוות')
  readings['PC-D06-30'] = meterValue(m2, 'רווח לאורח')
  readings['PC-D06-31'] = meterValue(m2, 'אחוז רווח')
  readings['PC-D06-32'] = meterValue(m2, 'מחיר מינימום לאורח, כולל מע״מ')
  readings['PC-D06-33'] = m2.match(/מומלץ להוסיף (₪[\d,.]+) מרווח ביטחון/)?.[1] ?? null
  await shot(page, '08-e2-menu-rows-and-meter')

  log('8. E2: quote 1 (create, send), the client page')
  let quotes2 = await quotesOf(token, e2Id)
  if (!quotes2.some((q) => q.version === 1)) {
    await clickText(page, 'צור הצעת מחיר')
    await expect(page.getByText(/גרסה 1 /).first()).toBeVisible({ timeout: 15_000 })
    quotes2 = await quotesOf(token, e2Id)
  }
  if (!quotes2.find((q) => q.version === 1)?.sentVia) {
    await page.locator('button[aria-label="שליחה בוואטסאפ"]').first().evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(2000)
    quotes2 = await quotesOf(token, e2Id)
  }
  const e2quote = quotes2.find((q) => q.version === 1)
  expect(e2quote, 'E2 quote version 1 exists').toBeTruthy()
  const ctx2 = await browser.newContext({ locale: 'he-IL', viewport: { width: 1280, height: 900 } })
  const stranger2 = await ctx2.newPage()
  await stranger2.goto(`${APP}/q/${e2quote!.token}`)
  await stranger2.getByText('סה״כ לתשלום').waitFor({ timeout: 20_000 })
  const qq = (await stranger2.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['PC-D06-34'] = qq.match(/סה״כ לתשלום ?(₪[\d,.]+)/)?.[1] ?? null
  readings['PC-D06-35'] = qq.match(/מע״מ \(18%\) ?(₪[\d,.]+)/)?.[1] ?? null
  readings['PC-D06-36'] = qq.match(/סה״כ לפני מע״מ ?(₪[\d,.]+)/)?.[1] ?? null
  await shot(stranger2, '09-e2-client-quote')
  expect(/רווח|עלות מזון|עלות צוות/.test(qq), 'no cost or profit on the client quote page').toBe(false)
  await ctx2.close()

  log('9. E2: deposit 1,200 paid today')
  if ((await getEvent(token, e2Id)).stage !== 'deposit_paid') await payDeposit(page, '1200')
  else log('   E2 already at deposit_paid')
  await openEvent(page, e2Id)
  const pay2 = await readPayments(page)
  readings['PC-D06-37'] = pay2 ? `${pay2.price} · התקבל ${pay2.received} · יתרה ${pay2.balance}` : null
  await shot(page, '10-e2-payments')

  log('10. F-026 check: a second save of E2 (course never named) is refused')
  const before = (await getEvent(token, e2Id)) as EventDoc & { updatedAt?: number }
  await clickText(page, 'שמור תפריט', false)
  await page.waitForTimeout(1500)
  const toast = (await page.locator('body').innerText()).includes('חסרים שדות חובה')
  const after = (await getEvent(token, e2Id)) as EventDoc & { updatedAt?: number }
  const refused = toast && after.updatedAt === before.updatedAt
  console.log(`F-026 second save of an event with an unnamed course: ${refused ? 'REFUSED (toast "חסרים שדות חובה: שם מקטע", nothing sent)' : 'accepted'}`)

  const results = compare(loadTruth('D06'), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results, f026Refused: refused }, null, 2))
  const bad = results.filter((r) => r.result !== 'pass')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS pc-d06: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  expect(bad, 'every day-6 number matches the truth file').toEqual([])
})
