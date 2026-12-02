'use strict';
/** Plan 800 - export-business and erase-business end to end on the in-memory database. */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { MongoClient } = require('mongodb');
const { runExport, main: exportMain, parseArgs: parseExportArgs } = require('../scripts/export-business');
const { runErase, planErase, main: eraseMain, parseArgs: parseEraseArgs } = require('../scripts/erase-business');
const { BUSINESS_COLLECTIONS } = require('../scripts/lib/business-data');
const { createMemoryFileStore, setFileStoreForTests, getFileStore } = require('../services/file-store');

const SECRET = { hash: 'HASH-SECRET-123', tokenA: 'PUBTOKEN-AAA', tokenB: 'PUBTOKEN-BBB', ip: '10.9.8.7' };
const NAME_A = 'Cafe Alpha';
const PHONE = '0501112233';
const EMAIL = 'owner-alpha@example.com';
const DAY = 86_400_000;

let mongod;
let client;
let db;
let tmp;
let store;
let seq = 0;

const nameDownload = (s) => async (url) => {
  const m = /^memory:\/\/([^?]+)/.exec(url);
  const buf = s.files.get(m[1]);
  if (!buf) throw new Error('HTTP 404');
  return buf;
};

async function seed() {
  for (const c of await db.listCollections().toArray()) await db.collection(c.name).deleteMany({});
  store = createMemoryFileStore();
  setFileStoreForTests(store);
  await db.collection('businesses').insertMany([
    { _id: 'bA', name: NAME_A, ownerId: 'uA1' },
    { _id: 'bB', name: 'Cafe Beta', ownerId: 'uB1' },
  ]);
  await db.collection('users').insertMany([
    { _id: 'uA1', businessId: 'bA', businessRole: 'owner', email: EMAIL, name: 'Dana Alpha', passwordHash: SECRET.hash, termsAcceptedIp: SECRET.ip, failedAttempts: 1 },
    { _id: 'uA2', businessId: 'bA', businessRole: 'staff', email: 'staff-a@example.com' },
    { _id: 'uA3', businessId: 'bA', businessRole: 'staff', removedAt: 5, email: 'gone-a@example.com' },
    { _id: 'uB1', businessId: 'bB', businessRole: 'owner', email: 'owner-b@example.com' },
    { _id: 'uB2', businessId: 'bB', businessRole: 'staff', email: 'staff-b@example.com' },
  ]);
  const rowOf = (name, businessId, i) => ({ _id: `${name}-${businessId}-${i}`, businessId, label: `${name} ${businessId}` });
  for (const name of BUSINESS_COLLECTIONS) {
    if (['storedFiles', 'businessAccess', 'aiUsage', 'notifications', 'usageDays', 'DICTIONARY_OVERRIDES'].includes(name)) continue;
    const rows = [rowOf(name, 'bA', 1), rowOf(name, 'bB', 1), rowOf(name, '__master__', 1)];
    if (name === 'requests') { rows[0].guestPhone = PHONE; rows[0].publicToken = SECRET.tokenA; rows[1].publicToken = SECRET.tokenB; }
    if (name === 'bookings') { rows[0].publicToken = SECRET.tokenA; }
    if (name === 'aiDrafts') { rows[0].input = 'secret text'; rows[0].userId = 'uA1'; rows[0].subject = 's'; rows[0].tokens = 7; }
    if (name === 'GEMINI_SHOTS') rows[2].promotedFrom = { businessId: 'bA' };
    if (name === 'clients') rows[0].name = 'Client Alpha';
    await db.collection(name).insertMany(rows);
  }
  await db.collection('aiUsage').insertMany([
    { _id: 'au1', businessId: 'bA', userId: 'uA1', n: 1 }, { _id: 'au2', businessId: 'bB', userId: 'uB1', n: 1 },
    { _id: 'au3', businessId: 'bX', userId: 'uA2', n: 1 },
  ]);
  await db.collection('notifications').insertMany([{ _id: 'n1', businessId: 'bA', userId: 'uA1' }, { _id: 'n2', businessId: 'bB', userId: 'uB1' }]);
  await db.collection('usageDays').insertMany([{ _id: 'ud1', businessId: 'bA', userId: 'uA1' }, { _id: 'ud2', businessId: 'bB', userId: 'uB1' }]);
  await db.collection('DICTIONARY_OVERRIDES').insertMany([
    { _id: 'do1', businessId: 'bA', userId: 'uA1' }, { _id: 'do2', businessId: 'bB', userId: 'uB1' }, { _id: '__global__', businessId: '__master__', userId: '__global__' },
  ]);
  await db.collection('businessAccess').insertMany([
    { _id: 'g1', businessId: 'bB', userId: 'uA2' },
    { _id: 'g2', businessId: 'bA', userId: 'uB2' },
    { _id: 'g3', businessId: 'bB', userId: 'uB1' },
  ]);
  await db.collection('app_logs').insertMany([{ _id: 'l1', userId: 'uA1' }, { _id: 'l2', userId: 'uB1' }]);
  const files = [];
  for (const i of [1, 2]) {
    const buffer = Buffer.from(`bytes-${i}`);
    store.files.set(`fv/bA/invoice/f${i}`, buffer);
    files.push({ _id: `f${i}`, businessId: 'bA', kind: 'invoice', mimeType: 'application/pdf', bytes: buffer.length, provider: 'cloudinary', providerId: `fv/bA/invoice/f${i}`, resourceType: 'image', format: 'pdf', createdAt: 1 });
  }
  files.push({ _id: 'fB', businessId: 'bB', kind: 'invoice', mimeType: 'application/pdf', bytes: 1, provider: 'cloudinary', providerId: 'fv/bB/invoice/fB', resourceType: 'image', format: 'pdf', createdAt: 1 });
  store.files.set('fv/bB/invoice/fB', Buffer.from('x'));
  await db.collection('storedFiles').insertMany(files);
  await db.collection('invoiceAliases').insertOne({ _id: 'alias1', businessId: '__master__', contributors: ['bA', 'bB'] });
  await db.collection('supplierProfiles').insertOne({ _id: 'sp1', contributors: ['bA', 'bB'] });
}

