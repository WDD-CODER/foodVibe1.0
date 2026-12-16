// Readiness run (plan 912) — restaurant, diary day 10: a partial delivery and the second order.
// Continues on the SCRIPT business of rs-d01 … rs-d09 (owner rdrs_owner_906225, cook rdrs_cook_906225): no sign-up, no AI call.
// Replays day 10 through the real screens and compares the day-10 truth rows RS-D10-01 … RS-D10-12.
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts rs-d10 --output=<scratch>/pw-out
//
// "Skip what already exists": the receipt is saved only while the S2 order is still "sent" (not partly received), the S1 card
// is saved/sent only while no sent S1 stock order newer than today's start exists, the daily-prep sheet is created only
// while the button is shown. Readings of the first run are kept in evidence/RS-D10/script-readings.json (outside
// test-results, which Playwright empties) and merged. Passwords only through ./lib/secrets.
//
// Drift followed on purpose (each one is a finding or a note in the readiness folder):
//   - F-037: the target levels are not kept after a reload and the order page forgets them after a data refresh: the six
//     targets are retyped on /inventory/par in the same page session and the order page is opened by its menu link;
//   - F-039: the order cards show a card total only, no cost per line: RS-D10-06 / -07 cost halves are not on any screen;
//   - F-042: the receiving page shows the units in English ("kg");
//   - this script business received day 7 in the "onion rejected" variant: cucumbers on hand 6 (not 5), so the S1 card holds
//     no cucumber line and onion 1 instead (rows 06, 08, 09 differ by that drift, not by an app fault).
import { test, expect, type Browser, type Page } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { log, setEvidenceDir, shot } from './lib/ui'

process.env.READINESS_TRUTH ||= join(READINESS_DIR, 'truth', 'restaurant.md')

const OWNER = process.env.READINESS_OWNER || 'rdrs_owner_906225'
const COOK = process.env.READINESS_COOK || 'rdrs_cook_906225'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-rs-d10')
const READINGS_FILE = process.env.READINESS_READINGS || join(READINESS_DIR, 'evidence', 'RS-D10', 'script-readings.json')

const TARGETS: Array<[string, string]> = [
  ['חזה עוף טרי', '25'],
  ['מלפפונים', '6'],
  ['עגבניות', '20'],
  ['תפוחי אדמה', '25'],
  ['בצל יבש', '10'],
  ['בזיליקום טרי', '1'],
]

interface Order {
  _id: string
  supplierName: string
  status: string
  source?: string
  createdAt: number
}

function norm(t: string): string {
  return t.replace(/[‎‏‪-‮]/g, '').replace(/\s+/g, ' ').trim()
}

async function signIn(page: Page, user: string, passwords: string[]): Promise<string> {
  let last = ''
  for (const pw of passwords) {
    await page.goto('/')
    await page.getByRole('button', { name: 'התחברות' }).first().click()
    await page.locator('#auth-name').fill(user)
    await page.locator('#auth-password').fill(pw)
    await page.locator('#auth-password').press('Enter')
    try {
      await page.waitForURL(/\/dashboard/, { timeout: 12_000 })
      return pw
    } catch {
      last = pw
    }
  }
  throw new Error(`cannot sign in as ${user} (tried ${passwords.length} passwords, last ${last.length} chars)`)
}

function parRow(page: Page, name: string) {
  return page.locator('[data-testid=par-row]').filter({ has: page.locator('[role=cell]').first().getByText(name, { exact: true }) }).first()
}

async function typeTarget(page: Page, name: string, value: string): Promise<void> {
  await page.getByRole('textbox', { name: 'חיפוש לפי שם' }).fill(name)
  await page.waitForTimeout(1000)
  const box = parRow(page, name).getByTestId('par-target')
  await box.fill(value)
  await box.press('Tab')
  await page.waitForTimeout(900)
}

/** Retype the six targets in this page session and go to the order page by its menu link (F-037). */
async function openReorder(page: Page): Promise<void> {
  await page.goto('/inventory/par')
  await page.getByTestId('par-day-all').click()
  await page.waitForTimeout(800)
  for (const [n, v] of TARGETS) await typeTarget(page, n, v)
  await page.getByRole('link', { name: 'הזמנה לפי המלאי' }).click()
  await page.waitForTimeout(4000)
}

