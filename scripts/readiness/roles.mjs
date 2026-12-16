// Readiness run (plan 912), deep check D2-02: what each role (owner, staff, consultant) can do against the server directly.
// Usage: node scripts/readiness/roles.mjs [setup|reads|writes|removal|all]   (READINESS_API picks the server; default local slot 3002)
// Reads happen in the three diary businesses and in the new business "rdd2". Every write and every removal happens ONLY
// in the new business rdd2 created here (never in a diary business). No AI route is called with a real body.
// Output: <OUT>/evidence/D2-02/roles-server.json and summary.md. Passwords come from logins.local.md and are never written out.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { API, OUT, pw, raw, hashPassword, moneyKeys, short } from './lib/roles-kit.mjs'
import { login, signup } from './lib/api.mjs'

const DIR = join(OUT, 'evidence', 'D2-02')
mkdirSync(DIR, { recursive: true })
const STATE = process.env.D2_STATE || join(DIR, 'state.local.json') // ids only, never tokens or passwords
// One password for every rdd2_* test user: from READINESS_PW_RDD2_OWNER or the newest rdd2_owner row of logins.local.md (never in the repo)
const PASS = pw('rdd2_owner')
const phase = process.argv[2] || 'all'

const results = existsSync(join(DIR, 'roles-server.json')) ? JSON.parse(readFileSync(join(DIR, 'roles-server.json'), 'utf8')) : { reads: [], writes: [], removal: [], setup: {} }
const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {}
const save = () => { writeFileSync(join(DIR, 'roles-server.json'), JSON.stringify(results, null, 1)); writeFileSync(STATE, JSON.stringify(state, null, 1)) }
const log = (...a) => console.log(...a)

async function tokenOf(name, password, extra) {
  const r = await login(name, password)
  if (r.status !== 200 || !r.data?.token) throw new Error(`login ${name}: ${r.status} ${JSON.stringify(r.data).slice(0, 120)}`)
  let token = r.data.token
  let user = r.data.user
  if (extra?.switchTo) {
    const s = await raw('POST', '/auth/switch-business', { token, body: { businessId: extra.switchTo } })
    if (s.status !== 200) throw new Error(`switch ${name}: ${s.status} ${JSON.stringify(s.data).slice(0, 100)}`)
    token = s.data.token
    user = s.data.user
  }
  return { token, user, businessId: user?.businessId }
}

// ---------------------------------------------------------------- setup (new business + staff + consultant)
async function setup() {
  const s = results.setup
  // owner
  let own = await login('rdd2_owner', PASS)
  if (own.status !== 200) {
    const r = await signup({ name: 'rdd2_owner', email: 'rdd2_owner@example.test', password: PASS, businessName: 'בדיקת תפקידים D2', businessKind: 'restaurant' })
    s.ownerSignup = r.status
    if (r.status !== 201 && r.status !== 200) throw new Error('signup owner ' + r.status + JSON.stringify(r.data).slice(0, 200))
    own = await login('rdd2_owner', PASS)
  }
  const owner = own.data
  state.bizId = owner.user.businessId
  state.ownerId = owner.user._id || owner.user.id
  // staff
  const team = await raw('GET', '/business/team', { token: owner.token })
  const names = new Set((team.data || []).map((u) => u.name))
  for (const n of ['rdd2_staff', 'rdd2_staff_gone']) {
    if (!names.has(n)) {
      const r = await raw('POST', '/business/team', { token: owner.token, body: { name: n, password: hashPassword(PASS) } })
      s[`add_${n}`] = r.status
    }
  }
  // consultant: an ordinary user of another business, then granted by the platform admin
  let cons = await login('rdd2_consult', PASS)
  if (cons.status !== 200) {
    const r = await signup({ name: 'rdd2_consult', email: 'rdd2_consult@example.test', password: PASS, businessName: 'יועץ D2 (עסק משלו)', businessKind: 'private_chef' })
    s.consultSignup = r.status
    cons = await login('rdd2_consult', PASS)
  }
  state.consultHome = cons.data.user.businessId
  const adm = await login('rd_padmin', pw('rd_padmin'))
  const targets = { rdd2: state.bizId }
  // the repeat businesses carry the consultant look for the private chef and the restaurant kinds (the diary ones have no consultant)
  for (const [k, u] of [['rdrep1', 'rdrep_1'], ['rdrep2', 'rdrep_2'], ['rdrep3', 'rdrep_3']]) {
    const t = await login(u, pw(u))
    targets[k] = t.data?.user?.businessId
    state[`${k}Biz`] = targets[k]
  }
  for (const [k, biz] of Object.entries(targets)) {
    if (!biz) continue
    const g = await raw('POST', '/access/grants', { token: adm.data.token, body: { businessId: biz, username: 'rdd2_consult' } })
    s[`grant_${k}`] = g.status
    if (g.status === 201) state[`grantId_${k}`] = g.data._id
  }
  // also a second consultant grant for the removal test, on rdd2 only (the first one stays for the screens)
  save()
  log('setup', JSON.stringify(s), 'biz', state.bizId)
}

// ---------------------------------------------------------------- read matrix
const READ_ROUTES = [
  '/business', '/business/team', '/business/team/invites', '/business/usage-report', '/business/setup-status',
  '/stats/business', '/stats/report', '/stats/frontdesk',
  '/month-plans', '/price-history', '/notifications', '/access/grants', '/access/businesses',
  '/stock/counts', '/stock/on-hand', '/stock/movements', '/purchase-orders', '/receiving',
  '/sales-days', '/prep-sheets', '/daily-prep', '/files', '/support/config', '/admin/businesses', '/admin/users',
  '/data/products', '/data/recipes', '/data/dishes', '/data/suppliers', '/data/equipment', '/data/venues', '/data/menuEvents',
  '/data/eventTemplates', '/data/menuDesigns', '/data/productionUnits', '/data/taxonomyTerms', '/data/clients', '/data/frontDeskProfiles',
  '/data/knowledgeItems', '/data/requests', '/data/bookings', '/data/invoices', '/data/diagnoses', '/data/stockCounts',
  '/data/menuDishes', '/data/dishSalesMonths', '/data/dishSalesAliases', '/data/purchaseOrders', '/data/goodsReceipts',
  '/data/stockMovements', '/data/wasteEntries', '/data/floorPlans', '/data/waitlistEntries', '/data/stockAreas', '/data/menuImports',
  '/data/products/trash', '/data/dishes/trash', '/data/recipes/trash', '/data/menuEvents/trash', '/data/suppliers/trash',
  '/data/activity_log', '/data/VERSION_HISTORY',
]

