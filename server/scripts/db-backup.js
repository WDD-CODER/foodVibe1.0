'use strict';
/**
 * db-backup.js — full JSON snapshot of a target database.
 *
 * Written because `mongodump` is not installed on this machine and the Atlas
 * cluster is on a free tier, which has no point-in-time restore. Before any
 * destructive data operation (a legacy re-import, a bulk repair), take one of
 * these — it is the only way back.
 *
 * Dumps every collection to one JSON file each, using Extended JSON so types
 * (dates, ObjectIds, Decimal128) survive a round trip. Output is written
 * OUTSIDE the repo by default: a snapshot contains real user data and must
 * never be committed.
 *
 * Usage:
 *   node server/scripts/db-backup.js --target=local [--out=DIR]
 *   node server/scripts/db-backup.js --target=atlas [--out=DIR]
 *
 * --target=local|atlas is required; atlas reads server/.env.live.
 *
 * Encrypted mode (plan 793, the nightly workflow): writes ONE .fvbak file, no plain files,
 * and prints only collection names with counts and sizes (the run log is public).
 *   BACKUP_PASSPHRASE=... node server/scripts/db-backup.js --target=atlas --encrypt-to=<file>
 *   BACKUP_PASSPHRASE=... node server/scripts/db-backup.js --verify=<file>   (no database)
 *
 * Restore a single collection with:
 *   node server/scripts/db-restore.js --target=local --file=DIR/RECIPE_LIST.json
 * (or hand the files to mongoimport --jsonArray once the tools are installed).
 */

const path = require('path');
const fs = require('fs');
const { parseTarget, loadServerEnv, mongoUri } = require('../utils/db-target');
require('node:dns').setServers(['8.8.8.8', '8.8.4.4']);

// mongodb is not a direct dependency (pnpm is strict): use the driver mongoose carries.
const { MongoClient } = require('mongoose').mongo;
const { EJSON } = require('./lib/backup-crypto');
const { encryptBundle, decryptBundle, summaryLine } = require('./lib/backup-crypto');

const DEFAULT_OUT_ROOT = path.resolve(__dirname, '..', '..', '..', 'foodvibe-db-backups');

