'use strict';
/**
 * seed-qa-business.js - Plan 823.
 *
 * Gives the QA test account (ORCH_QA_USER, else QA_USER; from the environment or the checkout's .env files) the demo
 * business's data in its OWN business, so `[ui]` specs see real lists: 4 suppliers, 30 products, 6 preparations,
 * 10 dishes, venues, clients, 7 events (the plan-575 demo data, ids prefixed `qa_`), plus 4 requests, 3 inbox
 * conversations, 5 price alerts and 2 team members. Idempotent: only documents whose `_id` is missing are inserted.
 * Plan 909: every run also re-dates the demo counts, receipts, waste and sales days, makes the rice sack, the salmon
 * dish's changed cost and the public page true on older documents, leaves the business with no role rates (the crew
 * card's no-roles hint) and starts this month's AI use of the QA business again from zero. A second run on the same
 * day changes nothing.
 *
 * Local only: `--target=atlas` and `--confirm-host` are refused. Dry run by default (writes nothing); `--write` inserts.
 * Run it through the root package script `seed:qa`. No credential is printed; the QA user is matched by name or email.
 */

const { buildDemoData } = require('./lib/demo-data');
const { buildQaExtras } = require('./lib/demo-qa-extras');
const {
  buildPilotDemo, applyPatches, writePatches, writeAppends, writeBusinessFields, publicProfile, byCollection, insertableProfiles, PILOT_COLLECTIONS,
  ensureProfiles, writeEnsures, writeRefresh, resetAiMonth,
} = require('./lib/demo-pilot-data');

const DEMO_COLLECTIONS = ['suppliers', 'products', 'recipes', 'dishes', 'venues', 'clients', 'menuEvents', 'usageDays', 'frontDeskProfiles'];
const VALIDATED = new Set(['suppliers', 'products', 'recipes', 'dishes', 'venues', 'clients', 'menuEvents', 'frontDeskProfiles', 'requests', 'conversations', 'messages', 'notifications', ...PILOT_COLLECTIONS]);
/** Plan 887: the QA business's public request page; the slug index is global, so it differs from the demo ones. */
const PUBLIC_SLUG = 'qa-catering';

function parseArgs(argv) {
  const args = { write: false };
  for (const arg of argv.slice(2)) {
    if (arg === '--write') { args.write = true; continue; }
    if (arg.startsWith('--confirm-host')) throw new Error('QA seed is local only');
    const m = /^--(target|db)=(.*)$/.exec(arg);
    if (!m) throw new Error(`Unknown argument: ${arg}`);
    args[m[1]] = m[2];
  }
  if (args.target === 'atlas') throw new Error('QA seed is local only');
  if (args.target !== 'local') throw new Error("--target must be 'local'");
  if (args.db !== undefined && !/^[A-Za-z0-9_-]+$/.test(args.db)) throw new Error('--db=<name>: letters, digits, _ and - only');
  return args;
}

/** Every string that starts with `demo_` starts with `qa_` instead, so the QA data never clashes with the demo business. */
function reprefix(value) {
  if (typeof value === 'string') return value.startsWith('demo_') ? `qa_${value.slice(5)}` : value;
  if (Array.isArray(value)) return value.map(reprefix);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, reprefix(v)]));
  return value;
}

