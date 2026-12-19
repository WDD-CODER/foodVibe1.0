'use strict'
/**
 * seed-readiness-run4.js - Plan 965.
 *
 * Gives two existing test businesses the data the run-4 checks need: the catering user's business an invoice and a
 * credit note of the current month, the restaurant user's business an open month with an invoice line waiting for
 * review. Idempotent: only missing documents are inserted, nothing existing is changed.
 *
 * Local only: `--target=atlas`, `--confirm-host` and a connection string that is not on this machine are refused.
 * Dry run by default (writes nothing); `--write` inserts. Prints counts only, never a name, an email or a hash.
 * Run: node server/scripts/seed-readiness-run4.js --target=local [--write]
 */

const { currentMonth, nextMonth, buildCateringDocs, buildMonthPlan, buildRestaurantInvoice } = require('./lib/readiness-run4-data')

const LOCAL_ONLY = 'readiness run-4 seed is local only'
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i

function parseArgs(argv) {
  const args = { write: false, cateringUser: 'rdct_yael', restaurantUser: 'rdrs_owner' }
  const names = { target: 'target', db: 'db', 'catering-user': 'cateringUser', 'restaurant-user': 'restaurantUser' }
  for (const arg of argv.slice(2)) {
    if (arg === '--write') { args.write = true; continue }
    if (arg.startsWith('--confirm-host')) throw new Error(LOCAL_ONLY)
    const m = /^--(target|db|catering-user|restaurant-user)=(.*)$/.exec(arg)
    if (!m) throw new Error(`Unknown argument: ${arg.split('=')[0]}`)
    args[names[m[1]]] = m[2]
  }
  if (args.target === 'atlas') throw new Error(LOCAL_ONLY)
  if (args.target !== 'local') throw new Error("--target must be 'local'")
  if (args.db !== undefined && !/^[A-Za-z0-9_-]+$/.test(args.db)) throw new Error('--db=<name>: letters, digits, _ and - only')
  return args
}

/** Every host of the connection string must be this machine; `mongodb+srv` is never local. */
function assertLocalUri(uri) {
  const m = /^mongodb:\/\/(?:[^@/?]*@)?([^/?]+)/.exec(uri)
  if (!m || !m[1].split(',').every(host => LOCAL_HOST.test(host))) throw new Error(LOCAL_ONLY)
}

async function findUser(db, value, flag) {
  const user = await db.collection('users').findOne({
    $or: [{ name: value }, { email: value }, { email: `${value}@example.com` }],
    removedAt: null,
  })
  if (!user) throw new Error(`${flag}: user not found in this database`)
  if (!user.businessId) throw new Error(`${flag}: user has no business`)
  return { userId: String(user._id), businessId: user.businessId }
}

/** The first live supplier of the business by name, or null. */
async function firstSupplier(db, businessId) {
  const [supplier] = await db.collection('suppliers')
    .find({ businessId, deletedAt: null, purgedAt: null, nameHebrew: { $gt: '' } })
    .sort({ nameHebrew: 1 }).limit(1).toArray()
  return supplier ?? null
}

/** The month the restaurant data goes into, and the month plan to create for it (null when an open one is there). */
async function restaurantMonth(db, { now, businessId, userId }) {
  const plans = db.collection('monthPlans')
  const current = currentMonth(now)
  let month = current
  let plan = await plans.findOne({ businessId, month })
  if (plan && plan.status !== 'open') {
    month = nextMonth(current)
    plan = await plans.findOne({ businessId, month })
    if (plan && plan.status !== 'open') throw new Error('restaurant: this month and the next are both closed')
  }
  if (plan) return { month, newPlan: null }
  const [latestPlan] = await plans.find({ businessId }).sort({ month: -1 }).limit(1).toArray()
  return { month, newPlan: buildMonthPlan({ now, businessId, userId, month, latestPlan }) }
}

async function missing(db, name, docs) {
  const found = await db.collection(name).find({ _id: { $in: docs.map(d => d._id) } }, { projection: { _id: 1 } }).toArray()
  const have = new Set(found.map(d => d._id))
  return docs.filter(d => !have.has(d._id))
}

function validateAll(parseV2, docsByName) {
  for (const [name, docs] of Object.entries(docsByName)) {
    for (const doc of docs) {
      const result = parseV2(name, doc)
      if (!result.success) {
        const issue = result.issues[0]
        throw new Error(`${name}/${doc._id}: ${issue.path || '(root)'} ${issue.message}`)
      }
    }
  }
}

async function seedReadinessRun4(db, { write = false, now = Date.now(), cateringUser = 'rdct_yael', restaurantUser = 'rdrs_owner' } = {}) {
  const { parseV2 } = require('../utils/schema-check')
  // Everything is read and checked before the first write, so a refusal leaves the database as it was.
  const catering = await findUser(db, cateringUser, '--catering-user')
  const restaurant = await findUser(db, restaurantUser, '--restaurant-user')
  const { month, newPlan } = await restaurantMonth(db, { now, ...restaurant })
  const docs = {
    monthPlans: newPlan ? [newPlan] : [],
    invoices: [
      ...buildCateringDocs({ now, ...catering, supplier: await firstSupplier(db, catering.businessId) }),
      buildRestaurantInvoice({ now, ...restaurant, month, supplier: await firstSupplier(db, restaurant.businessId) }),
    ],
  }
  validateAll(parseV2, docs)

  let total = 0
  for (const [name, list] of Object.entries(docs)) {
    const fresh = list.length ? await missing(db, name, list) : []
    if (write && fresh.length) await db.collection(name).insertMany(fresh, { ordered: true })
    total += fresh.length
    console.log(`SEED_R4: ${name} ${fresh.length}`)
  }
  const dishes = await db.collection('menuDishes').countDocuments({
    businessId: restaurant.businessId, deletedAt: null, active: { $ne: false }, costSource: { $ne: 'units' },
  })
  console.log(`SEED_R4: restaurant dishes with a cost: ${dishes}`)

  if (total === 0) console.log('already seeded')
  else if (!write) console.log('dry run, nothing written; add --write')
  return { inserted: write ? total : 0, wouldInsert: write ? 0 : total }
}

async function main() {
  const args = parseArgs(process.argv)
  const { loadServerEnv, mongoUri } = require('../utils/db-target')
  loadServerEnv('local')
  const uri = mongoUri('local')
  assertLocalUri(uri)
  const { MongoClient } = require('mongoose').mongo
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 30000 })
  await client.connect()
  try {
    await seedReadinessRun4(client.db(args.db), args)
  } finally {
    await client.close()
  }
}

module.exports = { parseArgs, assertLocalUri, seedReadinessRun4 }

if (require.main === module) {
  main().catch((err) => { console.error('[seed-readiness-run4] failed:', err.message); process.exit(1) })
}
