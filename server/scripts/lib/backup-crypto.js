'use strict';
/**
 * backup-crypto.js — lock and unlock one backup file with a passphrase (plan 793).
 *
 * File layout: "FVBK1" magic | 16-byte salt | 12-byte IV | 16-byte GCM tag | ciphertext.
 * AES-256-GCM, key = scrypt(passphrase, salt, N=32768 r=8 p=1). The magic + salt + IV are
 * authenticated data, so a changed header is refused. The plaintext is gzip of length-prefixed
 * frames (4-byte big-endian length + Extended JSON text): frame 0 is the manifest, then one
 * frame per collection, so no single string grows past the engine's string limit.
 * No message ever contains the passphrase.
 */
const crypto = require('node:crypto');
const zlib = require('node:zlib');
// The BSON library must be the driver's own: a hoisted `bson` of another major refuses the driver's
// documents. A separate package is only the last fallback.
const { mongo } = require('mongoose');
const { EJSON } = mongo.BSON || require('bson');

const VERSION = Symbol.for('@@mdb.bson.version');

const MAGIC = Buffer.from('FVBK1', 'utf8');
const SALT_LEN = 16;
const IV_LEN = 12;
const TAG_LEN = 16;
const HEADER_LEN = MAGIC.length + SALT_LEN + IV_LEN;
const MIN_PASSPHRASE = 16;

class BackupCryptoError extends Error {
  constructor(message) {
    super(message);
    this.name = 'BackupCryptoError';
    this.safe = true;
  }
}

/** EJSON.stringify that names both versions when the serializer and the driver disagree. */
function toEjson(value, replacer, space) {
  try {
    return EJSON.stringify(value, replacer, space);
  } catch (err) {
    const found = /Unsupported BSON version.*bson (\d+)/.exec(err.message);
    if (!found) throw err;
    const driver = mongo.ObjectId ? new mongo.ObjectId()[VERSION] : 'unknown';
    throw new BackupCryptoError(
      `backup: the BSON library and the database driver do not match (serializer bson ${found[1]}, driver bson ${driver})`
    );
  }
}

function checkPassphrase(passphrase) {
  if (typeof passphrase !== 'string' || passphrase.length < MIN_PASSPHRASE) {
    throw new BackupCryptoError(`The passphrase must be at least ${MIN_PASSPHRASE} characters.`);
  }
}

function deriveKey(passphrase, salt) {
  return crypto.scryptSync(passphrase, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
}

function frame(text) {
  const body = Buffer.from(text, 'utf8');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(body.length, 0);
  return Buffer.concat([len, body]);
}

function encryptBundle(bundle, passphrase) {
  checkPassphrase(passphrase);
  const manifest = { ...(bundle.manifest || {}), collectionNames: Object.keys(bundle.collections || {}) };
  const frames = [frame(JSON.stringify(manifest))];
  for (const [name, docs] of Object.entries(bundle.collections || {})) {
    frames.push(frame(toEjson({ name, docs })));
  }
  const plain = zlib.gzipSync(Buffer.concat(frames));
  const salt = crypto.randomBytes(SALT_LEN);
  const iv = crypto.randomBytes(IV_LEN);
  const header = Buffer.concat([MAGIC, salt, iv]);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(passphrase, salt), iv);
  cipher.setAAD(header);
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([header, cipher.getAuthTag(), ciphertext]);
}

function decryptBundle(buffer, passphrase) {
  checkPassphrase(passphrase);
  if (!Buffer.isBuffer(buffer) || buffer.length < HEADER_LEN + TAG_LEN) {
    throw new BackupCryptoError('The backup file is truncated or not a backup file.');
  }
  if (!buffer.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new BackupCryptoError('This is not a FoodVibe backup file (wrong magic).');
  }
  const header = buffer.subarray(0, HEADER_LEN);
  const salt = buffer.subarray(MAGIC.length, MAGIC.length + SALT_LEN);
  const iv = buffer.subarray(MAGIC.length + SALT_LEN, HEADER_LEN);
  const tag = buffer.subarray(HEADER_LEN, HEADER_LEN + TAG_LEN);
  const ciphertext = buffer.subarray(HEADER_LEN + TAG_LEN);
  let plain;
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', deriveKey(passphrase, salt), iv);
    decipher.setAAD(header);
    decipher.setAuthTag(tag);
    plain = zlib.gunzipSync(Buffer.concat([decipher.update(ciphertext), decipher.final()]));
  } catch {
    throw new BackupCryptoError('The backup file cannot be opened: wrong passphrase, or the file was changed or cut short.');
  }
  try {
    const frames = [];
    let pos = 0;
    while (pos < plain.length) {
      const len = plain.readUInt32BE(pos);
      frames.push(plain.subarray(pos + 4, pos + 4 + len).toString('utf8'));
      pos += 4 + len;
    }
    const manifest = JSON.parse(frames[0]);
    const collections = {};
    for (const text of frames.slice(1)) {
      const { name, docs } = EJSON.parse(text);
      collections[name] = docs;
    }
    return { manifest, collections };
  } catch {
    throw new BackupCryptoError('The backup file opened but its content is damaged.');
  }
}

function summaryLine(name, count, bytes) {
  return `${name} ${count} docs ${bytes} bytes`;
}

module.exports = { EJSON, toEjson, encryptBundle, decryptBundle, summaryLine, BackupCryptoError, MIN_PASSPHRASE };