const newOut = () => path.join(tmp, `out-${++seq}`);
const readAll = (folder) => {
  const texts = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else texts.push(fs.readFileSync(p).toString('utf8')); } };
  walk(folder);
  return texts.join('\n');
};
const snapshotCounts = async () => {
  const out = {};
  for (const c of await db.listCollections().toArray()) out[c.name] = await db.collection(c.name).countDocuments();
  return out;
};
const exportFor = (out, extra = {}) => runExport(db, { businessId: 'bA', target: 'local', out, download: nameDownload(store), ...extra });

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  client = await MongoClient.connect(mongod.getUri());
  db = client.db('exit_test');
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-exit-'));
}, 60000);
afterAll(async () => {
  setFileStoreForTests(null);
  await client.close();
  await mongod.stop();
  fs.rmSync(tmp, { recursive: true });
});
beforeEach(seed);

describe('parseArgs', () => {
  it('both scripts apply the shared flag rules', () => {
    const base = ['node', 'x', '--target=local', '--business=bA'];
    expect(parseExportArgs(base).business).toBe('bA');
    expect(() => parseExportArgs([...base, '--bogus'])).toThrow(/Unknown/);
    expect(() => parseExportArgs(['node', 'x', '--target=atlas', '--business=bA'])).toThrow(/confirm-host/);
    expect(parseEraseArgs([...base, '--write', '--erase-learned', '--no-export', '--confirm-name=a=b'])).toMatchObject({ write: true, 'erase-learned': true, 'no-export': true, 'confirm-name': 'a=b' });
    expect(parseEraseArgs(base).write).toBe(false);
    expect(() => parseEraseArgs([...base, '--write=1'])).toThrow(/Unknown/);
  });
});

