// Readiness run (plan 912) — restaurant, diary day 11: closing the S2 order and the third reorder.
// Continues on the SCRIPT business of rs-d01 … rs-d10 (owner rdrs_owner_906225): no sign-up, no AI call.
// Replays day 11 through the real screens and compares the day-11 truth rows RS-D11-01 … RS-D11-10.
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts rs-d11 --output=<scratch>/pw-out
//
// "Skip what already exists": the closing receipt is saved only while the S2 order is still "partially_received"; the S2 card
// is saved and marked sent only while it still shows a card total (after it is sent the page says everything is covered).
// Readings of the first run are kept in evidence/RS-D11/script-readings.json and merged. Passwords only through ./lib/secrets.
//
// Drift followed on purpose (each one is a finding or a note in the readiness folder):
//   - F-037: the target levels are not kept after a reload: the seven targets are retyped on /inventory/par in the same page
//     session and the order page is opened by its menu link;
//   - F-039: the order cards show a card total only, no cost per line: RS-D11-06 / -07 cost halves are not on any screen;
//   - the unsent S2 draft of day 10 cannot be discarded on the screen: saving the new S2 card overwrites it (PUT, same order).
import { test, expect, type Page } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { log, setEvidenceDir, shot } from './lib/ui'

process.env.READINESS_TRUTH ||= join(READINESS_DIR, 'truth', 'restaurant.md')

const OWNER = process.env.READINESS_OWNER || 'rdrs_owner_906225'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-rs-d11')
const READINGS_FILE = process.env.READINESS_READINGS || join(READINESS_DIR, 'evidence', 'RS-D11', 'script-readings.json')

