// Readiness run (plan 912), deep check D2-01: opens every menu page and the main sub-pages as owner, staff and consultant
// and writes what it sees (blocked or open, shekel amounts, money in number boxes, enabled buttons) to JSON + screenshots.
// READ ONLY: it never presses anything except the tabs of a page and the sign-in button. No data is changed.
// Usage: node scripts/readiness/roles-screens.mjs <combo>   with combo = pc-owner | pc-staff | pc-consultant | rs-... | ct-...
//   env D2_SHOTS (screenshot folder), D2_RAW (json folder), E2E_APP_URL (default http://localhost:4202), READINESS_API.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT, pw, raw } from './lib/roles-kit.mjs'
import { login } from './lib/api.mjs'

const APP = process.env.E2E_APP_URL || 'http://localhost:4202'
const SHOTS = process.env.D2_SHOTS || join(OUT, 'evidence', 'D2-01', 'shots')
const RAW = process.env.D2_RAW || join(OUT, 'evidence', 'D2-01', 'raw')
mkdirSync(SHOTS, { recursive: true })
mkdirSync(RAW, { recursive: true })

// combo -> [login user, owner user used to read ids, label, business to act in (consultant only; API switch before the UI sign-in)]
const COMBOS = {
  'pc-owner': ['rdpc_noam', 'rdpc_noam', 'private chef owner'],
  'pc-staff': ['rdpc_serve', 'rdpc_noam', 'private chef staff'],
  'pc-consultant': ['rdd2_consult', 'rdrep_1', 'private chef consultant (in rdrep_1)', 'rdrep_1'],
  'rs-owner': ['rdrs_owner', 'rdrs_owner', 'restaurant owner'],
  'rs-staff': ['rdrs_manager', 'rdrs_owner', 'restaurant staff'],
  'rs-consultant': ['rdd2_consult', 'rdrep_2', 'restaurant consultant (in rdrep_2)', 'rdrep_2'],
  'ct-owner': ['rdct_yael', 'rdct_yael', 'catering owner'],
  'ct-staff': ['rdct_roee', 'rdct_yael', 'catering staff'],
  'ct-consultant': ['rdct_consult', 'rdct_yael', 'catering consultant', 'rdct_yael'],
}
const combo = process.argv[2]
if (!COMBOS[combo]) { console.error('combo?', Object.keys(COMBOS).join(' ')); process.exit(1) }
const [user, ownerUser, label, actIn] = COMBOS[combo]

const FIXED = [
  '/dashboard', '/dashboard?tab=metadata', '/menu-intelligence', '/recipe-book', '/recipe-builder', '/inventory/list', '/inventory/add',
  '/inventory/count', '/inventory/par', '/inventory/reorder', '/inventory/waste', '/inventory/variance', '/inventory/import', '/inventory/import-file',
  '/inventory/invoices', '/inventory/quality', '/inventory/equipment', '/suppliers/list', '/suppliers/add', '/venues', '/clients', '/requests', '/inbox',
  '/bookings', '/events-calendar', '/day-schedule', '/prep-sheets', '/daily-prep', '/menu-library', '/menu-design', '/trash', '/settings', '/report',
  '/monthly-plan', '/restaurant-menu', '/restaurant-menu/sales', '/restaurant-menu/sales/import', '/diagnosis', '/command-center',
  '/frontdesk/settings', '/frontdesk/knowledge', '/frontdesk/assistant', '/frontdesk/floor-plan', '/frontdesk/onboarding', '/cook',
]

const BLOCK = /(זמינ[הות]* לבעל העסק בלבד|זמינ[הות]* לבעלים בלבד|לבעל העסק בלבד|אין הרשאה|אין לך הרשאה|לא זמין|אין גישה|owner only)/
const MONEY = /(?:-?₪\s?[\d,]+(?:\.\d+)?|[\d,]+(?:\.\d+)?\s?₪)/g
const MONEY_LABEL = /(מחיר|עלות|שכר|תעריף|רווח|הכנס|מקדמה|תשלום|₪|אחוז עלות|rate|price|cost)/i
const CHANGE_BTN = /(הוסף|הוספה|שמור|שמירה|מחק|מחיקה|הסר|ייבוא|יבוא|ייצוא|שלח|שליחה|פתיחה מחדש|פתח מחדש|סגירה|סגור|סיים|החל|עדכן|ריקון|שחזר|שחזור|לצמיתות|צור|יצירה|אישור|אשר|הפעל|כבה|מחק הכל|העבר)/

const log = (...a) => console.log(`[${combo}]`, ...a)

