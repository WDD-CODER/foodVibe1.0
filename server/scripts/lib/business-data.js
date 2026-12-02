'use strict';
/**
 * Plan 800 - the one place that decides which rows belong to one business and which fields are secret.
 * Read by export-business.js and erase-business.js. Pure functions, no database, no network.
 */

const path = require('path');
const { COLLECTIONS } = require('../../constants/collections');
const { MASTER_BUSINESS_ID } = require('../../utils/business-scope');

const EXTRA_COLLECTIONS = ['GEMINI_SHOTS', 'usageDays', 'conversations', 'messages'];

/** Every collection that can hold rows of one business (registry plus extras, no duplicates). */
const BUSINESS_COLLECTIONS = [...new Set([...COLLECTIONS.map((c) => c.name), ...EXTRA_COLLECTIONS])];

/** Collections where the rows of the business's users are matched too (by userId). */
const USER_KEYED = ['DICTIONARY_OVERRIDES', 'notifications', 'usageDays', 'aiUsage'];

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

function checkBusinessId(businessId) {
  if (typeof businessId !== 'string' || businessId.trim() === '' || businessId !== businessId.trim()) {
    throw new Error('A business id must be a non-empty string without spaces around it');
  }
  if (businessId === MASTER_BUSINESS_ID) throw new Error('The shared master catalog is not a business');
  return businessId;
}

/** The filter for the rows of exactly one business. Throws for anything else. */
function businessFilter(businessId) {
  return { businessId: checkBusinessId(businessId) };
}

/** User ids that really belong to a person (never the shared pseudo users). */
function cleanUserIds(userIds) {
  return [...new Set((userIds ?? []).map(String))].filter((id) => id !== '__global__' && id !== MASTER_BUSINESS_ID && id !== '');
}

const NOTHING = { _id: { $in: [] } };

/**
 * The filter for one collection. `userIds` are the ids of the business's own users.
 * `grantsHeld: false` leaves out the grants the business's users hold in other businesses (the export does).
 */
function filterFor(name, businessId, userIds = [], { grantsHeld = true } = {}) {
  const base = businessFilter(businessId);
  const ids = cleanUserIds(userIds);
  if (name === 'app_logs') return ids.length ? { userId: { $in: ids } } : NOTHING;
  if (USER_KEYED.includes(name) || (name === 'businessAccess' && grantsHeld)) {
    return ids.length ? { $or: [base, { userId: { $in: ids } }] } : base;
  }
  return base;
}

/** Fields dropped from every row of one collection (top level). */
const SECRET_FIELDS = {
  users: ['passwordHash', 'failedAttempts', 'lockedUntil', 'termsAcceptedIp', 'aiAllowanceHistory'],
  requests: ['publicToken'],
  bookings: ['publicToken'],
  storedFiles: ['providerId', 'provider'],
};
const SECRET_SUFFIX = /(Hash|Secret|Password|Token|ApiKey)$/;
const SECRET_EXACT = new Set(['token', 'secret', 'password', 'hash', 'apiKey']);

const isSecretKey = (key) => SECRET_EXACT.has(key) || SECRET_SUFFIX.test(key);
const isPlain = (v) => v !== null && typeof v === 'object' && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);

function strip(value, dropped) {
  if (Array.isArray(value)) return value.map((v) => strip(v, dropped));
  if (!isPlain(value)) return value;
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (isSecretKey(k)) { dropped.push(k); continue; }
    out[k] = strip(v, dropped);
  }
  return out;
}

/** Returns `{ doc, dropped }`: a copy without secret fields, and the dropped names (one entry per drop). */
function stripSecrets(doc, collection) {
  const dropped = [];
  const listed = new Set(SECRET_FIELDS[collection] ?? []);
  const top = {};
  for (const [k, v] of Object.entries(doc ?? {})) {
    if (listed.has(k) || isSecretKey(k)) { dropped.push(k); continue; }
    top[k] = strip(v, dropped);
  }
  return { doc: top, dropped };
}

function csvCell(value) {
  if (value === undefined || value === null) return '';
  let text;
  if (value instanceof Date) text = value.toISOString();
  else if (typeof value === 'object') text = JSON.stringify(value);
  else text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV text for Excel: byte-order mark, header from the union of top-level keys, `\r\n` line ends. */
function toCsv(rows) {
  const header = [];
  const seen = new Set();
  for (const row of rows) for (const k of Object.keys(row)) if (!seen.has(k)) { seen.add(k); header.push(k); }
  if (header.length === 0) return '﻿';
  const lines = [header.map(csvCell).join(',')];
  for (const row of rows) lines.push(header.map((k) => csvCell(row[k])).join(','));
  return `﻿${lines.join('\r\n')}\r\n`;
}

/** The typed name must equal the business name after trimming both ends; empty never matches. */
function confirmationMatches(businessName, typed) {
  if (typeof businessName !== 'string' || typeof typed !== 'string') return false;
  const want = businessName.trim();
  return want !== '' && want === typed.trim();
}

/** Where exports and deletion records go: outside the repo. Throws when the path is inside it. */
function resolveOutRoot(out, repoRoot = REPO_ROOT) {
  const root = path.resolve(out || path.join(repoRoot, '..', 'foodvibe-business-exports'));
  const rel = path.relative(repoRoot, root);
  if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))) {
    throw new Error('--out must be a folder outside the repo');
  }
  return root;
}

/** `YYYYMMDD-HHmmss` in UTC. */
function utcStamp(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}${p(date.getUTCMonth() + 1)}${p(date.getUTCDate())}-${p(date.getUTCHours())}${p(date.getUTCMinutes())}${p(date.getUTCSeconds())}`;
}

/** The `--target`, `--db` and `--confirm-host` rules the operator scripts share. */
function checkTargetFlags(args) {
  if (!['local', 'atlas'].includes(args.target)) throw new Error("--target must be 'local' or 'atlas'");
  if (!args.business) throw new Error('--business is required');
  if (args.db !== undefined && (args.target !== 'local' || !/^[A-Za-z0-9_-]+$/.test(args.db))) {
    throw new Error('--db=<name> works with --target=local only (letters, digits, _ and -)');
  }
  if (args.target === 'atlas' && !args['confirm-host']) throw new Error('--confirm-host=<host> is required with --target=atlas');
  return args;
}

module.exports = {
  BUSINESS_COLLECTIONS, USER_KEYED, MASTER_BUSINESS_ID,
  businessFilter, filterFor, cleanUserIds, stripSecrets, toCsv, confirmationMatches, resolveOutRoot, utcStamp, checkTargetFlags,
};