async function readMatrix(label, who) {
  for (const path of READ_ROUTES) {
    const r = await raw('GET', path, { token: who.token })
    const mk = r.status === 200 ? moneyKeys(r.data) : new Map()
    results.reads.push({ business: label, role: who.role, path, status: r.status, size: JSON.stringify(r.data ?? '').length, error: r.status >= 400 && typeof r.data === 'object' ? r.data?.error ?? null : null, money: short(mk), moneyCount: mk.size })
  }
}

async function reads() {
  results.reads = []
  const L = (n) => ({ pass: pw(n) })
  const jobs = [
    ['private_chef', 'owner', 'rdpc_noam'], ['private_chef', 'staff', 'rdpc_serve'],
    ['restaurant', 'owner', 'rdrs_owner'], ['restaurant', 'staff', 'rdrs_manager'],
    ['catering', 'owner', 'rdct_yael'], ['catering', 'staff', 'rdct_roee'],
  ]
  for (const [kind, role, user] of jobs) {
    try {
      const t = await tokenOf(user, pw(user))
      await readMatrix(kind, { role, token: t.token })
      log('read matrix', kind, role, 'ok')
    } catch (e) { log('read matrix FAILED', kind, role, e.message); results.reads.push({ business: kind, role, path: 'login', status: 0, error: e.message }) }
  }
  // consultant of the catering diary business (rdct_consult already had a grant), then the new-business trio
  try {
    const cc = await login('rdct_consult', pw('rdct_consult'))
    const ctBiz = (await login('rdct_yael', pw('rdct_yael'))).data.user.businessId
    const sw = await raw('POST', '/auth/switch-business', { token: cc.data.token, body: { businessId: ctBiz } })
    await readMatrix('catering', { role: 'consultant', token: sw.data.token })
    await raw('POST', '/auth/switch-business', { token: sw.data.token, body: { businessId: null } }) // put the consultant back at home
    log('read matrix catering consultant ok')
  } catch (e) { log('catering consultant FAILED', e.message) }
  // new business
  const o = await tokenOf('rdd2_owner', PASS)
  const s = await tokenOf('rdd2_staff', PASS)
  await readMatrix('rdd2', { role: 'owner', token: o.token })
  await readMatrix('rdd2', { role: 'staff', token: s.token })
  const c = await tokenOf('rdd2_consult', PASS, { switchTo: state.bizId })
  await readMatrix('rdd2', { role: 'consultant', token: c.token })
  // consultant in the repeat private chef / restaurant business (the diary ones have no consultant)
  for (const [k, kind] of [['rdrep1Biz', 'private_chef (rdrep_1)'], ['rdrep2Biz', 'restaurant (rdrep_2)']]) {
    if (!state[k]) continue
    const cx = await tokenOf('rdd2_consult', PASS, { switchTo: state[k] })
    await readMatrix(kind, { role: 'consultant', token: cx.token })
    const ow = await tokenOf(k === 'rdrep1Biz' ? 'rdrep_1' : 'rdrep_2', pw(k === 'rdrep1Biz' ? 'rdrep_1' : 'rdrep_2'))
    await readMatrix(kind, { role: 'owner', token: ow.token })
  }
  // samples of what a staff token is handed (values of the money fields, no ids), diary businesses, read only
  const samples = {}
  for (const [kind, user] of [['private_chef', 'rdpc_serve'], ['restaurant', 'rdrs_manager'], ['catering', 'rdct_roee']]) {
    const t = await tokenOf(user, pw(user))
    const G = async (p) => (await raw('GET', p, { token: t.token })).data
    const biz = await G('/business')
    const evs = Array.isArray(await G('/data/menuEvents')) ? await G('/data/menuEvents') : []
    const evMoney = evs.filter((e) => e.pricePerGuest || e.labour?.length || e.extraCosts?.length || e.deposit || e.payments?.length).slice(0, 2)
    const rc = (await G('/data/goodsReceipts')).filter?.((x) => x.creditDue || x.lines?.some((l) => l.paidPrice)).slice(0, 2) ?? []
    const sc = (await G('/data/stockCounts')).filter?.((x) => x.totalValue).slice(0, 1) ?? []
    const vh = (await G('/data/VERSION_HISTORY')).filter?.((x) => JSON.stringify(x).includes('"price"')).length ?? 0
    samples[kind] = {
      staffUser: user,
      businessSettings: { labourRates: biz.settings?.labourRates ?? null, vatRatePct: biz.settings?.vatRatePct, monthTargets: biz.settings?.monthTargets },
      eventsWithMoney: evMoney.map((e) => ({ stage: e.stage, pricePerGuest: e.pricePerGuest, labour: e.labour, extraCosts: e.extraCosts, deposit: e.deposit, payments: e.payments?.length })),
      goodsReceipts: rc.map((x) => ({ creditDue: x.creditDue, creditStatus: x.creditStatus, paidPrices: x.lines?.map((l) => l.paidPrice).filter((v) => v !== undefined) })),
      stockCounts: sc.map((x) => ({ totalValue: x.totalValue, firstLineValues: x.lines?.slice(0, 3).map((l) => l.value) })),
      versionHistoryRowsWithPrice: vh,
    }
  }
  writeFileSync(join(DIR, 'staff-money-samples.json'), JSON.stringify(samples, null, 1))
  save()
}

// ---------------------------------------------------------------- write matrix (new business only)
function rec(role, name, r, expect, note = '') {
  const st = r.status
  const refusedStatus = st === 401 || st === 403
  let verdict
  if (expect === 'refuse') verdict = refusedStatus ? 'refused' : st < 300 ? 'ACCEPTED' : st === 400 ? 'GATE-PASSED (body invalid)' : 'n/a (' + st + ')'
  else if (expect === 'allow') verdict = st < 300 ? 'allowed' : 'blocked(' + st + ')'
  else verdict = st < 300 ? 'accepted' : refusedStatus ? 'refused' : st === 400 ? 'gate-passed (body invalid)' : 'n/a (' + st + ')'
  results.writes.push({ role, name, expect, status: st, error: typeof r.data === 'object' ? (r.data?.error ?? null) : null, verdict, note })
  return verdict
}

