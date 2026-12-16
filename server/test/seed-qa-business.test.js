'use strict'
/** Plan 823 - the QA seed: a dry run writes nothing, a write fills the QA user's own business, a second run inserts 0, local only. */

// Runs under `node --test` and under the server's vitest (which defines the globals below).
const nodeTest = globalThis.describe ? null : require('node:test')
const describe = globalThis.describe ?? nodeTest.describe
const it = globalThis.it ?? nodeTest.it
const beforeAll = globalThis.beforeAll ?? nodeTest.before
const afterAll = globalThis.afterAll ?? nodeTest.after
const assert = require('node:assert/strict')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { MongoClient } = require('mongoose').mongo
const { parseArgs, seedQaBusiness } = require('../scripts/seed-qa-business')

const NOW = Date.UTC(2026, 11, 3, 9, 0, 0)
const QA = { _id: 'qa_user_1', name: 'qa-bot', email: 'qa@foodco.invalid', businessId: 'qa_biz_1', businessRole: 'owner', removedAt: null }
const OTHER = { _id: 'other_user', name: 'someone', email: 'o@foodco.invalid', businessId: 'other_biz', businessRole: 'owner', removedAt: null }

let mongod
let client
let db

beforeAll(async () => {
  mongod = await MongoMemoryServer.create()
  client = new MongoClient(mongod.getUri())
  await client.connect()
  db = client.db('qa_seed_test')
  await db.collection('users').insertMany([QA, OTHER])
  await db.collection('businesses').insertMany([
    { _id: 'qa_biz_1', name: 'qa', ownerId: 'qa_user_1', settings: { profitTargetPct: 20, safetyMarginPct: 10, overrunThresholdPct: 10 } },
    { _id: 'other_biz', name: 'other', ownerId: 'other_user' },
  ])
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

describe('seed-qa-business', () => {
  it('refuses Atlas and anything but --target=local', () => {
    assert.throws(() => parseArgs(['node', 's', '--target=atlas']), /local only/)
    assert.throws(() => parseArgs(['node', 's', '--target=local', '--confirm-host=x']), /local only/)
    assert.throws(() => parseArgs(['node', 's']), /--target must be 'local'/)
    assert.deepEqual(parseArgs(['node', 's', '--target=local', '--write']), { write: true, target: 'local' })
  })

  it('a dry run prints the counts it would insert and writes nothing', async () => {
    const { result, lines } = await quiet(() => seedQaBusiness(db, { now: NOW, userName: 'qa-bot' }))
    assert.equal(result.inserted, 0)
    assert.ok(result.wouldInsert > 0)
    assert.ok(lines.includes('would insert 30 products'), lines.join('\n'))
    assert.ok(lines.includes('would insert 4 requests'))
    assert.equal(await db.collection('products').countDocuments(), 0)
    assert.equal(await db.collection('users').countDocuments(), 2)
  })

  it('--write seeds the QA user\'s business; a second run inserts 0', async () => {
    const first = await quiet(() => seedQaBusiness(db, { write: true, now: NOW, userName: 'qa-bot' }))
    assert.ok(first.result.inserted > 100)
    const count = (name, filter = {}) => db.collection(name).countDocuments({ businessId: 'qa_biz_1', ...filter })
    assert.equal(await count('suppliers'), 4)
    assert.equal(await count('products'), 30)
    assert.equal(await count('recipes'), 6)
    assert.equal(await count('dishes'), 10)
    assert.equal(await count('menuEvents'), 12)
    assert.equal(await count('menuEvents', { _id: /^qa_pilot_evt_past_/, stage: 'finished' }), 2)
    assert.equal(await count('requests'), 4)
    assert.deepEqual((await db.collection('requests').distinct('status', { businessId: 'qa_biz_1' })).sort(), ['approved', 'declined', 'new', 'qualified'])
    assert.equal(await count('conversations'), 3)
    assert.equal(await db.collection('notifications').countDocuments({ userId: 'qa_user_1' }), 5)
    assert.equal(await count('users', { businessRole: 'staff' }), 2)
    assert.equal(await db.collection('products').countDocuments({ businessId: { $ne: 'qa_biz_1' } }), 0)
    assert.equal(await db.collection('products').countDocuments({ _id: /^demo_/ }), 0)

    // Plan 876: the pilot demo set, the unset business fields, and nothing else changed
    assert.equal(await count('invoices'), 8)
    // Plan 881: the new demo rows
    assert.equal(await count('invoices', { isCreditNote: true }), 1)
    assert.equal(await count('products', { 'pendingUnits.0': { $exists: true } }), 1)
    assert.equal(await count('products', { 'purchaseOptions.barcode': { $exists: true } }), 1)
    assert.equal(await count('monthPlans'), 2)
    assert.equal(await count('menuDishes'), 7)
    assert.equal(await count('menuDishes', { name: 'פילה סלמון בגריל', 'costSnapshot.cost': 17.2 }), 1)
    assert.equal(await count('purchaseOrders'), 3)
    assert.equal(await count('equipment'), 4)
    assert.equal(await count('menuImports'), 1)
    assert.equal(await db.collection('invoices').countDocuments({ _id: /^qa_pilot_/ }), 8)
    // Plan 887: a public page, two counts with what happened between them, crew, a production unit
    const profile = await db.collection('frontDeskProfiles').findOne({ businessId: 'qa_biz_1' })
    assert.deepEqual([profile.slug, profile.status], ['qa-catering', 'pilot'])
    for (const kind of ['table', 'event', 'tasting', 'consultation']) assert.equal(profile.requestKinds[kind].enabled, true, kind)
    assert.equal(await count('stockCounts', { status: 'final' }), 2)
    assert.equal(await count('stockMovements', { kind: 'receipt' }), 2)
    assert.equal(await count('wasteEntries', { voidedAt: { $exists: false } }), 2)
    assert.equal(await count('dishSalesDays'), 7)
    assert.equal(await count('productionUnits'), 1)
    assert.equal(await count('menuEvents', { 'labour.0': { $exists: true } }), 2)
    assert.equal((await db.collection('menuEvents').findOne({ _id: 'qa_evt_wedding' })).crew.length, 8)
    const biz = await db.collection('businesses').findOne({ _id: 'qa_biz_1' })
    assert.ok(biz.modules.includes('monthly_plan') && biz.modules.includes('dish_analysis'))
    assert.equal(biz.settings.dealerType, 'murshe')
    assert.equal(biz.settings.vatRatePct, 18)
    assert.equal(biz.settings.profitTargetPct, 20)
    assert.equal(biz.settings.deliveryCommission, undefined)
    // Plan 909: no role rates on the QA business, so the crew card's no-roles hint shows.
    assert.equal(biz.settings.labourRates, undefined)
    assert.deepEqual(await db.collection('businesses').findOne({ _id: 'other_biz' }), { _id: 'other_biz', name: 'other', ownerId: 'other_user' })
    assert.equal((await db.collection('users').findOne({ _id: 'qa_team_1' })).passwordHash, null)
    const recipesBefore = JSON.stringify(await db.collection('recipes').find().sort({ _id: 1 }).toArray())
    const bizBefore = JSON.stringify(biz)

    const second = await quiet(() => seedQaBusiness(db, { write: true, now: NOW, userName: 'qa-bot' }))
    assert.equal(second.result.inserted, 0)
    assert.ok(second.lines.includes('already seeded'))
    assert.equal(JSON.stringify(await db.collection('recipes').find().sort({ _id: 1 }).toArray()), recipesBefore)
    assert.equal(JSON.stringify(await db.collection('businesses').findOne({ _id: 'qa_biz_1' })), bizBefore)
  })

  it('plan 909: role rates stored by an older run are removed; this month\'s AI use starts from zero', async () => {
    await db.collection('businesses').updateOne({ _id: 'qa_biz_1' }, { $set: { 'settings.labourRates': [{ key: 'waiter', name: 'מלצר', rate: 45, unit: 'hour' }], aiMonthPeriod: '2026-12', aiMonthUsed: 300 } })
    await db.collection('aiUsage').insertMany([{ businessId: 'qa_biz_1', day: '2026-12-01', totalTokens: 1 }, { businessId: 'other_biz', day: '2026-12-01', totalTokens: 1 }])
    const { lines } = await quiet(() => seedQaBusiness(db, { write: true, now: NOW, userName: 'qa-bot' }))
    const biz = await db.collection('businesses').findOne({ _id: 'qa_biz_1' })
    assert.deepEqual([biz.settings.labourRates, biz.aiMonthUsed, biz.settings.profitTargetPct], [undefined, 0, 20])
    assert.deepEqual(await db.collection('aiUsage').distinct('businessId'), ['other_biz'])
    assert.ok(!lines.includes('already seeded'))
    await db.collection('aiUsage').deleteMany({})
    await db.collection('businesses').updateOne({ _id: 'qa_biz_1' }, { $unset: { aiMonthPeriod: '', aiMonthUsed: '' } })
  })

  it('never changes the QA user or other businesses, and stops when the user is missing', async () => {
    assert.deepEqual(await db.collection('users').findOne({ _id: 'qa_user_1' }), QA)
    assert.deepEqual(await db.collection('users').findOne({ _id: 'other_user' }), OTHER)
    await assert.rejects(() => seedQaBusiness(db, { write: true, now: NOW, userName: 'nobody' }), /not found/)
    await assert.rejects(() => seedQaBusiness(db, { write: true, now: NOW, userName: '' }), /not set/)
  })
})
