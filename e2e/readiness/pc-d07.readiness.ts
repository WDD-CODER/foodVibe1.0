// Readiness run (plan 912) — private chef, diary day 7 (07/12): E1 goes to ordering; supplier orders, logistics note (AI), loading list.
// Continues on the SCRIPT business of pc-d01 (owner rdpc_noam_43795302, staff rdpc_serve_43795302 in logins.local.md): no sign-up.
// Compares every number of the day-7 truth table (PC-D07-01 … PC-D07-19).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts pc-d07
//
// Env: READINESS_OWNER, READINESS_STAFF, READINESS_PW_<USER> or the local logins file (lib/secrets.ts), READINESS_TRUTH,
//      READINESS_API, READINESS_EVIDENCE, READINESS_AI_LOG, READINESS_SKIP_AI=1 (leave the one real AI call out).
// Skip-what-exists guards: stage already "ordering", pack units already linked to their supplier, supplier orders already saved,
// plan snapshot already current, logistics plates answer already saved (also gates the AI call), loading list chairs already ticked.
//
// Drift followed on purpose (each one is a finding or a note in the readiness folder):
//   - the own pack units (ארגז, שק, קרטון, תבנית) are typed on day 1 with no supplier; the order card then prices per kg
//     and shows 59.16 / 98.26 instead of 84.76 / 241.36 (F-028). The script links each pack to its supplier through the product page;
//   - the plan snapshot is refreshed only by a save of the event, so the script saves E1 once after the packs are linked;
//   - the order card shows quantities and a card total but no price per line: line prices are read from the saved order records;
//   - the AI puts the "20" of the plates into the note, not into a quantity: the loading list row says 1 (F-027, PC-D07-19 FAILS on purpose).
import { test, expect, type Page } from '@playwright/test'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { clickOption, log, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdpc_noam_43795302'
const STAFF = process.env.READINESS_STAFF || 'rdpc_serve_43795302'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-pc-d07')
const AI_LOG = process.env.READINESS_AI_LOG || join(READINESS_DIR, 'ai-calls.log')
const E1_NAME = 'יום הולדת 40 - משפחת כהן'
const NOTE = 'בבית של משפחת כהן אין מדיח כלים ואין חניה ליד הבית. צריך להביא 20 צלחות חד פעמיות ושולחן נוסף. מגיעים שעה לפני.'
const S_MOTI = 'ירקות השוק של מוטי'
const S_ALON = 'סיטונאות אלון'
const S_BUTCHER = 'הקצב של בן-דוד'

interface Product { _id: string; nameHebrew: string; businessId?: string; purchaseOptions?: Array<{ unitSymbol: string; supplierIds?: string[] }> }
interface Supplier { _id: string; nameHebrew?: string; name?: string; businessId?: string }
interface PurchaseOrder { supplierName: string; eventIds: string[]; expectedTotal?: number; lines: Array<{ name: string; expectedPrice?: number }> }
interface EventDoc { _id: string; name?: string; stage?: string; planSnapshot?: { suppliers: Array<{ name: string; plannedCost: number }>; plannedProfit: number }; siteLogistics?: { answers?: Array<{ label?: string; text?: string; quantity?: number }> } }

async function signIn(page: Page, user: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(user)
  await page.locator('#auth-password').fill(readinessPassword(user))
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
}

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

function supplierName(s: Supplier): string {
  return s.nameHebrew ?? s.name ?? ''
}

async function getEvent(token: string): Promise<EventDoc> {
  const res = await call('GET', '/data/menuEvents', { token })
  const e = (res.data as EventDoc[]).find((x) => x.name === E1_NAME)
  if (!e) throw new Error('E1 not found (made by pc-d05)')
  return e
}

async function openEvent(page: Page, id: string): Promise<void> {
  await page.goto(`/menu-intelligence/${id}`)
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(2500)
}

/** Links the pack unit of a product (typed on day 1 without a supplier) to its supplier through the product page. */
async function linkPack(page: Page, token: string, productName: string, unitSymbol: string, supplier: Supplier): Promise<void> {
  const products = (await call('GET', '/data/products', { token })).data as Product[]
  const p = products.find((x) => x.businessId && x.nameHebrew === productName && x.purchaseOptions?.some((o) => o.unitSymbol === unitSymbol))
  expect(p, `own product ${productName} with pack ${unitSymbol}`).toBeTruthy()
  const idx = p!.purchaseOptions!.findIndex((o) => o.unitSymbol === unitSymbol)
  if (p!.purchaseOptions![idx].supplierIds?.includes(supplier._id)) {
    log(`   ${productName}/${unitSymbol} already linked`)
    return
  }
  await page.goto(`/inventory/edit/${p!._id}`)
  await page.locator('text=ספקים וברקוד >> visible=true').nth(idx).waitFor()
  await page.locator('text=ספקים וברקוד >> visible=true').nth(idx).click()
  await page.getByRole('button', { name: 'בחר ספק' }).first().click()
  // the supplier list is long and shows only its first rows: type into its search box first
  await page.waitForTimeout(500)
  await page.keyboard.type(supplierName(supplier), { delay: 25 })
  await page.waitForTimeout(600)
  await clickOption(page, new RegExp(supplierName(supplier)))
  await page.keyboard.press('Escape')
  await clickText(page, 'עדכן מוצר')
  await page.waitForTimeout(2000)
  const after = ((await call('GET', '/data/products', { token })).data as Product[]).find((x) => x._id === p!._id)!
  expect(after.purchaseOptions![idx].supplierIds, `${productName}/${unitSymbol} linked to ${supplierName(supplier)}`).toContain(supplier._id)
}

function fmt(n: number | undefined): string {
  return n === undefined ? '?' : `₪${Number(n.toFixed(2))}`
}

/** Opens the logistics panel (clicked through the page: the sticky header covers the button for a real mouse click). */
async function openLogistics(page: Page): Promise<void> {
  const toggle = page.locator('app-event-logistics-panel button[aria-label*="פתח או סגור"]').first()
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.evaluate((el) => (el as HTMLElement).click())
  await page.waitForTimeout(800)
}

async function openLoadingList(page: Page): Promise<string> {
  await openLogistics(page)
  await clickText(page, 'רשימת העמסה')
  await page.locator('app-loading-list').waitFor()
  return await page.locator('app-loading-list').innerText()
}

function loadingRow(text: string, name: string): string | null {
  const row = text.split('\n').map((l) => l.split('\t').map((c) => c.trim()).filter((c) => c !== '')).find((c) => c[0] === name && c.length >= (name === 'צלחות חד פעמיות' ? 2 : 3))
  return row ? row.join(' | ') : null
}

test('PC day 7: E1 ordering, supplier orders, AI logistics note, loading list (script business of day 1)', async ({ page, browser }) => {
  test.setTimeout(900_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = {}
  page.on('dialog', (d) => d.accept().catch(() => undefined))

  log('0. sign in as the script owner')
  const token = (await login(OWNER, readinessPassword(OWNER))).data.token as string
  expect(token, `${OWNER} can log in`).toBeTruthy()
  await signIn(page, OWNER)
  let e1 = await getEvent(token)
  const suppliers = (await call('GET', '/data/suppliers', { token })).data as Supplier[]
  const sup = (name: string): Supplier => {
    const s = suppliers.find((x) => x.businessId && supplierName(x) === name)
    if (!s) throw new Error(`supplier ${name} missing`)
    return s
  }

  log('1. E1 -> "הזמנות" (the dialog offers to open the supplier orders: yes)')
  await openEvent(page, e1._id)
  if (e1.stage !== 'ordering') {
    await clickText(page, 'הזמנות')
    await page.waitForTimeout(1000)
    await clickText(page, 'כן')
    await page.waitForTimeout(1500)
  } else log('   E1 already at ordering')
  expect((await getEvent(token)).stage, 'E1 is at stage ordering').toBe('ordering')

  log('2. own pack units linked to their supplier (drift, F-028)')
  await linkPack(page, token, 'עגבניות', 'crate', sup(S_MOTI))
  await linkPack(page, token, 'אורז בסמטי', 'sack', sup(S_ALON))
  await linkPack(page, token, 'שמנת מתוקה', 'carton', sup(S_ALON))
  await linkPack(page, token, 'ביצים', 'tray', sup(S_ALON))

  log('3. supplier orders: read every card, save the three orders (nothing is sent)')
  await openEvent(page, e1._id)
  await clickText(page, 'הזמנות לספקים')
  await page.waitForFunction(() => /סה״כ משוער/.test((document.querySelector('app-supplier-orders') as HTMLElement | null)?.innerText ?? ''), null, { timeout: 20_000 })
  await page.waitForTimeout(1500)
  const cards = (await page.locator('app-supplier-orders').innerText()).replace(/\s+/g, ' ')
  await shot(page, '01-supplier-orders')
  const part = (from: string, to: string | null): string => {
    const i = cards.indexOf(from)
    const j = to ? cards.indexOf(to) : -1
    return i < 0 ? '' : cards.slice(i, j > i ? j : undefined)
  }
  const cMoti = part(S_MOTI, S_ALON) || part(S_MOTI, null)
  const cAlon = part(S_ALON, S_MOTI) || part(S_ALON, null)
  const cButcher = part(S_BUTCHER, S_MOTI)
  const line = (card: string, name: string): string | null => card.match(new RegExp(`${name} ([\\d.]+ (?:ק"ג|ליטר|יח')(?: \\([^)]*\\))?)`))?.[1] ?? null
  const total = (card: string): string | null => card.match(/סה״כ משוער: (₪[\d,.]+)/)?.[1] ?? null
  let pos = ((await call('GET', '/data/purchaseOrders', { token })).data as PurchaseOrder[]).filter((o) => o.eventIds?.includes(e1._id))
  if (pos.length < 3) {
    const n = await page.locator('app-supplier-orders button', { hasText: 'שמירה כהזמנה' }).count()
    for (let i = 0; i < n; i++) {
      await page.locator('app-supplier-orders button', { hasText: 'שמירה כהזמנה' }).nth(i).click()
      await page.waitForTimeout(1500)
    }
    pos = ((await call('GET', '/data/purchaseOrders', { token })).data as PurchaseOrder[]).filter((o) => o.eventIds?.includes(e1._id))
  } else log('   orders already saved')
  expect(pos.length, 'three supplier orders saved for E1').toBeGreaterThanOrEqual(3)
  const price = (supplier: string, name: string): string => fmt(pos.find((o) => o.supplierName === supplier)?.lines.find((l) => l.name === name)?.expectedPrice)
  const withPrice = (card: string, supplier: string, name: string): string | null => {
    const l = line(card, name)
    return l ? `${l} · ${price(supplier, name)}` : null
  }
  readings['PC-D07-01'] = withPrice(cMoti, S_MOTI, 'עגבניות')
  readings['PC-D07-02'] = withPrice(cMoti, S_MOTI, 'בצל')
  readings['PC-D07-03'] = total(cMoti)
  readings['PC-D07-04'] = withPrice(cAlon, S_ALON, 'שמן זית')
  readings['PC-D07-05'] = withPrice(cAlon, S_ALON, 'אורז בסמטי')
  readings['PC-D07-06'] = withPrice(cAlon, S_ALON, 'שמנת מתוקה')
  readings['PC-D07-07'] = withPrice(cAlon, S_ALON, 'סוכר')
  readings['PC-D07-08'] = withPrice(cAlon, S_ALON, 'שוקולד מריר')
  readings['PC-D07-09'] = withPrice(cAlon, S_ALON, 'ביצים')
  readings['PC-D07-10'] = total(cAlon)
  readings['PC-D07-11'] = withPrice(cButcher, S_BUTCHER, 'חזה עוף')
  readings['PC-D07-12'] = total(cButcher)
  const sum = [cMoti, cAlon, cButcher].map((c) => Number((total(c) ?? '0').replace(/[^\d.]/g, ''))).reduce((a, b) => a + b, 0)
  readings['PC-D07-13'] = `₪${sum.toFixed(2)}`
  await page.keyboard.press('Escape')

  log('4. plan snapshot: refreshed by one save of E1 (stale until then), read the stored numbers')
  e1 = await getEvent(token)
  const cost = (n: string): number | undefined => e1.planSnapshot?.suppliers.find((s) => s.name === n)?.plannedCost
  if (!(cost(S_MOTI) === 84.76 && cost(S_ALON) === 241.36)) {
    await openEvent(page, e1._id)
    if ((await page.getByRole('button', { name: /לחץ לבחור קטגוריה/ }).count()) > 0) throw new Error('course unnamed (F-026): name it first')
    await clickText(page, 'שמור תפריט', false)
    await page.waitForURL(/\/menu-library/, { timeout: 20_000 })
    e1 = await getEvent(token)
  } else log('   snapshot already current')
  const money = (n: number | undefined): string => (n === undefined ? '?' : `₪${n.toFixed(2)}`)
  readings['PC-D07-14'] = `${S_MOTI} ${money(cost(S_MOTI))} · ${S_ALON} ${money(cost(S_ALON))} · ${S_BUTCHER} ${money(cost(S_BUTCHER))}`
  readings['PC-D07-15'] = e1.planSnapshot ? `₪${e1.planSnapshot.plannedProfit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : null

  log('5. [AI] logistics note: paste, draft, keep only the plates line, save')
  const hasPlates = (e1.siteLogistics?.answers ?? []).some((a) => a.label === 'צלחות חד פעמיות')
  if (!hasPlates && process.env.READINESS_SKIP_AI !== '1') {
    await openEvent(page, e1._id)
    await openLogistics(page)
    await clickText(page, 'מילוי מהערות')
    await page.getByRole('textbox', { name: 'הערות מהשיחה או מהסיור, בכתב חופשי' }).fill(NOTE)
    appendFileSync(AI_LOG, `${new Date().toISOString().slice(0, 10)} ${new Date().toTimeString().slice(0, 5)} | PC-D07-script | [AI] logistics note draft (fill from notes, E1)\n`)
    await clickText(page, 'הצע תשובות')
    await page.getByRole('button', { name: 'שמור תשובות' }).waitFor({ timeout: 60_000 })
    await shot(page, '02-ai-draft')
    // keep only the "לשמור" box of the plates line (the model's order of lines changes from run to run): each box is
    // followed in the DOM by the text box with the item's name
    const kept = await page.evaluate(() => {
      const inputs = [...document.querySelectorAll('app-logistics-note-draft input')] as HTMLInputElement[]
      let plates = 0
      inputs.forEach((inp, i) => {
        if (inp.type !== 'checkbox' || inp.closest('label')?.textContent?.trim() !== 'לשמור') return
        const name = inputs.slice(i + 1).find((x) => x.type === 'text')?.value ?? ''
        if (/צלחות/.test(name)) plates++
        else if (inp.checked) inp.click()
      })
      return plates
    })
    expect(kept, 'the AI draft has a plates line').toBeGreaterThan(0)
    await clickText(page, 'שמור תשובות')
    await page.waitForTimeout(2500)
    e1 = await getEvent(token)
  } else log('   plates answer exists or READINESS_SKIP_AI=1')

  log('6. loading list (owner)')
  await openEvent(page, e1._id)
  const list = await openLoadingList(page)
  await shot(page, '03-loading-list')
  const chairs = loadingRow(list, 'כיסא מתקפל')
  const stove = loadingRow(list, 'גזייה ניידת')
  const cool = loadingRow(list, 'קופסת קירור')
  const plates = loadingRow(list, 'צלחות חד פעמיות')
  const rowText = (r: string | null): string | null => {
    if (!r) return null
    const c = r.split(' | ')
    return `quantity ${c[1]} · owned ${c[2] ?? '?'} · חסר ${c[3] ?? 0}`
  }
  readings['PC-D07-16'] = rowText(chairs)
  readings['PC-D07-17'] = rowText(stove)
  readings['PC-D07-18'] = rowText(cool)
  readings['PC-D07-19'] = plates ? `צלחות חד פעמיות quantity ${plates.split(' | ')[1]}` : null

  log('7. staff (rdpc_serve) ticks the chairs as loaded')
  const ctx = await browser.newContext({ locale: 'he-IL', viewport: { width: 1280, height: 900 } })
  const sp = await ctx.newPage()
  await signIn(sp, STAFF)
  await sp.goto(`/menu-intelligence/${e1._id}`)
  await sp.waitForTimeout(3500)
  const agree = sp.getByRole('button', { name: /אני מסכים/ })
  if ((await agree.count()) > 0) {
    await sp.evaluate(() => [...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 20 && /תנאי/.test((e as HTMLElement).innerText || '')).forEach((e) => (e.scrollTop = e.scrollHeight)))
    await agree.click()
    await sp.waitForTimeout(1500)
  }
  // first sign-in of a staff user made by the owner: "בחירת סיסמה אישית" covers the page until a personal password is chosen
  // (the script keeps the same password so the logins file stays true; the first sign-in is the only time it shows)
  const gate = sp.locator('app-must-change-password-gate')
  if ((await gate.locator('.c-modal-overlay').count()) > 0) {
    const boxes = gate.locator('input')
    await boxes.nth(0).fill(readinessPassword(STAFF))
    await boxes.nth(1).fill(readinessPassword(STAFF))
    await shot(sp, '03b-staff-password-gate')
    await clickText(sp, 'שמירה והמשך')
    await sp.waitForTimeout(2500)
    log(`   staff password gate handled; still shown: ${(await gate.locator('.c-modal-overlay').count()) > 0}`)
  }
  await sp.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await openLoadingList(sp)
  const chairBox = sp.locator('input[aria-label="סמן שנטען: כיסא מתקפל"]')
  if (!(await chairBox.isChecked())) {
    await chairBox.evaluate((el) => (el as HTMLElement).click())
    await sp.waitForTimeout(1500)
  }
  expect(await chairBox.isChecked(), 'the staff user can tick the chairs').toBe(true)
  const staffText = (await sp.locator('body').innerText()).replace(/\s+/g, ' ')
  expect(/₪344/.test(staffText), 'no event food cost visible to staff').toBe(false)
  await shot(sp, '04-staff-ticked')
  await ctx.close()

  const results = compare(loadTruth('D07'), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results }, null, 2))
  const bad = results.filter((r) => r.result !== 'pass')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS pc-d07: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  // PC-D07-19 fails on purpose until F-027 is fixed; every other number must match.
  expect(bad.filter((r) => r.id !== 'PC-D07-19'), 'every day-7 number except the F-027 one matches the truth file').toEqual([])
})
