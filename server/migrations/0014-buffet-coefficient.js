'use strict';
/**
 * 0014-buffet-coefficient.js - plan 915 (the shipped buffet style costs 1.1 portions, not 1).
 *
 * Every live `menuType` term with key `buffet_familycc` and `coefficient` exactly 1 (the wrong value migration 0007
 * stamped on a key it did not know) gets 1.1. A term a business typed to another number is never touched.
 * Saved events whose `servingTypeSnapshot` still says `buffet_familycc` / 1 are only listed (ids), never rewritten.
 * Every patched term is checked with `parseV2('taxonomyTerms', doc)`; the first invalid one aborts the run.
 * Every write is scoped by `_id` (INV-2).
 *
 * Modes (all need --target=local|atlas; Atlas also needs --confirm-host=<member host>):
 *   (default)       dry run: prints how many terms it would change and the stale events; nothing written.
 *   --write=yes     apply. Needs --backup-dir=<fresh db-backup.js snapshot>. Idempotent.
 *   --db=<scratch>  (local only) run against a scratch copy; needs no --backup-dir.
 *   --verify=yes    no `buffet_familycc` term still holds 1; prints `verify: ok` or `verify: fail <n>`.
 *
 * Rollback: restore `taxonomyTerms` from the --backup-dir snapshot.
 */

const { parseArgs, connect } = require('./tools/_connect');
const { checkBackup } = require('./0001-v2-schema');
const { parseV2 } = require('../utils/schema-check');

const MIGRATION_ID = '0014-buffet-coefficient';
const KEY = 'buffet_familycc';
const FIXED = 1.1;
const SELECT = { kind: 'menuType', key: KEY, coefficient: 1, deletedAt: { $exists: false } };

/** Read-only: the terms to change and the saved events that keep the old snapshot. */
async function plan(db) {
  const terms = await db.collection('taxonomyTerms').find(SELECT).sort({ _id: 1 }).toArray();
  for (const term of terms) {
    const check = parseV2('taxonomyTerms', { ...term, coefficient: FIXED });
    if (!check.success) throw new Error(`invalid term ${term._id}: ${JSON.stringify(check.issues)}`);
  }
  const events = await db.collection('menuEvents')
    .find({ purgedAt: { $exists: false }, 'servingTypeSnapshot.key': KEY, 'servingTypeSnapshot.coefficient': 1 })
    .project({ _id: 1 }).sort({ _id: 1 }).toArray();
  return { termIds: terms.map(t => t._id), staleEventIds: events.map(e => e._id) };
}

function printPlan(r) {
  console.log(`terms to change: ${r.termIds.length}`);
  console.log(`saved events still holding ${KEY} x 1 (listed, not rewritten): ${r.staleEventIds.length}`
    + (r.staleEventIds.length ? ` ids: ${r.staleEventIds.join(', ')}` : ''));
}

async function write(db, args, result) {
  if (args.db === undefined) checkBackup(args);
  const terms = db.collection('taxonomyTerms');
  let patched = 0;
  for (const _id of result.termIds) {
    const res = await terms.updateOne({ _id, ...SELECT }, { $set: { coefficient: FIXED } });
    patched += res.modifiedCount;
  }
  await db.collection('migrations').updateOne(
    { _id: MIGRATION_ID },
    { $set: { appliedAt: new Date(), patched } },
    { upsert: true },
  );
  console.log(`[migrate] done: patched ${patched} terms.`);
  return { patched };
}

async function verify(db) {
  const failing = await db.collection('taxonomyTerms').countDocuments(SELECT);
  if (failing) {
    console.log(`verify: fail ${failing}`);
    process.exitCode = 1;
    return { ok: false, failing };
  }
  console.log('verify: ok');
  return { ok: true, failing: 0 };
}

async function main() {
  const args = parseArgs(process.argv, { write: 1, verify: 1, 'backup-dir': 1, db: 1, target: 1, 'confirm-host': 1 });
  const { client, db } = await connect(args);
  try {
    const result = await plan(db);
    printPlan(result);
    if (args.write === 'yes') await write(db, args, result);
    else console.log('[migrate] DRY RUN - nothing written.');
    if (args.verify === 'yes') await verify(db);
  } finally {
    await client.close();
  }
}

module.exports = { plan, printPlan, write, verify, MIGRATION_ID };

if (require.main === module) {
  main().catch(err => {
    console.error(err.message);
    process.exit(1);
  });
}
