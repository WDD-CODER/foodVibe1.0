'use strict';
/** Plan 969 — the backup serializer and the database driver use one BSON library (in-memory database). */

const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { EJSON, toEjson, encryptBundle, decryptBundle } = require('../scripts/lib/backup-crypto');

const { MongoClient, ObjectId, Decimal128, BSON } = mongoose.mongo;
const PASS = 'correct horse battery staple';

let mongod;
let client;
let stored;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  client = new MongoClient(mongod.getUri());
  await client.connect();
  const col = client.db('backup-bson').collection('things');
  await col.insertOne({
    _id: new ObjectId('64b7f0a1c2d3e4f5a6b7c8d9'),
    at: new Date('2026-01-02T03:04:05Z'),
    price: Decimal128.fromString('12.3400'),
    nested: [{ ref: new ObjectId('64b7f0a1c2d3e4f5a6b7c8da'), list: [[1, 'two']] }],
  });
  stored = await col.find({}).toArray();
});

afterAll(async () => {
  await client?.close();
  await mongod?.stop();
});

function expectSame([doc]) {
  expect(doc._id).toBeInstanceOf(ObjectId);
  expect(doc._id.toHexString()).toBe('64b7f0a1c2d3e4f5a6b7c8d9');
  expect(doc.at.toISOString()).toBe('2026-01-02T03:04:05.000Z');
  expect(doc.price).toBeInstanceOf(Decimal128);
  expect(doc.price.toString()).toBe('12.3400');
  expect(doc.nested[0].ref.toHexString()).toBe('64b7f0a1c2d3e4f5a6b7c8da');
  expect(doc.nested[0].list).toEqual([[1, 'two']]);
}

describe('backup BSON library', () => {
  it('is the driver\'s own', () => {
    expect(EJSON).toBe(BSON.EJSON);
  });

  it('writes a document read through the driver to EJSON and reads it back equal', () => {
    expectSame(EJSON.parse(toEjson(stored, null, 2)));
  });

  it('round-trips the same document through the encrypted bundle', () => {
    const file = encryptBundle({ manifest: {}, collections: { things: stored } }, PASS);
    expectSame(decryptBundle(file, PASS).collections.things);
  });

  it('names both versions when a value comes from another BSON major', () => {
    const foreign = { _bsontype: 'ObjectId', [Symbol.for('@@mdb.bson.version')]: 6 };
    expect(() => toEjson([{ _id: foreign }])).toThrow(
      /^backup: the BSON library and the database driver do not match \(serializer bson \d+, driver bson \d+\)$/
    );
  });
});