async function ids() {
  // read-only: ids of sample documents from the owner of the business (consultant: through the switch)
  const o = await login(ownerUser, pw(ownerUser))
  let token = o.data.token
  const get = async (t) => { const r = await raw('GET', `/data/${t}`, { token }); return Array.isArray(r.data) ? r.data : [] }
  const out = {}
  const evs = (await get('menuEvents')).filter((e) => !e.deletedAt)
  out.event = (evs.find((e) => e.stage === 'finished') || evs[0])?._id
  out.event2 = (evs.find((e) => e.stage !== 'finished' && e._id !== out.event) || evs[1])?._id
  const prods = (await get('products')).filter((p) => (p.sources || []).some((s) => s.price > 0))
  out.product = (prods.find((p) => !p.seeded) || prods[0])?._id
  out.dish = (await get('dishes'))[0]?._id
  out.recipe = (await get('recipes'))[0]?._id
  out.supplier = (await get('suppliers'))[0]?._id
  out.client = (await get('clients'))[0]?._id
  const orders = await get('purchaseOrders')
  out.order = (orders.find((x) => x.status === 'sent' || x.status === 'partially_received') || orders[0])?._id
  return out
}

async function snapshot(page, name, extra = {}) {
  const text = await page.locator('body').innerText().catch(() => '')
  const blocked = text.match(BLOCK)?.[0] || null
  const mainText = (await page.locator('main').first().innerText().catch(() => '')) || text
  const snippet = mainText.replace(/\s+/g, ' ').trim().slice(0, 200)
  const money = [...new Set([...text.matchAll(MONEY)].map((m) => m[0]))]
  const contexts = []
  for (const m of text.matchAll(MONEY)) {
    if (contexts.length >= 8) break
    const i = m.index
    contexts.push(text.slice(Math.max(0, i - 30), i + m[0].length + 5).replace(/\s+/g, ' ').trim())
  }
  const inputs = await page.evaluate(() => {
    const out = []
    for (const el of document.querySelectorAll('input, textarea, select')) {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) continue
      if (el.type === 'hidden' || el.type === 'checkbox' || el.type === 'radio' || el.type === 'password') continue
      const id = el.id
      const lab = (id && document.querySelector(`label[for="${id}"]`)?.innerText) || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.closest('label')?.innerText || el.parentElement?.innerText?.slice(0, 40) || ''
      out.push({ type: el.type, label: lab.replace(/\s+/g, ' ').trim().slice(0, 50), value: String(el.value ?? '').slice(0, 30), disabled: el.disabled || el.readOnly })
    }
    return out
  }).catch(() => [])
  const numberInputs = inputs.filter((i) => (i.type === 'number' || /^[\d.,]+$/.test(i.value)) && i.value !== '')
  const moneyInputs = numberInputs.filter((i) => MONEY_LABEL.test(i.label))
  const editableInputs = inputs.filter((i) => !i.disabled).length
  const buttons = await page.evaluate(() => {
    const out = []
    for (const el of document.querySelectorAll('button, [role=button], a.btn, input[type=submit]')) {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) continue
      const t = (el.innerText || el.getAttribute('aria-label') || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 40)
      if (!t) continue
      out.push({ text: t, disabled: !!(el.disabled || el.getAttribute('aria-disabled') === 'true') })
    }
    return out
  }).catch(() => [])
  const seen = new Set()
  const uniq = buttons.filter((b) => (seen.has(b.text + b.disabled) ? false : seen.add(b.text + b.disabled)))
  const changing = uniq.filter((b) => CHANGE_BTN.test(b.text) && !b.disabled).map((b) => b.text)
  return {
    page: name, url: page.url().replace(APP, ''), blocked, snippet, textLength: text.length, money, moneyContexts: contexts,
    moneyInputs, numberInputCount: numberInputs.length, editableInputs, enabledChangeButtons: changing, buttonCount: uniq.length, ...extra,
  }
}

const safeName = (r) => r.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '').slice(0, 60) || 'root'

