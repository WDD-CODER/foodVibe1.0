'use strict';
/**
 * export-business.js - Plan 800 (pilot exit: a complete, secret-free copy of one business, terms 12.2).
 *
 * Writes one JSON file per collection, three CSV files (clients, requests, bookings), the uploaded files and a
 * manifest to <out>/<businessId>-<UTC time>/, outside the repo. Only reads the database.
 *   node server/scripts/export-business.js --target=local|atlas --business=<businessId> [--out=<folder>] [--db=<scratch>] [--confirm-host=<host>]
 * The output never prints a customer name, phone, e-mail or token.
 */

const fs = require('fs');
const path = require('path');
const { EJSON } = require('./lib/backup-crypto');
const {
  BUSINESS_COLLECTIONS, businessFilter, filterFor, stripSecrets, toCsv, resolveOutRoot, utcStamp, checkTargetFlags,
} = require('./lib/business-data');

const NOT_INCLUDED = [
  'app_logs (technical log lines with a user id only, deleted after 90 days)',
  'the shared master catalog and the shared supplier and name memory (not the business\'s data)',
  'other businesses',
];

function parseArgs(argv) {
  const args = {};
  for (const arg of argv.slice(2)) {
    const m = /^--(target|confirm-host|db|business|out)=(.*)$/s.exec(arg);
    if (!m) throw new Error('Unknown argument');
    args[m[1]] = m[2];
  }
  return checkTargetFlags(args);
}

async function defaultDownload(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

const safeExt = (file) => {
  const raw = file.format || String(file.mimeType ?? '').split('/')[1] || 'bin';
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'bin';
};

/**
 * Exports one business. Returns the manifest (and `folder`). Throws (nothing written) for `__master__`, an unknown id
 * or an `--out` inside the repo. `options`: { businessId, target, out, now, download, getFileStore, log }.
 */
async function runExport(db, options) {
  const { businessId, target = 'local', out, now = new Date(), log = () => {} } = options;
  const download = options.download ?? defaultDownload;
  const getStore = options.getFileStore ?? (() => require('../services/file-store').getFileStore());
  businessFilter(businessId);
  const root = resolveOutRoot(out);
  const business = await db.collection('businesses').findOne({ _id: businessId });
  if (!business) throw new Error('Unknown business id');

  const users = await db.collection('users').find({ businessId }).toArray();
  const userIds = users.map((u) => String(u._id));
  const folder = path.join(root, `${businessId}-${utcStamp(now)}`);
  fs.mkdirSync(path.join(folder, 'data'), { recursive: true });
  fs.mkdirSync(path.join(folder, 'csv'), { recursive: true });
  fs.mkdirSync(path.join(folder, 'files'), { recursive: true });

  const counts = {};
  const omitted = {};
  const rowsOf = {};
  const write = async (name, rows, collection) => {
    const clean = rows.map((r) => {
      const { doc, dropped } = stripSecrets(r, collection);
      for (const d of dropped) omitted[d] = (omitted[d] ?? 0) + 1;
      return doc;
    });
    fs.writeFileSync(path.join(folder, 'data', `${name}.json`), EJSON.stringify(clean, { relaxed: true }, 2), 'utf8');
    counts[name] = clean.length;
    rowsOf[name] = clean;
    log(`${name}: ${clean.length}`);
  };

  await write('businesses', [business], 'businesses');
  await write('users', users, 'users');
  for (const name of BUSINESS_COLLECTIONS) {
    const rows = await db.collection(name).find(filterFor(name, businessId, userIds, { grantsHeld: false })).toArray();
    await write(name, rows, name);
  }
  for (const name of ['clients', 'requests', 'bookings']) {
    fs.writeFileSync(path.join(folder, 'csv', `${name}.csv`), toCsv(rowsOf[name]), 'utf8');
  }

  const storedRaw = await db.collection('storedFiles').find({ businessId }).toArray();
  const store = storedRaw.length ? getStore() : null;
  const fileRows = [];
  let downloaded = 0;
  for (const file of storedRaw) {
    const row = { id: file._id, kind: file.kind, mimeType: file.mimeType, bytes: file.bytes, createdAt: file.createdAt };
    try {
      if (!store) throw new Error('file store not configured');
      const buffer = await download(store.url(file, Math.floor(Date.now() / 1000) + 300));
      if (buffer.length !== file.bytes) throw new Error('size mismatch');
      const name = `${file._id}.${safeExt(file)}`;
      fs.writeFileSync(path.join(folder, 'files', name), buffer);
      row.file = name;
      downloaded += 1;
    } catch (err) {
      row.reason = String(err?.message ?? 'download failed').replace(/https?:\/\/\S+/g, 'url');
    }
    fileRows.push(row);
  }
  fs.writeFileSync(path.join(folder, 'files.json'), JSON.stringify(fileRows, null, 2), 'utf8');
  const failed = storedRaw.length - downloaded;
  log(`files: ${downloaded} of ${storedRaw.length}`);

  const manifest = {
    exportedAt: now.toISOString(),
    target,
    database: db.databaseName,
    businessId,
    businessName: business.name ?? '',
    counts,
    files: { listed: storedRaw.length, downloaded, failed },
    omittedFields: omitted,
    notIncluded: NOT_INCLUDED,
    incomplete: failed > 0,
  };
  fs.writeFileSync(path.join(folder, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  return { ...manifest, folder };
}

/** Runs the CLI. Returns the exit code. `deps.connect` is injected by tests. */
async function main(argv = process.argv, deps = {}) {
  const say = deps.log ?? console.log;
  let args;
  try {
    args = parseArgs(argv);
    resolveOutRoot(args.out);
  } catch (err) {
    console.error('[export-business] failed:', err.message);
    return 1;
  }
  const connect = deps.connect ?? require('../migrations/tools/_connect').connect;
  const { client, db } = await connect({ target: args.target, 'confirm-host': args['confirm-host'], db: args.db });
  try {
    const manifest = await runExport(db, { businessId: args.business, target: args.target, out: args.out, log: say });
    say(`folder: ${manifest.folder}`);
    if (manifest.incomplete) {
      say(`INCOMPLETE: ${manifest.files.failed} files missing`);
      return 1;
    }
    return 0;
  } catch (err) {
    console.error('[export-business] failed:', err.message);
    return 1;
  } finally {
    await client.close();
  }
}

module.exports = { parseArgs, runExport, main, NOT_INCLUDED };

if (require.main === module) {
  main().then((code) => process.exit(code), (err) => { console.error('[export-business] failed:', err.message); process.exit(1); });
}
