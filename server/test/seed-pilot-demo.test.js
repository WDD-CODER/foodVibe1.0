'use strict'
/** Plan 876 - the pilot demo seed: schema-valid documents, a second run inserts 0, the CLI dry run and the Atlas refusal. */

// Runs under `node --test` and under the server's vitest (which defines the globals below).
const nodeTest = globalThis.describe ? null : require('node:test')
const describe = globalThis.describe ?? nodeTest.describe
const it = globalThis.it ?? nodeTest.it
const beforeAll = globalThis.beforeAll ?? nodeTest.before
const afterAll = globalThis.afterAll ?? nodeTest.after
const assert = require('node:assert/strict')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { MongoClient } = require('mongoose').mongo
const { parseArgs, buildPlan, seedPilotDemo, passwordsFromEnv } = require('../scripts/seed-pilot-demo')
const { applyPatches, businessFieldSets, byCollection, isUnset, monthBefore, LABOUR_RATES, PILOT_COLLECTIONS } = require('../scripts/lib/demo-pilot-data')
const { parseV2 } = require('../utils/schema-check')

const NOW = Date.UTC(2026, 11, 3, 9, 0, 0)
const SCRIPT = path.join(__dirname, '..', 'scripts', 'seed-pilot-demo.js')

let mongod
let client
let db

beforeAll(async () => {
  mongod = await MongoMemoryServer.create()
  client = new MongoClient(mongod.getUri())
  await client.connect()
  db = client.db('pilot_seed_test')
}, 60000)

afterAll(async () => {
  await client?.close()
  await mongod?.stop()
})

async function quiet(fn) {
  const lines = []
  const original = console.log
  console.log = (...a) => lines.push(a.join(' '))
  try {
    return { result: await fn(), lines }
  } finally {
    console.log = original
  }
}

