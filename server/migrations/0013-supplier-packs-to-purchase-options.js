'use strict';
/**
 * 0013-supplier-packs-to-purchase-options.js - plan 881 (a supplier pack is a purchase unit).
 *
 * For every live product of a business (never the `__master__` catalog) and every source with a `packSize`:
 *   - adds the purchase option { unitSymbol: packUnit || 'pack', conversionRate: packSize, uom: baseUnit,
 *     priceOverride: packPrice, supplierIds: [supplierId] } unless an equal option for that supplier exists;
 *   - unsets `packSize` / `packUnit` / `packPrice` on the source. `sku` and `supplierProductName` stay.
 * Every patched doc is checked with the product schema (`parseV2('products', doc)`); the first invalid doc aborts the
 * run, dry run included (INV-4). Every write is scoped by `_id` and `businessId` (INV-2).
 *
 * Modes (all need --target=local|atlas; Atlas also needs --confirm-host=<member host>):
 *   (default)       dry run: `products with packs: <n>, purchase units to add: <m>`, nothing written.
 *   --write=yes     apply. Needs --backup-dir=<fresh db-backup.js snapshot>. Idempotent: a second run patches 0.
 *                   Records `{ _id: '0013-supplier-packs', appliedAt, patched }` in `migrations`.
 *   --db=<scratch>  (local only) run against a scratch copy; needs no --backup-dir.
 *   --verify=yes    (alone: read-only; with --write=yes: after the write) no live product source holds a `packSize`;
 *                   prints `verify: ok` or `verify: fail <n>` and exits 1 on fail.
 *
 * Usage:
 *   node server/migrations/0013-supplier-packs-to-purchase-options.js --target=local
 *   node server/migrations/0013-supplier-packs-to-purchase-options.js --target=local --write=yes --backup-dir=<folder>
 *   node server/migrations/0013-supplier-packs-to-purchase-options.js --target=local --verify=yes
 *
 * Rollback: restore the --backup-dir snapshot into a scratch DB and copy `sources` and `purchaseOptions` back.
 */

const { parseArgs, connect } = require('./tools/_connect');
const { checkBackup } = require('./0001-v2-schema');
const { parseV2 } = require('../utils/schema-check');

const MIGRATION_ID = '0013-supplier-packs';
const MASTER = '__master__';
const SELECT = {
  deletedAt: { $exists: false },
  businessId: { $nin: [null, MASTER] },
  'sources.packSize': { $exists: true },
};

const isEqualOption = (a, b, supplierId) => a.unitSymbol === b.unitSymbol && a.conversionRate === b.conversionRate
  && a.uom === b.uom && Array.isArray(a.supplierIds) && a.supplierIds.includes(supplierId);

/**
 * Pure: the `sources` and `purchaseOptions` a product needs, or null when no source holds a pack.
 * @returns {{ sources: object[], purchaseOptions: object[], added: number } | null}
 */
function patchFor(product) {
  const options = [...(product.purchaseOptions ?? [])];
  let touched = false;
  let added = 0;
  const sources = (product.sources ?? []).map(source => {
    if (!(source.packSize > 0)) return source;
    touched = true;
    const { packSize, packUnit, packPrice, ...rest } = source;
    const option = {
      unitSymbol: packUnit || 'pack',
      conversionRate: packSize,
      uom: product.baseUnit,
      ...(packPrice > 0 ? { priceOverride: packPrice } : {}),
      ...(source.supplierId ? { supplierIds: [source.supplierId] } : {}),
    };
    if (!options.some(existing => isEqualOption(existing, option, source.supplierId))) {
      options.push(option);
      added += 1;
    }
    return rest;
  });
  return touched ? { sources, purchaseOptions: options, added } : null;
}

const withPacks = db => db.collection('products').find(SELECT).sort({ businessId: 1, _id: 1 }).toArray();

/** Read-only: what the write would do. Throws on the first patched product that fails the schema. */
async function plan(db) {
  const patches = [];
  for (const product of await withPacks(db)) {
    const patch = patchFor(product);
    if (!patch) continue;
    const { added, ...set } = patch;
    const check = parseV2('products', { ...product, ...set });
    if (!check.success) throw new Error(`invalid product ${product._id}: ${JSON.stringify(check.issues)}`);
    patches.push({ _id: product._id, businessId: product.businessId, set, added });
  }
  return { patches };
}

function printPlan(r) {
  const added = r.patches.reduce((sum, p) => sum + p.added, 0);
  console.log(`products with packs: ${r.patches.length}, purchase units to add: ${added}`);
}

async function write(db, args, result) {
  if (args.db === undefined) checkBackup(args);
  const products = db.collection('products');
  let patched = 0;
  for (const p of result.patches) {
    const res = await products.updateOne({ _id: p._id, businessId: p.businessId }, { $set: p.set });
    patched += res.modifiedCount;
  }
  await db.collection('migrations').updateOne(
    { _id: MIGRATION_ID },
    { $set: { appliedAt: new Date(), patched } },
    { upsert: true },
  );
  console.log(`[migrate] done: patched ${patched} products.`);
  return { patched };
}

/** Read-only: no live product of a business still holds a pack on a source. */
async function verify(db) {
  const failing = (await withPacks(db)).filter(p => patchFor(p)).length;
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

module.exports = { plan, printPlan, write, verify, patchFor, MIGRATION_ID };

if (require.main === module) {
  main().catch(err => {
    console.error(err.message);
    process.exit(1);
  });
}