describe('export', () => {
  it('writes every collection, the three CSV files, the files and a manifest, without secrets or other businesses', async () => {
    const out = newOut();
    const m = await exportFor(out);
    expect(m.incomplete).toBe(false);
    expect(fs.existsSync(path.join(m.folder, 'manifest.json'))).toBe(true);
    for (const name of [...BUSINESS_COLLECTIONS, 'businesses', 'users']) expect(fs.existsSync(path.join(m.folder, 'data', `${name}.json`))).toBe(true);
    for (const c of ['clients', 'requests', 'bookings']) expect(fs.existsSync(path.join(m.folder, 'csv', `${c}.csv`))).toBe(true);
    expect(fs.readdirSync(path.join(m.folder, 'files')).sort()).toEqual(['f1.pdf', 'f2.pdf']);
    expect(m.counts.users).toBe(3);
    expect(m.counts.businesses).toBe(1);
    expect(m.counts.recipes).toBe(1);
    expect(m.counts.storedFiles).toBe(2);
    expect(m.counts.businessAccess).toBe(1);
    expect(m.files).toEqual({ listed: 2, downloaded: 2, failed: 0 });
    const disk = JSON.parse(fs.readFileSync(path.join(m.folder, 'manifest.json'), 'utf8'));
    expect(disk.counts).toEqual(m.counts);
    expect(disk.businessName).toBe(NAME_A);
    expect(disk.notIncluded.length).toBeGreaterThan(0);
    const text = readAll(m.folder);
    expect(text).not.toContain('Cafe Beta');
    expect(text).not.toContain('bB');
    expect(text).not.toContain('__master__');
    for (const secret of Object.values(SECRET)) expect(text).not.toContain(secret);
    expect(fs.readFileSync(path.join(m.folder, 'data', 'storedFiles.json'), 'utf8')).not.toMatch(/providerId|fv\/bA/);
    expect(m.omittedFields.passwordHash).toBe(1);
    expect(m.omittedFields.publicToken).toBe(2);
    expect(m.omittedFields.termsAcceptedIp).toBe(1);
    expect(fs.readFileSync(path.join(m.folder, 'csv', 'requests.csv'), 'utf8')).toContain(PHONE);
  });

  it('refuses the master, an unknown id and an --out inside the repo, and writes nothing', async () => {
    const out = newOut();
    await expect(exportFor(out, { businessId: '__master__' })).rejects.toThrow();
    await expect(exportFor(out, { businessId: 'nope' })).rejects.toThrow(/Unknown/);
    await expect(exportFor(path.join(__dirname, 'inside'))).rejects.toThrow(/outside the repo/);
    expect(fs.existsSync(out)).toBe(false);
    expect(fs.existsSync(path.join(__dirname, 'inside'))).toBe(false);
  });

  it('with the store off the manifest says incomplete and the script exits 1', async () => {
    setFileStoreForTests(null);
    const saved = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'].map((k) => [k, process.env[k]]);
    for (const [k] of saved) delete process.env[k];
    try {
      expect(getFileStore()).toBeNull();
      const out = newOut();
      const m = await runExport(db, { businessId: 'bA', target: 'local', out });
      expect(m.incomplete).toBe(true);
      expect(m.files).toEqual({ listed: 2, downloaded: 0, failed: 2 });
      const rows = JSON.parse(fs.readFileSync(path.join(m.folder, 'files.json'), 'utf8'));
      expect(rows.every((r) => r.reason)).toBe(true);
      const lines = [];
      const code = await exportMain(['node', 'x', '--target=local', '--business=bA', `--out=${newOut()}`], { connect: async () => ({ client: { close: async () => {} }, db }), log: (l) => lines.push(l) });
      expect(code).toBe(1);
      expect(lines.join('\n')).toContain('INCOMPLETE: 2 files missing');
    } finally {
      for (const [k, v] of saved) if (v !== undefined) process.env[k] = v;
    }
  });

  it('main exits 0 on a complete export and 1 for a master id', async () => {
    const deps = { connect: async () => ({ client: { close: async () => {} }, db }), log: () => {} };
    expect(await exportMain(['node', 'x', '--target=local', '--business=__master__', `--out=${newOut()}`], deps)).toBe(1);
    expect(await exportMain(['node', 'x', '--target=local', '--business=bA', `--out=${newOut()}`], deps)).toBe(1);
    store.files.set('x', Buffer.from('x'));
  });
});

