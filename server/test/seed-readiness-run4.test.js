'use strict'
/** Plan 965 - the run-4 check seed: dry run writes nothing, a write fills two businesses, a second run inserts 0, local only. */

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
const { parseArgs, assertLocalUri, seedReadinessRun4 } = require('../scripts/seed-readiness-run4')
const { parseV2 } = require('../utils/schema-check')

const NOW = Date.UTC(2026, 11, 19, 9, 0, 0)
const SCRIPT = path.join(__dirname, '..', 'scripts', 'seed-readiness-run4.js')
const user = (name, businessId) => ({ _id: `${name}_id`, name, email: `${name}@example.com`, businessId, removedAt: null })
const TARGETS = { foodPct: 30, labourPct: 31, primePct: 61, fixedPct: 20, profitPct: 12 }
const monthPlan = (businessId, month, status) => ({
  _id: `${businessId}_${month}`, schemaVersion: 2, businessId, createdBy: 'u', createdAt: 1, updatedAt: 1, month, status,
  targets: TARGETS, vatRatePct: 17, dealerType: 'murshe', revenue: { plan: 5, actual: 6 }, purchases: { actual: 7 },
})

let mongod
let client
let count = 0

beforeAll(async () => {
  mongod = await MongoMemoryServer.create()
  client = new MongoClient(mongod.getUri())
  await client.connect()
}, 60000)

afterAll(async () => {
  await client?.close()
  await mongod?.stop()
})

/** A fresh database with the two users; `plans` are the restaurant's month plans. */
async function freshDb(plans = [monthPlan('rest_biz', '2026-12', 'closed')]) {
  const db = client.db(`r4_test_${count += 1}`)
  await db.collection('users').insertMany([user('rdct_yael', 'cat_biz'), user('rdrs_owner', 'rest_biz'), user('rdct_yael_912301', 'other_biz')])
  await db.collection('suppliers').insertMany([
    { _id: 'sup_b', businessId: 'cat_biz', nameHebrew: 'ב ספק' },
    { _id: 'sup_a', businessId: 'cat_biz', nameHebrew: 'א ספק' },
    { _id: 'sup_other', businessId: 'other_biz', nameHebrew: 'א אחר' },
  ])
  if (plans.length) await db.collection('monthPlans').insertMany(plans.map(p => ({ ...p })))
  return db
}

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

const run = (db, write = true) => quiet(() => seedReadinessRun4(db, { now: NOW, write }))
const all = (db, name, filter = {}) => db.collection(name).find(filter).sort({ _id: 1 }).toArray()

