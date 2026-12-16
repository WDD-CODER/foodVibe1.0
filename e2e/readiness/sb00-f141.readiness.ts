// Readiness run (plan 912) - SB-00 repeat of F-141 (supplier delete zeroes prices) on rdrep_1. Staged by env SB_STAGE.
import { test, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { readinessPassword } from './lib/secrets'
import { call } from './lib/api'
import { addNewProduct, buildRecipe, saveRecipe, setEvidenceDir, shot, log, money, findProductId, recipeId, clickOption } from './lib/ui'

const STAGES = (process.env.SB_STAGE || 'setup').split(',')
let STAGE = STAGES[0]
const SCR = process.env.SB_SCRATCH as string
const EV0 = process.env.READINESS_EVIDENCE as string
let EV = EV0
const SUP = 'ספק מחיקה SB8'
const PROD = 'מוצר מחיקה SB8'
const REC = 'מתכון מחיקה SB8'
const DISH = 'מנה מחיקה SB8'
const SESSION = join(SCR, 'session.json')

const EVENT = 'אירוע מחיקה SB8'
const exactText = (s: string): RegExp => new RegExp(`^\\s*${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`)
const flat = (s: string): string => s.replace(/\s+/g, ' ').trim()

test(`f141 ${STAGE}`, async ({ page }) => {
  test.setTimeout(600_000)
  mkdirSync(EV, { recursive: true })
  setEvidenceDir(EV)
  if (existsSync(SESSION)) {
    const s = JSON.parse(readFileSync(SESSION, 'utf8')) as Record<string, string>
    await page.addInitScript((data) => { for (const [k, v] of Object.entries(data)) if (sessionStorage.getItem(k) === null) sessionStorage.setItem(k, v) }, s)
    if (existsSync(join(SCR, 'cookies.json'))) await page.context().addCookies(JSON.parse(readFileSync(join(SCR, 'cookies.json'), 'utf8')))
    await page.goto('/dashboard')
  } else {
    await page.goto('/')
    await page.getByRole('button', { name: 'התחברות' }).first().click()
    await page.locator('#auth-name').fill('rdrep_1')
    await page.locator('#auth-password').fill(readinessPassword('rdrep_1'))
    await page.locator('#auth-password').press('Enter')
    await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
    const s = await page.evaluate(() => { const o: Record<string, string> = {}; for (let i = 0; i < sessionStorage.length; i++) { const k = sessionStorage.key(i) as string; o[k] = sessionStorage.getItem(k) as string } return o })
    writeFileSync(SESSION, JSON.stringify(s))
    const ck = await page.context().cookies()
    writeFileSync(join(SCR, 'cookies.json'), JSON.stringify(ck))
    writeFileSync(join(SCR, 'cookie-names.txt'), ck.map((c) => c.name + ' ' + c.domain + ' ' + c.path + ' exp=' + c.expires).join('\n'))
    log('session saved')
  }
  await page.waitForTimeout(1500)
  for (const st of STAGES) {
  STAGE = st
  evdirFor(st)
  if (STAGE === 'setup') {
    await page.goto('/suppliers/add')
    await page.getByRole('textbox', { name: 'שם', exact: true }).fill(SUP)
    await page.getByRole('textbox', { name: 'טלפון', exact: true }).fill('053-5550141')
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForURL(/\/suppliers\/list/)
    await shot(page, '01-supplier-added')
    await addNewProduct(page, { name: PROD, price: '10', supplier: SUP, supplierSearch: 'מחיקה SB8', unit: 'ק"ג' })
    await shot(page, '02-product-saved')
    await buildRecipe(page, REC, false, '1', 'ק"ג', [{ name: PROD, kind: 'מוצר', qty: '2', unit: 'ק"ג' }])
    await shot(page, '03-recipe-built')
    await saveRecipe(page)
    await shot(page, '04-recipe-saved')
  }
  if (STAGE === 'dish') {
    await buildRecipe(page, DISH, true, '1', 'מנה', [{ name: REC, kind: 'מתכון', qty: '1', unit: 'ק"ג' }])
    await shot(page, '05-dish-built')
    await saveRecipe(page)
  }
  if (STAGE === 'event') {
    const token = (JSON.parse(readFileSync(SESSION, 'utf8')) as Record<string, string>)['fv_token']
    await page.goto('/clients')
    await page.getByRole('button', { name: 'הוסף לקוח חדש' }).click()
    await page.getByRole('textbox', { name: 'שם לקוח' }).fill('לקוח SB8')
    await page.getByRole('textbox', { name: 'טלפון לקוח' }).fill('054-5550141')
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.getByRole('link', { name: 'לקוח SB8' }).first().waitFor({ timeout: 15_000 })
    await page.goto('/menu-library')
    await page.waitForTimeout(1500)
    await page.locator('button:visible').filter({ hasText: 'פנייה חדשה' }).first().evaluate((el) => (el as HTMLElement).click())
    const picker = page.getByRole('combobox', { name: 'שם או טלפון' })
    await picker.click()
    await picker.pressSequentially('לקוח SB8', { delay: 25 })
    await clickOption(page, /לקוח SB8/)
    await page.locator('#inquiry-event-name').fill(EVENT)
    await page.locator('#inquiry-date').fill('20/01/2027')
    await page.locator('#inquiry-guests').fill('10')
    await page.getByRole('textbox', { name: 'סוג אירוע' }).click()
    await clickOption(page, exactText('פרטי'))
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForTimeout(2500)
    const evs = (await call('GET', '/data/menuEvents', { token })).data as Array<{ _id: string; name?: string }>
    const ev = evs.find((e) => e.name === EVENT)
    if (!ev) throw new Error('event not created')
    writeFileSync(join(SCR, 'event-id.txt'), ev._id)
    await page.goto('/menu-intelligence/' + ev._id)
    await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
    await page.waitForTimeout(1500)
    await page.getByRole('button', { name: 'סגנון הגשה' }).click()
    await clickOption(page, exactText('מנות / קורסים'))
    await page.getByText('+ הוסף קורס').first().click()
    await page.getByText('+ הוסף מנה').first().click()
    const combo = page.getByRole('combobox', { name: 'חפש מנה או הכנה...' })
    await combo.click()
    await combo.pressSequentially(DISH, { delay: 25 })
    await clickOption(page, exactText(DISH))
    await page.waitForTimeout(1200)
    await page.getByRole('spinbutton', { name: /מחיר לאורח ללקוח/ }).fill('100')
    await shot(page, 'event-before-save')
    await page.locator('button:visible').filter({ hasText: 'שמור תפריט' }).first().click()
    await page.waitForURL(/\/menu-library/, { timeout: 20_000 })
    await page.goto('/menu-intelligence/' + ev._id)
    await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
    await page.waitForTimeout(2000)
    await page.getByRole('button', { name: 'צור הצעת מחיר' }).evaluate((el) => (el as HTMLElement).click())
    await page.getByText(/גרסה 1 /).first().waitFor({ timeout: 15_000 })
    await page.getByRole('button', { name: 'הצעת מחיר נשלחה' }).first().evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(1500)
    if (/עוד לא נשלחה/.test(await page.locator('body').innerText())) {
      await page.locator('button[aria-label="שליחה בוואטסאפ"]').first().evaluate((el) => (el as HTMLElement).click())
      await page.waitForTimeout(2000)
    }
    await shot(page, 'event-with-quote')
  }
  if (STAGE === 'newquote') {
    const evId = readFileSync(join(SCR, 'event-id.txt'), 'utf8').trim()
    await page.goto('/menu-intelligence/' + evId)
    await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
    await page.waitForTimeout(2500)
    await shot(page, 'before-new-quote')
    const btn = page.getByRole('button', { name: /צור הצעת מחיר|הצעת מחיר חדשה|גרסה חדשה/ }).first()
    log('new quote button count: ' + (await page.getByRole('button', { name: /הצעת מחיר/ }).count()))
    await btn.evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(3000)
    await shot(page, 'after-new-quote')
  }
  if (STAGE.startsWith('readev-')) await readEvent(page, STAGE.slice(7))
  if (STAGE.startsWith('read-')) await readAll(page, STAGE.slice(5))
  if (STAGE === 'delete') {
    await page.goto('/suppliers/list?q=' + encodeURIComponent(SUP))
    await page.waitForTimeout(2000)
    await page.locator('button[aria-label="מחיקה"]').first().evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(900)
    const dlg = flat(await page.locator('.c-modal-card, [role=dialog]').first().innerText())
    writeFileSync(join(EV, 'delete-dialog.txt'), dlg)
    log('DELETE DIALOG: ' + dlg)
    await shot(page, 'delete-dialog')
    await page.locator('.c-modal-card, [role=dialog]').first().getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForTimeout(1800)
  }
  if (STAGE === 'restore') {
    await page.goto('/trash')
    const row = page.locator('tr, [role=row]').filter({ hasText: SUP }).first()
    await row.waitFor({ timeout: 20_000 })
    await shot(page, 'trash')
    await row.locator('button[aria-label="שחזר מהאשפה"]').evaluate((el) => (el as HTMLElement).click())
    await page.waitForTimeout(800)
    const dlg = flat(await page.locator('.c-modal-card, [role=dialog]').first().innerText())
    writeFileSync(join(EV, 'restore-dialog.txt'), dlg)
    log('RESTORE DIALOG: ' + dlg)
    await shot(page, 'restore-dialog')
    await page.locator('.c-modal-card, [role=dialog]').first().getByRole('button', { name: 'שחזר מהאשפה' }).click()
    await page.waitForTimeout(1800)
  }
  log('stage done: ' + STAGE)
  }
})

function evdirFor(st: string): void {
  EV = join(EV0, st)
  mkdirSync(EV, { recursive: true })
  setEvidenceDir(EV)
}

async function readEvent(page: Page, tag: string): Promise<void> {
  const token = (JSON.parse(readFileSync(SESSION, 'utf8')) as Record<string, string>)['fv_token']
  const evId = readFileSync(join(SCR, 'event-id.txt'), 'utf8').trim()
  const out: Record<string, unknown> = {}
  const ev = (await call('GET', '/data/menuEvents', { token })).data as Array<Record<string, unknown>>
  const e = ev.find((x) => x['_id'] === evId)
  out['serverEventKeys'] = e ? Object.keys(e) : null
  out['serverEventCosts'] = e ? { totalCost: e['totalCost'], foodCost: e['foodCost'], pricePerGuest: e['pricePerGuest'], guests: e['guests'] ?? e['guestCount'] } : null
  const quotes = (await call('GET', `/events/${evId}/quotes`, { token })).data as Array<Record<string, unknown>>
  out['serverQuotes'] = quotes.map((q) => ({ version: q['version'], status: q['status'], sentVia: q['sentVia'], total: (q['snapshot'] as Record<string, unknown> | undefined)?.['total'], snapshotKeys: Object.keys((q['snapshot'] as object) ?? {}) }))
  await page.goto('/menu-intelligence/' + evId)
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(2500)
  await page.locator('[aria-label="הצג נתוני מנה"]').evaluateAll((els) => els.forEach((x) => (x as HTMLElement).click()))
  await page.waitForTimeout(600)
  const txt = flat(await page.locator('body').innerText())
  writeFileSync(join(EV, tag + '-event-text.txt'), txt)
  out['eventMeter'] = ['עלות כוללת', 'הכנסה כוללת', 'עלות צוות', 'רווח לאורח', 'אחוז רווח'].map((l) => l + ': ' + (txt.match(new RegExp(l + '\\s*(-?₪?[\\d,]+(?:\\.\\d+)?%?)'))?.[1] ?? '?'))
  const dishRow = txt.indexOf(DISH)
  out['eventDishRow'] = dishRow >= 0 ? txt.slice(dishRow, dishRow + 200) : null
  out['quotePanel'] = txt.match(/גרסה \d · [^₪]*₪[\d,]+[^ ]*( [^ ]+){0,4}/g)
  await shot(page, tag + '-event')
  const qs = quotes.filter((q) => q['token'])
  for (const q of qs) {
    const c = await page.context().newPage()
    await c.goto((process.env.E2E_APP_URL || 'http://localhost:4202') + '/q/' + q['token'])
    await c.getByText('סה״כ לתשלום').waitFor({ timeout: 20_000 }).catch(() => undefined)
    out['clientPage-v' + q['version']] = flat(await c.locator('body').innerText()).slice(0, 900)
    await shot(c, tag + '-client-quote-v' + q['version'])
    await c.close()
  }
  writeFileSync(join(EV, tag + '-event.json'), JSON.stringify(out, null, 1))
  log('READEV ' + tag + ': ' + JSON.stringify(out))
}

async function readAll(page: Page, tag: string): Promise<void> {
  const s = JSON.parse(readFileSync(SESSION, 'utf8')) as Record<string, string>
  const token = s['fv_token']
  const out: Record<string, unknown> = {}
  const prods = (await call('GET', '/data/products', { token })).data as Array<Record<string, unknown>>
  const p = prods.find((x) => x['nameHebrew'] === PROD)
  out['serverProduct'] = p ? { sources: p['sources'], supplierId: p['supplierId'], price: p['price'] } : null
  const id = await findProductId(token, PROD)
  const sups = (await call('GET', '/data/suppliers', { token })).data as Array<Record<string, unknown>>
  out['serverSupplier'] = sups.filter((x) => JSON.stringify(x).includes(SUP)).map((x) => ({ id: x['_id'], deleted: x['deletedAt'] ?? x['isDeleted'] ?? null }))
  for (const type of ['recipes', 'dishes']) {
    const list = (await call('GET', '/data/' + type, { token })).data as Array<Record<string, unknown>>
    const nm = type === 'recipes' ? REC : DISH
    const d = list.find((x) => x['nameHebrew'] === nm && !x['seeded'])
    out['server-' + type] = d ? { id: d['_id'], totalCost: d['totalCost'], cost: d['cost'], ingredients: (d['ingredients'] as Array<Record<string, unknown>> | undefined)?.map((i) => ({ cost: i['calculatedCost'], qty: i['quantity'] })) } : null
  }
  await page.goto('/inventory/list')
  await page.getByRole('textbox', { name: 'חיפוש' }).first().fill(PROD)
  await page.waitForTimeout(1800)
  const lt = flat(await page.locator('body').innerText())
  out['productListRow'] = lt.slice(Math.max(0, lt.indexOf('מחיר') - 10), lt.indexOf('מחיר') + 160) + ' ... ' + lt.slice(lt.indexOf(PROD), lt.indexOf(PROD) + 80)
  await shot(page, tag + '-product-list')
  if (id) {
    await page.goto('/inventory/edit/' + id)
    await page.waitForTimeout(2000)
    out['productPageMoney'] = await money(page)
    out['productPageHasHistory'] = (await page.locator('body').innerText()).includes('היסטוריית מחירים')
    await shot(page, tag + '-product-page')
  }
  for (const nm of [REC, DISH]) {
    const rid = await recipeId(token, nm)
    if (!rid) continue
    await page.goto('/recipe-builder/' + rid)
    await page.waitForTimeout(2500)
    out['screen-' + nm] = await money(page)
    await shot(page, tag + '-' + (nm === REC ? 'recipe' : 'dish'))
  }
  writeFileSync(join(EV, tag + '.json'), JSON.stringify(out, null, 1))
  log('READ ' + tag + ': ' + JSON.stringify(out))
}