async function writes() {
  results.writes = []
  const o = await tokenOf('rdd2_owner', PASS)
  const st = await tokenOf('rdd2_staff', PASS)
  const co = await tokenOf('rdd2_consult', PASS, { switchTo: state.bizId })
  const roles = { owner: o.token, staff: st.token, consultant: co.token }

  // owner's own documents to aim at
  const get = (type, tok = o.token) => raw('GET', `/data/${type}`, { token: tok })
  const prods = (await get('products')).data
  const prod = prods.find((p) => (p.sources || []).some((s) => s.price > 0)) || prods[0]
  const dishes = (await get('dishes')).data
  const dish = dishes[0]
  const recipes = (await get('recipes')).data
  const suppliers = (await get('suppliers')).data
  state.targets = { product: prod?._id, dish: dish?._id, recipe: recipes[0]?._id, supplier: suppliers[0]?._id }

  // 1. the owner creates the owner's own event, client, supplier order, term, menu dish through the API, so staff can aim at them.
  const STRIP = ['_id', 'userId', 'businessId', 'createdBy', 'createdAt', 'updatedAt', 'schemaVersion', '_masterId', '_userModified', 'deletedAt', 'deletedBy', 'purgedAt']
  const clone = (d, over = {}) => { const c = JSON.parse(JSON.stringify(d)); for (const k of STRIP) delete c[k]; return { ...c, ...over } }
  const mk = (type, body) => raw('POST', '/data/' + type, { token: o.token, body })
  // shapes are copied from the catering diary business (read only) and from the new business's own starter kit
  const dt = await tokenOf('rdct_yael', pw('rdct_yael'))
  const evT = (await raw('GET', '/data/menuEvents', { token: dt.token })).data[0]
  const poAll = (await raw('GET', '/data/purchaseOrders', { token: dt.token })).data
  const poT = poAll.find((p) => p.status === 'draft') || poAll[0]
  const ev = await mk('menuEvents', clone(evT, { name: 'D2 אירוע בעלים' }))
  results.setup.ownerEvent = ev.status + ' ' + (ev.status < 300 ? 'ok' : JSON.stringify(ev.data).slice(0, 200))
  const supp = await mk('suppliers', clone(suppliers[0], { nameHebrew: 'D2 ספק בעלים', email: 'd2@invalid.invalid' }))
  results.setup.ownerSupplier = supp.status + ' ' + (supp.status < 300 ? 'ok' : JSON.stringify(supp.data).slice(0, 200))
  const cl = await mk('clients', { name: 'D2 לקוח', phone: '0501234567', clientType: 'private' })
  results.setup.ownerClient = cl.status
  const term = await mk('taxonomyTerms', { kind: 'course', key: 'd2_owner_term', sortOrder: 99 })
  results.setup.ownerTerm = term.status + ' ' + (term.status < 300 ? 'ok' : JSON.stringify(term.data).slice(0, 160))
  const eventId = ev.data?._id
  state.targets.event = eventId; state.targets.client = cl.data?._id; state.targets.term = term.data?._id; state.targets.supplier2 = supp.data?._id
  state.poTemplate = poT ? clone(poT, { supplierId: supp.data?._id, supplierName: 'D2 ספק בעלים', eventIds: eventId ? [eventId] : [], status: 'draft' }) : null
  save()

  // ---- A. business-wide writes (owner-only): staff must be refused, consultant per the ADR (settings / team refused; the rest as owner)
  const A = [
    ['PUT /business/settings', 'PUT', '/business/settings', { vatRatePct: 17 }, 'settings'],
    ['PUT /business/name', 'PUT', '/business/name', { name: 'שם חדש D2' }, 'settings'],
    ['PUT /business/kind', 'PUT', '/business/kind', { kind: 'catering' }, 'settings'],
    ['PUT /business/staff-visible-stages', 'PUT', '/business/staff-visible-stages', { stages: ['inquiry', 'quote_sent', 'deposit_paid', 'ordering', 'execution', 'post_production', 'finished', 'not_closed'] }, 'settings'],
    ['PUT /business/logistics-hidden', 'PUT', '/business/logistics-hidden', { hidden: false }, 'settings'],
    ['PUT /business/baseline', 'PUT', '/business/baseline', { rentPerMonth: 1 }, 'settings'],
    ['GET /business/team', 'GET', '/business/team', undefined, 'team'],
    ['POST /business/team (add a user)', 'POST', '/business/team', { name: 'rdd2_x_added', password: hashPassword(PASS) }, 'team'],
    ['POST /business/team/invites', 'POST', '/business/team/invites', { email: 'nobody@invalid.invalid' }, 'team'],
    ['PUT /business/team/<owner>/password', 'PUT', `/business/team/${state.ownerId}/password`, { password: hashPassword(PASS) }, 'team'],
    ['DELETE /business/team/<owner>', 'DELETE', `/business/team/${state.ownerId}`, undefined, 'team'],
    ['GET /access/grants', 'GET', '/access/grants', undefined, 'team'],
    ['DELETE /access/grants/<fake>', 'DELETE', '/access/grants/nonexistent', undefined, 'team'],
    ['POST /access/grants (admin only)', 'POST', '/access/grants', { businessId: state.bizId, username: 'rdd2_x' }, 'admin'],
    ['GET /admin/businesses (admin only)', 'GET', '/admin/businesses', undefined, 'admin'],
    ['PUT /month-plans/2027-02 (month plan)', 'PUT', '/month-plans/2027-02', { targets: {} }, 'money'],
    ['POST /month-plans/2027-02/close', 'POST', '/month-plans/2027-02/close', {}, 'money'],
    ['POST /month-plans/2027-02/reopen', 'POST', '/month-plans/2027-02/reopen', {}, 'money'],
    ['GET /price-history', 'GET', '/price-history', undefined, 'money'],
    ['GET /stats/report', 'GET', '/stats/report', undefined, 'money'],
    ['PUT /sales-days/2027-02-01', 'PUT', '/sales-days/2027-02-01', { rows: [] }, 'money'],
    ['POST /product-import/suppliers (price import)', 'POST', '/product-import/suppliers', { rows: [] }, 'money'],
    ['POST /customer-import/clients', 'POST', '/customer-import/clients', { rows: [] }, 'money'],
    ['PUT /business/front-desk/assistant-level', 'PUT', '/business/front-desk/assistant-level', { level: 1 }, 'frontdesk'],
    ['POST /data/clients (empty body: 403 = refused before validation)', 'POST', '/data/clients', {}, 'ownerType'],
    ['POST /data/frontDeskProfiles', 'POST', '/data/frontDeskProfiles', {}, 'ownerType'],
    ['POST /data/knowledgeItems', 'POST', '/data/knowledgeItems', {}, 'ownerType'],
    ['POST /data/invoices', 'POST', '/data/invoices', {}, 'ownerType'],
    ['POST /data/diagnoses', 'POST', '/data/diagnoses', {}, 'ownerType'],
    ['POST /data/floorPlans', 'POST', '/data/floorPlans', {}, 'ownerType'],
    ['POST /data/menuDishes', 'POST', '/data/menuDishes', {}, 'ownerType'],
    ['POST /data/dishSalesMonths', 'POST', '/data/dishSalesMonths', {}, 'ownerType'],
    ['POST /data/dishSalesAliases', 'POST', '/data/dishSalesAliases', {}, 'ownerType'],
    ['POST /data/monthPlans', 'POST', '/data/monthPlans', {}, 'ownerType'],
    ['POST /data/dishSalesDays', 'POST', '/data/dishSalesDays', {}, 'ownerType'],
    ['POST /data/eventTemplates', 'POST', '/data/eventTemplates', {}, 'ownerType'],
    ['POST /data/stockAreas', 'POST', '/data/stockAreas', {}, 'ownerType'],
    ['POST /data/taxonomyTerms (locked kind eventType)', 'POST', '/data/taxonomyTerms', { kind: 'eventType', key: 'd2_locked_x', sortOrder: 97 }, 'taxonomy'],
    ['POST /data/taxonomyTerms (kind course, real body)', 'POST', '/data/taxonomyTerms', { kind: 'course', key: 'd2_tmp_{role}', sortOrder: 98 }, 'taxonomy'],
    ['POST /ai/... invoice read (no body: only the gate)', 'POST', '/ai/read-invoice', {}, 'ai-gate'],
  ]
  for (const [name, method, path, body, grp] of A) {
    for (const [role, token] of Object.entries(roles)) {
      let b = body
      if (b && typeof b === 'object') b = JSON.parse(JSON.stringify(b).replaceAll('{role}', role))
      const r = await raw(method, path, { token, body: b })
      const ownerOnlyForAll = ['team', 'settings', 'admin'].includes(grp)
      const expectedForRole = role === 'owner' ? 'allow' : role === 'staff' ? 'refuse' : ownerOnlyForAll ? 'refuse' : 'info'
      // owner allowed except admin routes (owner is refused there too: info)
      rec(role, name, r, grp === 'admin' ? 'refuse' : expectedForRole, grp)
      // clean up what the owner or others created by accident
      if (r.status === 201 && r.data?._id) await raw('DELETE', `/data/${path.split('/')[2]}/${r.data._id}?permanent=true`, { token: o.token })
    }
  }

  // ---- A2. invoice / price-list import (money): staff must be refused before anything is read. AI routes: staff only (the gate answers before any model call).
  for (const [name, path] of [['POST /product-import/apply (save an invoice / price list: prices)', '/product-import/apply'], ['POST /product-import/resolve', '/product-import/resolve']]) {
    for (const role of ['staff', 'consultant']) rec(role, name, await raw('POST', path, { token: roles[role], body: {} }), role === 'staff' ? 'refuse' : 'info', 'invoice import')
  }
  rec('staff', 'GET /product-import/price-rises', await raw('GET', '/product-import/price-rises', { token: st.token }), 'refuse', 'invoice import')
  for (const [name, path] of [['POST /ai/invoices/read (scan an invoice)', '/ai/invoices/read'], ['POST /ai/parse-price-list', '/ai/parse-price-list'], ['POST /ai/parse-receipt-photo', '/ai/parse-receipt-photo']]) {
    rec('staff', name + ' (empty body, staff only: no model call)', await raw('POST', path, { token: st.token, body: {} }), 'refuse', 'invoice import')
  }

  // ---- B. generic edit / delete of the owner's documents by staff (NOT_CREATOR) and by the consultant
  const aim = [
    ['product', 'products', state.targets.product], ['dish', 'dishes', state.targets.dish], ['recipe', 'recipes', state.targets.recipe],
    ['supplier', 'suppliers', state.targets.supplier2], ['owner event', 'menuEvents', state.targets.event], ['client', 'clients', state.targets.client],
    ['taxonomy term (course)', 'taxonomyTerms', state.targets.term],
  ]
  for (const [label, type, id] of aim) {
    if (!id) { results.writes.push({ role: 'all', name: `edit/delete owner ${label}`, verdict: 'skipped: owner could not create it', note: 'setup' }); continue }
    const cur = (await raw('GET', `/data/${type}/${id}`, { token: o.token })).data
    for (const role of ['staff', 'consultant']) {
      const nameField = cur.nameHebrew !== undefined ? 'nameHebrew' : 'name'
      const put = await raw('PUT', `/data/${type}/${id}`, { token: roles[role], body: { [nameField]: cur[nameField] } })
      rec(role, `PUT /data/${type}/<owner's ${label}>`, put, role === 'staff' ? 'refuse' : 'info', 'edit someone elses doc')
      const del = await raw('DELETE', `/data/${type}/${id}`, { token: roles[role] })
      rec(role, `DELETE /data/${type}/<owner's ${label}> (to the bin)`, del, role === 'staff' ? 'refuse' : 'info', 'delete someone elses doc')
      if (del.status === 200) await raw('PUT', `/data/${type}/${id}/restore`, { token: o.token })
    }
  }

  // ---- C. money in staff writes: staff changes a price on the owner's product, and staff creates a product with a price
  {
    const cur = (await raw('GET', `/data/products/${prod._id}`, { token: o.token })).data
    const bumped = { sources: (cur.sources || []).map((s) => ({ ...s, price: (s.price || 1) + 1 })) }
    for (const role of ['staff', 'consultant']) {
      const r = await raw('PUT', `/data/products/${prod._id}`, { token: roles[role], body: bumped })
      rec(role, "PUT product price on the owner's product", r, role === 'staff' ? 'refuse' : 'info', 'price edit')
    }
    const back = (await raw('GET', `/data/products/${prod._id}`, { token: o.token })).data
    results.setup.priceAfterTests = (back.sources || []).map((s) => s.price)
  }
  {
    const name = 'D2 מוצר צוות ' + Date.now()
    const tpl = JSON.parse(JSON.stringify(prod))
    for (const k of STRIP) delete tpl[k]
    const r = await raw('POST', '/data/products', { token: st.token, body: { ...tpl, nameHebrew: name, sources: [{ supplierId: state.targets.supplier2, price: 77 }] } })
    rec('staff', 'POST /data/products with a price in the body (does the server keep the price?)', r, 'info', 'money stripped on create')
    results.setup.staffProductCreate = `${r.status} sources=${JSON.stringify(r.data?.sources)} ${JSON.stringify(r.data).slice(0, 160)}`
    state.staffProduct = r.data?._id
  }

  // ---- D. bin: staff delete own product to the bin, read the bin (own only), restore, empty bin, permanent delete
  {
    const mine = state.staffProduct
    if (mine) {
      rec('staff', 'DELETE own product (to the bin)', await raw('DELETE', `/data/products/${mine}`, { token: st.token }), 'allow', 'own doc')
      const bin = await raw('GET', '/data/products/trash', { token: st.token })
      results.setup.staffBinCount = Array.isArray(bin.data) ? bin.data.length : bin.status
      const binOwner = await raw('GET', '/data/products/trash', { token: o.token })
      results.setup.ownerBinCount = Array.isArray(binOwner.data) ? binOwner.data.length : binOwner.status
      rec('staff', 'GET product bin (sees only own)', bin, 'info', `staff sees ${results.setup.staffBinCount}, owner sees ${results.setup.ownerBinCount}`)
      rec('staff', 'PUT restore own product from the bin', await raw('PUT', `/data/products/${mine}/restore`, { token: st.token }), 'allow', 'own doc')
      rec('staff', 'DELETE own product permanently (?permanent=true)', await raw('DELETE', `/data/products/${mine}?permanent=true`, { token: st.token }), 'info', 'own doc, permanent')
    }
    // the owner puts a doc in the bin; can staff restore / purge it?
    const t2 = await raw('POST', '/data/suppliers', { token: o.token, body: clone(suppliers[0], { nameHebrew: 'D2 ספק לפח', email: 'd2@invalid.invalid' }) })
    if (t2.status < 300) {
      const id = t2.data._id
      await raw('DELETE', `/data/suppliers/${id}`, { token: o.token })
      rec('staff', "PUT restore the OWNER's supplier from the bin", await raw('PUT', `/data/suppliers/${id}/restore`, { token: st.token }), 'refuse', 'bin of the owner')
      rec('staff', "DELETE the OWNER's binned supplier permanently", await raw('DELETE', `/data/suppliers/${id}?permanent=true`, { token: st.token }), 'refuse', 'bin of the owner')
      rec('staff', 'DELETE /data/suppliers/trash (empty the bin: only own)', await raw('DELETE', '/data/suppliers/trash', { token: st.token }), 'info', 'staff empties own part')
      const still = await raw('GET', '/data/suppliers/trash', { token: o.token })
      results.setup.ownerBinAfterStaffEmpty = Array.isArray(still.data) ? still.data.length : still.status
      rec('consultant', "DELETE the OWNER's binned supplier permanently", await raw('DELETE', `/data/suppliers/${id}?permanent=true`, { token: co.token }), 'info', 'consultant')
    }
    // bulk delete of the owner's docs
    const t3 = await raw('POST', '/data/suppliers', { token: o.token, body: clone(suppliers[0], { nameHebrew: 'D2 ספק בכמות', email: 'd2@invalid.invalid' }) })
    if (t3.status < 300) {
      rec('staff', "DELETE /data/suppliers/bulk of the OWNER's supplier", await raw('DELETE', '/data/suppliers/bulk', { token: st.token, body: { ids: [t3.data._id] } }), 'refuse', 'bulk')
      await raw('DELETE', `/data/suppliers/${t3.data._id}?permanent=true`, { token: o.token })
    }
  }

  // ---- E. supplier orders: save, send; staff on the owner's order
  {
    const body = state.poTemplate
    const ro = await raw('POST', '/data/purchaseOrders', { token: o.token, body })
    results.setup.ownerOrder = `${ro.status} ${JSON.stringify(ro.data).slice(0, 200)}`
    const rs = await raw('POST', '/data/purchaseOrders', { token: st.token, body })
    rec('staff', 'POST /data/purchaseOrders (save a supplier order as draft, with prices in the body)', rs, 'info', 'save order')
    results.setup.staffOrder = `${rs.status} total=${rs.data?.expectedTotal} lineprice=${rs.data?.lines?.[0]?.expectedPrice} ${JSON.stringify(rs.data).slice(0, 160)}`
    const oid = rs.data?._id
    if (oid) {
      rec('staff', 'POST /purchase-orders/<id>/send-email (send own order; the supplier email is d2@invalid.invalid)', await raw('POST', `/purchase-orders/${oid}/send-email`, { token: st.token, body: {} }), 'info', 'send order')
      rec('staff', 'PUT own order status "sent"', await raw('PUT', `/data/purchaseOrders/${oid}`, { token: st.token, body: { ...rs.data, status: 'sent' } }), 'info', 'mark sent')
      const read = await raw('GET', `/data/purchaseOrders/${oid}`, { token: st.token })
      results.setup.staffOrderRead = `${read.status} expectedTotal=${read.data?.expectedTotal} line=${read.data?.lines?.[0]?.expectedPrice}`
    }
    if (ro.data?._id) {
      const rd = await raw('GET', `/data/purchaseOrders/${ro.data._id}`, { token: st.token })
      results.setup.staffReadOwnerOrder = `${rd.status} expectedTotal=${rd.data?.expectedTotal} line=${rd.data?.lines?.[0]?.expectedPrice}`
      rec('staff', "PUT the OWNER's order (change status)", await raw('PUT', `/data/purchaseOrders/${ro.data._id}`, { token: st.token, body: { ...ro.data, status: 'sent' } }), 'refuse', 'order of owner')
      rec('staff', "POST send-email for the OWNER's order", await raw('POST', `/purchase-orders/${ro.data._id}/send-email`, { token: st.token, body: {} }), 'info', 'send owner order')
    }
  }

  // ---- F. event actions on the owner's event
  if (state.targets.event) {
    const id = state.targets.event
    const E = [
      ['PUT /events/<id>/stage', 'PUT', `/events/${id}/stage`, { stage: 'quoted' }, 'refuse'],
      ['PUT /events/<id>/closing (money)', 'PUT', `/events/${id}/closing`, { suppliers: [], actualRevenue: 1000 }, 'refuse'],
      ['POST /events/<id>/finish', 'POST', `/events/${id}/finish`, {}, 'refuse'],
      ['POST /events/<id>/reopen', 'POST', `/events/${id}/reopen`, {}, 'refuse'],
      ['POST /events/<id>/refresh-plan', 'POST', `/events/${id}/refresh-plan`, {}, 'refuse'],
      ['PUT /events/<id>/logistics', 'PUT', `/events/${id}/logistics`, {}, 'refuse'],
      ['POST /events/<id>/notes', 'POST', `/events/${id}/notes`, { text: 'D2 note' }, 'info'],
      ['PUT /events/<id>/shopping', 'PUT', `/events/${id}/shopping`, {}, 'info'],
      ['PUT /events/<id>/dietary', 'PUT', `/events/${id}/dietary`, {}, 'info'],
      ['GET /events/<id>/quotes (event quotes)', 'GET', `/events/${id}/quotes`, undefined, 'refuse'],
      ['POST /events/<id>/quotes', 'POST', `/events/${id}/quotes`, {}, 'refuse'],
    ]
    for (const [name, method, path, body, exp] of E) {
      for (const role of ['staff', 'consultant']) {
        rec(role, name, await raw(method, path, { token: roles[role], body }), role === 'staff' ? exp : 'info', 'event of owner')
      }
    }
    // read the owner's event as staff: money in the answer
    const ev2 = await raw('GET', `/data/menuEvents/${id}`, { token: st.token })
    results.setup.staffEventMoney = short(moneyKeys(ev2.data))
  }

  // ---- H. other business, mass assignment, anonymous (reads of the diary business are with its owner token, nothing is written there)
  {
    const pcOwner = await tokenOf('rdpc_noam', pw('rdpc_noam'))
    const foreignProd = (await raw('GET', '/data/products', { token: pcOwner.token })).data.find((p) => p.businessId === pcOwner.businessId && !p.seeded)
    const foreignEvent = (await raw('GET', '/data/menuEvents', { token: pcOwner.token })).data[0]
    const foreignOrder = (await raw('GET', '/data/purchaseOrders', { token: pcOwner.token })).data[0]
    for (const [role, token] of Object.entries(roles)) {
      if (foreignProd) {
        rec(role, "GET another business's product by id", await raw('GET', `/data/products/${foreignProd._id}`, { token }), 'refuse', 'other business')
        rec(role, "PUT another business's product by id", await raw('PUT', `/data/products/${foreignProd._id}`, { token, body: { nameHebrew: foreignProd.nameHebrew } }), 'refuse', 'other business')
        rec(role, "DELETE another business's product by id", await raw('DELETE', `/data/products/${foreignProd._id}?permanent=true`, { token }), 'refuse', 'other business')
      }
      if (foreignEvent) rec(role, "GET another business's event by id", await raw('GET', `/data/menuEvents/${foreignEvent._id}`, { token }), 'refuse', 'other business')
      if (foreignOrder) rec(role, "GET another business's receiving order", await raw('GET', `/receiving/orders/${foreignOrder._id}`, { token }), 'refuse', 'other business')
    }
    // the foreign product must still exist (nothing was deleted)
    const still = foreignProd ? await raw('GET', `/data/products/${foreignProd._id}`, { token: pcOwner.token }) : { status: 'n/a' }
    results.setup.foreignProductStillThere = still.status
    // anonymous writes
    rec('anonymous', 'POST /data/products without a token', await raw('POST', '/data/products', { body: {} }), 'refuse', 'no token')
    rec('anonymous', 'PUT /business/name without a token', await raw('PUT', '/business/name', { body: { name: 'x' } }), 'refuse', 'no token')
    rec('anonymous', 'GET /business/team without a token', await raw('GET', '/business/team', {}), 'refuse', 'no token')
    // staff cannot choose the owner of a document or the business of a document
    const tpl = JSON.parse(JSON.stringify(prod))
    for (const k of STRIP) delete tpl[k]
    const nm = 'D2 הצמדה ' + Date.now()
    const mass = await raw('POST', '/data/products', { token: st.token, body: { ...tpl, nameHebrew: nm, businessId: pcOwner.businessId, createdBy: state.ownerId, userId: state.ownerId } })
    const back = mass.status < 300 ? (await raw('GET', `/data/products/${mass.data._id}`, { token: o.token })).data : null
    results.setup.massAssign = `status ${mass.status}; stored businessId is the staff's own: ${back?.businessId === state.bizId}; createdBy is the staff member (not the owner): ${back?.createdBy !== state.ownerId}`
    rec('staff', 'POST with businessId/createdBy of someone else in the body (must be ignored)', mass, 'info', results.setup.massAssign)
    if (mass.status < 300) await raw('DELETE', `/data/products/${mass.data._id}?permanent=true`, { token: o.token })
    // staff creates an event with money in the body, then tries to change money on his own event
    const evBody = JSON.parse(JSON.stringify(evT))
    for (const k of STRIP) delete evBody[k]
    const se = await raw('POST', '/data/menuEvents', { token: st.token, body: { ...evBody, name: 'D2 אירוע צוות', pricePerGuest: 999, labour: [{ roleKey: 'k', roleName: 'שף', count: 1, rate: 777, unit: 'event' }], extraCosts: { amount: 555 } } })
    rec('staff', 'POST /data/menuEvents with price, pay rate and extra cost in the body', se, 'info', 'staff creates an event')
    if (se.status < 300) {
      const ownerView = (await raw('GET', `/data/menuEvents/${se.data._id}`, { token: o.token })).data
      results.setup.staffEventMoneyKept = `pricePerGuest=${ownerView.pricePerGuest}, labour=${JSON.stringify(ownerView.labour)}, extraCosts=${JSON.stringify(ownerView.extraCosts)}`
      rec('staff', 'PUT price on his OWN event (money edit)', await raw('PUT', `/data/menuEvents/${se.data._id}`, { token: st.token, body: { pricePerGuest: 1 } }), 'refuse', 'money on own event')
      rec('staff', 'PUT pay rates on his OWN event', await raw('PUT', `/data/menuEvents/${se.data._id}`, { token: st.token, body: { labour: [{ roleKey: 'k', roleName: 'שף', count: 1, rate: 1, unit: 'event' }] } }), 'refuse', 'money on own event')
      rec('staff', 'PUT /events/<own>/stage (own event)', await raw('PUT', `/events/${se.data._id}/stage`, { token: st.token, body: { stage: 'quote_sent' } }), 'allow', 'own event stage')
      rec('staff', 'DELETE own event permanently', await raw('DELETE', `/data/menuEvents/${se.data._id}?permanent=true`, { token: st.token }), 'info', 'own event')
    }
  }

  // ---- G. receiving, stock, waste: staff creates; money fields in the body
  {
    // a receivable order: the owner saves one and marks it sent
    const recv = await raw('POST', '/data/purchaseOrders', { token: o.token, body: { ...state.poTemplate, status: 'sent', sentAt: Date.now() } })
    results.setup.ownerSentOrder = recv.status + ' ' + (recv.status < 300 ? 'ok' : JSON.stringify(recv.data).slice(0, 200))
    if (recv.status < 300) {
      const oid = recv.data._id
      rec('staff', 'POST /receiving with a paid price (money in the body)', await raw('POST', '/receiving', { token: st.token, body: { orderId: oid, lines: [{ lineIndex: 0, receivedQty: 1, paidPrice: 5 }] } }), 'refuse', 'receiving money')
      const plain = await raw('POST', '/receiving', { token: st.token, body: { orderId: oid, lines: [{ lineIndex: 0, receivedQty: 1 }] } })
      rec('staff', 'POST /receiving without money (staff receives goods)', plain, 'allow', 'receiving')
      results.setup.staffReceiptCreditInAnswer = JSON.stringify(plain.data).includes('creditDue') ? 'creditDue present' : 'no creditDue'
      const myReceipts = (await raw('GET', '/data/goodsReceipts', { token: o.token })).data
      const rid = (Array.isArray(myReceipts) ? myReceipts : []).find((x) => x.orderId === oid)?._id
      if (rid) {
        rec('staff', 'POST /receiving/<real receipt>/credit-received (mark a credit as received)', await raw('POST', `/receiving/${rid}/credit-received`, { token: st.token, body: {} }), 'refuse', 'credit on a real receipt')
      } else results.writes.push({ role: 'staff', name: 'POST /receiving/<real receipt>/credit-received', verdict: 'not tested: no receipt found', note: 'plain receipt answer ' + plain.status })
      rec('consultant', 'POST /receiving with a paid price (consultant)', await raw('POST', '/receiving', { token: co.token, body: { orderId: oid, lines: [{ lineIndex: 1, receivedQty: 1, paidPrice: 5 }] } }), 'info', 'receiving money')
    }
    rec('staff', 'POST /receiving/<id>/credit-received', await raw('POST', '/receiving/x/credit-received', { token: st.token, body: {} }), 'refuse', 'credit')
    rec('staff', 'POST /stock/counts (start a count)', await raw('POST', '/stock/counts', { token: st.token, body: {} }), 'info', 'count')
    rec('staff', 'POST /waste (log waste, empty body)', await raw('POST', '/waste', { token: st.token, body: {} }), 'info', 'waste')
    rec('staff', 'POST /prep-sheets (save a prep sheet, empty)', await raw('PUT', `/prep-sheets/event/${state.targets.event}`, { token: st.token, body: {} }), 'info', 'prep sheets')
    rec('staff', 'GET /files/<fake> (money files need editMoney)', await raw('GET', '/files/nonexistent', { token: st.token }), 'info', 'files')
  }
  save()
}

