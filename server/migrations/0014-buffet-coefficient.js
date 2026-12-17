'use strict';
/**
 * 0014-buffet-coefficient.js - plan 915 (the shipped buffet style is costed with its 1.1 multiplier).
 *
 * Sets `coefficient: 1.1` on every `menuType` term with key `buffet_familycc` whose stored coefficient is exactly 1
 * (master catalog and any business). A term a business typed to another number is never touched.
 * Saved events whose `servingTypeSnapshot` still says that key with 1 are listed (count and ids), never rewritten.
 * Every patched term is checked with `parseV2('taxonomyTerms', doc)`; the first invalid one aborts, dry run included.
 *
 * Modes (all need --target=local|atlas; Atlas also needs --confirm-host=<member host>):
 *   (default)       dry run: prints how many terms it would change, writes nothing.
 *   --write=yes     apply. Needs --backup-dir=<fresh db-backup.js snapshot>. Idempotent: a second run changes 0.
 *   --db=<scratch>  (local only) run against a scratch copy; needs no --backup-dir.
 *   --verify=yes    read-only (or after the write): no such term still holds 1; exits 1 on fail.
 *
 * Rollback: restore the --backup-dir snapshot of `taxonomyTerms` into a scratch DB and copy the terms back.
 */

const { parseArgs, connect } = require('./tools/_connect');
const { checkBackup } = require('./0001-v2-schema');
const { parseV2 } = require('../utils/schema-check');

const MIGRATION_ID = '0014-buffet-coefficient';
const KEY = 'buffet_familycc';
const NEW_COEFFICIENT = 1.1;
const SELECT = { kind: 'menuType', key: KEY, coefficient: 1 };

/** Read-only: the terms to change and the saved events whose snapshot still holds the old 1. */
async function plan(db) {
  const terms = await db.collection('taxonomyTerms').find(SELECT).sort({ _id: 1 }).toArray();
  for (const term of terms) {
    const check = parseV2('taxonomyTerms', { ...term, coefficient: NEW_COEFFICIENT });
    if (!check.success) throw new Error(`invalid term ${term._id}: ${JSON.stringify(check.issues)}`);
  }
  const staleEvents = (await db.collection('menuEvents')
    .find({ 'servingTypeSnapshot.key': KEY, 'servingTypeSnapshot.coefficient': 1 })
    .sort({ _id: 1 }).toArray()).map(e => e._id);
  return { terms: terms.map(t => t._id), staleEvents };
}

function printPlan(r) {
  console.log(`terms to change: ${r.terms.length}`);
  console.log(`saved events still holding ${KEY} = 1 (listed, not rewritten): ${r.staleEvents.length}`);
  if (r.staleEvents.length) console.log(`event ids: ${r.staleEvents.join(', ')}`);
}

async function write(db, args, result) {
  if (args.db === undefined) checkBackup(args);
  const terms = db.collection('taxonomyTerms');
  let changed = 0;
  for (const _id of result.terms) {
    const res = await terms.updateOne({ _id, ...SELECT }, { $set: { coefficient: NEW_COEFFICIENT, updatedAt: Date.now() } });
    changed += res.modifiedCount;
  }
  await db.collection('migrations').updateOne(
    { _id: MIGRATION_ID },
    { $set: { appliedAt: new Date(), changed } },
    { upsert: true },
  );
  console.log(`[migrate] done: changed ${changed} terms.`);
  return { changed };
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
