'use strict';
/**
 * Plan 736 — every user's lifetime AI allowance (the per-user twin of ai-cap.js). A user may make
 * `aiAllowance` counted AI requests in all (missing = AI_DEFAULT_ALLOWANCE); `aiCallsUsed` counts them
 * (missing = 0). Both live on the `users` record, so a restart loses nothing.
 *
 * Plan 796: a call with a real business is counted on the BUSINESS instead, per Israel calendar month
 * (`aiMonthlyCalls`, missing = 300; `aiMonthPeriod` + `aiMonthUsed` count it and roll over on the first call of a
 * new month). The per-user lifetime rule applies only to a call with no real business. Invoice scans
 * (INVOICE_SCAN_FEATURES) are never counted here.
 *
 * One counted call per user request that reaches the model and ends with a status below 400:
 * - `trackAiAllowance` (mounted on the AI router) gives each request one holder `req.aiAllowance`.
 * - `callAi` reserves through the holder right before it calls the provider, at most once per request
 *   (retries inside one request and the recipe routes' second attempt reuse the same reservation).
 * - On `finish` a reserved request that answered 400 or more is refunded.
 * The check and the count are one atomic update, so parallel requests never spend more than the allowance.
 */
const { AI_DEFAULT_ALLOWANCE, AI_BUSINESS_DEFAULT_MONTHLY_CALLS } = require('../generated/schemas/ai-allowance.schema');
const { jerusalemDate } = require('../middleware/usage');

const users = db => db.collection('users');
const businesses = db => db.collection('businesses');

/**
 * Plan 796: the invoice scans (a photo or PDF of a supplier invoice, delivery note or receipt). They are NOT regular
 * calls: the regular allowance never counts or refuses them. Matched on `usage.feature`, which each route sets from a
 * constant — never from the request. Plan 803 reads the same list.
 */
const INVOICE_SCAN_FEATURES = Object.freeze(['invoice_read', 'receipt_photo']);

/** True when `feature` is an invoice scan. */
const isScanFeature = feature => INVOICE_SCAN_FEATURES.includes(feature);

/** True for a business id that names a real business (not missing, not the platform or master pseudo-ids). */
const isRealBusiness = id => typeof id === 'string' && id !== '' && id !== '__platform__' && id !== '__master__';

/** The Israel calendar month `YYYY-MM` of an epoch-ms instant. */
const monthOf = now => jerusalemDate(now).slice(0, 7);

/** `YYYY-MM-01` of the Israel month after `now`. */
function renewsOn(now = Date.now()) {
  const [y, m] = monthOf(now).split('-').map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
}

/** `{ allowance, used, remaining, renewsOn }` of one business record this month (missing fields = the defaults). */
function businessAllowanceOf(business, now = Date.now()) {
  const allowance = Number.isInteger(business?.aiMonthlyCalls) ? business.aiMonthlyCalls : AI_BUSINESS_DEFAULT_MONTHLY_CALLS;
  const sameMonth = business?.aiMonthPeriod === monthOf(now);
  const used = sameMonth && Number.isInteger(business?.aiMonthUsed) ? business.aiMonthUsed : 0;
  return { allowance, used, remaining: Math.max(0, allowance - used), renewsOn: renewsOn(now) };
}

/** `{ allowance, used, remaining }` of one user record (or of a missing one: the defaults). */
function allowanceOf(user) {
  const allowance = Number.isInteger(user?.aiAllowance) ? user.aiAllowance : AI_DEFAULT_ALLOWANCE;
  const used = Number.isInteger(user?.aiCallsUsed) ? user.aiCallsUsed : 0;
  return { allowance, used, remaining: Math.max(0, allowance - used) };
}

/**
 * Takes one call from the business's month: one atomic update, rolling the month over on the first call of a new
 * month. Returns `'reserved'`, `'over'` or `'no_business'`.
 */
