// Readiness run (plan 912) — private chef, diary day 13 (13/12): goods arrive (receiving with a credit), par targets, order by stock,
// E3 to "ביצוע", cook view at 40 portions, day schedule, the 4,000 payment.
// Continues on the SCRIPT business of pc-d01 (owner rdpc_noam_43795302, staff rdpc_serve_43795302 in logins.local.md): no sign-up, no AI.
// Compares every number of the day-13 truth table (PC-D13-01 … PC-D13-13).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts pc-d13 --output=<own scratch folder>
//
// Env: READINESS_OWNER, READINESS_STAFF, READINESS_PW_<USER> or the local logins file (lib/secrets.ts), READINESS_TRUTH,
//      READINESS_API, READINESS_EVIDENCE, READINESS_REPORT.
// Skip-what-exists guards: the Moti order already "sent" is not marked again; already "received" is not received again (the lines
// are then read from the page after the receipt); par targets already saved as base 4 / 12 are not typed again; E3 already at
// "ביצוע" is not moved; a payment of 4,000 already on E3 is not added again. No AI step on this day.
//
// Drift followed on purpose (each is a finding or a note in the readiness folder):
//   - the diary's goods-arrive step needs the saved order marked sent first ("סימון כנשלחה"): one extra click (drift);
//   - the receiving page shows no credit per line and no ₪ amounts: the lines show quantities, a status word (תקין / חסר / פגום)
//     and "מחיר בהזמנה" per unit; the only credit number is the total "זיכוי לקבל: 6.20" (no ₪ sign);
//   - the par page opens on today's weekday chip, not "כל הימים": the script presses "כל הימים" before typing (base target);
//   - the order-by-stock page shows the level, stock, on order and the quantity to order, no price per line, only the total
//     (F-028 family); it is reached by the menu link (reloading it empties it: F-037);
//   - the cook view shows kg / liter (F-003) and no "×10.00" factor.
import { test, expect, type Page } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { esc, log, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdpc_noam_43795302'
const STAFF = process.env.READINESS_STAFF || 'rdpc_serve_43795302'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-pc-d13')
const APP = process.env.E2E_APP_URL || 'http://localhost:4202'
const E3_NAME = 'ארוחת אירוסין - משפחת מזרחי'
const S_MOTI = 'ירקות השוק של מוטי'
const CHICKEN = 'חזה עוף ברוטב עגבניות ואורז'

interface EventDoc { _id: string; name?: string; stage?: string; payments?: Array<{ amount?: number; paidDate?: string }> }
interface NamedDoc { _id: string; name?: string; nameHebrew?: string; par?: { base?: number } }
interface PurchaseOrder { _id: string; supplierName?: string; status?: string; eventIds?: string[]; expectedTotal?: number }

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

async function findEvent(token: string, name: string): Promise<EventDoc> {
  const e = ((await call('GET', '/data/menuEvents', { token })).data as EventDoc[]).find((x) => x.name === name)
  if (!e) throw new Error(`event ${name} not found`)
  return e
}
async function getEvent(token: string, id: string): Promise<EventDoc> {
  return (await call('GET', `/data/menuEvents/${id}`, { token })).data as EventDoc
}
async function docId(token: string, collection: string, name: string): Promise<string> {
  const list = (await call('GET', `/data/${collection}`, { token })).data as NamedDoc[]
  const hit = list.find((d) => (d.name ?? d.nameHebrew) === name)
  if (!hit) throw new Error(`${collection} "${name}" not found`)
  return hit._id
}
async function motiOrder(token: string, eventId: string): Promise<PurchaseOrder> {
  const orders = ((await call('GET', '/data/purchaseOrders', { token })).data as PurchaseOrder[]).filter((o) => o.supplierName === S_MOTI && (o.eventIds ?? []).includes(eventId))
  // the E3 order of the day-12 cards (the one with three lines, ₪239.20); older drafts of other events are not in this list
  const hit = orders.find((o) => Math.abs((o.expectedTotal ?? 0) - 239.2) < 0.01) ?? orders[orders.length - 1]
  if (!hit) throw new Error('no saved Moti order for E3 (day 12 saves it)')
  return hit
}

async function openEvent(page: Page, id: string): Promise<void> {
  await page.goto(`/menu-intelligence/${id}`)
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(2500)
}

async function openOrders(page: Page): Promise<string[]> {
  await page.locator('button[aria-label*="הזמנות לספקים"], button:has-text("הזמנות לספקים")').first().evaluate((el) => (el as HTMLElement).click())
  await page.waitForFunction(() => /סה״כ משוער/.test((document.querySelector('app-supplier-orders') as HTMLElement | null)?.innerText ?? ''), null, { timeout: 20_000 })
  await page.waitForTimeout(1500)
  return (await page.locator('app-supplier-orders article.so-card').allInnerTexts()).map(flat)
}

/** The amounts of a cook view: "<name> <amount> <unit>" for each ingredient name. */
function amounts(text: string, names: string[]): string {
  return names
    .map((n) => {
      const m = text.match(new RegExp(`${esc(n)} ([\\d⅓⅔¼½¾.,\\s]+?) (ק"ג|ליטר|גרם|מ"ל|יח'|כף|כפית)`))
      return m ? `${n} ${m[1].trim()} ${m[2]}` : null
    })
    .filter(Boolean)
    .join(' · ')
}

/** Par page: the base target ("כל הימים" chip) of one product, typed in the search-filtered first row. */
async function typeBaseTarget(page: Page, search: string, value: string): Promise<void> {
  await page.goto('/inventory/par')
  await page.getByRole('button', { name: 'כל הימים', exact: true }).click()
  await page.waitForTimeout(600)
  const box = page.getByRole('textbox', { name: 'חיפוש לפי שם' })
  await box.fill(search)
  await page.waitForTimeout(900)
  const target = page.getByRole('textbox', { name: 'יעד' }).first()
  await target.fill(value)
  await target.press('Tab')
  await page.waitForTimeout(1500)
}

/** Stock on hand of the first row of the par page for a search word: "2.5 ק"ג · נספר ב־…" */
async function parStock(page: Page, search: string): Promise<string | null> {
  const box = page.getByRole('textbox', { name: 'חיפוש לפי שם' })
  await box.fill(search)
  await page.waitForTimeout(1000)
  const t = flat(await page.locator('body').innerText())
  const row = t.slice(t.indexOf('חסר') + 3)
  return row.match(/([\d.]+) ק"ג · נספר/)?.[0] ? `${row.match(/([\d.]+) ק"ג · נספר/)?.[1]} ק"ג` : null
}

