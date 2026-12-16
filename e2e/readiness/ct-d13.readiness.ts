// Readiness run (plan 912) — catering, diary day 13 (Fri 15/01/2027): E4 to "ביצוע", cook view (132 portions), receiving of the E4 order of סיטונאות המזרח,
// the last payment, the closing dialog and "סיים אירוע" of E4, the equipment returns of E3, waste (onion 1 ק"ג), target levels and "הזמנה לפי המלאי".
// Continues on the SCRIPT business of ct-d01 (suffix 912301). The same file can be pointed at the hand business with READINESS_OWNER=rdct_yael and
// READINESS_READONLY=1 (every step first checks what already exists; a finished event, a received order, a logged waste entry are only read;
// the target boxes are not retyped: their rows come from partial.json of the evidence folder, seeded from the hand reading).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts ct-d13 --output=<own folder>/pw-out
//
// Env: READINESS_OWNER, READINESS_TRUTH, READINESS_EVIDENCE, READINESS_READONLY=1. No AI call is made on this day.
// Skip-if-done guards: E4 already at "ביצוע" or "הסתיים"; east order already sent / received; payment already stored; E4 already finished;
// onion waste of 1 ק"ג already logged today (3 entries); target levels already stored (base) are retyped only in a writable run (F-037: the order page
// shows them only in the session where they were typed).
//
// Drift / app fails followed on purpose (findings in the readiness folder):
//   - F-017: the cook view prints no factor and shows kilos / litres with fractions (rows 01, 02); F-042: no per-line credit, units "sack/carton/gram" (rows 04-06);
//   - F-060 / F-028: the closing plan costs 519.60 / 1,449.16 (rows 11, 12); F-066: no actual-cost total (row 15);
//   - new finding: the equipment returns of a finished event are locked (rows 19-22); F-074 line: no money per row on the order page (rows 24-27).
import { test, expect, type Page } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, parseTruth } from './lib/truth'
import { log, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdct_yael_912301'
const EVIDENCE = process.env.READINESS_EVIDENCE || join(READINESS_DIR, 'evidence', 'CT-D13', 'script-run-evidence')
const TRUTH = process.env.READINESS_TRUTH || join(READINESS_DIR, 'truth', 'catering.md')
const READONLY = process.env.READINESS_READONLY === '1'
const E3_NAME = 'חתונה - נועה ואיתי'
const E4_NAME = 'בר מצווה - משפחת אדרי'
const S_FARM = 'ירקות הגליל - אחים כהן'
const S_CHICKEN = 'משק הדר - עוף ובשר'
const S_EAST = 'סיטונאות המזרח'
const DISH = 'חזה עוף ברוטב עגבניות'

// rows that fail on purpose until the findings are fixed (see the header); a failing row outside this list is a script or truth problem.
const KNOWN_APP_FAILS = ['CT-D13-01', 'CT-D13-02', 'CT-D13-04', 'CT-D13-05', 'CT-D13-06', 'CT-D13-11', 'CT-D13-12', 'CT-D13-15', 'CT-D13-19', 'CT-D13-20', 'CT-D13-21', 'CT-D13-22',
  'CT-D13-24', 'CT-D13-25', 'CT-D13-26', 'CT-D13-27', 'CT-D13-28']
const ONCE = ['CT-D13-24', 'CT-D13-25', 'CT-D13-26', 'CT-D13-27', 'CT-D13-28']

interface EventDoc { _id: string; name?: string; stage?: string; payments?: Array<{ amount: number; paidDate?: string; dueDate?: string }> }
interface PurchaseOrder { _id: string; supplierName: string; status: string; eventIds: string[] }
interface WasteEntry { itemName?: string; quantity?: number; voidedAt?: number }
interface ProductDoc { nameHebrew?: string; par?: { base?: number } }

const flat = (s: string): string => s.replace(/[‎‏‪-‮]/g, '').replace(/\s+/g, ' ').trim()
const p2 = (n: number): string => String(n).padStart(2, '0')
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

async function signIn(page: Page, user: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(user)
  await page.locator('#auth-password').fill(readinessPassword(user))
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
}

async function retry<T>(what: string, fn: () => Promise<T>): Promise<T> {
  for (let i = 0; i < 3; i++) {
    try {
      return await fn()
    } catch (e) {
      log(`   ${what} failed (${String(e).slice(0, 100)}); waiting 60 s`)
      await new Promise((r) => setTimeout(r, 60_000))
    }
  }
  return await fn()
}

const getEvent = async (token: string, name: string): Promise<EventDoc> => {
  const e = ((await retry('events', () => call('GET', '/data/menuEvents', { token }))).data as EventDoc[]).find((x) => x.name === name)
  if (!e) throw new Error(`event ${name} not found`)
  return e
}
const getOrders = async (token: string, eventId: string): Promise<PurchaseOrder[]> =>
  ((await call('GET', '/data/purchaseOrders', { token })).data as PurchaseOrder[]).filter((o) => o.eventIds?.includes(eventId))

async function openEvent(page: Page, id: string): Promise<void> {
  await page.goto(`/menu-intelligence/${id}`)
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(3000)
}

/** Clicks the first visible button whose trimmed text equals `text` (a plain click is often blocked by the sticky bars). */
async function clickButton(page: Page, text: string, scope = 'body'): Promise<void> {
  const ok = await page.evaluate(
    ({ text, scope }) => {
      const root = document.querySelector(scope) ?? document.body
      const b = [...root.querySelectorAll('button')].filter((x) => (x as HTMLElement).offsetParent && x.textContent?.trim() === text)[0]
      if (!b) return false
      ;(b as HTMLElement).click()
      return true
    },
    { text, scope },
  )
  if (!ok) throw new Error(`no visible button "${text}" in ${scope}`)
}

/** Receiving page: opens "בעיה" on the named lines (rejected quantity), optionally closes the order, saves. */
async function receive(page: Page, orderId: string, lines: Array<{ name: string; rejected?: string }>): Promise<string> {
  await page.goto(`/receiving/${orderId}`)
  await page.locator('[data-testid^=rc-line-]').first().waitFor()
  await page.waitForTimeout(800)
  for (const l of lines) {
    const idx = await page.evaluate((name) => {
      const li = [...document.querySelectorAll('[data-testid^=rc-line-]')].find((x) => (x as HTMLElement).innerText.trim().startsWith(name))
      return li ? Number(li.getAttribute('data-testid')!.replace('rc-line-', '')) : -1
    }, l.name)
    expect(idx, `receiving line ${l.name}`).toBeGreaterThanOrEqual(0)
    if (l.rejected) {
      await page.locator(`[data-testid=rc-line-${idx}] .rc-problem-btn`).evaluate((el) => (el as HTMLElement).click())
      await page.locator(`[data-testid=rc-rejected-${idx}]`).fill(l.rejected)
      await page.keyboard.press('Tab')
    }
  }
  await page.waitForTimeout(800)
  const credit = flat(await page.locator('[data-testid=rc-credit-preview]').innerText().catch(() => ''))
  await page.locator('[data-testid=rc-save]').evaluate((el) => (el as HTMLElement).click())
  await page.waitForTimeout(3000)
  return credit
}

async function receivingLine(page: Page, orderId: string, name: string): Promise<{ line: string; credit: string; status: string }> {
  await page.goto(`/receiving/${orderId}`)
  await page.locator('[data-testid^=rc-line-]').first().waitFor()
  await page.waitForTimeout(800)
  const all = flat(await page.locator('body').innerText())
  const line = flat(await page.locator('[data-testid^=rc-line-]').filter({ hasText: name }).first().innerText())
  return { line, credit: all.match(/זיכוי לקבל:\s*[\d.,]+/)?.[0]?.replace(/\s+/g, ' ') ?? '', status: await page.locator('[data-testid=rc-status]').innerText() }
}

async function logWaste(page: Page, name: string, qty: string, reason: string): Promise<void> {
  const box = page.locator('input[aria-haspopup="listbox"]').first()
  await box.click()
  await box.fill('')
  await box.pressSequentially(name, { delay: 20 })
  const option = page.locator('[role=option]').filter({ hasText: new RegExp(`^\\s*${esc(name)}\\s*$`) }).first()
  await option.waitFor({ state: 'attached', timeout: 10_000 })
  await option.evaluate((el) => (el as HTMLElement).click())
  await page.locator('input[type=number]').first().fill(qty)
  await page.getByRole('button', { name: reason, exact: true }).click()
  await page.getByRole('button', { name: 'שמור פסולת' }).click()
  await page.waitForTimeout(1800)
}

test('CT-D13: E4 execution, cook view, receiving, payment, closing; E3 returns; waste; par and reorder', async ({ page }) => {
  test.setTimeout(1_800_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = {}
  const extras: Record<string, unknown> = {}
  const traffic: Array<{ method: string; path: string; status?: number; body?: string }> = []
  page.on('dialog', (d) => d.accept().catch(() => undefined))
  page.on('request', (req) => {
    const u = new URL(req.url())
    if (!u.pathname.startsWith('/api/v1/') || u.pathname.startsWith('/api/v1/auth/') || req.method() === 'GET') return
    traffic.push({ method: req.method(), path: u.pathname, body: (req.postData() ?? '').slice(0, 800) })
  })
  page.on('response', (res) => {
    const u = new URL(res.url())
    if (!u.pathname.startsWith('/api/v1/') || u.pathname.startsWith('/api/v1/auth/') || res.request().method() === 'GET') return
    const hit = [...traffic].reverse().find((t) => t.path === u.pathname && t.status === undefined)
    if (hit) hit.status = res.status()
  })

  const partialFile = join(EVIDENCE, 'partial.json')
  const prior: Record<string, string | null> = existsSync(partialFile) ? JSON.parse(readFileSync(partialFile, 'utf8')) : {}
  const keepOnce = (): void => {
    for (const id of ONCE) {
      if (prior[id] != null && readings[id] == null) readings[id] = prior[id]
      else if (readings[id] != null) prior[id] = readings[id]
    }
    writeFileSync(partialFile, JSON.stringify(prior, null, 2))
  }

  log('0. sign in as the owner')
  const token = (await retry('login', () => login(OWNER, readinessPassword(OWNER)))).data.token as string
  expect(token, `${OWNER} can log in`).toBeTruthy()
  await signIn(page, OWNER)
  const todayText = `${p2(new Date().getDate())}/${p2(new Date().getMonth() + 1)}/${new Date().getFullYear()}`

  log('1. E4 to "ביצוע"')
  let e4 = await getEvent(token, E4_NAME)
  if (!READONLY && e4.stage === 'ordering') {
    await openEvent(page, e4._id)
    await page.locator('button.stage-tab').filter({ hasText: /^\s*ביצוע\s*$/ }).first().evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(2500)
    e4 = await getEvent(token, E4_NAME)
  }
  expect(['execution', 'finished'], 'E4 at "ביצוע" or later').toContain(e4.stage)

  log('2. cook view of the chicken dish for 132 portions')
  const dishes = (await call('GET', '/data/dishes', { token })).data as Array<{ _id: string; nameHebrew: string; seeded?: boolean; legacyImport?: boolean }>
  const dish = dishes.find((d) => d.nameHebrew === DISH && !d.seeded && !d.legacyImport)
  expect(dish, 'the chicken dish exists').toBeTruthy()
  await page.goto(`/cook/${dish!._id}`)
  await page.getByRole('spinbutton').first().waitFor()
  await page.waitForTimeout(1500)
  const portions = page.getByRole('spinbutton').first()
  await portions.fill('132')
  await portions.press('Tab')
  await page.waitForTimeout(1500)
  const cook = flat(await page.locator('body').innerText())
  await shot(page, '01-cook-chicken-132')
  extras.cook = cook.slice(0, 700)
  readings['CT-D13-01'] = cook.match(/×\s?\d+\.\d\d/)?.[0] ?? null // the preset chips "1×" are not a factor badge: F-017
  const am = cook.match(/חזה עוף ([\d.¼½¾⅓⅔ ]+ ק"ג) רוטב עגבניות ובצל ([\d.¼½¾⅓⅔ ]+ ק"ג) שמן זית ([\d.¼½¾⅓⅔ ]+ ליטר)/)
  readings['CT-D13-02'] = am ? `חזה עוף ${am[1]} · רוטב עגבניות ובצל ${am[2]} · שמן זית ${am[3]}` : null
  readings['CT-D13-03'] = cook.match(/₪[\d,]+/)?.[0] ?? null

  log('3. E4: the east order marked sent and received (eggs: 1 tray = 30 eggs = 1650 g rejected)')
  let orders = await getOrders(token, e4._id)
  const east = (): PurchaseOrder => orders.find((o) => o.supplierName === S_EAST)!
  expect(east(), 'the saved east order of E4 exists').toBeTruthy()
  if (!READONLY && east().status === 'draft') {
    await openEvent(page, e4._id)
    await clickButton(page, 'הזמנות לספקים')
    await page.waitForFunction(() => /סה״כ משוער/.test((document.querySelector('app-supplier-orders') as HTMLElement | null)?.innerText ?? ''), null, { timeout: 20_000 })
    await page.waitForTimeout(1200)
    await page.evaluate((s) => {
      const b = [...document.querySelectorAll('app-supplier-orders button')].find(
        (x) => x.textContent?.trim() === 'סימון כנשלחה' && ((x.closest('article,section,li,div[class*=card]') as HTMLElement | null)?.innerText ?? '').startsWith(s),
      )
      ;(b as HTMLElement | undefined)?.click()
    }, S_EAST)
    await page.waitForTimeout(1800)
    orders = await getOrders(token, e4._id)
  }
  if (!READONLY && east().status === 'sent') {
    extras.eastCreditBeforeSave = await receive(page, east()._id, [{ name: 'ביצים', rejected: '1650' }])
    await shot(page, '02-east-received')
  }
  orders = await getOrders(token, e4._id)
  const price = (l: string): string => l.match(/מחיר בהזמנה: [\d.]+/)?.[0] ?? 'מחיר בהזמנה: ?'
  const rice = await receivingLine(page, east()._id, 'אורז בסמטי')
  const cream = await receivingLine(page, east()._id, 'שמנת מתוקה')
  const eggs = await receivingLine(page, east()._id, 'ביצים')
  await shot(page, '03-east-after')
  // the received order page shows "מחיר בהזמנה" only before the receipt: read the price from the order lines (line total / packs)
  const eastDoc = ((await call('GET', '/data/purchaseOrders', { token })).data as Array<{ _id: string; lines?: Array<{ name: string; buyQty: number; purchase?: { count: number }; expectedPrice?: number }> }>).find((o) => o._id === east()._id)
  const unitPrice = (name: string): string => {
    const l = eastDoc?.lines?.find((x) => x.name === name)
    return l?.expectedPrice === undefined ? 'מחיר בהזמנה: ?' : `מחיר בהזמנה: ${(l.expectedPrice / (l.purchase?.count ?? l.buyQty)).toFixed(2)}`
  }
  const ordered = (l: string): string => l.match(/הוזמן: [\d.]+ \w+/)?.[0] ?? 'הוזמן: ?'
  readings['CT-D13-04'] = `${ordered(rice.line)} · ${unitPrice('אורז בסמטי')} · ${rice.line.includes('התקבל במלואו') ? 'התקבל במלואו' : '?'} (no credit per line on screen)`
  readings['CT-D13-05'] = `${ordered(cream.line)} · ${unitPrice('שמנת מתוקה')} · ${cream.line.includes('התקבל במלואו') ? 'התקבל במלואו' : '?'} (no credit per line on screen)`
  readings['CT-D13-06'] = `${ordered(eggs.line)} · ${unitPrice('ביצים')} · פגום 1650 gram · ${eggs.credit} (no credit per line on screen)`
  readings['CT-D13-07'] = eggs.credit || null
  extras.eastPrice = price(rice.line)

  log('4. rice stock')
  await page.goto('/inventory/par')
  await page.getByRole('textbox', { name: 'חיפוש לפי שם' }).fill('אורז בסמטי')
  await page.waitForTimeout(2000)
  const riceRow = await page.locator('.c-list-row').evaluateAll((rows) => rows.map((r) => (r as HTMLElement).innerText.replace(/\n+/g, ' | ')).find((t) => /^אורז בסמטי \|/.test(t)) ?? '')
  readings['CT-D13-08'] = riceRow.match(/(\d[\d.]*) ק"ג · נספר[^|]*/)?.[0] ?? null
  await shot(page, '04-rice-stock')

  log('5. E4: the last payment, the closing dialog, "סיים אירוע"')
  e4 = await getEvent(token, E4_NAME)
  if (!READONLY && e4.stage === 'execution' && (e4.payments ?? []).length < 1) {
    await openEvent(page, e4._id)
    await page.getByRole('button', { name: /^תשלומים/ }).first().evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(1000)
    await clickButton(page, 'הוסף תשלום')
    await page.waitForTimeout(800)
    await page.getByRole('textbox', { name: 'סכום', exact: true }).last().fill('15920')
    await page.getByRole('textbox', { name: 'שולם בתאריך', exact: true }).last().fill(todayText)
    await page.keyboard.press('Tab')
    await page.waitForTimeout(500)
    await page.keyboard.press('Escape')
    await clickButton(page, 'שמור')
    await page.waitForTimeout(2500)
  }
  await openEvent(page, e4._id)
  await page.getByRole('button', { name: /^תשלומים/ }).first().evaluate((el) => (el as HTMLElement).click())
  await page.waitForTimeout(1200)
  const pay = flat(await page.locator('body').innerText()).match(/מחיר האירוע כולל מע״מ.*?(?= מקדמה)/)?.[0] ?? ''
  await shot(page, '05-payments')
  readings['CT-D13-09'] = pay.replace(/(מחיר האירוע כולל מע״מ|התקבל|מתוכנן ועדיין לא שולם|באיחור|יתרה לתשלום) /g, '$1 ')

  await openEvent(page, e4._id)
  await clickButton(page, 'סגירת אירוע')
  await page.waitForTimeout(1500)
  const dialog = page.locator('[role=dialog], app-modal-shell, .c-modal').first()
  if (e4.stage === 'execution' && !READONLY) {
    const paid = page.getByRole('spinbutton', { name: 'שולם בפועל' })
    await paid.nth(0).fill('503.60')
    await page.keyboard.press('Tab')
    await paid.nth(1).fill('1600')
    await page.keyboard.press('Tab')
    await paid.nth(2).fill('1100')
    await page.keyboard.press('Tab')
    await page.waitForTimeout(1500)
  }
  const dlg = flat(await dialog.innerText())
  await shot(page, '06-closing-dialog')
  extras.closingDialog = dlg
  const planned = (name: string): string | null => dlg.match(new RegExp(`${esc(name)} (₪[\\d,.]+)`))?.[1] ?? null
  const variance = (name: string): string => dlg.match(new RegExp(`${esc(name)} ₪[\\d,.]+ (-?[\\d.]+% \\(₪-?[\\d,.]+\\))`))?.[1] ?? '(no difference shown)'
  readings['CT-D13-10'] = dlg.match(/התקבל עד כה \(ללא מע״מ\): (₪[\d,.]+)/)?.[1] ?? null
  readings['CT-D13-11'] = `${planned(S_FARM)} מתוכנן · שולם 503.60 ${variance(S_FARM)}`
  readings['CT-D13-12'] = `${planned(S_EAST)} מתוכנן · שולם 1,100.00 ${variance(S_EAST)}`
  readings['CT-D13-13'] = `${planned(S_CHICKEN)} מתוכנן · שולם 1,600.00 ${variance(S_CHICKEN)}`
  readings['CT-D13-14'] = dlg.match(/רווח מתוכנן (₪[\d,.]+)/)?.[1] ?? null
  readings['CT-D13-15'] = dlg.match(/עלות (?:בפועל|כוללת בפועל)[^₪]*(₪[\d,.]+)/)?.[1] ?? null
  readings['CT-D13-16'] = dlg.match(/רווח בפועל (₪[\d,.]+)/)?.[1] ?? null
  readings['CT-D13-17'] = dlg.match(/הפרש (₪-?[\d,.]+)/)?.[1] ?? null
  readings['CT-D13-18'] = dlg.match(/דיוק התמחור \(נקודות אחוז\) (-?[\d.]+%)/)?.[1] ?? null
  if (e4.stage === 'execution' && !READONLY) {
    await clickButton(page, 'סיים אירוע')
    await page.waitForTimeout(3000)
    expect((await getEvent(token, E4_NAME)).stage, 'E4 is finished').toBe('finished')
  } else await clickButton(page, 'סגור').catch(() => undefined)

  log('6. E3 returns (the event is finished: the boxes are locked, F-new)')
  const e3 = await getEvent(token, E3_NAME)
  await openEvent(page, e3._id)
  await page.evaluate(() => {
    const t = document.querySelector('app-event-logistics-panel button[aria-label*="פתח או סגור"]') as HTMLElement | null
    if (t && t.getAttribute('aria-expanded') !== 'true') t.click()
  })
  await page.waitForTimeout(800)
  await clickButton(page, 'רשימת העמסה', 'app-event-logistics-panel')
  await page.locator('app-loading-list').waitFor()
  await clickButton(page, 'החזרה', 'app-loading-list')
  await page.waitForTimeout(1200)
  const boxesLocked = await page.locator('app-loading-list input[type=number]').first().isDisabled().catch(() => null)
  const lt = await page.locator('app-loading-list').innerText()
  await shot(page, '07-e3-returns')
  extras.returnsBoxesDisabled = boxesLocked
  const ret = (name: string): string | null => {
    const m = flat(lt).match(new RegExp(`${esc(name)} (עוד לא נספרו \\d+)`))
    return m ? `${m[1]}${boxesLocked ? ' (the boxes are locked: finished event)' : ''}` : null
  }
  readings['CT-D13-19'] = ret('שפינג דיש')
  readings['CT-D13-20'] = ret('שולחן בופה')
  readings['CT-D13-21'] = ret('ארגז העמסה')
  readings['CT-D13-22'] = flat(lt).match(/עלות אובדן [\d,.]+ ₪/)?.[0] ?? null

  log('7. waste: onion 1 ק"ג')
  const startOfToday = new Date(new Date().setHours(0, 0, 0, 0)).getTime()
  const wasteToday = ((await call('GET', `/waste?from=${startOfToday}&to=${Date.now() + 86_400_000}`, { token })).data as WasteEntry[]) ?? []
  const onionEntries = wasteToday.filter((w) => w.itemName === 'בצל' && !w.voidedAt)
  await page.goto('/inventory/waste')
  await page.waitForTimeout(2500)
  if (!READONLY && !onionEntries.some((w) => w.quantity === 1)) await logWaste(page, 'בצל', '1', 'אחר')
  await page.waitForTimeout(800)
  await shot(page, '08-waste-today')
  const wt = flat(await page.locator('body').innerText())
  const onionTotal = Number(wt.split('הנזרקים ביותר')[1]?.match(/בצל הסיבה הנפוצה: [^₪]*₪([\d,.]+)/)?.[1] ?? NaN)
  const dayTenOnion = 10 // the 2 ק"ג of day 10: 2 / 0.8 x 4.00 = 10.00; the entry list shows no cost per entry
  readings['CT-D13-23'] = Number.isFinite(onionTotal) ? `₪${(onionTotal - dayTenOnion).toFixed(2)}` : null
  extras.wasteReport = wt.split('דוח פסולת')[1]?.slice(0, 600) ?? null

  log('8. target levels (base) and "הזמנה לפי המלאי"')
  const products = (await call('GET', '/data/products', { token })).data as ProductDoc[]
  const baseOf = (n: string): number | undefined => products.find((p) => p.nameHebrew === n && p.par?.base)?.par?.base
  extras.parBefore = { בצל: baseOf('בצל'), 'תפוחי אדמה': baseOf('תפוחי אדמה'), קמח: baseOf('קמח'), 'אורז בסמטי': baseOf('אורז בסמטי') }
  if (!READONLY) {
    await page.goto('/inventory/par')
    const search = page.getByRole('textbox', { name: 'חיפוש לפי שם' })
    await search.waitFor()
    await page.getByRole('button', { name: 'כל הימים', exact: true }).evaluate((el) => (el as HTMLElement).click()) // F-076: the page opens on today's weekday chip
    await page.waitForTimeout(800)
    for (const [name, value] of [['בצל', '70'], ['תפוחי אדמה', '40'], ['קמח', '40'], ['אורז בסמטי', '40']] as const) {
      await search.fill(name)
      await page.waitForTimeout(1500)
      const box = page.locator('.c-list-row').filter({ has: page.locator(`xpath=.//*[normalize-space(text())="${name}"]`) }).first().locator('input').first()
      await box.fill(value)
      await box.press('Tab') // the value commits on leaving the box
      await page.waitForTimeout(1200)
    }
    await shot(page, '09-par-four-targets')
    // F-037: the order page shows the levels only in the session where they were typed: go by the menu link, no reload
    await page.evaluate(() => ([...document.querySelectorAll('a')].find((a) => /הזמנה לפי המלאי/.test(a.innerText)) as HTMLElement).click())
    await page.waitForTimeout(6000)
    await shot(page, '10-reorder')
    const cards = await page.evaluate(() =>
      [...document.querySelectorAll('input')].filter((i) => (i as HTMLElement).offsetParent).map((i) => {
        const li = i.closest('li,tr,div[class*=row],article') as HTMLElement | null
        return { text: (li?.innerText ?? '').replace(/\s+/g, ' '), value: (i as HTMLInputElement).value }
      }),
    )
    const body = flat(await page.locator('body').innerText())
    extras.reorderBody = body.slice(body.indexOf('הזמנה לפי המלאי'), body.indexOf('הזמנה לפי המלאי') + 1500)
    const rowText = (name: string): string | null => {
      const m = body.match(new RegExp(`${esc(name)} רמה: ([\\d.]+) ק"ג במלאי: ([\\d.]+) ק"ג בהזמנה: ([\\d.]+) ק"ג להזמין ק"ג( \\d+ שק)?`))
      if (!m) return null
      const box = cards.find((c) => c.text.includes(`${name} רמה`))
      return `רמה: ${m[1]} ק"ג במלאי: ${m[2]} ק"ג בהזמנה: ${m[3]} ק"ג להזמין ${box?.value ?? '?'} ק"ג${m[4] ? ` ·${m[4]}` : ''}`
    }
    const totals = [...body.matchAll(/סה״כ משוער: (₪[\d,.]+)/g)].map((x) => x[1])
    const farm = `ירקות הגליל - אחים כהן (no money per row, card total ${totals[0] ?? '?'})`
    const eastCard = `סיטונאות המזרח (no money per row, card total ${totals[1] ?? '?'})`
    const r24 = rowText('בצל')
    const r25 = rowText('תפוחי אדמה')
    const r26 = rowText('קמח')
    const r27 = rowText('אורז בסמטי')
    readings['CT-D13-24'] = r24 && `${r24} · ${farm}`
    readings['CT-D13-25'] = r25 && `${r25} · ${farm}`
    readings['CT-D13-26'] = r26 && `${r26} · ${eastCard}`
    readings['CT-D13-27'] = r27 && `${r27} · ${eastCard}`
    const after = (await call('GET', '/data/products', { token })).data as ProductDoc[]
    const ok = ['בצל', 'תפוחי אדמה', 'קמח', 'אורז בסמטי'].every((n) => after.find((p) => p.nameHebrew === n && p.par?.base))
    readings['CT-D13-28'] = ok ? 'נשמר' : null
    extras.parAfter = after.filter((p) => p.par?.base).map((p) => [p.nameHebrew, p.par])
  } else log('   read-only: the target boxes are not retyped (rows 24-28 come from partial.json)')

  keepOnce()
  writeFileSync(join(EVIDENCE, 'readings.json'), JSON.stringify(readings, null, 2))
  const results = compare(parseTruth(readFileSync(TRUTH, 'utf8')).filter((x) => x.id.includes('-D13-')), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results, extras }, null, 2))
  writeFileSync(join(EVIDENCE, 'script-network.json'), JSON.stringify(traffic, null, 2))
  const bad = results.filter((x) => x.result !== 'pass')
  for (const x of bad) console.log(`${x.result.toUpperCase()} ${x.id}: expected "${x.expected}" shown "${x.shown ?? ''}" ${x.why}`)
  console.log(`READINESS ct-d13: pass=${results.filter((x) => x.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  expect(
    bad.filter((x) => x.result === 'fail' && !KNOWN_APP_FAILS.includes(x.id)),
    'every day-13 number matches the truth file except the known app fails',
  ).toEqual([])
})