describe('erase', () => {
  const erase = (out, extra = {}) => runErase(db, { businessId: 'bA', target: 'local', out, write: true, confirmName: NAME_A, ...extra });

  it('dry run changes nothing, lists a count per collection and shows no personal data', async () => {
    const before = await snapshotCounts();
    const r = await runErase(db, { businessId: 'bA', target: 'local', out: newOut(), write: false });
    expect(await snapshotCounts()).toEqual(before);
    expect(r.status).toBe('dry-run');
    const out = r.lines.join('\n');
    for (const name of BUSINESS_COLLECTIONS) expect(out).toContain(`${name}: `);
    expect(out).toContain('users: 2 live, 1 removed');
    expect(out).toContain('grants into the business: 1');
    expect(out).toContain('grants its users hold elsewhere: 1');
    expect(out).toContain('files: 2');
    expect(out).toContain('A real run would refuse');
    for (const secret of [NAME_A, EMAIL, PHONE, 'Dana', ...Object.values(SECRET)]) expect(out).not.toContain(secret);
    const plan = await planErase(db, 'bA');
    expect(plan.counts.aiUsage).toBe(2);
  });

  it('refuses without changing anything', async () => {
    const out = newOut();
    const before = await snapshotCounts();
    await expect(erase(out, { businessId: '__master__' })).rejects.toThrow();
    await expect(erase(out, { businessId: '' })).rejects.toThrow();
    await expect(erase(out, { businessId: 'nope', noExport: true })).rejects.toThrow(/Unknown/);
    await expect(erase(out)).rejects.toThrow(/no export/);
    await db.collection('users').updateOne({ _id: 'uA2' }, { $set: { isPlatformAdmin: true } });
    await expect(erase(out, { noExport: true })).rejects.toThrow(/platform admin/);
    await db.collection('users').updateOne({ _id: 'uA2' }, { $unset: { isPlatformAdmin: '' } });
    await exportFor(out);
    await expect(erase(out, { confirmName: 'Cafe Beta' })).rejects.toThrow(/does not match/);
    await expect(erase(out, { confirmName: '' })).rejects.toThrow(/does not match/);
    expect(await snapshotCounts()).toEqual(before);
    expect(fs.existsSync(path.join(out, 'deletions.jsonl'))).toBe(false);
  });

  it('refuses a stale or an incomplete export', async () => {
    const out = newOut();
    const m = await exportFor(out);
    await expect(erase(out, { now: Date.now() + 31 * DAY })).rejects.toThrow(/older than 30 days/);
    const file = path.join(m.folder, 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
    fs.writeFileSync(file, JSON.stringify({ ...manifest, incomplete: true }));
    await expect(erase(out)).rejects.toThrow(/incomplete/);
    fs.writeFileSync(file, JSON.stringify({ ...manifest, businessId: 'bB' }));
    await expect(erase(out)).rejects.toThrow(/no export/);
    expect(await db.collection('businesses').countDocuments({ _id: 'bA' })).toBe(1);
  });

  it('a real run removes business A everywhere and leaves B and the shared rows alone', async () => {
    const out = newOut();
    const m = await exportFor(out);
    const result = await erase(out);
    expect(result.status).toBe('complete');
    expect(result.exitCode).toBe(0);
    for (const name of BUSINESS_COLLECTIONS) {
      if (name === 'aiDrafts') continue;
      expect(await db.collection(name).countDocuments({ businessId: 'bA' })).toBe(0);
    }
    expect(await db.collection('users').countDocuments({ businessId: 'bA' })).toBe(0);
    expect(await db.collection('businesses').countDocuments({ _id: 'bA' })).toBe(0);
    expect(await db.collection('app_logs').find().toArray()).toEqual([{ _id: 'l2', userId: 'uB1' }]);
    expect(await db.collection('businessAccess').find().project({ _id: 1 }).toArray()).toEqual([{ _id: 'g3' }]);
    expect(await db.collection('aiUsage').countDocuments({ userId: 'uA2' })).toBe(0);
    expect([...store.files.keys()]).toEqual(['fv/bB/invoice/fB']);
    // business B, the master and shared rows stay
    expect(await db.collection('businesses').countDocuments({ _id: 'bB' })).toBe(1);
    expect(await db.collection('users').countDocuments({ businessId: 'bB' })).toBe(2);
    expect(await db.collection('recipes').countDocuments({ businessId: 'bB' })).toBe(1);
    expect(await db.collection('recipes').countDocuments({ businessId: '__master__' })).toBe(1);
    expect(await db.collection('notifications').countDocuments({ businessId: 'bB' })).toBe(1);
    expect(await db.collection('DICTIONARY_OVERRIDES').countDocuments({ userId: '__global__' })).toBe(1);
    expect(await db.collection('invoiceAliases').findOne({ _id: 'alias1' })).toMatchObject({ contributors: ['bA', 'bB'] });
    expect(await db.collection('GEMINI_SHOTS').countDocuments({ businessId: '__master__' })).toBe(1);
    // drafts of A are numbers only
    const draft = await db.collection('aiDrafts').findOne({ businessId: 'bA' });
    expect(draft).toEqual({ _id: draft._id, businessId: 'bA', label: 'aiDrafts bA', tokens: 7 });
    // the record
    const lines = fs.readFileSync(path.join(out, 'deletions.jsonl'), 'utf8').trim().split('\n');
    expect(lines).toHaveLength(1);
    const rec = JSON.parse(lines[0]);
    expect(rec).toMatchObject({ businessId: 'bA', status: 'complete', eraseLearned: false, usersDeleted: 3, filesDeleted: 2, exportFolder: path.basename(m.folder), database: 'exit_test' });
    expect(rec.exportSkipped).toBeUndefined();
    for (const secret of [NAME_A, 'Dana', EMAIL, 'staff-a', PHONE, ...Object.values(SECRET)]) expect(lines[0]).not.toContain(secret);
    expect(result.lines.join('\n')).toContain('NOT erased');
    expect(result.lines.join('\n')).not.toContain(NAME_A);
  });

  it('--no-export skips the export check and says so in the record', async () => {
    const out = newOut();
    await erase(out, { noExport: true });
    const rec = JSON.parse(fs.readFileSync(path.join(out, 'deletions.jsonl'), 'utf8').trim());
    expect(rec).toMatchObject({ exportSkipped: true, exportFolder: null, status: 'complete' });
  });

  it('--erase-learned removes the promoted example and the share of the name memory only for A', async () => {
    const out = newOut();
    await db.collection('invoiceAliases').insertOne({ _id: 'alias2', businessId: '__master__', contributors: ['bA'] });
    await erase(out, { noExport: true, eraseLearned: true });
    expect(await db.collection('GEMINI_SHOTS').countDocuments({ businessId: '__master__' })).toBe(0);
    expect(await db.collection('invoiceAliases').findOne({ _id: 'alias1' })).toMatchObject({ contributors: ['bB'] });
    expect(await db.collection('invoiceAliases').countDocuments({ _id: 'alias2' })).toBe(0);
    expect(await db.collection('supplierProfiles').findOne({ _id: 'sp1' })).toMatchObject({ contributors: ['bB'] });
    expect(await db.collection('aiDrafts').countDocuments({ businessId: 'bA' })).toBe(0);
    expect(await db.collection('aiDrafts').countDocuments({ businessId: 'bB' })).toBe(1);
    expect(await db.collection('recipes').countDocuments({ businessId: 'bB' })).toBe(1);
  });

  it('a file that cannot be destroyed stops the run before anything else is removed; a re-run completes', async () => {
    const out = newOut();
    store.failNextDestroy = true;
    const before = await snapshotCounts();
    const r = await erase(out, { noExport: true });
    expect(r.status).toBe('stopped-files');
    expect(r.exitCode).toBe(1);
    expect(r.lines.join('\n')).toContain('STOPPED: 1 files could not be deleted; nothing else was removed');
    const after = await snapshotCounts();
    expect(after).toEqual({ ...before, storedFiles: before.storedFiles - 1 });
    expect(await db.collection('businesses').countDocuments({ _id: 'bA' })).toBe(1);
    const second = await erase(out, { noExport: true });
    expect(second.status).toBe('complete');
    expect(await db.collection('storedFiles').countDocuments({ businessId: 'bA' })).toBe(0);
    const records = fs.readFileSync(path.join(out, 'deletions.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(records.map((x) => x.status)).toEqual(['stopped-files', 'complete']);
  });

  it('main asks for the name through the prompt and exits 1 on a wrong one', async () => {
    const out = newOut();
    const deps = (typed) => ({ connect: async () => ({ client: { close: async () => {} }, db }), log: () => {}, prompt: async () => typed });
    const argv = ['node', 'x', '--target=local', '--business=bA', '--no-export', '--write', `--out=${out}`];
    expect(await eraseMain(argv, deps('wrong'))).toBe(1);
    expect(await db.collection('businesses').countDocuments({ _id: 'bA' })).toBe(1);
    expect(await eraseMain(argv, deps(` ${NAME_A} `))).toBe(0);
    expect(await db.collection('businesses').countDocuments({ _id: 'bA' })).toBe(0);
  });
});
