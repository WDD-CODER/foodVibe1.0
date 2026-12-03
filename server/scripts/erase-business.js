'use strict';
/**
 * erase-business.js - Plan 800 (pilot exit: erase a whole business, terms 12.3).
 *
 * Dry run by default (counts only). --write needs a complete export of the business made in the last 30 days
 * (or --no-export, written into the record) and the business name typed on the terminal (or --confirm-name).
 *   node server/scripts/erase-business.js --target=local|atlas --business=<businessId> [--erase-learned] [--no-export]
 *     [--out=<folder>] [--db=<scratch>] [--confirm-host=<host>] [--confirm-name=<name>] [--write]
 * Atlas: take a backup first (node server/scripts/db-backup.js --target=atlas) and run export-business.js.
 * Writes one line to <out>/deletions.jsonl: no name, e-mail, phone or content. The output never prints a person's data.
 */

const fs = require('fs');
const path = require('path');
const {
  BUSINESS_COLLECTIONS, businessFilter, filterFor, confirmationMatches, resolveOutRoot, checkTargetFlags,
} = require('./lib/business-data');

const DAY_MS = 86_400_000;
const EXPORT_MAX_AGE_DAYS = 30;

const NOT_ERASED = [
  'NOT erased:',
  '- backups and snapshots made earlier (the foodvibe-db-backups folders and any export folder are plain files on this machine: delete them by hand once the owner has confirmed receipt; the Atlas free tier keeps no backups of its own)',
  '- log lines already written to the host\'s log (Render); app_logs rows hold a user id only and expire after 90 days (those of this business\'s users were deleted here)',
  '- what the platform learned, unless --erase-learned was used (promoted shared examples with no business name, the shared invoice name memory and supplier profiles, the numbers-only draft rows; terms 12.3 and 7.3)',
  '- text this business\'s customers sent that left the system (WhatsApp, e-mail)',
  '- data the law requires to be kept',
];

function parseArgs(argv) {
  const args = { write: false, 'erase-learned': false, 'no-export': false };
  for (const arg of argv.slice(2)) {
    if (arg === '--write' || arg === '--erase-learned' || arg === '--no-export') { args[arg.slice(2)] = true; continue; }
    const m = /^--(target|confirm-host|db|business|out|confirm-name)=(.*)$/s.exec(arg);
    if (!m) throw new Error('Unknown argument');
    args[m[1]] = m[2];
  }
  return checkTargetFlags(args);
}

async function loadScope(db, businessId) {
  const users = await db.collection('users').find({ businessId }).project({ _id: 1, removedAt: 1, isPlatformAdmin: 1 }).toArray();
  return { users, userIds: users.map((u) => String(u._id)) };
}

/** Counts only: what an erase would remove, and what it keeps. Reads nothing but counts and the user ids. */
async function planErase(db, businessId) {
  businessFilter(businessId);
  const business = await db.collection('businesses').findOne({ _id: businessId }, { projection: { _id: 1 } });
  if (!business) throw new Error('Unknown business id');
  const { users, userIds } = await loadScope(db, businessId);
  const counts = {};
  for (const name of BUSINESS_COLLECTIONS) {
    counts[name] = await db.collection(name).countDocuments(filterFor(name, businessId, userIds));
  }
  const files = await db.collection('storedFiles').find({ businessId }).project({ bytes: 1 }).toArray();
  return {
    counts,
    users: { live: users.filter((u) => !u.removedAt).length, removed: users.filter((u) => u.removedAt).length },
    grantsInto: await db.collection('businessAccess').countDocuments({ businessId }),
    grantsHeld: userIds.length ? await db.collection('businessAccess').countDocuments({ userId: { $in: userIds }, businessId: { $ne: businessId } }) : 0,
    files: files.length,
    fileBytes: files.reduce((sum, f) => sum + (Number(f.bytes) || 0), 0),
    appLogs: await db.collection('app_logs').countDocuments(filterFor('app_logs', businessId, userIds)),
    platformAdmins: users.filter((u) => u.isPlatformAdmin === true).length,
    userIds,
  };
}

