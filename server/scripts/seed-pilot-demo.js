'use strict';
/**
 * seed-pilot-demo.js - Plan 876.
 *
 * Gives the Human their own demo business on a LOCAL database: «מטבח דמו — פיילוט», an owner `demo-owner` and a staff
 * user `demo-staff`, the plan-575 demo data (ids prefixed `pd_`) and the pilot demo set (invoices, months, menu dishes,
 * sales, orders, equipment, par levels, a count) so every pilot page opens with data. Idempotent: only documents whose
 * `_id` is missing are inserted; par, logistics and the business fields are set only while unset.
 *
 * Local only: `--target=atlas` and `--confirm-host` are refused. Dry run by default: no database is opened, one
 * `SEED_PILOT_DEMO: <collection> <count>` line is printed per collection. `--write` inserts (root script `seed:pilot-demo`).
 * Passwords: DEMO_PILOT_OWNER_PASSWORD / DEMO_PILOT_STAFF_PASSWORD (at least 8 characters) from the environment or
 * server/.env; stored only as a PBKDF2 hash, never printed. A missing one creates that user with no password.
 * Re-run on a new day to keep the two events dated today. Plan 887: the public request page is /book/pilot-catering.
 * Plan 909: every run also stores the counts, receipts, waste and sales days again dated from now, makes the rice sack,
 * its two priced suppliers, the salmon dish's changed cost and the public page true on an older demo database, and
 * starts this month's AI use of the demo business again from zero.
 */

const crypto = require('node:crypto');
const { buildDemoData } = require('./lib/demo-data');
const {
  buildPilotDemo, businessFieldSets, reprefix, applyPatches, writePatches, writeAppends, writeBusinessFields, publicProfile, byCollection,
  insertableProfiles, ensureProfiles, writeEnsures, writeRefresh, resetAiMonth, PILOT_COLLECTIONS,
} = require('./lib/demo-pilot-data');

const PREFIX = 'pd_';
const BUSINESS_ID = 'pd_business';
const OWNER_ID = 'pd_owner';
const STAFF_ID = 'pd_staff';
const BUSINESS_NAME = 'מטבח דמו — פיילוט';
/** Plan 887: the public request page (/book/pilot-catering); `demo-catering` belongs to the plain demo business. */
const PUBLIC_SLUG = 'pilot-catering';
const DAY = 86400000;
const BASE_COLLECTIONS = ['suppliers', 'products', 'recipes', 'dishes', 'venues', 'clients', 'menuEvents', 'usageDays', 'frontDeskProfiles'];
const VALIDATED = new Set([...BASE_COLLECTIONS.filter(n => n !== 'usageDays'), ...PILOT_COLLECTIONS]);

function parseArgs(argv) {
  const args = { write: false };
  for (const arg of argv.slice(2)) {
    if (arg === '--write') { args.write = true; continue; }
    if (arg.startsWith('--confirm-host')) throw new Error('pilot demo seed is local only');
    const m = /^--(target|db)=(.*)$/.exec(arg);
    if (!m) throw new Error(`Unknown argument: ${arg}`);
    args[m[1]] = m[2];
  }
  if (args.target === 'atlas') throw new Error('pilot demo seed is local only');
  if (args.target !== 'local') throw new Error("--target must be 'local'");
  if (args.db !== undefined && !/^[A-Za-z0-9_-]+$/.test(args.db)) throw new Error('--db=<name>: letters, digits, _ and - only');
  return args;
}

/** The stored password form `<saltHex>:<hashHex>` (PBKDF2-SHA-256, 100 000 rounds, 32 bytes), as signup stores it. */
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256');
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

/** The two passwords from the environment; a missing or short one is `undefined` (that user gets no password). */
function passwordsFromEnv(env = process.env) {
  const ok = value => (typeof value === 'string' && value.length >= 8 ? value : undefined);
  return { owner: ok(env.DEMO_PILOT_OWNER_PASSWORD), staff: ok(env.DEMO_PILOT_STAFF_PASSWORD) };
}

function buildPlan({ now, passwords = {} }) {
  const demo = reprefix(buildDemoData({ now, ownerId: OWNER_ID, businessId: BUSINESS_ID, ownerName: 'demo-owner' }), PREFIX);
  demo.frontDeskProfiles = demo.frontDeskProfiles.map(p => publicProfile(p, { slug: PUBLIC_SLUG, displayName: BUSINESS_NAME }));
  const pilot = buildPilotDemo({
    now, ownerId: OWNER_ID, businessId: BUSINESS_ID, prefix: PREFIX, suppliers: demo.suppliers, products: demo.products,
    recipes: demo.recipes, dishes: demo.dishes, events: demo.menuEvents, staffIds: [STAFF_ID],
  });
  const user = (_id, name, email, businessRole, hash) => ({
    _id, name, email, imgUrl: '', role: 'user', passwordHash: hash ?? null, failedAttempts: 0, lockedUntil: null,
    lastSyncedMasterVersion: 0, businessId: BUSINESS_ID, businessRole, isPlatformAdmin: false, removedAt: null, createdAt: now - 30 * DAY,
  });
  const business = {
    _id: BUSINESS_ID, name: BUSINESS_NAME, ownerId: OWNER_ID, createdAt: now - 30 * DAY, internal: true, lastSyncedMasterVersion: 0,
    baseline: { ...demo.baseline, filledAt: now - 29 * DAY }, ...businessFieldSets({}),
  };
  const plan = [
    ['users', [user(OWNER_ID, 'demo-owner', 'demo-owner@foodco.invalid', 'owner', passwords.ownerHash), user(STAFF_ID, 'demo-staff', 'demo-staff@foodco.invalid', 'staff', passwords.staffHash)]],
    ['businesses', [business]],
    ...BASE_COLLECTIONS.map(name => [name, demo[name]]),
    ...PILOT_COLLECTIONS.map(name => [name, pilot[name]]),
  ];
  return { plan, patches: pilot.patches, appends: pilot.appends, ensures: pilot.ensures, refresh: pilot.refresh, business, profiles: demo.frontDeskProfiles };
}