const TARGETS: Array<[string, string]> = [
  ['חזה עוף טרי', '25'],
  ['בשר בקר טחון', '15'],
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

/** Retype the seven targets in this page session and go to the order page by its menu link (F-037). */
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

test('restaurant day 11: closing the S2 order and the third reorder (script business of day 1)', async ({ page }) => {
  test.setTimeout(900_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  mkdirSync(join(READINESS_DIR, 'evidence', 'RS-D11'), { recursive: true })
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

  // ---- step 1: the beef target 15 (all days) ----------------------------------------------------------------------------------
  log('1. beef target 15')
  await page.goto('/inventory/par')
  await page.getByTestId('par-day-all').click()
  await page.waitForTimeout(800)
  await typeTarget(page, 'בשר בקר טחון', '15')

  // ---- step 2: the closing receipt of the S2 order ---------------------------------------------------------------------------
  const s2 = (await stockOrders()).find((o) => o.supplierName === 'בשר הגליל' && (o.status === 'partially_received' || o.status === 'received'))
  expect(s2, 'the S2 order of day 6 exists').toBeTruthy()
  const receivingUrl = `/receiving/${s2!._id}`
  if (s2!.status === 'partially_received') {
    log('2. closing the S2 order: received 0, tick "close the order"')
    await page.goto(receivingUrl)
    await page.getByRole('button', { name: 'שמור קבלה' }).waitFor()
    await page.getByRole('textbox', { name: 'התקבל' }).first().fill('0')
    await page.getByText('סגור את ההזמנה עם מה שהגיע').first().click()
    await page.waitForTimeout(600)
    put('RS-D11-01', norm(await page.locator('body').innerText()).match(/זיכוי לקבל:\s*[\d.,]+/)?.[0] ?? null)
    await shot(page, '01-receipt-filled')
    await page.getByRole('button', { name: 'שמור קבלה' }).click()
    await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
  } else {
    log('2. the S2 order is already received: not received again')
  }
  await page.goto(receivingUrl)
  await page.getByText('קבלות קודמות').waitFor()
  await page.waitForTimeout(1500)
  const rec = norm(await page.locator('body').innerText())
  await shot(page, '02-receiving-after')
  const credits = [...rec.slice(rec.indexOf('קבלות קודמות')).matchAll(/זיכוי לקבל:\s*[\d.,]+/g)].map((m) => m[0])
  put('RS-D11-01', credits[0] ?? null)
  put('RS-D11-02', `${credits.length} קבלות קודמות · ${credits.join(' · ')}`)
  put('RS-D11-03', rec.match(/התקבלה חלקית/) ? 'התקבלה חלקית' : rec.match(/התקבלה/)?.[0] ?? null)

  // ---- step 3: the S2 card ----------------------------------------------------------------------------------------------------
  log('3. reorder by stock')
  await page.goto('/inventory/par')
  await page.getByTestId('par-day-all').click()
  await page.waitForTimeout(800)
  await typeTarget(page, 'חזה עוף טרי', '25')
  await page.getByRole('textbox', { name: 'חיפוש לפי שם' }).fill('חזה עוף טרי')
  await page.waitForTimeout(1000)
  const parText = norm(await parRow(page, 'חזה עוף טרי').innerText())
  put('RS-D11-04', parText.match(/(\d[\d.]*)\s*ק"ג\s*·\s*נספר/)?.[0].replace(/\s*·\s*נספר/, '') ?? null)
  await shot(page, '03-par-chicken')
  for (const [n, v] of TARGETS.slice(1)) await typeTarget(page, n, v)
  await page.getByRole('link', { name: 'הזמנה לפי המלאי' }).click()
  await page.waitForTimeout(4000)

  let body = norm(await page.locator('body').innerText())
  if (/עדיין לא הוגדרו רמות/.test(body)) {
    await openReorder(page)
    body = norm(await page.locator('body').innerText())
  }
  if (!/סה״כ משוער/.test(body)) {
    log('3. the S2 order is already sent (page says everything is covered): the card is not read or saved again')
  } else {
    const s2Card = card(page, 'בשר הגליל')
    const s2Text = norm(await s2Card.innerText())
    const chicken = lineOf(s2Text, 'חזה עוף טרי')
    put('RS-D11-05', chicken ? `רמה: ${chicken.level} ק"ג · במלאי: ${chicken.onHand} ק"ג · בהזמנה: ${chicken.onOrder} ק"ג` : null)
    const total = s2Text.match(/סה״כ משוער:\s*₪[\d,.]+/)?.[0] ?? '?'
    const chickenBox = await (await boxOf(page, 'בשר הגליל', 'חזה עוף טרי')).inputValue()
    const beefBox = await (await boxOf(page, 'בשר הגליל', 'בשר בקר טחון')).inputValue()
    put('RS-D11-06', `${chickenBox} ק"ג · ${total} (card total, two lines)`)
    put('RS-D11-07', `${beefBox} ק"ג · ${total} (card total, two lines)`)
    put('RS-D11-08', total)
    put('RS-D11-09', /מתחת למינימום הזמנה/.test(s2Text) ? (s2Text.match(/מתחת למינימום הזמנה[^]*?להשלמה/)?.[0] ?? 'אזהרה') : 'אין אזהרה')
    notes.push(`S2 card before saving: ${s2Text}`)
    await shot(page, '04-reorder-s2-card')

    await s2Card.getByRole('button', { name: 'שמירה כטיוטה' }).click()
    await page.waitForTimeout(2500)
    await s2Card.getByRole('button', { name: 'העתק' }).click()
    await page.waitForTimeout(1500)
    await s2Card.getByRole('button', { name: 'סימון כנשלחה' }).click()
    await page.waitForTimeout(3000)
  }
  if (/עדיין לא הוגדרו רמות/.test(norm(await page.locator('body').innerText()))) await openReorder(page)
  const toggle = page.getByText(/^מכוסה:/).first()
  if (await toggle.isVisible().catch(() => false)) await toggle.click()
  await page.waitForTimeout(800)
  const after = norm(await page.locator('body').innerText())
  const c = lineOf(after, 'חזה עוף טרי')
  const b = lineOf(after, 'בשר בקר טחון')
  put(
    'RS-D11-10',
    [c && `חזה עוף טרי בהזמנה: ${c.onOrder} ק"ג`, b && `בשר בקר טחון בהזמנה: ${b.onOrder} ק"ג`, /הכול מכוסה — אין מה להזמין היום/.test(after) ? 'הכול מכוסה — אין מה להזמין היום' : ''].filter(Boolean).join(' · '),
  )
  await shot(page, '05-reorder-after-sent')
  const orders1 = await stockOrders()
  log(`stock orders on the server: ${orders1.map((o) => `${o.supplierName} ${o.status}`).join(' | ')}`)
  expect(orders1.some((o) => o.supplierName === 'בשר הגליל' && o.status === 'received'), 'the S2 order of day 6 is received (closed)').toBe(true)

  writeFileSync(join(EVIDENCE, 'notes-rs-d11.txt'), notes.join('\n'))
  for (const n of notes) log(`NOTE ${n}`)
  writeFileSync(READINGS_FILE, JSON.stringify(readings, null, 2))
  const results = compare(loadTruth('D11'), readings)
  writeFileSync(join(EVIDENCE, 'check-rs-d11.json'), JSON.stringify(results, null, 2))
  const pass = results.filter((r) => r.result === 'pass').length
  const fail = results.filter((r) => r.result === 'fail')
  for (const f of fail) log(`FAIL ${f.id}: expected "${f.expected}" shown "${f.shown ?? ''}" ${f.why}`)
  log(`CHECK: pass=${pass} fail=${fail.length} rule-missing=${results.filter((r) => r.result === 'rule-missing').length} not-read=${results.filter((r) => r.result === 'not-read').length}`)
  expect(results.filter((r) => r.result === 'not-read').length, 'every truth row was read').toBe(0)
})