describe('seed-readiness-run4', () => {
  it('refuses Atlas, --confirm-host, a missing target and a connection string that is not on this machine', () => {
    assert.throws(() => parseArgs(['node', 's', '--target=atlas']), /local only/)
    assert.throws(() => parseArgs(['node', 's', '--target=local', '--confirm-host=x']), /local only/)
    assert.throws(() => parseArgs(['node', 's']), /--target must be 'local'/)
    assert.throws(() => parseArgs(['node', 's', '--target=local', '--db=a.b']), /--db/)
    assert.deepEqual(parseArgs(['node', 's', '--target=local', '--write']), {
      write: true, target: 'local', cateringUser: 'rdct_yael', restaurantUser: 'rdrs_owner',
    })
    for (const uri of ['mongodb+srv://x.mongodb.net', 'mongodb://x.mongodb.net/db', 'mongodb://localhost,x.net/db', 'mongodb://localhost@x.net']) {
      assert.throws(() => assertLocalUri(uri), /local only/, uri)
    }
    for (const uri of ['mongodb://localhost:27017/foodvibe', 'mongodb://127.0.0.1', 'mongodb://user@[::1]:27017/?authSource=admin']) {
      assert.doesNotThrow(() => assertLocalUri(uri), uri)
    }
  })

  it('the command exits 1 for --target=atlas and for a remote connection string, without opening a database', () => {
    const exec = (args, env = {}) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, ...env } })
    for (const result of [
      exec(['--target=atlas']),
      exec(['--target=local', '--write'], { MONGO_LOCAL_URI: 'mongodb+srv://x.mongodb.net' }),
    ]) {
      assert.equal(result.status, 1)
      assert.match(result.stderr, /\[seed-readiness-run4\] failed: readiness run-4 seed is local only/)
    }
  })

  it('a dry run writes nothing and prints a count per collection', async () => {
    const db = await freshDb()
    const { result, lines } = await run(db, false)
    assert.deepEqual(result, { inserted: 0, wouldInsert: 4 })
    assert.ok(lines.includes('SEED_R4: monthPlans 1'))
    assert.ok(lines.includes('SEED_R4: invoices 3'))
    assert.ok(lines.includes('SEED_R4: restaurant dishes with a cost: 0'))
    assert.equal((await all(db, 'invoices')).length, 0)
    assert.equal((await all(db, 'monthPlans')).length, 1)
  })

  it('a write adds the invoice and the credit note, the next open month and the flagged line; a second run adds nothing', async () => {
    const db = await freshDb()
    assert.equal((await run(db)).result.inserted, 4)

    const catering = await all(db, 'invoices', { businessId: 'cat_biz' })
    assert.equal(catering.length, 2)
    const [credit, invoice] = catering
    assert.deepEqual(
      [invoice.invoiceNumber, invoice.invoiceDate, invoice.total, invoice.vatAmount, invoice.vatIncluded, invoice.supplierId],
      ['R4-INV-1', '2026-12-01', 118, 18, true, 'sup_a'],
    )
    assert.deepEqual(invoice.lines.map(l => [l.lineTotal, l.price, l.needsReview, l.result]), [[118, null, false, 'no_price']])
    assert.deepEqual(
      [credit.invoiceNumber, credit.invoiceDate, credit.isCreditNote, credit.total, credit.vatAmount],
      ['R4-CR-1', '2026-12-01', true, -118, -18],
    )
    assert.deepEqual(credit.lines.map(l => l.lineTotal), [-118])

    const next = await db.collection('monthPlans').findOne({ businessId: 'rest_biz', month: '2027-01' })
    assert.equal(next.status, 'open')
    assert.deepEqual([next.targets, next.vatRatePct, next.dealerType], [TARGETS, 17, 'murshe'])
    assert.deepEqual(next.revenue, { plan: null, actual: null })
    assert.equal(next.purchases, undefined)

    const [restaurant] = await all(db, 'invoices', { businessId: 'rest_biz' })
    assert.deepEqual([restaurant.invoiceNumber, restaurant.invoiceDate, restaurant.vatIncluded, restaurant.supplierName],
      ['R4-NR-1', '2027-01-02', false, 'ספק הדגמה — מסעדה'])
    assert.deepEqual(restaurant.lines.map(l => [l.lineTotal, l.needsReview, l.price]), [[85, true, null], [120, false, null]])

    for (const doc of await all(db, 'invoices')) assert.deepEqual(parseV2('invoices', doc).issues, [])
    assert.deepEqual(parseV2('monthPlans', next).issues, [])
    assert.equal((await all(db, 'invoices', { businessId: 'other_biz' })).length, 0)

    const second = await run(db)
    assert.equal(second.result.inserted, 0)
    assert.ok(second.lines.includes('already seeded'))
    assert.equal((await all(db, 'monthPlans')).length, 2)
  })

  it('creates the current month when it has no plan, with the default targets', async () => {
    const db = await freshDb([])
    await run(db)
    const [plan] = await all(db, 'monthPlans')
    assert.deepEqual([plan.month, plan.status, plan.vatRatePct, plan.dealerType], ['2026-12', 'open', 18, 'murshe'])
    assert.deepEqual(plan.targets, { foodPct: 32, labourPct: 33, primePct: 65, fixedPct: 25, profitPct: 10 })
    assert.ok(await db.collection('invoices').findOne({ _id: 'r4_rest_invoice_2026-12' }))
  })

  it('reuses an open month and never changes it', async () => {
    const open = monthPlan('rest_biz', '2026-12', 'open')
    const db = await freshDb([open])
    assert.equal((await run(db)).result.inserted, 3)
    assert.deepEqual(await all(db, 'monthPlans'), [open])
  })

  it('writes nothing when this month and the next are both closed, or a user is missing', async () => {
    const db = await freshDb([monthPlan('rest_biz', '2026-12', 'closed'), monthPlan('rest_biz', '2027-01', 'closed')])
    await assert.rejects(() => run(db), /both closed/)
    await assert.rejects(() => seedReadinessRun4(db, { now: NOW, write: true, cateringUser: 'nobody' }), /--catering-user: user not found/)
    assert.equal((await all(db, 'invoices')).length, 0)
  })
})