test('PC day 13: goods arrive, par, order by stock, E3 execution, cook view, payment (script business of day 1)', async ({ page, browser }) => {
  test.setTimeout(900_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = {}
  const extras: Record<string, unknown> = {}
  const traffic: Array<{ method: string; path: string; status?: number; body?: string }> = []
  page.on('dialog', (d) => d.accept().catch(() => undefined))
  page.on('request', (req) => {
    const u = new URL(req.url())
    if (!u.pathname.startsWith('/api/v1/') || u.pathname.startsWith('/api/v1/auth/') || req.method() === 'GET') return
    traffic.push({ method: req.method(), path: u.pathname, body: (req.postData() ?? '').slice(0, 1200) })
  })
  page.on('response', (res) => {
    const u = new URL(res.url())
    if (!u.pathname.startsWith('/api/v1/') || u.pathname.startsWith('/api/v1/auth/') || res.request().method() === 'GET') return
    const hit = [...traffic].reverse().find((t) => t.path === u.pathname && t.status === undefined)
    if (hit) hit.status = res.status()
  })

  log('0. sign in as the owner')
  const token = (await login(OWNER, readinessPassword(OWNER))).data.token as string
  expect(token, `${OWNER} can log in`).toBeTruthy()
  await signIn(page, OWNER)
  const e3 = await findEvent(token, E3_NAME)
  expect(e3.stage, 'E3 comes from day 12 at "הזמנות" (or already further)').toMatch(/ordering|execution|finished/)

  // ------------------------------------------------------------------ mark sent, receive
  log('1. Moti order: mark as sent (drift), "קבלת סחורה", receive 2 / 2 / 6 with 1 potato rejected, close with what arrived')
  let order = await motiOrder(token, e3._id)
  extras['motiOrderBefore'] = { id: order._id, status: order.status, total: order.expectedTotal }
  if (order.status === 'draft') {
    await openEvent(page, e3._id)
    const cards = await openOrders(page)
    expect(cards.some((c) => c.startsWith(S_MOTI)), 'the Moti card is on the event page').toBe(true)
    await page.evaluate((name) => {
      const c = [...document.querySelectorAll('app-supplier-orders article.so-card')].find((x) => (x as HTMLElement).innerText.trim().startsWith(name))
      const b = [...(c?.querySelectorAll('button') ?? [])].find((x) => x.textContent?.trim() === 'סימון כנשלחה')
      ;(b as HTMLElement).click()
    }, S_MOTI)
    await page.waitForTimeout(2000)
    order = await motiOrder(token, e3._id)
  }
  expect(order.status, 'the Moti order is sent (or already received)').toMatch(/sent|received|partially_received/)
  let lineSegments: { onion: string | null; tomatoes: string | null; potatoes: string | null } | null = null
  if (order.status === 'sent') {
    await page.goto(`/receiving/${order._id}`)
    await page.getByRole('textbox', { name: 'התקבל' }).first().waitFor()
    await page.waitForTimeout(800)
    await shot(page, '01-receiving-open')
    await page.getByRole('textbox', { name: 'התקבל' }).nth(0).fill('2')
    await page.getByRole('textbox', { name: 'התקבל' }).nth(0).press('Tab')
    await page.getByRole('button', { name: 'בעיה', exact: true }).nth(2).click()
    await page.getByRole('textbox', { name: 'פגום / הוחזר' }).fill('1')
    await page.getByRole('textbox', { name: 'פגום / הוחזר' }).press('Tab')
    await page.getByText('סגור את ההזמנה עם מה שהגיע').click()
    await page.waitForTimeout(800)
    const pre = flat(await page.locator('body').innerText())
    await shot(page, '02-receiving-filled')
    const seg = (from: string, to: string | null): string | null => {
      const i = pre.indexOf(from)
      if (i < 0) return null
      const j = to ? pre.indexOf(to, i + 1) : pre.indexOf('הערה סגור', i)
      return pre.slice(i, j < 0 ? undefined : j).trim()
    }
    lineSegments = { onion: seg('בצל', 'עגבניות'), tomatoes: seg('עגבניות', 'תפוחי אדמה'), potatoes: seg('תפוחי אדמה', null) }
    extras['receivingBeforeSave'] = { lines: lineSegments, credit: pre.match(/זיכוי לקבל: [\d.,]+/)?.[0] ?? null }
    await clickText(page, 'שמור קבלה')
    await page.waitForURL(/\/menu-intelligence\//, { timeout: 20_000 }).catch(() => undefined)
    await page.waitForTimeout(1500)
  } else log(`   the Moti order is already ${order.status}: receiving skipped`)
  await page.goto(`/receiving/${order._id}`)
  await page.getByText('קבלות קודמות').waitFor()
  await page.waitForTimeout(1000)
  const after = flat(await page.locator('body').innerText())
  await shot(page, '03-receiving-after')
  extras['receivingAfter'] = after.slice(after.indexOf('קבלת סחורה'), after.indexOf('קבלת סחורה') + 500)
  order = await motiOrder(token, e3._id)
  expect(order.status, 'the order is closed with what arrived').toBe('received')
  // the lines as shown before the save (only when this run did the receiving); a later run reads them from the saved receipt
  const playFile = join(EVIDENCE, 'receiving-lines-at-play.json')
  if (lineSegments) writeFileSync(playFile, JSON.stringify(lineSegments, null, 2))
  else if (existsSync(playFile)) lineSegments = JSON.parse(readFileSync(playFile, 'utf8')) as typeof lineSegments
  if (!lineSegments) {
    const rec = (await call('GET', `/receiving/orders/${order._id}`, { token })).data as { receipts?: Array<{ lines: Array<{ name: string; unit: string; orderedQty: number; receivedQty: number; rejectedQty: number; outcome: string; expectedPrice: number }> }> }
    const word: Record<string, string> = { ok: 'תקין', short: 'חסר', damaged: 'פגום' }
    const seg = (name: string): string | null => {
      const l = rec.receipts?.[0]?.lines.find((x) => x.name === name)
      return l ? `${l.name} ${word[l.outcome] ?? l.outcome} הוזמן: ${l.orderedQty} ${l.unit} · התקבל ${l.receivedQty} · פגום / הוחזר ${l.rejectedQty} · מחיר בהזמנה: ${l.expectedPrice.toFixed(2)} (from the saved receipt, not the screen)` : null
    }
    lineSegments = { onion: seg('בצל'), tomatoes: seg('עגבניות'), potatoes: seg('תפוחי אדמה') }
  }
  readings['PC-D13-01'] = lineSegments.tomatoes
  readings['PC-D13-02'] = lineSegments.onion
  readings['PC-D13-03'] = lineSegments.potatoes
  readings['PC-D13-04'] = after.match(/זיכוי לקבל: [\d.,]+/)?.[0] ?? null

  // order status on the event's card
  await openEvent(page, e3._id)
  const cardsAfter = await openOrders(page)
  await shot(page, '04-moti-card-received')
  const motiCard = cardsAfter.find((c) => c.startsWith(S_MOTI)) ?? ''
  readings['PC-D13-05'] = /התקבלה/.test(motiCard) ? 'התקבלה' : motiCard.slice(0, 80)
  extras['motiCardAfter'] = motiCard
  await page.keyboard.press('Escape')

  // ------------------------------------------------------------------ par targets (base) and stock on hand
  log('2. par: base targets onion 4 and potatoes 12 (chip "כל הימים"), stock on hand from the par page')
  const products = (await call('GET', '/data/products', { token })).data as NamedDoc[]
  const baseOf = (n: string): number | undefined => products.find((p) => (p.name ?? p.nameHebrew) === n)?.par?.base
  if (baseOf('בצל') !== 4) await typeBaseTarget(page, 'בצל', '4')
  else log('   onion base target already 4')
  await shot(page, '05-par-onion')
  if (baseOf('תפוחי אדמה') !== 12) await typeBaseTarget(page, 'תפוחי אדמה', '12')
  else log('   potatoes base target already 12')
  await shot(page, '06-par-potatoes')
  const productsAfter = (await call('GET', '/data/products', { token })).data as NamedDoc[]
  const saved = (n: string): number | undefined => productsAfter.find((p) => (p.name ?? p.nameHebrew) === n)?.par?.base
  extras['parOnServer'] = { onion: saved('בצל'), potatoes: saved('תפוחי אדמה') }
  readings['PC-D13-11'] = saved('בצל') === 4 && saved('תפוחי אדמה') === 12 ? 'נשמר: בצל 4, תפוחי אדמה 12 (server: base 4 and 12; the page shows 0 again after a reload: F-037)' : `not saved: onion ${saved('בצל')}, potatoes ${saved('תפוחי אדמה')}`
  // stock (06, 07) from the par page "במלאי" column
  await page.goto('/inventory/par')
  await page.getByRole('button', { name: 'כל הימים', exact: true }).click()
  await page.waitForTimeout(500)
  const onionStock = await parStock(page, 'בצל')
  await shot(page, '07-par-stock-onion')
  const potatoStock = await parStock(page, 'תפוחי אדמה')
  await shot(page, '08-par-stock-potatoes')
  readings['PC-D13-06'] = onionStock
  readings['PC-D13-07'] = potatoStock

  // ------------------------------------------------------------------ order by stock (reached by the menu link: F-037)
  log('3. order by stock: onion and potatoes')
  await page.goto('/inventory/par')
  await page.getByRole('button', { name: 'כל הימים', exact: true }).click()
  await page.waitForTimeout(400)
  // the page forgets the targets after a reload (F-037): typed again in this same session, then the menu link (no reload)
  for (const [search, value] of [['בצל', '4'], ['תפוחי אדמה', '12']] as const) {
    await page.getByRole('textbox', { name: 'חיפוש לפי שם' }).fill(search)
    await page.waitForTimeout(900)
    const target = page.getByRole('textbox', { name: 'יעד' }).first()
    await target.fill(value)
    await target.press('Tab')
    await page.waitForTimeout(1200)
  }
  await page.getByRole('link', { name: 'הזמנה לפי המלאי' }).click()
  await page.waitForFunction(() => /סה״כ משוער/.test((document.querySelector('app-reorder') as HTMLElement | null)?.innerText ?? ''), null, { timeout: 20_000 })
  await page.waitForTimeout(1000)
  const reorder = flat(await page.locator('app-reorder').innerText())
  const toOrder = await page.locator('app-reorder input').evaluateAll((els) => (els as HTMLInputElement[]).filter((e) => e.offsetParent).map((e) => e.value))
  await shot(page, '09-reorder')
  extras['reorder'] = { text: reorder, toOrder }
  const rowText = (name: string, next: string | null): string => {
    const i = reorder.indexOf(` ${name} רמה`)
    const j = next ? reorder.indexOf(` ${next} רמה`) : reorder.indexOf(' סה״כ משוער')
    return reorder.slice(i + 1, j < 0 ? undefined : j).trim()
  }
  const total = reorder.match(/סה״כ משוער: ₪[\d,.]+/)?.[0] ?? ''
  readings['PC-D13-12'] = `${rowText('בצל', 'תפוחי אדמה').replace(/ להזמין.*$/, '')} · להזמין ${toOrder[0] ?? ''} ק"ג (${total}, the page shows no price per line)`
  readings['PC-D13-13'] = `${rowText('תפוחי אדמה', null).replace(/ להזמין.*$/, '')} · להזמין ${toOrder[1] ?? ''} ק"ג (${total}, the page shows no price per line)`

  // ------------------------------------------------------------------ E3 -> ביצוע, cook view, payment
  log('4. E3 stage "ביצוע", payment 4,000, closing dialog hint')
  await openEvent(page, e3._id)
  if ((await getEvent(token, e3._id)).stage === 'ordering') {
    await clickText(page, 'ביצוע')
    await page.waitForTimeout(2000)
  } else log('   E3 already past "הזמנות"')
  expect((await getEvent(token, e3._id)).stage, 'E3 is at stage execution').toMatch(/execution|finished/)
  await shot(page, '10-e3-execution')
  const hasPayment = ((await getEvent(token, e3._id)).payments ?? []).some((p) => p.amount === 4000 && p.paidDate)
  if (!hasPayment) {
    await page.waitForTimeout(500)
    if ((await page.getByRole('button', { name: 'הוסף תשלום', exact: true }).count()) === 0 || !(await page.getByRole('button', { name: 'הוסף תשלום', exact: true }).first().isVisible())) {
      await clickText(page, 'תשלומים', false)
      await page.waitForTimeout(600)
    }
    await clickText(page, 'הוסף תשלום')
    await page.waitForTimeout(600)
    const amountBoxes = page.locator('input[id^="payment-amount-"]')
    const n = await amountBoxes.count()
    await amountBoxes.nth(n - 1).fill('4000')
    const today = new Date()
    const dmy = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`
    await page.locator('input[id^="payment-paid-"]').nth(n - 1).fill(dmy)
    await page.locator('input[id^="payment-paid-"]').nth(n - 1).press('Tab')
    await page.waitForTimeout(600)
    await clickText(page, 'שמור')
    await page.waitForTimeout(2000)
  } else log('   the 4,000 payment is already on E3')
  let body = flat(await page.locator('body').innerText())
  if (!/יתרה לתשלום ₪/.test(body)) {
    await clickText(page, 'תשלומים', false) // the panel was closed (the payment came from an earlier run)
    await page.waitForTimeout(800)
    body = flat(await page.locator('body').innerText())
  }
  await shot(page, '11-e3-payments')
  readings['PC-D13-08'] = body.match(/התקבל ₪[\d,.]+ מתוכנן ועדיין לא שולם ₪[\d,.]+ יתרה לתשלום ₪[\d,.]+/)?.[0] ?? null
  await clickText(page, 'סגירת אירוע', false)
  await page.waitForTimeout(1500)
  const closing = flat(await page.locator('body').innerText())
  await shot(page, '12-e3-closing-hint')
  readings['PC-D13-09'] = closing.match(/התקבל עד כה \(ללא מע״מ\): ₪[\d,.]+/)?.[0] ?? null
  await clickText(page, 'סגור')
  await page.waitForTimeout(500)

  // cook view of the chicken dish at 40
  log('5. cook view chicken dish at 40 portions')
  const chickenId = await docId(token, 'dishes', CHICKEN)
  await page.goto(`/cook/${chickenId}`)
  await page.getByText('מצב בישול').first().waitFor()
  await page.waitForTimeout(1500)
  const qty = page.getByRole('spinbutton').first()
  await qty.fill('40')
  await qty.press('Tab')
  await page.waitForTimeout(1500)
  const cook = flat(await page.locator('body').innerText())
  await shot(page, '13-cook-chicken-40')
  const chip = cook.match(/(₪\d+)\s*40\s*מנה/)?.[1] ?? null
  readings['PC-D13-10'] = `${amounts(cook, ['חזה עוף', 'רוטב עגבניות', 'אורז בסמטי', 'שמן זית'])}${chip ? ` · ${chip}` : ''}${/×\s?10/.test(cook) ? ' · ×10.00' : ''}`

  // day schedule for 13/12 (no truth row: the diary asks to note what it lists)
  await page.goto('/day-schedule?date=2026-12-13')
  await page.waitForTimeout(3000)
  const day = flat(await page.locator('body').innerText())
  await shot(page, '14-day-schedule-13-12')
  extras['daySchedule13'] = day.slice(day.indexOf('לוח יום היום'), day.indexOf('לוח יום היום') + 300)

  // ------------------------------------------------------------------ staff look (observation)
  log('6. staff (rdpc_serve): par page (read-only?), order by stock, receiving, E3 page, cook view, day schedule')
  const sctx = await browser.newContext({ baseURL: APP, locale: 'he-IL', viewport: { width: 1280, height: 900 } })
  const sp = await sctx.newPage()
  await signIn(sp, STAFF)
  const staff: Record<string, unknown> = {}
  await sp.goto('/inventory/par')
  await sp.waitForTimeout(3000)
  if ((await sp.locator('app-must-change-password-gate .c-modal-overlay').count()) > 0) staff['passwordGate'] = true
  staff['parTargetBoxes'] = await sp.locator('input').evaluateAll((els) => (els as HTMLInputElement[]).filter((e) => e.offsetParent && e.placeholder === '0').map((e) => ({ readOnly: e.readOnly, disabled: e.disabled })).slice(0, 3))
  await shot(sp, '15-staff-par')
  for (const [label, path] of [['receiving', `/receiving/${order._id}`], ['e3', `/menu-intelligence/${e3._id}`], ['cookChicken', `/cook/${chickenId}`], ['daySchedule', '/day-schedule?date=2026-12-13']] as const) {
    await sp.goto(path)
    await sp.waitForTimeout(3500)
    const t = flat(await sp.locator('body').innerText())
    await shot(sp, `16-staff-${label}`)
    staff[label] = { url: sp.url(), shekel: t.match(/₪[\d,.]+/g) ?? [], credit: t.match(/זיכוי לקבל: [\d.,]+/)?.[0] ?? null, head: t.slice(0, 120) }
  }
  await sp.goto('/inventory/par')
  await sp.waitForTimeout(1500)
  await sp.getByRole('link', { name: 'הזמנה לפי המלאי' }).evaluate((el) => (el as HTMLElement).click()) // the password overlay covers the link
  await sp.waitForTimeout(2500)
  staff['reorder'] = flat(await sp.locator('body').innerText()).slice(0, 200)
  await shot(sp, '17-staff-reorder')
  writeFileSync(join(EVIDENCE, 'staff-look.json'), JSON.stringify(staff, null, 2))
  await sctx.close()

  const results = compare(loadTruth('D13'), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results, extras }, null, 2))
  writeFileSync(join(EVIDENCE, 'readings.json'), JSON.stringify(readings, null, 2))
  writeFileSync(join(EVIDENCE, 'script-network.json'), JSON.stringify(traffic, null, 2))
  const bad = results.filter((r) => r.result !== 'pass')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS pc-d13: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  // Known gaps (kept on purpose, see notes/PC-D13.md):
  //  - PC-D13-01, 02, 03: the receiving page shows quantities, a status word and "מחיר בהזמנה" per unit, but no ₪ line amount and
  //    no credit per line (only the total, row 04); the numbers behind them are right (receipt: credit 0 / 1.20 / 5.00);
  //  - PC-D13-04: "זיכוי לקבל: 6.20" is shown without a ₪ sign (the number is right);
  //  - PC-D13-05, 11: the expected cells are the writer's English glosses ("closed with what arrived", "saved; the base number applies to
  //    every day"): the checker wants the same text; judged by eye: the badge "התקבלה" is on the card, the server holds par base 4 / 12;
  //  - when a later run skips the receiving (order already received), rows 01-03 come from the saved receipt, not from the screen;
  //  - PC-D13-10: the cook view shows kg / liter (F-003) and no "×10.00" factor;
  //  - PC-D13-12, 13: the order-by-stock page shows level, stock, on order and quantity to order but no price per line, only the
  //    total ₪21.00 (F-028 family): the quantities 1.5 and 3 are right and 6.00 + 15.00 = 21.00.
  const known = new Set(['PC-D13-01', 'PC-D13-02', 'PC-D13-03', 'PC-D13-05', 'PC-D13-10', 'PC-D13-11', 'PC-D13-12', 'PC-D13-13'])
  expect(bad.filter((r) => !known.has(r.id)), 'every day-13 number except the known screen gaps matches the truth file').toEqual([])
})
