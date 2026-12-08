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
const { applyPatches, businessFieldSets, isUnset, monthBefore, PILOT_COLLECTIONS } = require('../scripts/lib/demo-pilot-data')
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
    const byName = Object.fromEntries(plan)
    for (const name of PILOT_COLLECTIONS) assert.ok(byName[name].length > 0, `${name} is empty`)
    for (const [collection, docId, fields] of patches) {
      const doc = byName[collection].find(d => d._id === docId)
      assert.ok(doc, `${collection}/${docId} missing`)
      for (const key of Object.keys(fields)) assert.ok(isUnset(doc[key]), `${docId}.${key} is already set`)
    }
    const patched = applyPatches(byName, patches)
    for (const name of [...PILOT_COLLECTIONS, 'products']) {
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
    assert.equal(data.stockCounts[0].lines.length, 2)
    // Plan 882: one open menu import - an exact dish name, a close one and a new one; no menu picture.
    const [menu] = data.menuImports
    assert.deepEqual([menu.done, menu.rows.length, menu.sourceFileId], [false, 3, undefined])
    const named = [...data.recipes, ...data.dishes]
    assert.equal(named.find(r => r.nameHebrew === menu.rows[0].name)._id, menu.rows[0].linkedRecipeId)
    assert.equal(named.filter(r => r.nameHebrew.includes(menu.rows[1].name)).length, 3)
    assert.ok(!named.some(r => r.nameHebrew.includes(menu.rows[2].name)))
  })

  it('month arithmetic crosses the year', () => {
    assert.equal(monthBefore('2026-01-15', 1), '2025-12')
    assert.equal(monthBefore('2026-02-15', 2), '2025-12')
  })

  it('sets the business fields only while unset', () => {
    assert.deepEqual(Object.keys(businessFieldSets({})).sort(), ['modules', 'settings'])
    assert.deepEqual(businessFieldSets({ modules: ['events', 'monthly_plan', 'dish_analysis'], settings: { dealerType: 'patur', vatRatePct: 17, profitTargetPct: 20 } }), {})
    const only = businessFieldSets({ settings: { profitTargetPct: 20 } })
    assert.equal(only['settings.dealerType'], 'murshe')
    assert.equal(only['settings.vatRatePct'], 18)
    assert.equal(only['settings.deliveryCommission'], undefined)
  })

  it('passwords come from the environment, 8 characters at least', () => {
    assert.deepEqual(passwordsFromEnv({ DEMO_PILOT_OWNER_PASSWORD: 'longenough', DEMO_PILOT_STAFF_PASSWORD: 'short' }), { owner: 'longenough', staff: undefined })
  })
})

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

    const before = JSON.stringify(await db.collection('recipes').find().sort({ _id: 1 }).toArray())
    const second = await quiet(() => seedPilotDemo(db, { write: true, now: NOW, passwords: { owner: 'other-pass-22' } }))
    assert.equal(second.result.inserted, 0)
    assert.equal(second.result.patched, 0)
    assert.equal(JSON.stringify(await db.collection('recipes').find().sort({ _id: 1 }).toArray()), before)
    assert.equal((await db.collection('users').findOne({ _id: 'pd_owner' })).passwordHash, owner.passwordHash)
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
    for (const name of ['users', 'businesses', 'products', 'invoices', 'monthPlans', 'menuDishes', 'dishSalesMonths', 'priceHistory', 'purchaseOrders', 'goodsReceipts', 'equipment', 'stockCounts', 'menuImports']) {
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
