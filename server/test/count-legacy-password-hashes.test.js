'use strict';
/** Plan 788 — the read-only legacy password hash counter (parseArgs, countLegacy on the in-memory database). */

const { MongoMemoryServer } = require('mongodb-memory-server');
const { MongoClient } = require('mongodb');
const { parseArgs, countLegacy } = require('../scripts/count-legacy-password-hashes');

describe('parseArgs', () => {
  it('needs a target and refuses unknown arguments, a write flag and --db with Atlas', () => {
    expect(parseArgs(['node', 'x', '--target=local', '--db=scratch'])).toMatchObject({ target: 'local', db: 'scratch' });
    expect(() => parseArgs(['node', 'x'])).toThrow('--target=local|atlas is required');
    expect(() => parseArgs(['node', 'x', '--target=local', '--write'])).toThrow(/Unknown argument/);
    expect(() => parseArgs(['node', 'x', '--target=atlas', '--db=scratch'])).toThrow(/--db/);
  });
});

describe('countLegacy', () => {
  let mongod;
  let client;
  let db;
  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    client = await MongoClient.connect(mongod.getUri());
    db = client.db('legacy_hash_test');
  }, 60000);
  afterAll(async () => {
    await client.close();
    await mongod.stop();
  });

  it('counts only unsalted values and writes nothing', async () => {
    const users = db.collection('users');
    await users.insertMany([
      { _id: 'u_legacy', name: 'Legacy', passwordHash: 'b'.repeat(64) },
      { _id: 'u_salted', name: 'Salted', passwordHash: `${'a'.repeat(32)}:${'c'.repeat(64)}` },
      { _id: 'u_null', name: 'Guest', passwordHash: null },
      { _id: 'u_empty', name: 'Empty', passwordHash: '' },
    ]);
    const before = await users.find({}).sort({ _id: 1 }).toArray();
    expect(await countLegacy(db)).toBe(1);
    expect(await users.find({}).sort({ _id: 1 }).toArray()).toEqual(before);
  });
});