/** The newest export of this business in <root>. Returns { folder } or { reason }. */
function findExport(root, businessId, now) {
  const escaped = businessId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escaped}-\\d{8}-\\d{6}$`);
  let names = [];
  try { names = fs.readdirSync(root).filter((n) => pattern.test(n)).sort().reverse(); } catch { /* no folder yet */ }
  let reason = 'no export of this business found';
  for (const name of names) {
    let manifest;
    try { manifest = JSON.parse(fs.readFileSync(path.join(root, name, 'manifest.json'), 'utf8')); } catch { continue; }
    if (manifest.businessId !== businessId) continue;
    if (manifest.incomplete !== false) { if (reason.startsWith('no export')) reason = 'the newest export is incomplete'; continue; }
    const at = Date.parse(manifest.exportedAt);
    if (!Number.isFinite(at) || now - at > EXPORT_MAX_AGE_DAYS * DAY_MS) { if (reason.startsWith('no export')) reason = `the newest export is older than ${EXPORT_MAX_AGE_DAYS} days`; continue; }
    return { folder: name };
  }
  return { reason };
}

function defaultPrompt() {
  const readline = require('readline');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question('Type the business name to erase it: ', (answer) => { rl.close(); resolve(answer); }));
}

function appendRecord(root, record) {
  fs.mkdirSync(root, { recursive: true });
  fs.appendFileSync(path.join(root, 'deletions.jsonl'), `${JSON.stringify(record)}\n`, 'utf8');
}

function planLines(plan, { eraseLearned }) {
  const lines = ['Would delete:'];
  for (const [name, n] of Object.entries(plan.counts)) lines.push(`${name}: ${n}${name === 'aiDrafts' && !eraseLearned ? ' (reduced to numbers, kept)' : ''}`);
  lines.push(`users: ${plan.users.live} live, ${plan.users.removed} removed`);
  lines.push(`grants into the business: ${plan.grantsInto}`);
  lines.push(`grants its users hold elsewhere: ${plan.grantsHeld}`);
  lines.push(`files: ${plan.files} (${plan.fileBytes} bytes)`);
  lines.push(`app_logs rows of its users: ${plan.appLogs}`);
  lines.push('Kept: the shared master catalog, the shared supplier and name memory, other businesses and their users.');
  if (!eraseLearned) lines.push(`Kept: what the platform learned (use --erase-learned to remove it); aiDrafts reduced to numbers: ${plan.counts.aiDrafts}.`);
  return lines;
}

/**
 * Plans, and with `write` erases. Throws (nothing written) for a refusal. Returns { status, exitCode, counts, lines }.
 * options: { businessId, target, write, eraseLearned, noExport, out, confirmName, prompt, now, getFileStore, log }.
 */
async function runErase(db, options) {
  const { businessId, target = 'local', write = false, eraseLearned = false, noExport = false, out, confirmName, now = Date.now() } = options;
  const getStore = options.getFileStore ?? (() => require('../services/file-store').getFileStore());
  businessFilter(businessId);
  const root = resolveOutRoot(out);
  const plan = await planErase(db, businessId);
  const lines = [];

  const refusals = [];
  if (plan.platformAdmins > 0) refusals.push('a user of this business is a platform admin: take the flag away first (set-platform-admin.js --off)');
  let exportFolder = null;
  if (!noExport) {
    const found = findExport(root, businessId, now);
    if (found.folder) exportFolder = found.folder; else refusals.push(`${found.reason}: run export-business.js first, or pass --no-export`);
  }
  if (!write) {
    lines.push(...planLines(plan, { eraseLearned }));
    for (const r of refusals) lines.push(`A real run would refuse: ${r}`);
    lines.push('Dry run, nothing written; add --write to apply.');
    return { status: 'dry-run', exitCode: 0, counts: plan.counts, lines };
  }
  if (refusals.length) throw new Error(refusals[0]);

  const business = await db.collection('businesses').findOne({ _id: businessId });
  lines.push(`business ${businessId}`);
  const typed = confirmName !== undefined ? confirmName : await (options.prompt ?? defaultPrompt)();
  if (!confirmationMatches(business.name, typed)) throw new Error('The typed name does not match: nothing was erased');

  const counts = {};
  const record = (status, extra = {}) => {
    const entry = {
      at: new Date(now).toISOString(), businessId, target, database: db.databaseName, status, eraseLearned,
      counts, usersDeleted: counts.users ?? 0, filesDeleted: counts.storedFiles ?? 0, exportFolder,
      ...(noExport ? { exportSkipped: true } : {}), ...extra,
    };
    appendRecord(root, entry);
  };

  const { userIds } = await loadScope(db, businessId);
  if (eraseLearned) {
    const learned = await require('../services/business').eraseLearnedData(db, businessId);
    counts.learned = Object.fromEntries(Object.entries(learned).filter(([, v]) => typeof v === 'number'));
  }

  const files = await db.collection('storedFiles').find({ businessId }).toArray();
  const store = files.length ? getStore() : null;
  let failed = 0;
  counts.storedFiles = 0;
  for (const file of files) {
    let gone = false;
    try { gone = !!store && !!(await store.destroy(file)); } catch { gone = false; }
    if (gone) { await db.collection('storedFiles').deleteOne({ _id: file._id }); counts.storedFiles += 1; } else failed += 1;
  }
  if (failed > 0) {
    lines.push(`STOPPED: ${failed} files could not be deleted; nothing else was removed`);
    record('stopped-files');
    return { status: 'stopped-files', exitCode: 1, counts, lines };
  }

  for (const name of BUSINESS_COLLECTIONS) {
    if (name === 'storedFiles') continue;
    const filter = filterFor(name, businessId, userIds);
    if (name === 'aiDrafts' && !eraseLearned) {
      counts[name] = (await db.collection(name).updateMany(filter, { $unset: { input: '', aiDraft: '', saved: '', userId: '', subject: '' } })).modifiedCount;
      continue;
    }
    counts[name] = (await db.collection(name).deleteMany(filter)).deletedCount;
  }
  counts.app_logs = (await db.collection('app_logs').deleteMany(filterFor('app_logs', businessId, userIds))).deletedCount;
  counts.users = (await db.collection('users').deleteMany({ businessId })).deletedCount;
  counts.businesses = (await db.collection('businesses').deleteOne({ _id: businessId })).deletedCount;

  record('complete');
  lines.push(`Erased business ${businessId}.`, ...NOT_ERASED);
  return { status: 'complete', exitCode: 0, counts, lines };
}

/** Runs the CLI. Returns the exit code. `deps.connect` and `deps.prompt` are injected by tests. */
async function main(argv = process.argv, deps = {}) {
  const say = deps.log ?? console.log;
  let args;
  try {
    args = parseArgs(argv);
    resolveOutRoot(args.out);
  } catch (err) {
    console.error('[erase-business] failed:', err.message);
    return 1;
  }
  if (args.target === 'atlas') say('Atlas: take a backup first (node server/scripts/db-backup.js --target=atlas) and run export-business.js.');
  const connect = deps.connect ?? require('../migrations/tools/_connect').connect;
  const { client, db } = await connect({ target: args.target, 'confirm-host': args['confirm-host'], db: args.db });
  try {
    const result = await runErase(db, {
      businessId: args.business, target: args.target, write: args.write, eraseLearned: args['erase-learned'],
      noExport: args['no-export'], out: args.out, confirmName: args['confirm-name'], prompt: deps.prompt,
    });
    for (const line of result.lines) say(line);
    return result.exitCode;
  } catch (err) {
    console.error('[erase-business] failed:', err.message);
    return 1;
  } finally {
    await client.close();
  }
}

module.exports = { parseArgs, planErase, runErase, findExport, main, NOT_ERASED };

if (require.main === module) {
  main().then((code) => process.exit(code), (err) => { console.error('[erase-business] failed:', err.message); process.exit(1); });
}