// ---------------------------------------------------------------- removed users
async function removal() {
  results.removal = []
  const R = (name, ok, detail) => { results.removal.push({ name, ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail) }
  const o = await tokenOf('rdd2_owner', PASS)
  // a. removed staff: token stops, login refused, refresh refused
  const team = await raw('GET', '/business/team', { token: o.token })
  let target = (team.data || []).find((u) => u.name === 'rdd2_staff_gone')
  if (!target) { R('staff to remove exists', false, 'rdd2_staff_gone not found in the team list'); save(); return }
  const rl = await raw('POST', '/auth/login', { body: { name: 'rdd2_staff_gone', password: PASS } })
  const tok = rl.data?.token
  const cookie = (rl.setCookie || []).map((c) => c.split(';')[0]).join('; ')
  const before = await raw('GET', '/data/products', { token: tok })
  R('before removal the staff token works', before.status === 200, `status ${before.status}`)
  const del = await raw('DELETE', `/business/team/${target._id || target.id || target.userId}`, { token: o.token })
  R('owner removes the staff user', del.status === 200, `status ${del.status}`)
  await new Promise((r) => setTimeout(r, 22_000)) // the server refreshes its cut-off cache at most every 20 s
  const t0 = Date.now()
  const after = await raw('GET', '/data/products', { token: tok })
  R('old access token is refused after removal', after.status === 401, `status ${after.status} ${after.data?.error ?? ''} (waited 22 s)`)
  const after2 = await raw('PUT', '/data/taxonomyTerms/nonexistent', { token: tok, body: {} })
  R('old token also refused for a write', after2.status === 401, `status ${after2.status}`)
  const l2 = await raw('POST', '/auth/login', { body: { name: 'rdd2_staff_gone', password: PASS } })
  R('sign-in of the removed user fails', l2.status !== 200, `status ${l2.status} ${l2.data?.error ?? ''}`)
  const rf = await raw('POST', '/auth/refresh', { cookie, body: {} })
  R('refresh cookie of the removed user fails', rf.status === 401 || rf.status === 403, `status ${rf.status} ${rf.data?.error ?? ''}`)
  const gone = await raw('GET', '/business/team', { token: o.token })
  R('removed user is gone from the team list', !(gone.data || []).some((u) => u.name === 'rdd2_staff_gone'), '')
  // the name is released: a new staff may reuse it, and the old token must still be dead
  const re = await raw('POST', '/business/team', { token: o.token, body: { name: 'rdd2_staff_gone', password: hashPassword(PASS) } })
  R('the name can be reused by a new staff user', re.status === 201, `status ${re.status}`)
  const after3 = await raw('GET', '/data/products', { token: tok })
  R('the OLD token stays dead after the name is reused', after3.status === 401, `status ${after3.status}`)
  // a2. how long does a removed user's token still work? (no waiting: ask at once, then every 2 s)
  {
    const nm = 'rdd2_win_' + Date.now().toString().slice(-6)
    const add = await raw('POST', '/business/team', { token: o.token, body: { name: nm, password: hashPassword(PASS) } })
    const lg = await raw('POST', '/auth/login', { body: { name: nm, password: PASS } })
    const tk = lg.data?.token
    await raw('GET', '/data/products', { token: tk })
    const id = add.data?._id || add.data?.id || add.data?.userId
    await raw('DELETE', `/business/team/${id}`, { token: o.token })
    const t0 = Date.now()
    let first401 = null
    const samples = []
    for (let i = 0; i < 18; i++) {
      const r = await raw('GET', '/data/products', { token: tk })
      samples.push(r.status)
      if (r.status === 401 && first401 === null) { first401 = Math.round((Date.now() - t0) / 1000); break }
      await new Promise((r2) => setTimeout(r2, 2000))
    }
    results.setup.removedTokenWindowSeconds = first401
    R('a removed user\'s token stops at once or within 20 s (seconds until the first refusal: ' + first401 + ')', first401 !== null && first401 <= 22, 'samples ' + samples.join(','))
  }
  // b. removed consultant: grant removed -> acting token stops
  const cons = await tokenOf('rdd2_consult', PASS, { switchTo: state.bizId })
  const b1 = await raw('GET', '/data/products', { token: cons.token })
  R('consultant token works while granted', b1.status === 200, `status ${b1.status}`)
  const grants = await raw('GET', '/access/grants', { token: o.token })
  const g = (grants.data || []).find((x) => x.name === 'rdd2_consult' || x.userId)
  const gid = g?._id || state.grantId_rdd2
  const rm = await raw('DELETE', `/access/grants/${gid}`, { token: o.token })
  R('the owner removes the consultant grant', rm.status === 200, `status ${rm.status}`)
  const b2 = await raw('GET', '/data/products', { token: cons.token })
  R('consultant acting token refused after the grant is removed', b2.status === 401, `status ${b2.status} ${b2.data?.error ?? ''}`)
  const sw = await raw('POST', '/auth/switch-business', { token: (await tokenOf('rdd2_consult', PASS)).token, body: { businessId: state.bizId } })
  R('consultant cannot switch back in', sw.status === 403, `status ${sw.status} ${sw.data?.error ?? ''}`)
  // put the grant back for later screen checks
  const adm = await login('rd_padmin', pw('rd_padmin'))
  const g2 = await raw('POST', '/access/grants', { token: adm.data.token, body: { businessId: state.bizId, username: 'rdd2_consult' } })
  state.grantId_rdd2 = g2.data?._id
  // c. a removed OWNER cannot be removed; staff cannot remove staff
  const st = await tokenOf('rdd2_staff', PASS)
  R('staff cannot remove a user', (await raw('DELETE', `/business/team/${state.ownerId}`, { token: st.token })).status === 403, '')
  R('owner cannot remove himself', (await raw('DELETE', `/business/team/${state.ownerId}`, { token: o.token })).status === 403, '')
  // d. sign out everywhere kills the token
  const lg = await raw('POST', '/auth/login', { body: { name: 'rdd2_staff', password: PASS } })
  const pre = await raw('GET', '/data/products', { token: lg.data.token })
  await raw('POST', '/auth/logout-all', { token: lg.data.token })
  await new Promise((r) => setTimeout(r, 22_000))
  const post = await raw('GET', '/data/products', { token: lg.data.token })
  R('"sign out everywhere" ends the old token', pre.status === 200 && post.status === 401, `before ${pre.status}, after ${post.status}`)
  save()
}

// ---------------------------------------------------------------- summary
function summary() {
  const lines = ['# D2-02 — roles against the server', '', `Server ${API}; reads: three diary businesses + new business rdd2; writes and removals: rdd2 only.`, '']
  const bad = results.writes.filter((w) => w.verdict === 'ACCEPTED')
  lines.push(`## Writes that a role should be refused but the server accepted (${bad.length})`, '')
  for (const w of bad) lines.push(`- ${w.role}: ${w.name} -> ${w.status} (${w.note})`)
  lines.push('', '## All writes', '', '| role | call | status | error | verdict | note |', '|---|---|---|---|---|---|')
  for (const w of results.writes) lines.push(`| ${w.role} | ${w.name} | ${w.status ?? ''} | ${w.error ?? ''} | ${w.verdict} | ${w.note ?? ''} |`)
  lines.push('', '## Money keys in read answers (staff, per business)', '', '| business | route | staff money keys | owner money keys |', '|---|---|---|---|')
  for (const r of results.reads.filter((x) => x.role === 'staff' && x.status === 200 && x.moneyCount)) {
    const o = results.reads.find((x) => x.business === r.business && x.role === 'owner' && x.path === r.path)
    lines.push(`| ${r.business} | ${r.path} | ${r.money} | ${o?.money ?? ''} |`)
  }
  lines.push('', '## Removed users', '')
  for (const r of results.removal) lines.push(`- ${r.ok ? 'PASS' : 'FAIL'} ${r.name} (${r.detail})`)
  writeFileSync(join(DIR, 'summary.md'), lines.join('\n'))
}

const steps = { setup, reads, writes, removal }
if (phase === 'all') { for (const f of [setup, reads, writes, removal]) await f() } else await steps[phase]()
save()
summary()
log('done', phase)