describe('pilot demo data', () => {
  it('every document the builder makes passes parseV2 for its collection', () => {
    const { plan, patches } = buildPlan({ now: NOW })
    const byName = byCollection(plan)
    for (const name of PILOT_COLLECTIONS) assert.ok(byName[name].length > 0, `${name} is empty`)
    for (const [collection, docId, fields] of patches) {
      const doc = byName[collection].find(d => d._id === docId)
      assert.ok(doc, `${collection}/${docId} missing`)
      for (const key of Object.keys(fields)) assert.ok(isUnset(doc[key]), `${docId}.${key} is already set`)
    }
    const patched = applyPatches(byName, patches)
    for (const name of [...PILOT_COLLECTIONS, 'products', 'frontDeskProfiles']) {
      for (const doc of patched[name]) {
        const result = parseV2(name, doc)
        assert.ok(result.success, `${name}/${doc._id}: ${JSON.stringify(result.issues[0])}`)
      }
    }
  })

  it('has the shapes the cards need', () => {
    const data = Object.fromEntries(buildPlan({ now: NOW }).plan)
    assert.equal(data.invoices.length, 8)
    assert.equal(data.invoices.filter(i => i.invoiceDate.startsWith('2026-11')).length, 5)
    assert.equal(data.invoices.filter(i => i.invoiceDate.startsWith('2026-12')).length, 3)
    assert.ok(data.invoices.some(i => i.vatIncluded === true))
    assert.ok(data.invoices.some(i => i.supplierTaxId === undefined))
    assert.ok(data.invoices.some(i => i.vatIncluded === false && i.supplierTaxId === undefined))
    assert.ok(data.menuEvents.some(e => e.name === 'דמו — אירוע בלי ציוד' && e.guestCount === 0 && e.sections.every(s => s.items.length === 0)))
    assert.ok(data.equipment.every(e => !e.scalingRule || e.scalingRule.minQuantity === 0))
    // Plan 881: a unit waiting for its amount, a credit note, and a purchase unit with its supplier and barcode.
    assert.ok(data.invoices.some(i => i.lines.some(l => l.result === 'unit_pending')))
    assert.ok(data.invoices.some(i => i.isCreditNote === true && i.total < 0 && i.lines.every(l => l.lineTotal < 0)))
    const products = applyPatches(data, buildPlan({ now: NOW }).patches).products
    assert.ok(products.some(p => p.purchaseOptions.some(o => o.barcode && o.supplierIds.length === 1)))
    assert.ok(products.some(p => p.pendingUnits?.length === 1))
    assert.deepEqual(data.monthPlans.map(m => [m.month, m.status]), [['2026-11', 'open'], ['2026-10', 'closed']])
    assert.deepEqual(data.menuDishes.map(d => d.costSource), ['recipe', 'recipe', 'recipe', 'product', 'typed', 'units', 'components'])
    // Plan 884: only the salmon dish has a stored cost, below its cost today (0.22 kg at 92), so it shows as changed.
    const [changedDish, ...others] = data.menuDishes.filter(d => d.costSnapshot)
    assert.deepEqual([changedDish.name, changedDish.costSnapshot.cost, changedDish.costSnapshot.left, others.length], ['פילה סלמון בגריל', 17.2, 64.16, 0])
    assert.ok(data.dishSalesMonths[0].rows.some(r => r.returned === 2 && r.returnReasons.length === 1))
    assert.deepEqual(data.priceHistory.map(p => p.source), ['manual', 'invoice', 'import'])
    assert.deepEqual(data.purchaseOrders.map(o => o.status), ['sent', 'draft', 'partially_received'])
    assert.equal(data.goodsReceipts[0].creditStatus, 'open')
    assert.equal(data.goodsReceipts[0].orderId, data.purchaseOrders[2]._id)
    assert.equal(data.equipment.length, 4)
    // Plan 880: all dated today but the two finished past events.
    const past = ['evt_past_open', 'evt_past_paid'].map(key => data.menuEvents.find(e => e._id.endsWith(`pilot_${key}`)))
    assert.ok(data.menuEvents.filter(e => !past.includes(e)).every(e => e.eventDate === '2026-12-03'))
    assert.deepEqual(past.map(e => [e.stage, e.eventDate, e.pricing.grossRevenue]), [['finished', '2026-11-28', 10000], ['finished', '2026-11-24', 6000]])
    const paid = e => (e.deposit?.amount ?? 0) + e.payments.filter(p => p.paidDate).reduce((sum, p) => sum + p.amount, 0)
    assert.deepEqual(past.map(e => e.pricing.grossRevenue - paid(e)), [7000, 0])
    assert.ok(past[0].payments[0].dueDate < '2026-12-03')
    assert.equal(data.stockCounts.length, 2)
    // Plan 882: one open menu import - an exact dish name, a close one and a new one; no menu picture.
    const [menu] = data.menuImports
    assert.deepEqual([menu.done, menu.rows.length, menu.sourceFileId], [false, 3, undefined])
    const named = [...data.recipes, ...data.dishes]
    assert.equal(named.find(r => r.nameHebrew === menu.rows[0].name)._id, menu.rows[0].linkedRecipeId)
    assert.equal(named.filter(r => r.nameHebrew.includes(menu.rows[1].name)).length, 3)
    assert.ok(!named.some(r => r.nameHebrew.includes(menu.rows[2].name)))
  })

  describe('plan 887: data for the cards that could not run', () => {
    const DAY = 86400000
    const built = buildPlan({ now: NOW })
    const data = applyPatches(byCollection(built.plan), built.patches)
    const isoDay = at => new Date(at + 2 * 3600000).toISOString().slice(0, 10)

    it('a public request page that takes all four kinds of request', () => {
      const [profile] = data.frontDeskProfiles
      assert.equal(data.frontDeskProfiles.length, 1)
      assert.deepEqual([profile.status, profile.slug, profile.businessId], ['pilot', 'pilot-catering', 'pd_business'])
      for (const kind of ['table', 'event', 'tasting', 'consultation']) assert.equal(profile.requestKinds[kind]?.enabled, true, kind)
    })

    it('two final counts, 9 and 3 days old, with what happened between them', () => {
      const [closing, opening] = [...data.stockCounts].sort((a, b) => b.countedAt - a.countedAt)
      assert.ok(data.stockCounts.every(c => c.status === 'final'))
      assert.ok(NOW - opening.countedAt >= 8 * DAY && Math.round((NOW - closing.countedAt) / DAY) === 3)
      const ids = count => new Set(count.lines.map(l => l.productId))
      const both = [...ids(opening)].filter(p => ids(closing).has(p))
      assert.ok(both.length >= 4, `counted in both: ${both.length}`)
      const between = at => at > opening.countedAt && at < closing.countedAt
      assert.ok(data.stockMovements.length > 0 && data.stockMovements.every(m => m.kind === 'receipt' && between(m.at)))
      assert.ok(data.wasteEntries.length > 0 && data.wasteEntries.every(w => w.voidedAt === undefined && between(w.wastedAt) && w.kind === 'product'))
      const salesDays = data.dishSalesDays.filter(d => d.date >= isoDay(opening.countedAt) && d.date < isoDay(closing.countedAt))
      assert.equal(salesDays.length, 6)
    })

    it('one product counted only in the old count, and it has a par', () => {
      const [closing, opening] = [...data.stockCounts].sort((a, b) => b.countedAt - a.countedAt)
      const onlyOld = opening.lines.filter(l => !closing.lines.some(c => c.productId === l.productId)).map(l => l.productId)
      assert.deepEqual(onlyOld, ['pd_prod_rice'])
      assert.equal(data.products.find(p => p._id === 'pd_prod_rice').par.base, 20)
      assert.ok(!data.stockCounts.some(c => c.lines.some(l => l.productId === 'pd_prod_chickenBreast')))
    })

    it('roles with rates, and a wedding with fewer waiters than planned', () => {
      assert.ok(built.business.settings.labourRates.length >= 3)
      assert.deepEqual(built.business.settings.labourRates, LABOUR_RATES)
      const withLabour = data.menuEvents.filter(e => e.labour?.length)
      assert.equal(withLabour.length, 2)
      const wedding = data.menuEvents.find(e => e._id === 'pd_evt_wedding')
      const count = (lines, role, field) => lines.filter(l => l.roleKey === role).reduce((n, l) => n + (field ? l[field] : 1), 0)
      assert.deepEqual([count(wedding.labour, 'waiter', 'count'), count(wedding.crew, 'waiter')], [8, 5])
      assert.deepEqual([count(wedding.labour, 'cook', 'count'), count(wedding.crew, 'cook')], [3, 3])
    })

    it('one production unit over three events, with a sent snapshot for one supplier', () => {
      const [unit] = data.productionUnits
      assert.equal(data.productionUnits.length, 1)
      assert.equal(unit.eventIds.length, 3)
      assert.ok(unit.eventIds.every(id => data.menuEvents.some(e => e._id === id && !['finished', 'not_closed'].includes(e.stage))))
      assert.deepEqual(Object.keys(unit.sent), ['pd_sup_meat'])
    })
  })

  it('month arithmetic crosses the year', () => {
    assert.equal(monthBefore('2026-01-15', 1), '2025-12')
    assert.equal(monthBefore('2026-02-15', 2), '2025-12')
  })

  it('sets the business fields only while unset', () => {
    assert.deepEqual(Object.keys(businessFieldSets({})).sort(), ['modules', 'settings'])
    assert.deepEqual(businessFieldSets({ modules: ['events', 'monthly_plan', 'dish_analysis'], settings: { dealerType: 'patur', vatRatePct: 17, profitTargetPct: 20, labourRates: [{ key: 'x', name: 'x', rate: 1, unit: 'hour' }] } }), {})
    // Plan 887: roles only while the business has none.
    assert.deepEqual(businessFieldSets({ modules: ['events', 'monthly_plan', 'dish_analysis'], settings: { dealerType: 'patur', vatRatePct: 17, profitTargetPct: 20 } }), { 'settings.labourRates': LABOUR_RATES })
    const only = businessFieldSets({ settings: { profitTargetPct: 20 } })
    assert.equal(only['settings.dealerType'], 'murshe')
    assert.equal(only['settings.vatRatePct'], 18)
    assert.equal(only['settings.deliveryCommission'], undefined)
  })

  it('passwords come from the environment, 8 characters at least', () => {
    assert.deepEqual(passwordsFromEnv({ DEMO_PILOT_OWNER_PASSWORD: 'longenough', DEMO_PILOT_STAFF_PASSWORD: 'short' }), { owner: 'longenough', staff: undefined })
  })
})

