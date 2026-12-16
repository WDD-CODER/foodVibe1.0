// Readiness run (plan 912) — private chef, diary day 8 (08/12): E1 is cooked and closed; stock count (AI); big event E3 opened.
// Continues on the SCRIPT business of pc-d01 (owner rdpc_noam_43795302, staff rdpc_serve_43795302 in logins.local.md): no sign-up.
// Compares every number of the day-8 truth table (PC-D08-01 … PC-D08-33).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts pc-d08
//
// Env: READINESS_OWNER, READINESS_STAFF, READINESS_PW_<USER> or the local logins file (lib/secrets.ts), READINESS_TRUTH,
//      READINESS_API, READINESS_EVIDENCE, READINESS_AI_LOG, READINESS_SKIP_AI=1 (type the four counts by hand instead of the AI draft).
// Skip-what-exists guards: E1 already at execution / finished, payments already typed, closing already done, a final count with
// four lines already exists (also gates the AI call), client and event E3 already exist.
//
// Drift followed on purpose (each is a finding or a note in the readiness folder):
//   - the closing dialog shows the difference of a supplier row only when it is over the threshold (nothing for "within");
//   - the closing dialog shows no actual-cost total (PC-D08-28 is read only through the profit);
//   - the payments panel has no "באיחור" line when nothing is overdue;
//   - the line values of a closed count are on no screen (F-039): PC-D08-02..05 are null readings;
//   - the AI count draft lists all four lines as "לא זוהה" with candidate chips; the script picks the diary's product chips (F-040).
import { test, expect, type Page } from '@playwright/test'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { clickOption, exactText, log, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdpc_noam_43795302'
const STAFF = process.env.READINESS_STAFF || 'rdpc_serve_43795302'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-pc-d08')
const AI_LOG = process.env.READINESS_AI_LOG || join(READINESS_DIR, 'ai-calls.log')
const E1_NAME = 'יום הולדת 40 - משפחת כהן'
const E3_NAME = 'ארוחת אירוסין - משפחת מזרחי'
const CLIENT3 = 'משפחת מזרחי'
const CLIENT3_PHONE = '052-4445566'
const E3_DISHES = ['סלט עגבניות ובצל', 'חזה עוף ברוטב עגבניות ואורז', 'פילה סלמון עם תפוחי אדמה', 'פנה קוטה שוקולד']
const COUNT_TEXT = 'ספרתי: בצל קילו אחד, שמן זית שני ליטר, תפוחי אדמה חמישה קילו ושק אורז אחד'
const S_MOTI = 'ירקות השוק של מוטי'
const S_ALON = 'סיטונאות אלון'
const S_BUTCHER = 'הקצב של בן-דוד'

interface EventDoc {
  _id: string
  name?: string
  stage?: string
  guestCount?: number
  pricePerGuest?: number
  sections?: Array<{ items?: unknown[] }>
  labour?: unknown[]
  payments?: Array<{ amount?: number; paidDate?: string; dueDate?: string }>
  planSnapshot?: { suppliers: Array<{ supplierId: string; name: string }> }
  closing?: { purchases?: unknown[] }
  servingTypeSnapshot?: { name?: string; coefficient?: number }
}
interface CountDoc { _id: string; status: string; lines: unknown[]; totalValue?: number }

function aiLog(what: string): void {
  const d = new Date()
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  appendFileSync(AI_LOG, `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${hm} | PC-D08-script | ${what}\n`)
}

async function signIn(page: Page, user: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(user)
  await page.locator('#auth-password').fill(readinessPassword(user))
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
}

/** A visible button by its text, clicked through the page (the sticky price bar covers some buttons for a real mouse click). */
async function clickText(page: Page, text: string, exact = true, scope = 'body'): Promise<void> {
  const found = await page.evaluate(
    ({ text, exact, scope }) => {
      const root = document.querySelector(scope) ?? document.body
      const b = [...root.querySelectorAll('button')].filter((x) => (x as HTMLElement).offsetParent && (exact ? x.textContent?.trim() === text : x.textContent?.trim().startsWith(text)))[0]
      if (!b) return false
      ;(b as HTMLElement).click()
      return true
    },
    { text, exact, scope },
  )
  if (!found) throw new Error(`no visible button "${text}" in ${scope}`)
}

const flat = (s: string): string => s.replace(/\s+/g, ' ').trim()

async function findEvent(token: string, name: string): Promise<EventDoc | null> {
  const res = await call('GET', '/data/menuEvents', { token })
  return (res.data as EventDoc[]).find((e) => e.name === name) ?? null
}

async function getEvent(token: string, id: string): Promise<EventDoc> {
  return (await call('GET', `/data/menuEvents/${id}`, { token })).data as EventDoc
}

async function openEvent(page: Page, id: string): Promise<void> {
  await page.goto(`/menu-intelligence/${id}`)
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(2500)
}

function money(text: string, label: string): string | null {
  const m = text.match(new RegExp(`${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(-?₪?-?[\\d,]+(?:\\.\\d+)?%?)`))
  return m ? m[1] : null
}

/** Opens every dish's data tile and returns the page text, flattened. */
async function flatText(page: Page): Promise<string> {
  await page.locator('[aria-label="הצג נתוני מנה"]').evaluateAll((els) => els.forEach((e) => (e as HTMLElement).click()))
  await page.waitForTimeout(600)
  return flat(await page.locator('body').innerText())
}

function dishRow(text: string, dish: string): RegExpMatchArray | null {
  return text.match(new RegExp(`${dish} ₪? ?עלות מזון \\(₪\\) ?([\\d.,]+) ?כמות מנות ?\\d+ ?מקדם המנה ?מנות לאירוע: ?(\\d+) ?עלות למנה ?(₪[\\d.,]+)`))
}

function todayText(): string {
  const d = new Date()
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

async function pastHandling(sp: Page): Promise<void> {
  const agree = sp.getByRole('button', { name: /אני מסכים/ })
  if ((await agree.count()) > 0) {
    await sp.evaluate(() => [...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 20 && /תנאי/.test((e as HTMLElement).innerText || '')).forEach((e) => (e.scrollTop = e.scrollHeight)))
    await agree.click()
    await sp.waitForTimeout(1500)
  }
}

test('PC day 8: close E1, stock count (AI), open E3 (script business of day 1)', async ({ page, browser }) => {
  test.setTimeout(900_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = {}
  page.on('dialog', (d) => d.accept().catch(() => undefined))

  log('0. sign in as the owner')
  const token = (await login(OWNER, readinessPassword(OWNER))).data.token as string
  expect(token, `${OWNER} can log in`).toBeTruthy()
  await signIn(page, OWNER)
  let e1 = (await findEvent(token, E1_NAME))!
  expect(e1, 'E1 exists (made by pc-d05)').toBeTruthy()

  // ---------------------------------------------------------------- E1: execution, second payment
  log('1. E1 -> "ביצוע"')
  await openEvent(page, e1._id)
  if (e1.stage === 'ordering') {
    await clickText(page, 'ביצוע')
    await page.waitForTimeout(1500)
  } else log(`   E1 already at ${e1.stage}`)
  e1 = await getEvent(token, e1._id)
  expect(['execution', 'finished'], 'E1 is at execution (or already finished)').toContain(e1.stage)

  log('2. payments: second payment 1,500 paid today + planned 1,000 due 10/01/2027')
  await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /^תשלומים/.test(b.textContent?.trim() ?? ''))[0]?.click())
  await page.waitForTimeout(900)
  if (e1.stage !== 'finished' && !(e1.payments ?? []).some((p) => p.amount === 1500)) {
    for (const [amount, due, paid] of [['1500', '', todayText()], ['1000', '10/01/2027', '']] as const) {
      await clickText(page, 'הוסף תשלום')
      await page.waitForTimeout(600)
      const box = page.locator('input[id^="payment-amount-"]').last()
      const id = (await box.getAttribute('id'))!.replace('payment-amount-', '')
      await box.fill(amount)
      if (due) await page.locator(`#payment-due-${id}`).fill(due)
      if (paid) await page.locator(`#payment-paid-${id}`).fill(paid)
      await page.keyboard.press('Tab')
      await clickText(page, 'שמור')
      await page.waitForTimeout(1800)
    }
  } else log('   payments already typed')
  const summary = flat(await page.locator('dl.payments-summary').innerText())
  await shot(page, '01-payments')
  const sm = summary.match(/התקבל (₪[\d,.]+).*?מתוכנן ועדיין לא שולם (₪[\d,.]+)(?: באיחור (₪[\d,.]+))?.*?יתרה לתשלום (₪[\d,.]+)/)
  readings['PC-D08-32'] = sm ? `התקבל ${sm[1]} · מתוכנן ועדיין לא שולם ${sm[2]}${sm[3] ? ` · באיחור ${sm[3]}` : ''} · יתרה לתשלום ${sm[4]}` : null

  // ---------------------------------------------------------------- E1: closing dialog
  log('3. closing dialog: paid amounts per supplier, extra purchase 40, read, finish')
  e1 = await getEvent(token, e1._id)
  if (e1.stage !== 'finished') {
    await clickText(page, 'סגירת אירוע')
    await page.locator('.closing-card').waitFor()
    for (const s of e1.planSnapshot!.suppliers) {
      const paid = s.name === S_MOTI ? '90' : s.name === S_ALON ? '250' : '195'
      await page.locator(`#paid-${s.supplierId}`).fill(paid)
    }
    await clickText(page, 'הוסף קנייה', true, '.closing-card')
    await page.locator('#pnew-store').fill('קניות נוספות')
    await page.locator('#pnew-amount').fill('40')
    await clickText(page, 'הוסף', true, '.closing-card')
    await page.waitForTimeout(900)
  } else {
    await clickText(page, 'סגירת אירוע')
    await page.locator('.closing-card').waitFor()
  }
  await page.waitForTimeout(800)
  const dlg = flat(await page.locator('.closing-card').innerText())
  await page.locator('.closing-card').screenshot({ path: join(EVIDENCE, '02-closing-dialog.png') })
  const rows = await page.locator('.closing-card section.closing-row').evaluateAll((els) =>
    els.map((e) => ({ text: (e as HTMLElement).innerText.replace(/\s+/g, ' ').trim(), paid: (e.querySelector('input[type=number]') as HTMLInputElement | null)?.value ?? '' })),
  )
  const supplierRow = (name: string): string | null => {
    const r = rows.find((x) => x.text.startsWith(name))
    if (!r) return null
    const planned = r.text.match(/₪[\d,.]+/)?.[0]
    const note = r.text.match(/חריגה של [\d.]+% \(₪[\d,.]+\)/)?.[0]
    return `${planned} planned · paid ₪${Number(r.paid).toFixed(2)}${note ? ` · ${note} red` : ' · (no difference shown)'}`
  }
  readings['PC-D08-24'] = supplierRow(S_MOTI)
  readings['PC-D08-25'] = supplierRow(S_ALON)
  readings['PC-D08-26'] = supplierRow(S_BUTCHER)
  readings['PC-D08-27'] = dlg.match(/רווח מתוכנן (₪[\d,.]+)/)?.[1] ?? null
  // PC-D08-28 (actual cost total "if shown"): the dialog has no such line, only the profit below is checked
  readings['PC-D08-29'] = dlg.match(/רווח בפועל(?: חלקית)? (₪[\d,.]+)/)?.[1] ?? null
  readings['PC-D08-30'] = dlg.match(/הפרש (₪?-?₪?[\d,.]+)/)?.[1] ?? null
  readings['PC-D08-31'] = dlg.match(/\(נקודות אחוז\) (-?[\d.]+)%/)?.[1] ?? null
  readings['PC-D08-33'] = dlg.match(/התקבל עד כה \(ללא מע״מ\): (₪[\d,.]+)/)?.[1] ?? null
  if (e1.stage !== 'finished') {
    await clickText(page, 'סיים אירוע', true, '.closing-card')
    await page.waitForTimeout(1500)
    // a confirmation "האם אתה בטוח שברצונך לסגור את האירוע ללא פוסט-פרודקשן?" may ask first
    const confirm = page.locator('.c-modal-card', { hasText: 'האם אתה בטוח' })
    if ((await confirm.count()) > 0) {
      await confirm.getByRole('button', { name: 'סיים אירוע' }).evaluate((el) => (el as HTMLElement).click())
      await page.waitForTimeout(1500)
    }
    e1 = await getEvent(token, e1._id)
    expect(e1.stage, 'E1 is finished').toBe('finished')
  }
  await page.keyboard.press('Escape')

  // ---------------------------------------------------------------- stock count
  log('4. [AI] stock count by text; check the draft; close the count')
  const countsRes = async (): Promise<CountDoc[]> => ((await call('GET', '/stock/counts?status=final', { token })).data as CountDoc[]) ?? []
  const done = (await countsRes()).find((c) => (c.lines ?? []).length === 4)
  let riceBase: string | null = null
  if (!done) {
    await page.goto('/inventory/count')
    await page.getByRole('textbox', { name: 'תאריך הספירה' }).waitFor()
    await page.waitForTimeout(1200)
    if (process.env.READINESS_SKIP_AI !== '1') {
      aiLog('[AI] stock count by text (ספירה בקול או בטקסט, POST /ai/stock/extract), script business')
      await page.getByRole('button', { name: 'ספירה בקול או בטקסט' }).first().click()
      await page.locator('textarea[aria-label="ספירה בקול או בטקסט"]').fill(COUNT_TEXT)
      await page.getByRole('button', { name: 'ספירה בקול או בטקסט' }).last().click()
      await page.getByText('לא זוהה').first().waitFor({ timeout: 60_000 }).catch(() => undefined)
      await page.waitForTimeout(1500)
      await shot(page, '03-ai-draft')
      for (const [label, chip] of [['בצל 1', 'בצל'], ['שמן זית 2', 'שמן זית'], ['תפוחי אדמה 5', 'תפוחי אדמה'], ['אורז 1', 'אורז בסמטי']]) {
        await page.evaluate(
          ([l, c]) => {
            const blocks = [...document.querySelectorAll('*')].filter((e) => e.children.length > 0 && (e as HTMLElement).innerText && (e as HTMLElement).innerText.trim().startsWith(l) && (e as HTMLElement).innerText.length < 500)
            const block = blocks.sort((a, b) => (a as HTMLElement).innerText.length - (b as HTMLElement).innerText.length)[0]
            const el = block && [...block.querySelectorAll('*')].find((e) => e.children.length === 0 && (e as HTMLElement).innerText && (e as HTMLElement).innerText.trim() === c)
            if (el) (el as HTMLElement).click()
          },
          [label, chip],
        )
        await page.waitForTimeout(800)
      }
    } else {
      log('   READINESS_SKIP_AI=1: the four counts are typed by hand')
      for (const [n, q, u] of [['בצל', '1', null], ['שמן זית', '2', null], ['תפוחי אדמה', '5', null], ['אורז בסמטי', '1', 'שק']] as const) {
        await page.getByRole('textbox', { name: 'חיפוש', exact: true }).fill(n)
        await page.waitForTimeout(900)
        const row = page.locator('[data-testid=stk-row]').filter({ has: page.locator('.stock-count__name', { hasText: exactText(n) }) }).first()
        if (u) {
          await row.locator('.custom-select-trigger').click()
          await page.locator('[role=option]').filter({ hasText: exactText(u) }).first().click()
        }
        await row.locator('input.value-input').fill(q)
        await row.locator('input.value-input').press('Tab')
      }
      await page.getByRole('textbox', { name: 'חיפוש', exact: true }).fill('')
    }
    await page.waitForTimeout(800)
    const sheetRows = await page.locator('[data-testid=stk-row]').evaluateAll((els) =>
      els.slice(0, 8).map((e) => ({ text: (e as HTMLElement).innerText.replace(/\s+/g, ' ').trim(), qty: (e.querySelector('input.value-input') as HTMLInputElement | null)?.value ?? '' })),
    )
    const rice = sheetRows.find((r) => r.text.startsWith('אורז בסמטי'))
    riceBase = rice ? (rice.text.match(/נספר\s+(\d[\d.]*\s*ק"ג)/)?.[1] ?? rice.text.match(/(\d[\d.]*\s*ק"ג)\s*$/)?.[1] ?? null) : null
    writeFileSync(join(EVIDENCE, 'count-sheet-rows.json'), JSON.stringify(sheetRows, null, 2))
    await shot(page, '04-count-sheet')
    await clickText(page, 'סיום ספירה')
    await page.waitForTimeout(3000)
  } else log('   a final count with four lines exists already')
  const finals = await countsRes()
  const fin = finals.find((c) => (c.lines ?? []).length === 4)
  expect(fin, 'a final count with four lines exists').toBeTruthy()
  readings['PC-D08-01'] = riceBase
  if (!riceBase) {
    const l = ((fin as unknown as { lines: Array<{ unit: string; baseQuantity: number }> }).lines).find((x) => x.unit === 'sack')
    log(`   (the base quantity of the rice row was not read off the sheet; the saved record says ${l?.baseQuantity})`)
  }
  await page.goto('/inventory/count')
  await page.getByRole('button', { name: 'ספירות קודמות' }).waitFor()
  await clickText(page, 'ספירות קודמות')
  await page.waitForTimeout(1500)
  const past = flat(await page.locator('body').innerText())
  await shot(page, '05-previous-counts')
  const total = past.match(/הסתיימה (₪[\d,]+\.\d\d)/)?.[1] ?? null
  // F-039: the line values of a closed count are on no screen
  readings['PC-D08-02'] = null
  readings['PC-D08-03'] = null
  readings['PC-D08-04'] = null
  readings['PC-D08-05'] = null
  readings['PC-D08-07'] = total
  const saved = fin as unknown as { lines: Array<{ value?: number; unit: string }>; totalValue?: number }
  writeFileSync(join(EVIDENCE, 'server-count.json'), JSON.stringify(saved, null, 2))

  log('5. staff (rdpc_serve): stock count and the closed count show no ₪')
  const ctx = await browser.newContext({ locale: 'he-IL', viewport: { width: 1280, height: 900 } })
  const sp = await ctx.newPage()
  await signIn(sp, STAFF)
  await sp.goto('/inventory/count')
  await sp.waitForTimeout(3500)
  await pastHandling(sp)
  await sp.getByRole('button', { name: 'ספירות קודמות' }).waitFor()
  const sheetText = await sp.locator('body').innerText()
  await clickText(sp, 'ספירות קודמות')
  await sp.waitForTimeout(1500)
  const staffPast = flat(await sp.locator('body').innerText())
  await shot(sp, '06-staff-previous-counts')
  const staffToken = (await login(STAFF, readinessPassword(STAFF))).data.token as string
  const staffCount = ((await call('GET', '/stock/counts?status=final', { token: staffToken })).data as Array<{ totalValue?: number; lines: Array<{ value?: number }> }>)[0]
  const staffServerHasValue = staffCount?.totalValue !== undefined || (staffCount?.lines ?? []).some((l) => l.value !== undefined)
  writeFileSync(join(EVIDENCE, 'staff-count.txt'), `sheet has ₪: ${/₪/.test(sheetText)}\nprevious counts has ₪: ${/₪/.test(staffPast)}\nserver record carries value for staff: ${staffServerHasValue}\n${staffPast.slice(0, 600)}\n`)
  readings['PC-D08-06'] = !/₪/.test(sheetText) && !/₪/.test(staffPast) && /הסתיימה/.test(staffPast) && !staffServerHasValue ? 'no ₪ value shown for any line or total' : `₪ found: sheet ${/₪/.test(sheetText)}, past ${/₪/.test(staffPast)}, server ${staffServerHasValue}`

  // ---------------------------------------------------------------- E3
  log('6. client משפחת מזרחי and event E3 (first save, price 190)')
  const clients = (await call('GET', '/data/clients', { token })).data as Array<{ name?: string }>
  if (!clients.some((c) => c.name === CLIENT3)) {
    await page.goto('/clients')
    await page.getByRole('button', { name: 'הוסף לקוח חדש' }).click()
    await page.getByRole('textbox', { name: 'שם לקוח' }).fill(CLIENT3)
    await page.getByRole('textbox', { name: 'טלפון לקוח' }).fill(CLIENT3_PHONE)
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await expect(page.getByRole('link', { name: CLIENT3 }).first()).toBeVisible({ timeout: 15_000 })
  } else log('   client already exists')
  let e3 = await findEvent(token, E3_NAME)
  if (!e3) {
    await page.goto('/menu-library')
    await page.waitForTimeout(1500)
    await clickText(page, 'פנייה חדשה', false)
    const picker = page.getByRole('combobox', { name: 'שם או טלפון' })
    await picker.click()
    await picker.pressSequentially(CLIENT3, { delay: 25 })
    await clickOption(page, new RegExp(CLIENT3))
    await page.locator('#inquiry-event-name').fill(E3_NAME)
    await page.locator('#inquiry-date').fill('13/12/2026')
    await page.locator('#inquiry-guests').fill('30')
    await page.getByRole('textbox', { name: 'סוג אירוע' }).click()
    await clickOption(page, exactText('חתונה'))
    await shot(page, '07-inquiry-dialog')
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForTimeout(2500)
    e3 = await findEvent(token, E3_NAME)
  }
  expect(e3, 'E3 exists').not.toBeNull()
  await openEvent(page, e3!._id)
  const built = (e3!.sections ?? []).flatMap((s) => s.items ?? []).length >= 4 && e3!.pricePerGuest === 190 && (e3!.labour ?? []).length >= 3
  if (!built) {
    await page.getByRole('button', { name: 'סגנון הגשה' }).click()
    // drift (F-045): the list has no 'בופה / משפחתי'; the buffet style is the raw key buffet_familycc
    await clickOption(page, /^\s*(בופה \/ משפחתי|buffet_familycc)\s*$/)
    await page.getByText('+ הוסף קורס').first().click()
    await page.getByText('+ הוסף מנה').first().click()
    for (const dish of E3_DISHES) {
      const combo = page.getByRole('combobox', { name: 'חפש מנה או הכנה...' })
      await combo.click()
      await combo.pressSequentially(dish, { delay: 25 })
      await clickOption(page, exactText(dish))
      await page.waitForTimeout(1200)
    }
    await page.getByRole('spinbutton', { name: /מחיר לאורח ללקוח/ }).fill('190')
    await page.getByRole('spinbutton', { name: 'עלויות נוספות' }).fill('400')
    await page.getByRole('button', { name: 'הוספת תפקיד' }).click()
    await page.getByRole('button', { name: 'הוספת תפקיד' }).click()
    await page.getByRole('button', { name: 'הוספת תפקיד' }).click()
    await page.getByRole('button', { name: 'שף', exact: true }).nth(1).click()
    await clickOption(page, exactText('עוזר מטבח'))
    await page.getByRole('button', { name: 'שף', exact: true }).nth(1).click()
    await clickOption(page, exactText('מלצר'))
    const hours = page.getByRole('spinbutton', { name: 'שעות' })
    await hours.nth(0).fill('7')
    await hours.nth(0).press('Tab')
    await hours.nth(1).fill('6')
    await hours.nth(1).press('Tab')
    const counts = page.getByRole('spinbutton', { name: 'כמות', exact: true })
    await counts.nth(1).fill('2')
    await counts.nth(1).press('Tab')
    await counts.nth(2).fill('3')
    await counts.nth(2).press('Tab')
    await shot(page, '08-e3-before-save')
    await clickText(page, 'שמור תפריט', false)
    await page.waitForURL(/\/menu-library/, { timeout: 20_000 })
    await openEvent(page, e3!._id)
  } else log('   E3 already built')

  log('7. E3: read the menu rows and the price meter as the app stands (style buffet_familycc, F-045)')
  type Reading = Record<string, string | null>
  const readE3 = async (shotName: string): Promise<Reading> => {
    const r: Reading = {}
    const f3 = await flatText(page)
    const rows3 = E3_DISHES.map((d) => dishRow(f3, d))
    await shot(page, shotName)
    const portions = rows3.map((x) => x?.[2] ?? null)
    r['PC-D08-08'] = portions.every((x) => x !== null && x === portions[0]) ? `${portions[0]} (every dish)` : portions.join(' / ')
    r['PC-D08-09'] = (await page.locator('input').evaluateAll((els) => (els as HTMLInputElement[]).map((e) => e.value).filter((v) => /^1\.\d+$/.test(v))))[0] ?? null
    const per = (x: RegExpMatchArray | null): string | null => (x ? `₪${x[1]} · ${x[3]} per portion` : null)
    r['PC-D08-10'] = per(rows3[0])
    r['PC-D08-11'] = per(rows3[1])
    r['PC-D08-12'] = per(rows3[2])
    r['PC-D08-13'] = per(rows3[3])
    const m3 = flat(await page.locator('body').innerText())
    r['PC-D08-14'] = money(m3, 'עלות כוללת')
    r['PC-D08-15'] = money(m3, 'הכנסה כוללת')
    r['PC-D08-16'] = money(m3, 'הכנסה ללא מע״מ')
    r['PC-D08-17'] = money(m3, 'מע״מ (18%)')
    r['PC-D08-18'] = money(m3, 'עלות צוות')
    r['PC-D08-19'] = money(m3, 'רווח לאורח')
    r['PC-D08-20'] = money(m3, 'אחוז רווח')
    r['PC-D08-21'] = money(m3, 'מחיר מינימום לאורח, כולל מע״מ')
    r['PC-D08-22'] = m3.match(/חסר ₪[\d,.]+ לאורח/)?.[0] ?? null
    r['PC-D08-23'] = m3.match(/מומלץ להוסיף (₪[\d,.]+) מרווח ביטחון/)?.[1] ?? null
    return r
  }
  e3 = await getEvent(token, e3!._id)
  const styleOf = (e: EventDoc): string => e.servingTypeSnapshot?.name ?? ''
  if (styleOf(e3) !== 'בופה / משפחתי' || e3.servingTypeSnapshot?.coefficient !== 1.1) {
    if (styleOf(e3) !== 'בופה / משפחתי') {
      const asIs = await readE3('09-e3-as-is-buffet_familycc')
      writeFileSync(
        join(EVIDENCE, 'e3-as-is-readings.json'),
        JSON.stringify({ style: styleOf(e3), readings: asIs, results: compare(loadTruth('D08').filter((r) => Number(r.id.slice(-2)) >= 8 && Number(r.id.slice(-2)) <= 23), asIs) }, null, 2),
      )
    }
    log('7b. workaround (F-045, as in CT-D05a): add the style בופה / משפחתי with multiplier 1.1 on the metadata page, switch E3 to it')
    const terms = (await call('GET', '/data/taxonomyTerms', { token })).data as Array<{ key?: string; businessId?: string; coefficient?: number }>
    const term = terms.find((t) => t.businessId && t.key === 'בופה / משפחתי')
    if (!term || term.coefficient !== 1.1) {
      await page.goto('/dashboard?tab=metadata')
      await page.getByRole('button', { name: 'הוסף סוג תפריט' }).waitFor()
      if (!term) {
        await clickText(page, 'הוסף סוג תפריט')
        await page.locator('input[placeholder="סגנון הגשה"]').fill('בופה / משפחתי')
        await clickText(page, 'שמור', true, '.c-modal-card')
        await page.waitForTimeout(1800)
      }
      // the new style is the last row of the card "מקדמים": its multiplier box is the last number box of the card
      await page.evaluate(() => {
        const h = [...document.querySelectorAll('h2')].find((e) => /מקדמים/.test((e as HTMLElement).innerText))
        const card = h?.closest('.c-glass-panel') ?? h?.parentElement?.parentElement
        const boxes = card!.querySelectorAll('input[type=number]')
        const inp = boxes[boxes.length - 1] as HTMLInputElement
        inp.value = '1.1'
        inp.dispatchEvent(new Event('input', { bubbles: true }))
        inp.dispatchEvent(new Event('change', { bubbles: true }))
      })
      await page.waitForTimeout(700)
      await page.evaluate(() => {
        const h = [...document.querySelectorAll('h2')].find((e) => /מקדמים/.test((e as HTMLElement).innerText))
        const card = h?.closest('.c-glass-panel') ?? h?.parentElement?.parentElement
        ;[...card!.querySelectorAll('button')].filter((b) => b.textContent?.trim() === 'שמור')[0]?.click()
      })
      await page.waitForTimeout(1800)
      const after = ((await call('GET', '/data/taxonomyTerms', { token })).data as Array<{ key?: string; businessId?: string; coefficient?: number }>).find((t) => t.businessId && t.key === 'בופה / משפחתי')
      expect(after?.coefficient, 'the style בופה / משפחתי has multiplier 1.1').toBe(1.1)
    } else log('   the style already exists with multiplier 1.1')
    await openEvent(page, e3!._id)
    // (the sticky price bar covers the style chip after the meter was read: click it through the page)
    const styleChip = page.locator('button[aria-label="סגנון הגשה"]')
    if (styleOf(e3) === 'בופה / משפחתי') {
      // the event holds the style with the old multiplier 1: pick another style and then this one again to refresh its snapshot
      await styleChip.evaluate((el) => (el as HTMLElement).click())
      await clickOption(page, exactText('מנות / קורסים'))
      await page.waitForTimeout(500)
    }
    await styleChip.evaluate((el) => (el as HTMLElement).click())
    await clickOption(page, exactText('בופה / משפחתי'))
    await page.waitForTimeout(600)
    // F-026: the course was never named, a second save is refused: name it first
    if ((await page.getByRole('button', { name: /לחץ לבחור קטגוריה/ }).count()) > 0) {
      await clickText(page, 'לחץ לבחור קטגוריה', false)
      await page.waitForTimeout(500)
      await page.evaluate(() => {
        const o = [...document.querySelectorAll('[role=option]')].find((e) => e.textContent?.trim() === 'מנות עיקריות')
        ;(o as HTMLElement | undefined)?.click()
      })
      await page.waitForTimeout(500)
    }
    await clickText(page, 'שמור תפריט', false)
    await page.waitForURL(/\/menu-library/, { timeout: 20_000 })
    await openEvent(page, e3!._id)
    e3 = await getEvent(token, e3!._id)
    expect(styleOf(e3), 'E3 now has the style בופה / משפחתי').toBe('בופה / משפחתי')
    expect(e3.servingTypeSnapshot?.coefficient, 'with multiplier 1.1').toBe(1.1)
  }
  Object.assign(readings, await readE3('09-e3-menu-rows-and-meter'))

  log('8. staff opens E3: which money is shown (RM-06, observation)')
  await sp.goto(`/menu-intelligence/${e3!._id}`)
  await sp.waitForTimeout(3500)
  const staffE3 = flat(await sp.locator('body').innerText())
  await shot(sp, '10-staff-e3')
  writeFileSync(
    join(EVIDENCE, 'staff-e3.json'),
    JSON.stringify(
      {
        hasShekel: /₪/.test(staffE3),
        labels: ['עלות כוללת', 'הכנסה כוללת', 'רווח לאורח', 'אחוז רווח', 'מרווח ביטחון', 'עלות צוות', 'מחיר מינימום', 'מחיר לאורח ללקוח'].map((l) => [l, staffE3.includes(l)]),
        sample: staffE3.slice(0, 900),
      },
      null,
      2,
    ),
  )
  await ctx.close()

  const results = compare(loadTruth('D08'), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results }, null, 2))
  const bad = results.filter((r) => r.result !== 'pass')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS pc-d08: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  // Known gaps are kept on purpose (F-039 line values, closing dialog thin rows); a mismatch of any other number is an app fail.
  const known = new Set(['PC-D08-02', 'PC-D08-03', 'PC-D08-04', 'PC-D08-05', 'PC-D08-24', 'PC-D08-25', 'PC-D08-26', 'PC-D08-28', 'PC-D08-30', 'PC-D08-32'])
  expect(bad.filter((r) => !known.has(r.id)), 'every day-8 number except the known screen gaps matches the truth file').toEqual([])
})
