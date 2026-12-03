'use strict';
/**
 * db-restore-business.js — put back ONE business's rows from one backup (plan 793).
 *
 * Usage:
 *   node server/scripts/db-restore-business.js --target=local|atlas --file=<backup.fvbak> --business=<id> --db=<database> [--write]
 *   node server/scripts/db-restore-business.js --target=local|atlas --dir=<old plain snapshot> --business=<id> --db=<database> [--write]
 *   atlas also needs --confirm-host=<cluster host>; writing into the live database also needs --allow-live-db.
 *
 * The passphrase comes only from the environment variable BACKUP_PASSPHRASE.
 * Dry run unless --write. Rows are replaced by _id (upsert); nothing is ever deleted; other businesses are never touched.
 * Prints collection names and counts only — never a URI, a passphrase or a row's content.
 */
const path = require('node:path');
const fs = require('node:fs');
const { parseTarget, loadServerEnv, mongoUri } = require('../utils/db-target');
const { decryptBundle } = require('./lib/backup-crypto');
const { sliceBusiness } = require('./lib/business-slice');

const safe = msg => Object.assign(new Error(msg), { safe: true });

function parseArgs(argv) {
  const args = {};
  for (const arg of argv.slice(2)) {
    if (arg === '--write') { args.write = true; continue; }
    if (arg === '--allow-live-db') { args.allowLiveDb = true; continue; }
    const m = /^--(target|file|dir|business|db|confirm-host)=(.*)$/.exec(arg);
    if (!m) throw safe('Unknown argument');
    args[m[1]] = m[2];
  }
  args.target = parseTarget(argv, { required: true });
  if (!args.file && !args.dir) throw safe('--file=<backup.fvbak> (or --dir=<snapshot folder>) is required');
  if (args.file && args.dir) throw safe('Give --file or --dir, not both');
  if (!args.business) throw safe('--business=<id> is required');
  if (!args.db) throw safe('--db=<database name> is required (a restore never defaults to the live database)');
  return args;
}

function dbNameFromUri(uri) {
  const m = /\/([^/?]+)(\?|$)/.exec(uri.replace(/^mongodb(\+srv)?:\/\//, ''));
  return m ? m[1] : null;
}

function hostsFromUri(uri) {
  const rest = uri.replace(/^mongodb(\+srv)?:\/\//, '');
  const hostPart = rest.slice(rest.lastIndexOf('@') + 1).split(/[/?]/)[0];
  return hostPart.split(',').map(h => h.replace(/:\d+$/, '').toLowerCase());
}

function loadCollections(args) {
  if (args.file) {
    const passphrase = process.env.BACKUP_PASSPHRASE;
    if (!passphrase) throw safe('BACKUP_PASSPHRASE is not set');
    return decryptBundle(fs.readFileSync(path.resolve(args.file)), passphrase).collections;
  }
  const { EJSON } = require('./lib/backup-crypto');
  const dir = path.resolve(args.dir);
  const manifestPath = path.join(dir, '_manifest.json');
  if (!fs.existsSync(manifestPath)) throw safe('No _manifest.json in that folder — is it a db-backup.js snapshot?');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const out = {};
  for (const name of Object.keys(manifest.collections || {})) {
    out[name] = EJSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8'));
  }
  return out;
}

const chunk = (list, size) => {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

async function countByIds(coll, ids) {
  let n = 0;
  for (const part of chunk(ids, 1000)) n += await coll.countDocuments({ _id: { $in: part } });
  return n;
}

async function run(args) {
  loadServerEnv(args.target);
  const uri = mongoUri(args.target);

  if (args.target === 'atlas') {
    if (!args['confirm-host']) throw safe('--target=atlas needs --confirm-host=<the cluster host>');
    if (!hostsFromUri(uri).includes(args['confirm-host'].toLowerCase())) throw safe('--confirm-host does not match the target host');
  }
  const liveDb = process.env.MONGO_URI ? dbNameFromUri(process.env.MONGO_URI) : null;
  const targetUriDb = dbNameFromUri(uri);
  const hitsLive = args.db === liveDb || (args.target === 'atlas' && (targetUriDb === null || args.db === targetUriDb));
  if (args.write && hitsLive && !args.allowLiveDb) {
    throw safe('Refusing to write into the live database. Restore into a scratch database first; add --allow-live-db only after reading the dry run and taking a fresh backup.');
  }

  const collections = loadCollections(args);
  if (!(collections.businesses || []).some(b => b && String(b._id) === args.business)) {
    throw safe('business not found in this backup');
  }
  const { rows, skipped } = sliceBusiness(collections, args.business);

  const { MongoClient } = require('mongoose').mongo;
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 30000 });
  await client.connect();
  let mismatches = 0;
  try {
    const db = client.db(args.db);
    for (const [name, docs] of Object.entries(rows)) {
      if (docs.length === 0) continue;
      const ids = docs.map(d => d._id);
      const existing = await countByIds(db.collection(name), ids);
      console.log(`${name}: ${docs.length} in backup, ${existing} already in target`);
      if (!args.write) continue;
      for (const part of chunk(docs, 500)) {
        await db.collection(name).bulkWrite(
          part.map(d => ({ replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } })),
          { ordered: false }
        );
      }
      const after = await countByIds(db.collection(name), ids);
      const ok = after === docs.length;
      if (!ok) mismatches += 1;
      console.log(`${name}: ${ok ? 'OK' : 'MISMATCH'} (${after} of ${docs.length})`);
    }
  } finally {
    await client.close();
  }
  for (const s of skipped) console.log(`skipped ${s.name}: ${s.reason}`);
  if (!args.write) console.log('DRY RUN — nothing written. Add --write to restore.');
  if (mismatches > 0) throw safe(`${mismatches} collection(s) did not match after the restore`);
}

if (require.main === module) {
  let args;
  try {
    args = parseArgs(process.argv);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
  run(args).catch(err => {
    console.error(err.safe ? err.message : `Restore failed (${err.name})`);
    process.exit(1);
  });
}

module.exports = { parseArgs, hostsFromUri, dbNameFromUri };