function parseArgs(argv) {
  const args = {};
  for (const arg of argv.slice(2)) {
    if (arg.startsWith('--target=')) continue;
    else if (arg.startsWith('--out=')) args.out = arg.slice('--out='.length);
    else if (arg.startsWith('--encrypt-to=')) args.encryptTo = arg.slice('--encrypt-to='.length);
    else if (arg.startsWith('--verify=')) args.verify = arg.slice('--verify='.length);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (args.verify) {
    if (args.encryptTo || args.out) throw new Error('--verify cannot be combined with --encrypt-to or --out');
    return args;
  }
  if (args.encryptTo && args.out) throw new Error('--encrypt-to cannot be combined with --out');
  args.target = parseTarget(argv, { required: true });
  return args;
}

function passphraseFromEnv() {
  const value = process.env.BACKUP_PASSPHRASE;
  if (!value) throw Object.assign(new Error('BACKUP_PASSPHRASE is not set'), { safe: true });
  return value;
}

/** Decrypt a file and compare it with its manifest. Needs no database. Prints counts only. */
function verifyFile(file) {
  const { manifest, collections } = decryptBundle(fs.readFileSync(path.resolve(file)), passphraseFromEnv());
  const fail = msg => { throw Object.assign(new Error(msg), { safe: true }); };
  let total = 0;
  for (const [name, docs] of Object.entries(collections)) {
    const expected = manifest.collections && manifest.collections[name] ? manifest.collections[name].count : undefined;
    if (expected !== docs.length) fail(`Verify failed: count differs for collection ${name}`);
    total += docs.length;
  }
  const names = manifest.collectionNames || [];
  if (names.length !== Object.keys(collections).length || names.some(n => !(n in collections))) {
    fail('Verify failed: the collection list differs from the manifest');
  }
  if (total !== manifest.totalDocuments) fail('Verify failed: the total differs from the manifest');
  if (total === 0) fail('Verify failed: the backup holds no documents');
  if (!collections.businesses || collections.businesses.length === 0) fail('Verify failed: the businesses collection is empty');
  console.log(`[db-backup] verify OK: ${names.length} collection(s), ${total} document(s)`);
}

async function runEncrypted({ target, encryptTo }) {
  const passphrase = passphraseFromEnv();
  loadServerEnv(target);
  const client = new MongoClient(mongoUri(target), { serverSelectionTimeoutMS: 30000 });
  await client.connect();
  try {
    const db = client.db();
    const names = (await db.listCollections().toArray())
      .map(c => c.name)
      .filter(name => !name.startsWith('system.'))
      .sort();
    const manifest = { target, takenAt: new Date().toISOString(), collections: {} };
    const bundle = { manifest, collections: {} };
    let grandTotal = 0;
    let grandBytes = 0;
    for (const name of names) {
      const docs = await db.collection(name).find({}).toArray();
      const bytes = Buffer.byteLength(EJSON.stringify(docs), 'utf8');
      bundle.collections[name] = docs;
      manifest.collections[name] = { count: docs.length, bytes };
      grandTotal += docs.length;
      grandBytes += bytes;
      console.log(summaryLine(name, docs.length, bytes));
    }
    manifest.totalDocuments = grandTotal;
    if (grandTotal === 0) throw Object.assign(new Error('The dump is empty — nothing to keep'), { safe: true });
    fs.writeFileSync(path.resolve(encryptTo), encryptBundle(bundle, passphrase));
    console.log(summaryLine('TOTAL', grandTotal, grandBytes));
  } finally {
    await client.close();
  }
}

async function run({ target, out }) {
  loadServerEnv(target);
  const uri = mongoUri(target);

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const outDir = path.resolve(out || path.join(DEFAULT_OUT_ROOT, `${target}-${stamp}`));

  const repoRoot = path.resolve(__dirname, '..', '..');
  if (outDir.startsWith(repoRoot + path.sep)) {
    throw new Error(`Refusing to write a snapshot inside the repo (${outDir}) — it contains real data.`);
  }

  console.log(`[db-backup] target: ${target}`);
  console.log(`[db-backup] output: ${outDir}`);

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 30000 });
  await client.connect();
  const db = client.db();
  console.log(`[db-backup] database: ${db.databaseName}`);

  fs.mkdirSync(outDir, { recursive: true });

  // Mongo always lists internal `system.*` namespaces (e.g. `system.views`) alongside
  // real collections, but reading them requires privileges the app DB user doesn't have
  // and they hold no user data — skip them.
  const collections = (await db.listCollections().toArray())
    .map(c => c.name)
    .filter(name => !name.startsWith('system.'))
    .sort();
  const manifest = { target, database: db.databaseName, takenAt: new Date().toISOString(), collections: {} };
  let grandTotal = 0;

  for (const name of collections) {
    const docs = await db.collection(name).find({}).toArray();
    const file = path.join(outDir, `${name}.json`);
    fs.writeFileSync(file, EJSON.stringify(docs, null, 2), 'utf8');
    const bytes = fs.statSync(file).size;
    manifest.collections[name] = { count: docs.length, bytes };
    grandTotal += docs.length;
    console.log(`  ${name.padEnd(26)} ${String(docs.length).padStart(6)} docs  ${(bytes / 1024 / 1024).toFixed(2)} MB`);
  }

  manifest.totalDocuments = grandTotal;
  fs.writeFileSync(path.join(outDir, '_manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

  console.log(`\n[db-backup] ${collections.length} collection(s), ${grandTotal} document(s) written.`);
  console.log(`[db-backup] Snapshot: ${outDir}`);

  await client.close();
}

const encryptedMode = process.argv.some(a => a.startsWith('--encrypt-to=') || a.startsWith('--verify='));
Promise.resolve()
  .then(() => {
    const args = parseArgs(process.argv);
    if (args.verify) return verifyFile(args.verify);
    return args.encryptTo ? runEncrypted(args) : run(args);
  })
  .catch(err => {
    // Encrypted/verify modes run in a public log: only our own messages, never a driver message.
    console.error(encryptedMode && !err.safe ? `Backup failed (${err.name})` : err.message);
    process.exit(1);
  });