/** Stops with the first document that does not pass its shared schema (INV-4). */
function validatePlan(plan, patches, business) {
  const { parseV2 } = require('../utils/schema-check');
  const { businessSchema } = require('../generated/schemas/entities');
  const patched = applyPatches(byCollection(plan), patches);
  for (const [name, docs] of Object.entries(patched)) {
    if (!VALIDATED.has(name)) continue;
    for (const doc of docs) {
      const result = parseV2(name, doc);
      if (!result.success) {
        const issue = result.issues[0];
        throw new Error(`${name}/${doc._id}: ${issue.path || '(root)'} ${issue.message}`);
      }
    }
  }
  const checked = businessSchema.safeParse(business);
  if (!checked.success) throw new Error(`businesses/${business._id}: ${checked.error.issues[0].path.join('.')} ${checked.error.issues[0].message}`);
}

/** The dry run: validates and prints one `SEED_PILOT_DEMO:` line per collection; opens no database. */
function dryRun({ now = Date.now() } = {}) {
  const { plan, patches, business } = buildPlan({ now });
  validatePlan(plan, patches, business);
  for (const [name, docs] of plan) console.log(`SEED_PILOT_DEMO: ${name} ${docs.length}`);
  console.log('SEED_PILOT_DEMO: dry run, nothing written (add --write)');
  return plan.map(([name, docs]) => [name, docs.length]);
}

async function seedPilotDemo(db, { write = false, now = Date.now(), passwords = {} } = {}) {
  const { plan, patches, appends, ensures, refresh, business, profiles } = buildPlan({
    now,
    passwords: {
      ownerHash: passwords.owner ? hashPassword(passwords.owner) : null,
      staffHash: passwords.staff ? hashPassword(passwords.staff) : null,
    },
  });
  validatePlan(plan, patches, business);
  if (!passwords.owner) console.log('owner secret not set (DEMO_PILOT_OWNER_PASSWORD, 8+ characters): demo-owner is created without a login');
  if (!passwords.staff) console.log('staff secret not set (DEMO_PILOT_STAFF_PASSWORD, 8+ characters): demo-staff is created without a login');

  let inserted = 0;
  let skipped = 0;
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
    }
    console.log(`${write ? 'inserted' : 'would insert'} ${fresh.length} ${name}`);
  }
  const refreshed = await writeRefresh(db, refresh, { write });
  if (refreshed) console.log(`${write ? 're-dated' : 'would re-date'} ${refreshed} counts, receipts, waste and sales days`);
  const patched = (await writePatches(db, patches, { write })) + (await writeAppends(db, appends, { write }))
    + (await writeEnsures(db, ensures, { write })) + (await ensureProfiles(db, profiles, { write }));
  if (patched) console.log(`${write ? 'set' : 'would set'} ${patched} fields (par, logistics, prep items, crew, count lines, rice sack, salmon cost, public page)`);
  const fields = await writeBusinessFields(db, BUSINESS_ID, { write });
  if (fields.length) console.log(`${write ? 'set' : 'would set'} unset business fields: ${fields.join(', ')}`);
  const aiReset = await resetAiMonth(db, BUSINESS_ID, now, { write });
  if (aiReset) console.log(`${write ? 'reset' : 'would reset'} this month's AI use (${aiReset} rows and counters; a running server sees it within a minute)`);
  if (write) console.log(`pilot demo seed: ${inserted} documents inserted, ${skipped} already there - done`);
  else console.log('pilot demo seed: dry run, nothing written (add --write)');
  return { inserted, skipped, patched, refreshed, aiReset };
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.write) { dryRun(); return; }
  const { loadServerEnv, mongoUri } = require('../utils/db-target');
  loadServerEnv('local');
  const { MongoClient } = require('mongoose').mongo;
  const client = new MongoClient(mongoUri('local'), { serverSelectionTimeoutMS: 30000 });
  await client.connect();
  const db = client.db(args.db);
  console.log(`[seed-pilot-demo] database=${db.databaseName}`);
  try {
    await seedPilotDemo(db, { write: true, passwords: passwordsFromEnv() });
  } finally {
    await client.close();
  }
}

module.exports = { parseArgs, buildPlan, dryRun, seedPilotDemo, passwordsFromEnv, BUSINESS_ID, OWNER_ID, STAFF_ID, PUBLIC_SLUG };

if (require.main === module) {
  main().catch((err) => { console.error('[seed-pilot-demo] failed:', err.message); process.exit(1); });
}