async function reserveBusinessCall(db, holder, businessId, now) {
  const period = monthOf(now);
  const allowance = { $ifNull: ['$aiMonthlyCalls', AI_BUSINESS_DEFAULT_MONTHLY_CALLS] };
  const sameMonth = { _id: businessId, aiMonthPeriod: period, $expr: { $lt: [{ $ifNull: ['$aiMonthUsed', 0] }, allowance] } };
  const take = (filter, update) => businesses(db).findOneAndUpdate(filter, update, { projection: { _id: 1 } });
  const done = () => {
    holder.reserved = true;
    holder.scope = 'business';
    holder.businessId = businessId;
    holder.period = period;
    return 'reserved';
  };
  if (await take(sameMonth, { $inc: { aiMonthUsed: 1 } })) return done();
  const roll = { _id: businessId, aiMonthPeriod: { $ne: period }, $expr: { $gt: [allowance, 0] } };
  if (await take(roll, { $set: { aiMonthPeriod: period, aiMonthUsed: 1 } })) return done();
  if (await take(sameMonth, { $inc: { aiMonthUsed: 1 } })) return done();
  const exists = await businesses(db).findOne({ _id: businessId }, { projection: { _id: 1 } });
  if (!exists) return 'no_business';
  holder.overScope = 'business';
  holder.renewsOn = renewsOn(now);
  return 'over';
}

/** Gives one business call back, only inside the period it was taken in and never below 0. */
async function refundBusinessCall(db, businessId, period) {
  await businesses(db).updateOne({ _id: businessId, aiMonthPeriod: period, aiMonthUsed: { $gt: 0 } }, { $inc: { aiMonthUsed: -1 } });
}

/**
 * Plan 803: `{ allowance (null = unlimited), used, remaining (null = unlimited), renewsOn }` of one business's invoice
 * scans this month. Missing `aiMonthlyScans` = unlimited.
 */
function scanAllowanceOf(business, now = Date.now()) {
  const allowance = Number.isInteger(business?.aiMonthlyScans) ? business.aiMonthlyScans : null;
  const sameMonth = business?.aiScanPeriod === monthOf(now);
  const used = sameMonth && Number.isInteger(business?.aiScanUsed) ? business.aiScanUsed : 0;
  return { allowance, used, remaining: allowance === null ? null : Math.max(0, allowance - used), renewsOn: renewsOn(now) };
}

/**
 * Plan 803: takes one invoice scan from the business's month, counted even when unlimited. One atomic update each
 * (same-month increment, or the roll-over of a new month); the number is read from the document on every call.
 * Returns `'reserved'`, `'scan_over'` or `'no_business'`.
 */
async function reserveScanCall(db, holder, businessId, now) {
  const period = monthOf(now);
  const unlimited = { $eq: [{ $ifNull: ['$aiMonthlyScans', null] }, null] };
  const sameMonth = {
    _id: businessId,
    aiScanPeriod: period,
    $expr: { $or: [unlimited, { $lt: [{ $ifNull: ['$aiScanUsed', 0] }, '$aiMonthlyScans'] }] },
  };
  const take = (filter, update) => businesses(db).findOneAndUpdate(filter, update, { projection: { _id: 1 } });
  const done = () => {
    holder.reserved = true;
    holder.scope = 'scan';
    holder.businessId = businessId;
    holder.period = period;
    return 'reserved';
  };
  if (await take(sameMonth, { $inc: { aiScanUsed: 1 } })) return done();
  const roll = {
    _id: businessId,
    aiScanPeriod: { $ne: period },
    $expr: { $or: [unlimited, { $gt: ['$aiMonthlyScans', 0] }] },
  };
  if (await take(roll, { $set: { aiScanPeriod: period, aiScanUsed: 1 } })) return done();
  if (await take(sameMonth, { $inc: { aiScanUsed: 1 } })) return done();
  const exists = await businesses(db).findOne({ _id: businessId }, { projection: { _id: 1 } });
  if (!exists) return 'no_business';
  holder.overScope = 'scan';
  holder.renewsOn = renewsOn(now);
  return 'scan_over';
}