const DAY = 86400000

describe('seed-pilot-demo', () => {
  it('refuses Atlas and anything but --target=local', () => {
    assert.throws(() => parseArgs(['node', 's', '--target=atlas']), /local only/)
    assert.throws(() => parseArgs(['node', 's', '--target=local', '--confirm-host=x']), /local only/)
    assert.throws(() => parseArgs(['node', 's']), /--target must be 'local'/)
  })

  it('--write creates the business and both users; a second run inserts 0 and changes nothing', async () => {
    const first = await quiet(() => seedPilotDemo(db, { write: true, now: NOW, passwords: { owner: 'owner-pass-1', staff: 'staff-pass-1' } }))
    assert.ok(first.result.inserted > 100)
    assert.ok(!first.lines.join('\n').includes('owner-pass-1'))
    const owner = await db.collection('users').findOne({ _id: 'pd_owner' })
    const staff = await db.collection('users').findOne({ _id: 'pd_staff' })
    assert.equal(owner.businessRole, 'owner')
    assert.equal(staff.businessRole, 'staff')
    assert.match(owner.passwordHash, /^[0-9a-f]{32}:[0-9a-f]{64}$/)
    const business = await db.collection('businesses').findOne({ _id: 'pd_business' })
    assert.equal(business.name, 'מטבח דמו — פיילוט')
    assert.ok(business.modules.includes('monthly_plan') && business.modules.includes('dish_analysis'))
    assert.equal(business.settings.dealerType, 'murshe')
    assert.equal(business.settings.deliveryCommission, undefined)
    assert.ok((await db.collection('recipes').findOne({ _id: 'pd_rec_marinade' })).par.base > 0)
    assert.ok((await db.collection('dishes').findOne({ _id: 'pd_dish_beefRib' })).logistics.baseline.length > 0)
    assert.equal(await db.collection('products').countDocuments({ businessId: { $ne: 'pd_business' } }), 0)
    // Plan 887
    const profile = await db.collection('frontDeskProfiles').findOne({ businessId: 'pd_business' })
    assert.deepEqual([profile.slug, profile.status], ['pilot-catering', 'pilot'])
    assert.equal(await db.collection('stockCounts').countDocuments({ businessId: 'pd_business', status: 'final' }), 2)
    assert.equal(await db.collection('productionUnits').countDocuments({ businessId: 'pd_business' }), 1)
    assert.equal((await db.collection('menuEvents').findOne({ _id: 'pd_evt_wedding' })).crew.length, 8)
    assert.equal(business.settings.labourRates.length, 3)

    const before = JSON.stringify(await db.collection('recipes').find().sort({ _id: 1 }).toArray())
    const second = await quiet(() => seedPilotDemo(db, { write: true, now: NOW, passwords: { owner: 'other-pass-22' } }))
    assert.equal(second.result.inserted, 0)
    assert.equal(second.result.patched, 0)
    assert.equal(second.result.refreshed, 0)
    assert.equal(JSON.stringify(await db.collection('recipes').find().sort({ _id: 1 }).toArray()), before)
    assert.equal((await db.collection('users').findOne({ _id: 'pd_owner' })).passwordHash, owner.passwordHash)
  })

  it('plan 887: a closing count seeded before with two lines gets the lines it lacks, once', async () => {
    const scratch = client.db('pilot_seed_old_count')
    const old = buildPlan({ now: NOW }).plan.find(([name]) => name === 'stockCounts')[1].find(c => c._id === 'pd_pilot_count_1')
    await scratch.collection('stockCounts').insertOne({ ...old, lines: old.lines.slice(0, 2) })
    const first = await quiet(() => seedPilotDemo(scratch, { write: true, now: NOW }))
    assert.equal((await scratch.collection('stockCounts').findOne({ _id: 'pd_pilot_count_1' })).lines.length, old.lines.length)
    assert.ok(first.result.refreshed >= 1)
    const second = await quiet(() => seedPilotDemo(scratch, { write: true, now: NOW }))
    assert.deepEqual([second.result.patched, second.result.refreshed], [0, 0])
  })

  it('plan 909: a business that already has a front desk profile keeps it, with the pilot slug and all four kinds', async () => {
    const scratch = client.db('pilot_seed_own_profile')
    await scratch.collection('frontDeskProfiles').insertOne({ _id: 'own', businessId: 'pd_business', slug: 'my-own', status: 'draft', displayName: 'שלי' })
    await quiet(() => seedPilotDemo(scratch, { write: true, now: NOW }))
    const profiles = await scratch.collection('frontDeskProfiles').find().toArray()
    assert.deepEqual(profiles.map(p => [p._id, p.slug, p.status, p.displayName]), [['own', 'pilot-catering', 'pilot', 'שלי']])
    for (const kind of ['table', 'event', 'tasting', 'consultation']) assert.equal(profiles[0].requestKinds[kind].enabled, true, kind)
  })

  it('plan 909: a slug held by another business is left to it', async () => {
    const scratch = client.db('pilot_seed_taken_slug')
    await scratch.collection('frontDeskProfiles').insertMany([
      { _id: 'own', businessId: 'pd_business', slug: 'my-own', status: 'active' },
      { _id: 'theirs', businessId: 'other', slug: 'pilot-catering', status: 'active' },
    ])
    const { lines } = await quiet(() => seedPilotDemo(scratch, { write: true, now: NOW }))
    assert.equal((await scratch.collection('frontDeskProfiles').findOne({ _id: 'own' })).slug, 'my-own')
    assert.equal((await scratch.collection('frontDeskProfiles').findOne({ _id: 'theirs' })).businessId, 'other')
    assert.ok(lines.some(l => l.includes('belongs to another business')))
  })

  it('plan 909: a run nine days later re-dates the counts, receipts, waste and sales days, and removes the old sales days', async () => {
    const scratch = client.db('pilot_seed_redate')
    await quiet(() => seedPilotDemo(scratch, { write: true, now: NOW }))
    const later = NOW + 9 * DAY
    const run = await quiet(() => seedPilotDemo(scratch, { write: true, now: later }))
    assert.ok(run.result.refreshed > 0)
    const counts = await scratch.collection('stockCounts').find({ businessId: 'pd_business' }).sort({ countedAt: -1 }).toArray()
    assert.deepEqual(counts.map(c => Math.round((later - c.countedAt) / DAY)), [3, 9])
    const between = at => at > counts[1].countedAt && at < counts[0].countedAt
    assert.ok((await scratch.collection('stockMovements').find({ businessId: 'pd_business' }).toArray()).every(m => between(m.at)))
    assert.ok((await scratch.collection('wasteEntries').find({ businessId: 'pd_business' }).toArray()).every(w => between(w.wastedAt)))
    const days = await scratch.collection('dishSalesDays').find({ businessId: 'pd_business', _id: /salesday_\d{4}-\d{2}-\d{2}$/ }).toArray()
    assert.equal(days.length, 6)
    assert.ok(days.every(d => between(Date.parse(d.date + 'T12:00:00Z'))))
  })

  it('plan 909: an older rice with other units and one supplier gets the sack and both priced suppliers; the salmon dish its changed cost', async () => {
    const scratch = client.db('pilot_seed_old_rice')
    const { plan } = buildPlan({ now: NOW })
    const rice = plan.find(([name]) => name === 'products')[1].find(p => p._id === 'pd_prod_rice')
    const salmonDish = plan.find(([name]) => name === 'menuDishes')[1].find(d => d.costSnapshot)
    await scratch.collection('products').insertOne({ ...rice, sources: rice.sources.slice(0, 1), purchaseOptions: [{ unitSymbol: 'ארגז', conversionRate: 5, uom: 'kg' }] })
    await scratch.collection('menuDishes').insertOne({ ...salmonDish, costSnapshot: { cost: 20.24, left: 61.12, at: NOW } })
    await quiet(() => seedPilotDemo(scratch, { write: true, now: NOW }))
    const stored = await scratch.collection('products').findOne({ _id: 'pd_prod_rice' })
    assert.deepEqual(stored.purchaseOptions.map(o => o.unitSymbol), ['ארגז', 'שק'])
    assert.deepEqual(stored.purchaseOptions[1].supplierIds, ['pd_sup_dry'])
    assert.deepEqual(stored.sources.filter(s => s.price > 0).map(s => s.supplierId), ['pd_sup_dry', 'pd_sup_oil'])
    assert.equal((await scratch.collection('menuDishes').findOne({ _id: salmonDish._id })).costSnapshot.cost, 17.2)
    const again = await quiet(() => seedPilotDemo(scratch, { write: true, now: NOW }))
    assert.equal(again.result.patched, 0)
  })

  it('plan 909: this month\'s AI use of the demo business starts from zero; other businesses and last month keep theirs', async () => {
    const scratch = client.db('pilot_seed_ai_reset')
    await scratch.collection('businesses').insertMany([
      { _id: 'pd_business', name: 'x', ownerId: 'pd_owner', aiMonthPeriod: '2026-12', aiMonthUsed: 300 },
      { _id: 'other', name: 'y', ownerId: 'o', aiMonthPeriod: '2026-12', aiMonthUsed: 300 },
    ])
    await scratch.collection('aiUsage').insertMany([
      { businessId: 'pd_business', day: '2026-12-02', totalTokens: 900000 },
      { businessId: 'pd_business', day: '2026-11-30', totalTokens: 5 },
      { businessId: 'other', day: '2026-12-02', totalTokens: 900000 },
    ])
    const run = await quiet(() => seedPilotDemo(scratch, { write: true, now: NOW }))
    assert.equal(run.result.aiReset, 2)
    assert.deepEqual((await scratch.collection('aiUsage').find().sort({ day: 1 }).toArray()).map(r => [r.businessId, r.day]), [['pd_business', '2026-11-30'], ['other', '2026-12-02']])
    assert.equal((await scratch.collection('businesses').findOne({ _id: 'pd_business' })).aiMonthUsed, 0)
    assert.equal((await scratch.collection('businesses').findOne({ _id: 'other' })).aiMonthUsed, 300)
    assert.equal((await quiet(() => seedPilotDemo(scratch, { write: true, now: NOW }))).result.aiReset, 0)
  })

  it('a missing password creates the user with none and says so', async () => {
    const scratch = client.db('pilot_seed_nopass')
    const { lines } = await quiet(() => seedPilotDemo(scratch, { write: true, now: NOW }))
    assert.equal((await scratch.collection('users').findOne({ _id: 'pd_owner' })).passwordHash, null)
    assert.ok(lines.some(l => l.includes('DEMO_PILOT_OWNER_PASSWORD')))
  })
})

describe('seed-pilot-demo command line', () => {
  it('--target=local is a dry run: one SEED_PILOT_DEMO line per collection, exit 0', () => {
    const run = spawnSync(process.execPath, [SCRIPT, '--target=local'], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const lines = run.stdout.split('\n').filter(l => l.startsWith('SEED_PILOT_DEMO: '))
    for (const name of ['users', 'businesses', 'products', 'invoices', 'monthPlans', 'menuDishes', 'dishSalesMonths', 'priceHistory', 'purchaseOrders', 'goodsReceipts', 'equipment', 'stockCounts', 'menuImports', 'frontDeskProfiles', 'stockMovements', 'wasteEntries', 'productionUnits']) {
      assert.ok(lines.some(l => new RegExp(`^SEED_PILOT_DEMO: ${name} [1-9]\\d*$`).test(l)), `${name}\n${run.stdout}`)
    }
  })

  it('--target=atlas exits 1 and writes nothing', () => {
    const run = spawnSync(process.execPath, [SCRIPT, '--target=atlas', '--write'], { encoding: 'utf8' })
    assert.equal(run.status, 1)
    assert.match(run.stderr, /local only/)
    assert.ok(!run.stdout.includes('SEED_PILOT_DEMO:'))
  })
})