async function main() {
  if (actIn) {
    // the consultant acts in the client's business: switch through the server, then sign in (the sign-in resolves the active business)
    const businessId = (await login(actIn, pw(actIn))).data.user.businessId
    const c = await login(user, pw(user))
    const sw = await raw('POST', '/auth/switch-business', { token: c.data.token, body: { businessId } })
    if (sw.status !== 200) throw new Error('switch ' + sw.status)
  }
  const idMap = await ids()
  log('ids', JSON.stringify(idMap))
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ baseURL: APP, locale: 'he-IL', timezoneId: 'Asia/Jerusalem', viewport: { width: 1366, height: 900 } })
  const page = await ctx.newPage()
  let signedIn = false
  for (let attempt = 1; attempt <= 3 && !signedIn; attempt++) {
    await page.goto('/')
    await page.getByRole('button', { name: 'התחברות' }).first().click()
    await page.locator('#auth-name').fill(user)
    await page.locator('#auth-password').fill(pw(user))
    await page.locator('#auth-password').press('Enter')
    // the slot can be slow while other work runs: wait for the dialog to go away, not for a fixed time
    await page.locator('#auth-name').waitFor({ state: 'detached', timeout: 120_000 }).catch(() => {})
    await page.waitForTimeout(2500)
    signedIn = !(await page.locator('#auth-name').count()) && !/\/welcome/.test(page.url())
    if (!signedIn) log('sign-in attempt', attempt, 'did not finish; url', page.url())
  }
  if (!signedIn) throw new Error('sign-in failed for ' + combo)
  const results = { combo, label, user: '(see logins.local.md)', startedAt: new Date().toISOString(), overlay: null, header: null, pages: [] }
  const body0 = await page.locator('body').innerText().catch(() => '')
  results.overlay = /בחירת סיסמה אישית/.test(body0) ? 'personal-password dialog shown' : /תנאי שימוש|תנאי השימוש/.test(body0) ? 'terms dialog shown' : null
  results.header = body0.slice(0, 600).replace(/\s+/g, ' ')
  await page.screenshot({ path: join(SHOTS, `${combo}--00-after-login.png`) })
  // side menu: every internal link in the page chrome
  const hrefs = await page.evaluate(() => [...document.querySelectorAll('a[href^="/"]')].filter((a) => a.getBoundingClientRect().width).map((a) => [a.getAttribute('href'), (a.innerText || a.getAttribute('aria-label') || '').trim().slice(0, 30)]))
  results.menuLinks = hrefs
  const routes = [...new Set([...hrefs.map((h) => h[0].split('#')[0]), ...FIXED])]
  const withId = [
    idMap.event && `/menu-intelligence/${idMap.event}`, idMap.event2 && `/menu-intelligence/${idMap.event2}`,
    idMap.product && `/inventory/edit/${idMap.product}`, idMap.product && `/inventory/price-history/${idMap.product}`,
    idMap.recipe && `/recipe-builder/${idMap.recipe}`, idMap.dish && `/recipe-builder/${idMap.dish}`, idMap.dish && `/cook/${idMap.dish}`,
    idMap.supplier && `/suppliers/edit/${idMap.supplier}`, idMap.client && `/clients/${idMap.client}`, idMap.order && `/receiving/${idMap.order}`,
  ].filter(Boolean)
  let all = [...routes, ...withId].filter((r) => !/^\/(welcome|logout|platform|book\/)/.test(r))
  if (process.env.D2_ONLY) all = process.env.D2_ONLY.split(',') // a short re-check of named pages
  let n = 1
  for (const route of all) {
    try {
      await page.goto(route, { waitUntil: 'domcontentloaded', timeout: 30_000 })
      await page.waitForTimeout(1800)
      const snap = await snapshot(page, route)
      snap.redirectedTo = snap.url !== route && snap.url.split('?')[0] !== route.split('?')[0] ? snap.url : null
      const shot = `${combo}--${String(n++).padStart(2, '0')}-${safeName(route)}.png`
      await page.screenshot({ path: join(SHOTS, shot) })
      snap.shot = shot
      // tabs of the page (settings, dashboard, event page ...): read what each one shows
      const tabs = await page.locator('[role=tab]').all()
      snap.tabs = []
      for (const [i, tab] of tabs.slice(0, 9).entries()) {
        try {
          const tname = (await tab.innerText()).replace(/\s+/g, ' ').trim().slice(0, 30) || `tab${i}`
          await tab.click({ timeout: 3000 })
          await page.waitForTimeout(700)
          const ts = await snapshot(page, `${route} [${tname}]`)
          const tshot = `${combo}--${String(n++).padStart(2, '0')}-${safeName(route)}-tab-${i}.png`
          await page.screenshot({ path: join(SHOTS, tshot) })
          ts.shot = tshot
          snap.tabs.push(ts)
        } catch { /* tab not clickable */ }
      }
      results.pages.push(snap)
      log(route, snap.blocked ? 'BLOCKED' : 'open', snap.redirectedTo ? `-> ${snap.redirectedTo}` : '', `money=${snap.money.length}`, `change=${snap.enabledChangeButtons.length}`)
    } catch (e) {
      results.pages.push({ page: route, error: String(e).slice(0, 160) })
      log(route, 'ERROR', String(e).slice(0, 100))
    }
  }
  results.finishedAt = new Date().toISOString()
  writeFileSync(join(RAW, `${combo}.json`), JSON.stringify(results, null, 1))
  await browser.close()
}
main().catch((e) => { console.error(e); process.exit(1) })