/** Gives one invoice scan back, only inside the period it was taken in and never below 0. */
async function refundScanCall(db, businessId, period) {
  await businesses(db).updateOne({ _id: businessId, aiScanPeriod: period, aiScanUsed: { $gt: 0 } }, { $inc: { aiScanUsed: -1 } });
}

/**
 * Takes one regular call and marks `holder.reserved`. `opts.businessId` (a real business) reserves on the business
 * month; otherwise the per-user lifetime rule (plan 736) applies. `opts.feature` in INVOICE_SCAN_FEATURES (plan 803)
 * reserves one scan on the business's scan month instead (`'scan_over'` when a number is set and used up).
 * Returns `'reserved'`, `'scan_over'`, `'over'` (nothing changed; `holder.overScope` is
 * 'business', 'user' or 'scan'), `'no_business'` or `'no_user'` (nothing to count against: the caller lets the call go on).
 * Throws on a database error. `opts.now` is the clock (tests pass it).
 */
async function reserveAiCall(db, holder, userId, opts = {}) {
  if (holder.reserved) return 'reserved';
  if (isScanFeature(opts.feature)) {
    // Plan 803: a scan is counted on the business's own scan month, never against the regular calls.
    if (!isRealBusiness(opts.businessId)) return 'no_business';
    return reserveScanCall(db, holder, opts.businessId, opts.now ?? Date.now());
  }
  if (isRealBusiness(opts.businessId)) return reserveBusinessCall(db, holder, opts.businessId, opts.now ?? Date.now());
  holder.overScope = 'user';
  const filter = {
    _id: userId,
    $expr: { $lt: [{ $ifNull: ['$aiCallsUsed', 0] }, { $ifNull: ['$aiAllowance', AI_DEFAULT_ALLOWANCE] }] },
  };
  // Driver v6: the matched document, or null when nothing matched.
  const doc = await users(db).findOneAndUpdate(filter, { $inc: { aiCallsUsed: 1 } }, { projection: { _id: 1 } });
  if (doc) {
    holder.reserved = true;
    holder.scope = 'user';
    holder.userId = userId;
    return 'reserved';
  }
  const exists = await users(db).findOne({ _id: userId }, { projection: { _id: 1 } });
  return exists ? 'over' : 'no_user';
}

/** Gives one call back (never below 0). Throws on a database error. */
async function refundAiCall(db, userId) {
  await users(db).updateOne({ _id: userId, aiCallsUsed: { $gt: 0 } }, { $inc: { aiCallsUsed: -1 } });
}

/**
 * Router middleware: one allowance holder per request; a reserved request that ended with 400 or more is refunded.
 * A request whose connection closed before the answer was sent keeps its reservation (the model was most likely
 * called).
 */
function trackAiAllowance(req, res, next) {
  const holder = { reserved: false };
  req.aiAllowance = holder;
  res.on('finish', () => {
    if (!holder.reserved || res.statusCode < 400) return;
    holder.reserved = false;
    const mongoose = require('mongoose');
    if (mongoose.connection.readyState !== 1) return;
    const db = mongoose.connection.db;
    let refund;
    if (holder.scope === 'scan') refund = refundScanCall(db, holder.businessId, holder.period);
    else if (holder.scope === 'business') refund = refundBusinessCall(db, holder.businessId, holder.period);
    else refund = refundAiCall(db, holder.userId);
    const done = refund.catch(() => {
      req.log?.warn({ event: 'ai.allowance.refund_failed', userId: holder.userId, businessId: holder.businessId });
    });
    pending.add(done);
    done.finally(() => pending.delete(done));
  });
  next();
}

const pending = new Set();
/** Test-only: wait until every refund started on `finish` has been written. */
async function _waitForRefundsForTests() {
  while (pending.size > 0) await Promise.all([...pending]);
}

module.exports = {
  allowanceOf, businessAllowanceOf, renewsOn, monthOf, isRealBusiness, INVOICE_SCAN_FEATURES, isScanFeature,
  scanAllowanceOf, reserveAiCall, refundAiCall, refundBusinessCall, refundScanCall, trackAiAllowance, _waitForRefundsForTests,
};