/** The QA login name: ORCH_QA_USER, else QA_USER; environment first, then the checkout's .env and server/.env. */
function qaUserName(env = process.env) {
  if (env.ORCH_QA_USER || env.QA_USER) return env.ORCH_QA_USER || env.QA_USER;
  const fs = require('node:fs');
  const path = require('node:path');
  for (const file of [path.join(__dirname, '..', '..', '.env'), path.join(__dirname, '..', '.env')]) {
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const m = /^\s*ORCH_QA_USER\s*=\s*(.*)$/m.exec(text) || /^\s*QA_USER\s*=\s*(.*)$/m.exec(text);
    if (m && m[1].trim()) return m[1].trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  return '';
}

function validateAll(parseV2, docsByName) {
  for (const [name, docs] of Object.entries(docsByName)) {
    if (!VALIDATED.has(name)) continue;
    for (const doc of docs) {
      const result = parseV2(name, doc);
      if (!result.success) {
        const issue = result.issues[0];
        throw new Error(`${name}/${doc._id}: ${issue.path || '(root)'} ${issue.message}`);
      }
    }
  }
}

async function seedQaBusiness(db, { write = false, now = Date.now(), userName } = {}) {
  if (!userName) throw new Error('QA user not set (ORCH_QA_USER or QA_USER)');
  const user = await db.collection('users').findOne({ $or: [{ name: userName }, { email: userName }], removedAt: null });
  if (!user) throw new Error('QA user not found in this database (sign in once on this slot first)');
  if (!user.businessId) throw new Error('QA user has no business yet');
  const { parseV2 } = require('../utils/schema-check');
  const businessId = user.businessId;
  const ownerId = String(user._id);

  const demo = reprefix(buildDemoData({ now, ownerId, businessId, ownerName: user.name }));
  demo.frontDeskProfiles = demo.frontDeskProfiles.map(p => publicProfile(p, { slug: PUBLIC_SLUG, displayName: 'קייטרינג QA' }));
  const extras = buildQaExtras({
    now, ownerId, businessId, clients: demo.clients, products: demo.products, suppliers: demo.suppliers,
  });
  const pilot = buildPilotDemo({
    now, ownerId, businessId, prefix: 'qa_', suppliers: demo.suppliers, products: demo.products, recipes: demo.recipes,
    dishes: demo.dishes, events: demo.menuEvents, ownerName: user.name,
  });
  const plan = [
    ...DEMO_COLLECTIONS.map(name => [name, demo[name]]),
    ['requests', extras.requests], ['conversations', extras.conversations], ['messages', extras.messages],
    ['notifications', extras.notifications], ['users', extras.teamMembers],
    ...PILOT_COLLECTIONS.map(name => [name, pilot[name]]),
  ];
  validateAll(parseV2, applyPatches(byCollection(plan), pilot.patches));

  let inserted = 0;
  let skipped = 0;
  let wouldInsert = 0;
  for (const [name, docs] of plan) {
    const col = db.collection(name);
    const have = new Set((await col.find({ _id: { $in: docs.map(d => d._id) } }, { projection: { _id: 1 } }).toArray()).map(d => d._id));
    let fresh = docs.filter(d => !have.has(d._id));
    if (name === 'frontDeskProfiles') fresh = await insertableProfiles(db, fresh);
    skipped += docs.length - fresh.length;
    if (fresh.length === 0) continue;
    if (write) {
      await col.insertMany(fresh, { ordered: true });
      inserted += fresh.length;
    } else {
      wouldInsert += fresh.length;
    }
    console.log(`${write ? 'inserted' : 'would insert'} ${fresh.length} ${name}`);
  }
  // Plan 876: par, logistics and prep items land on seeded documents, and the business gets its modules and VAT - each only while unset.
  const refreshed = await writeRefresh(db, pilot.refresh, { write });
  if (refreshed) console.log(`${write ? 're-dated' : 'would re-date'} ${refreshed} counts, receipts, waste and sales days`);
  const patched = (await writePatches(db, pilot.patches, { write })) + (await writeAppends(db, pilot.appends, { write }))
    + (await writeEnsures(db, pilot.ensures, { write })) + (await ensureProfiles(db, demo.frontDeskProfiles, { write }));
  if (patched) console.log(`${write ? 'set' : 'would set'} ${patched} fields (par, logistics, prep items, crew, count lines, rice sack, salmon cost, public page) on seeded documents`);
  // Plan 909: the QA business has no role rates, so the crew card's no-roles hint shows (the pilot business keeps its rates).
  const fields = await writeBusinessFields(db, businessId, { write, roles: false });
  if (fields.length) console.log(`${write ? 'set' : 'would set'} business fields: ${fields.join(', ')}`);
  const aiReset = await resetAiMonth(db, businessId, now, { write });
  if (aiReset) console.log(`${write ? 'reset' : 'would reset'} this month's AI use (${aiReset} rows and counters; a running server sees it within a minute)`);
  const changed = refreshed + patched + fields.length + aiReset;
  if (!write) wouldInsert += changed;
  if (wouldInsert === 0 && inserted === 0 && changed === 0) console.log('already seeded');
  else if (write) console.log(`qa seed: ${inserted} documents inserted, ${skipped} already there - done`);
  else console.log('qa seed: new documents found (dry run, nothing written; add --write)');
  return { inserted, skipped, wouldInsert };
}

async function main() {
  const args = parseArgs(process.argv);
  const { loadServerEnv } = require('../utils/db-target');
  loadServerEnv('local');
  const userName = qaUserName();
  const { MongoClient } = require('mongoose').mongo;
  const { mongoUri } = require('../utils/db-target');
  const client = new MongoClient(mongoUri('local'), { serverSelectionTimeoutMS: 30000 });
  await client.connect();
  const db = client.db(args.db);
  console.log(`[seed-qa] database=${db.databaseName}`);
  try {
    await seedQaBusiness(db, { write: args.write, userName });
  } finally {
    await client.close();
  }
}

module.exports = { parseArgs, reprefix, qaUserName, seedQaBusiness };

if (require.main === module) {
  main().catch((err) => { console.error('[seed-qa-business] failed:', err.message); process.exit(1); });
}