const card = (page: Page, supplier: string) => page.locator('article').filter({ hasText: supplier }).first()

function lineOf(text: string, product: string): { level: string; onHand: string; onOrder: string } | null {
  const m = text.match(new RegExp(`${product}\\s*רמה:\\s*([\\d.]+)\\s*ק"ג\\s*במלאי:\\s*([\\d.]+)\\s*ק"ג\\s*(?:⚠)?\\s*בהזמנה:\\s*([\\d.]+)\\s*ק"ג`))
  return m ? { level: m[1], onHand: m[2], onOrder: m[3] } : null
}

async function boxOf(page: Page, supplier: string, product: string) {
  const row = card(page, supplier).locator('div, li').filter({ hasText: new RegExp(`${product}\\s*רמה`) }).last()
  return row.locator('input').first()
}

test('restaurant day 10: partial delivery and the second order (script business of day 1)', async ({ page, browser }) => {
  test.setTimeout(900_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  mkdirSync(join(READINESS_DIR, 'evidence', 'RS-D10'), { recursive: true })
  const readings: Record<string, string | null> = existsSync(READINGS_FILE) ? JSON.parse(readFileSync(READINGS_FILE, 'utf8')) : {}
  const put = (id: string, v: string | null) => {
    if (v !== null || !(id in readings)) readings[id] = v
    writeFileSync(READINGS_FILE, JSON.stringify(readings, null, 2))
  }
  const notes: string[] = []

  log(`0. sign in as ${OWNER}`)
  const session = await login(OWNER, readinessPassword(OWNER))
  const token = session.data.token as string
  expect(token, `${OWNER} can log in through the server`).toBeTruthy()
  await signIn(page, OWNER, [readinessPassword(OWNER)])
  const stockOrders = async (): Promise<Order[]> =>
    ((await call('GET', '/data/purchaseOrders', { token })).data as Order[]).filter((o) => o.source === 'stock')
  const startOfToday = new Date(new Date().setHours(0, 0, 0, 0)).getTime()

  // ---- step 1: the chicken target 25 (all days) ---------------------------------------------------------------------------
  log('1. chicken target 25')
  await page.goto('/inventory/par')
  await page.getByTestId('par-day-all').click()
  await page.waitForTimeout(800)
  await typeTarget(page, 'חזה עוף טרי', '25')

  // ---- step 2: the partial receipt of the S2 order -------------------------------------------------------------------------
  const s2 = (await stockOrders()).find((o) => o.supplierName === 'בשר הגליל' && (o.status === 'sent' || o.status === 'partially_received'))
  expect(s2, 'the S2 order of day 6 exists').toBeTruthy()
  const receivingUrl = `/receiving/${s2!._id}`
  if (s2!.status === 'sent') {
    log('2. receiving the S2 order: 5 received, 0.5 rejected, the order stays open')
    await page.goto(receivingUrl)
    await page.getByRole('button', { name: 'שמור קבלה' }).waitFor()
    await page.getByRole('textbox', { name: 'התקבל' }).first().fill('5')
    await page.getByRole('button', { name: 'בעיה', exact: true }).first().click()
    await page.getByRole('textbox', { name: 'פגום / הוחזר' }).fill('0.5')
    await page.getByRole('textbox', { name: 'הערה' }).first().fill('עצמות')
    await page.waitForTimeout(600)
    put('RS-D10-02', norm(await page.locator('body').innerText()).match(/זיכוי לקבל:\s*[\d.,]+/)?.[0] ?? null)
    await shot(page, '01-receipt-filled')
    await page.getByRole('button', { name: 'שמור קבלה' }).click()
    await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
  } else {
    log('2. the S2 order is already partly received: not received again')
  }
  await page.goto(receivingUrl)
  await page.getByText('קבלות קודמות').waitFor()
  await page.waitForTimeout(1500)
  const rec = norm(await page.locator('body').innerText())
  await shot(page, '02-receiving-after')
  put('RS-D10-02', rec.match(/זיכוי לקבל:\s*[\d.,]+/)?.[0] ?? null)
  put('RS-D10-03', `${rec.match(/התקבלה חלקית/)?.[0] ?? '?'} · ${rec.match(/נותר לקבל:\s*[\d.]+\s*\S+/)?.[0] ?? '?'}`)

  // ---- step 3: the order cards ------------------------------------------------------------------------------------------------
  log('3. reorder by stock')
  await page.goto('/inventory/par')
  await page.getByTestId('par-day-all').click()
  await page.waitForTimeout(800)
  await typeTarget(page, 'חזה עוף טרי', '25')
  await page.getByRole('textbox', { name: 'חיפוש לפי שם' }).fill('חזה עוף טרי')
  await page.waitForTimeout(1000)
  const parText = norm(await parRow(page, 'חזה עוף טרי').innerText())
  put('RS-D10-01', parText.match(/(\d[\d.]*)\s*ק"ג\s*·\s*נספר/)?.[0].replace(/\s*·\s*נספר/, '') ?? null)
  await shot(page, '03-par-chicken')
  for (const [n, v] of TARGETS.slice(1)) await typeTarget(page, n, v)
  await page.getByRole('link', { name: 'הזמנה לפי המלאי' }).click()
  await page.waitForTimeout(4000)

  const orders0 = await stockOrders()
  const s1Sent = orders0.some((o) => o.supplierName === 'ירקות השרון' && o.status === 'sent' && o.createdAt >= startOfToday)
  let body = norm(await page.locator('body').innerText())
  if (s1Sent || !/סה״כ משוער/.test(body)) {
    log('3. the S1 order is already sent today: cards are not read or saved again (readings of the first run are merged)')
  } else {
    // a data refresh can make the page forget the targets: retype them once if so
    if (/עדיין לא הוגדרו רמות/.test(body)) {
      await openReorder(page)
      body = norm(await page.locator('body').innerText())
    }
    const s2Text = norm(await card(page, 'בשר הגליל').innerText())
    const chicken = lineOf(s2Text, 'חזה עוף טרי')
    put('RS-D10-04', chicken ? `רמה: ${chicken.level} ק"ג · במלאי: ${chicken.onHand} ק"ג · בהזמנה: ${chicken.onOrder} ק"ג` : null)
    put('RS-D10-05', `${await (await boxOf(page, 'בשר הגליל', 'חזה עוף טרי')).inputValue()} ק"ג · ${s2Text.match(/סה״כ משוער:\s*₪[\d,.]+/)?.[0] ?? '?'} (card total, one line)`)

    const s1Card = card(page, 'ירקות השרון')
    const cucumbers = await s1Card.getByText('מלפפונים', { exact: true }).count()
    let suggested: string | null = null
    if (cucumbers) {
      const box = await boxOf(page, 'ירקות השרון', 'מלפפונים')
      suggested = await box.inputValue()
      await box.fill('2')
      await box.press('Tab')
      await page.waitForTimeout(800)
      put('RS-D10-06', `${suggested} ק"ג · ${await box.inputValue()} ק"ג`)
    } else {
      notes.push('drift: no cucumber line on the S1 card (on hand 6 on this business: day 7 was played in the onion-rejected variant)')
      put('RS-D10-06', 'no cucumber line (on hand covers the target)')
    }
    const basil = await boxOf(page, 'ירקות השרון', 'בזיליקום טרי')
    put('RS-D10-07', `${await basil.inputValue()} ק"ג`)
    const s1Text = norm(await s1Card.innerText())
    notes.push(`S1 card before saving: ${s1Text}`)
    put('RS-D10-08', s1Text.match(/סה״כ משוער:\s*₪[\d,.]+/)?.[0] ?? null)
    put('RS-D10-09', s1Text.match(/מתחת למינימום הזמנה \(₪[\d,.]+\) — חסרים ₪[\d,.]+ להשלמה/)?.[0] ?? null)
    await shot(page, '04-reorder-cards')

    // S1: draft, copy, mark as sent (one card at a time); S2: draft only
    await s1Card.getByRole('button', { name: 'שמירה כטיוטה' }).click()
    await page.waitForTimeout(2500)
    await s1Card.getByRole('button', { name: 'העתק' }).click()
    await page.waitForTimeout(1500)
    await s1Card.getByRole('button', { name: 'סימון כנשלחה' }).click()
    await page.waitForTimeout(3000)
    if (/עדיין לא הוגדרו רמות/.test(norm(await page.locator('body').innerText()))) await openReorder(page)
    const s2Card = card(page, 'בשר הגליל')
    await s2Card.getByRole('button', { name: 'שמירה כטיוטה' }).click()
    await page.waitForTimeout(2500)
    await shot(page, '06-reorder-s2-draft')
  }
  // the covered lines sit behind the "מכוסה: N" toggle: open it, then read "בהזמנה" of the products the S1 card ordered
  if (/עדיין לא הוגדרו רמות/.test(norm(await page.locator('body').innerText()))) await openReorder(page)
  const toggle = page.getByText(/^מכוסה:/).first()
  if (await toggle.isVisible().catch(() => false)) await toggle.click()
  await page.waitForTimeout(800)
  const after = norm(await page.locator('body').innerText())
  const b = lineOf(after, 'בזיליקום טרי')
  const c = lineOf(after, 'מלפפונים')
  const o = lineOf(after, 'בצל יבש')
  put('RS-D10-10', [b && `בזיליקום טרי בהזמנה: ${b.onOrder} ק"ג`, c && `מלפפונים בהזמנה: ${c.onOrder} ק"ג`, o && `בצל יבש בהזמנה: ${o.onOrder} ק"ג`].filter(Boolean).join(' · '))
  await shot(page, '05-reorder-covered-on-order')
  const orders1 = await stockOrders()
  log(`stock orders on the server: ${orders1.map((o) => `${o.supplierName} ${o.status}`).join(' | ')}`)
  expect(orders1.some((o) => o.supplierName === 'בשר הגליל' && o.status === 'partially_received'), 'the S2 order is partly received').toBe(true)

  // ---- step 4: the cook, daily prep -----------------------------------------------------------------------------------------
  log('4. the cook: daily prep')
  const cookCtx = await (browser as Browser).newContext({ baseURL: process.env.E2E_APP_URL || 'http://localhost:4202', locale: 'he-IL', timezoneId: 'Asia/Jerusalem' })
  const cook = await cookCtx.newPage()
  const base = readinessPassword(COOK)
  await signIn(cook, COOK, [base, `${base}x`])
  await cook.goto('/daily-prep')
  await cook.waitForTimeout(2500)
  const create = cook.getByRole('button', { name: 'יצירת דף להיום' })
  if (await create.isVisible().catch(() => false)) await create.click()
  await cook.waitForTimeout(2500)
  const boxes = cook.locator('input[type=number]')
  await boxes.nth(0).fill('4')
  await boxes.nth(0).press('Tab')
  await cook.waitForTimeout(1200)
  await boxes.nth(1).fill('0.5')
  await boxes.nth(1).press('Tab')
  await cook.waitForTimeout(1200)
  await cook.getByRole('button', { name: 'רענון מהפארים' }).click()
  await cook.waitForTimeout(2500)
  const sheet = norm(await cook.locator('body').innerText())
  await shot(cook, '07-cook-sheet')
  const make = (name: string): string | null => {
    const seg = sheet.slice(sheet.indexOf(name))
    const m = seg.match(/להכין:\s*([\d.]+)\s*ק"ג.*?פאר:\s*([\d.]+)/)
    return m ? `פאר ${m[2]} · להכין ${m[1]} ק"ג` : null
  }
  put('RS-D10-11', make('רוטב עגבניות הבית'))
  put('RS-D10-12', make('פסטו בזיליקום'))
  await cookCtx.close()

  writeFileSync(join(EVIDENCE, 'notes-rs-d10.txt'), notes.join('\n'))
  for (const n of notes) log(`NOTE ${n}`)
  writeFileSync(READINGS_FILE, JSON.stringify(readings, null, 2))
  const results = compare(loadTruth('D10'), readings)
  writeFileSync(join(EVIDENCE, 'check-rs-d10.json'), JSON.stringify(results, null, 2))
  const pass = results.filter((r) => r.result === 'pass').length
  const fail = results.filter((r) => r.result === 'fail')
  for (const f of fail) log(`FAIL ${f.id}: expected "${f.expected}" shown "${f.shown ?? ''}" ${f.why}`)
  log(`CHECK: pass=${pass} fail=${fail.length} rule-missing=${results.filter((r) => r.result === 'rule-missing').length} not-read=${results.filter((r) => r.result === 'not-read').length}`)
  expect(results.filter((r) => r.result === 'not-read').length, 'every truth row was read').toBe(0)
})
