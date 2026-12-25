'use strict';
/**
 * The one place the server calls Gemini (plan 395).
 *
 * Google's free tier gives each model its own daily bucket (20 to 500 calls/day on our key).
 * The admin orders the models (chain); every request makes exactly ONE Gemini call, on the
 * user's chosen model or the chain's first. When that model is out of its daily quota
 * (until midnight America/Los_Angeles) the caller gets 'model_exhausted' plus the next
 * usable model, and the user decides whether to switch — the server never retries on
 * another model by itself (Human decision, 2026-10-09: no unattended spend) (the front desk is the exception:
 * plan 701 `fallback`, plan 754 `firstLimitMs`).
 * Default order and per-model budgets: MODEL_DAILY_BUDGETS below.
 *
 * Exhausted state lives in memory and is mirrored on today's quota doc in GEMINI_USAGE
 * (see "Usage docs" below) so a restart doesn't burn a call re-discovering it.
 * Mongo errors are never blocking.
 */

const mongoose = require('mongoose');
const { isAiFeature } = require('../constants/ai-features');
const { recordAiUsage } = require('./ai-usage');
const { capState } = require('./ai-cap');
const { keyFor } = require('./ai-key');
const { reserveAiCall, isRealBusiness, isScanFeature } = require('./ai-allowance');

const GOOGLE_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
/** Plan 1010: the only hosts GEMINI_BASE_URL may name; the API key travels in the request address. */
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

/**
 * Free-tier requests per day, per model, for the shared key's project (no billing). Source:
 * ai.dev/rate-limit screenshot 2026-10-27, free-tier values read from the "Compare: Free tier"
 * column (approximate; Google does not guarantee them). Models with no entry have an unknown
 * budget. gemini-3-flash-preview uses the screenshot's gemini-3-flash row.
 * Informational: the chain reacts to the real 429, not to these.
 */
const MODEL_DAILY_BUDGETS = {
  'gemini-3.1-flash-lite': 500,
  'gemini-3.5-flash-lite': 500,
  'gemini-3.6-flash': 20,
  'gemini-3.8-flash': 20,
  'gemini-3-flash-preview': 20,
};

/**
 * The catalog: every free-tier model the server may call, in default order. Anything else —
 * an old saved chain entry or a GEMINI_MODELS name — is "removed" and never called (plan 412).
 *
 * Order rule (Human, 2026-10-19): largest free daily quota first, so users don't burn the small
 * buckets of the strong models before the big ones. The recipe eval only breaks ties
 * (3.1-flash-lite 20/25 beat 3.5-flash-lite 11/25, plan 395 G6); a model with an unknown
 * budget goes after every known one. A unit test holds this order.
 *
 * Dropped 2026-10-19 (plan 412): the 3.5 and 3.7 flash models — deprecated 2026-10-08,
 * Google answers them with gemini-3.6-flash / gemini-3.8-flash. Paid-only models never belong here.
 * Dropped 2026-11-24 (plan 730): gemini-2.5-flash-lite (Google answers 404 'no longer available') and gemini-2.5-flash
 * (shutdown 2026-12-01, aistudio.google.com/docs/deprecations).
 */
const DEFAULT_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-3-flash-preview',
];

/**
 * Plan 773: the models that edit an input picture and answer with a picture, asked only with `imageOutput`. Google gives
 * them no free tier (paid per picture), so they are not in the catalog above: never in the text chain and never picked
 * by a user. Sources, read on 2026-11-28: https://ai.google.dev/gemini-api/docs/pricing and .../docs/deprecations.
 */
const IMAGE_OUTPUT_MODELS = Object.freeze(['gemini-3.1-flash-lite-image']);

/** Models that accept inline images — every gemini-*-flash* model today (3-flash-preview included). */
const VISION_MODEL_PATTERN = /^gemini-[\d.]+-flash/;

const USAGE_COLLECTION = 'GEMINI_USAGE';
const RESET_TIME_ZONE = 'America/Los_Angeles';

const SETTINGS_DOC_ID = 'chain-settings';

/** model -> Date it becomes usable again */
const exhaustedUntil = new Map();
/** Plan 730: model -> Date Google's quota day resets; a model that answered 404 / "no longer available". Read only by the fallback. */
const goneUntil = new Map();
/** The admin's saved chain ([{ name, enabled }] in order), or null when none is saved. */
let adminSettings = null;
let loadPromise = null;
/** Plan 1010: the GEMINI_BASE_URL line is written once per process. */
let baseUrlLogged = false;

// ---------------------------------------------------------------------------
// Chain + reset time
// ---------------------------------------------------------------------------

function envModels() {
  return (process.env.GEMINI_MODELS || '')
    .split(',')
    .map(m => m.trim())
    .filter(Boolean);
}

/** True when the server may call `model` at all. */
function isCatalogModel(model) {
  return DEFAULT_MODELS.includes(model);
}

/**
 * The chain before any admin choice: the catalog models of GEMINI_MODELS (comma list) in its
 * order, else DEFAULT_MODELS. Removed names in GEMINI_MODELS are skipped.
 */
function baseChain() {
  const fromEnv = [...new Set(envModels().filter(isCatalogModel))];
  return fromEnv.length > 0 ? fromEnv : DEFAULT_MODELS;
}

/** Every model the admin may pick from — the fixed catalog, no runtime discovery. */
function modelCatalog() {
  return [...DEFAULT_MODELS];
}

/** Names in the admin's saved chain or GEMINI_MODELS that are no longer in the catalog. */
function removedModels() {
  const named = [...(adminSettings ?? []).map(e => e?.name), ...envModels()];
  return [...new Set(named.filter(n => typeof n === 'string' && !isCatalogModel(n)))];
}

/**
 * The admin's full list, in order, with on/off: the saved settings (models still in the
 * catalog), then any catalog model the settings don't mention, off. Without settings: the
 * base chain on, the rest of the catalog off. Removed models are left out (removedModels).
 */
function chainSettings() {
  const catalog = modelCatalog();
  if (!adminSettings) {
    const base = new Set(baseChain());
    return [...baseChain(), ...catalog.filter(m => !base.has(m))].map(name => ({ name, enabled: base.has(name) }));
  }
  const saved = adminSettings.filter(e => catalog.includes(e?.name));
  const savedNames = new Set(saved.map(e => e.name));
  return [...saved, ...catalog.filter(m => !savedNames.has(m)).map(name => ({ name, enabled: false }))];
}

/** The ordered chain callGemini walks: the admin's enabled models, else the base chain. Catalog only. */
function modelChain() {
  const enabled = chainSettings().filter(e => e.enabled).map(e => e.name);
  return enabled.length > 0 ? enabled : baseChain();
}

function isVisionModel(model) {
  return VISION_MODEL_PATTERN.test(model);
}

/**
 * Plan 619: the media each default model takes as input. Source: the model pages under
 * https://aistudio.google.com/docs/models/ read on 2026-11-17 (inputs listed: text, image, video, audio, PDF;
 * every catalog model takes all three since plan 730 dropped gemini-2.5-flash), https://aistudio.google.com/docs/audio and
 * https://aistudio.google.com/docs/document-processing.
 */
const ALL_MEDIA = ['image', 'audio', 'pdf'];
const MODEL_MEDIA = Object.freeze({
  'gemini-3.1-flash-lite': ALL_MEDIA,
  'gemini-3.5-flash-lite': ALL_MEDIA,
  'gemini-3.6-flash': ALL_MEDIA,
  'gemini-3.8-flash': ALL_MEDIA,
  'gemini-3-flash-preview': ALL_MEDIA,
});

/** True when the model takes the medium ('image' | 'audio' | 'pdf'); an unlisted model is judged by the vision pattern. */
function modelTakes(model, medium) {
  return MODEL_MEDIA[model]?.includes(medium) ?? (medium === 'image' && isVisionModel(model));
}

function logBaseUrlOnce(level, fields) {
  if (baseUrlLogged) return;
  baseUrlLogged = true;
  require('../logger').logger[level](fields);
}

/** The override as this process may use it, or the reason it may not. */
function readBaseUrlOverride(value) {
  if (process.env.NODE_ENV === 'production') return { reason: 'production' };
  let url;
  try {
    url = new URL(value);
  } catch {
    return { reason: 'invalid' };
  }
  if (url.protocol !== 'http:') return { reason: 'invalid' };
  if (!LOCAL_HOSTS.has(url.hostname)) return { reason: 'not_local' };
  return { base: `${url.origin}${url.pathname.replace(/\/+$/, '')}`, host: url.host };
}

/**
 * Plan 1010: where the model is asked. Google's address, unless GEMINI_BASE_URL names a program on this PC and
 * NODE_ENV is not production (the local stand-in of scripts/operator-sim). Read at every call.
 */
function geminiBaseUrl() {
  const value = process.env.GEMINI_BASE_URL;
  if (!value) return GOOGLE_BASE_URL;
  const { base, host, reason } = readBaseUrlOverride(value);
  if (reason) {
    logBaseUrlOnce('warn', { event: 'gemini.base_url.ignored', reason });
    return GOOGLE_BASE_URL;
  }
  logBaseUrlOnce('info', { event: 'gemini.base_url.override', host });
  return base;
}

function modelUrl(model) {
  return `${geminiBaseUrl()}/${model}:generateContent`;
}

/** Milliseconds the reset time zone is ahead of UTC at `date` (negative for LA). */
function zoneOffsetMs(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: RESET_TIME_ZONE,
    hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(date);
  const get = type => Number(parts.find(p => p.type === type).value);
  const wallAsUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return wallAsUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Next midnight in America/Los_Angeles after `now` — when Google resets free-tier daily quotas. */
function nextResetAt(now = new Date()) {
  const local = new Date(now.getTime() + zoneOffsetMs(now));
  const nextMidnightWall = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1);
  const guess = nextMidnightWall - zoneOffsetMs(now);
  // Re-read the offset at the guess so a DST change before midnight lands exactly on 00:00.
  return new Date(nextMidnightWall - zoneOffsetMs(new Date(guess)));
}

/** True when a Gemini 429 body names a per-day quota (not the per-minute one). */
function isDailyQuota(body) {
  const details = Array.isArray(body?.error?.details) ? body.error.details : [];
  return details.some(d => Array.isArray(d.violations) && d.violations.some(v => /PerDay/.test(v.quotaId ?? '')));
}

// ---------------------------------------------------------------------------
// Usage docs (GEMINI_USAGE)
//   { _id: 'YYYY-MM-DD' (UTC), count }        — total calls; shared with the Python seeder
//   { _id: 'quota-YYYY-MM-DD' (LA date), calls: { <model>: n }, exhausted: { <model>: iso } }
//                                              — per model, on Google's quota day
// ---------------------------------------------------------------------------

function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10); // "YYYY-MM-DD"
}

/** Google's quota day: the calendar date in America/Los_Angeles. */
function quotaDayKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: RESET_TIME_ZONE }).format(date); // "YYYY-MM-DD"
}

function quotaDocId(date = new Date()) {
  return `quota-${quotaDayKey(date)}`;
}

function usageCol() {
  return mongoose.connection.db.collection(USAGE_COLLECTION);
}

/** Mongo field names can't hold dots; model names do. */
function encodeModelKey(model) {
  return model.replace(/\./g, '_');
}

/** Today's dispatched-call count. Non-blocking: DB errors read as 0. */
async function getUsageCount() {
  try {
    const doc = await usageCol().findOne({ _id: todayKey() });
    return doc ? doc.count ?? 0 : 0;
  } catch {
    return 0;
  }
}

/** Counts one dispatched call, in total and for its model. Non-blocking: DB errors are ignored. */
async function incrementUsage(model) {
  try {
    const now = new Date();
    await Promise.all([
      usageCol().updateOne({ _id: todayKey(now) }, { $inc: { count: 1 } }, { upsert: true }),
      usageCol().updateOne({ _id: quotaDocId(now) }, { $inc: { [`calls.${encodeModelKey(model)}`]: 1 } }, { upsert: true }),
    ]);
  } catch {
    // don't crash the AI call over the counter
  }
}

async function persistExhausted(model, resetAt, now) {
  try {
    await usageCol().updateOne(
      { _id: quotaDocId(now) },
      { $set: { [`exhausted.${encodeModelKey(model)}`]: resetAt.toISOString() } },
      { upsert: true }
    );
  } catch {
    // the in-memory map still holds it
  }
}

/** Today's quota doc, or {} when there is none or the DB is unreachable. */
async function readQuotaDoc(now = new Date()) {
  try {
    return (await usageCol().findOne({ _id: quotaDocId(now) })) ?? {};
  } catch {
    return {};
  }
}

/**
 * Restores the admin's chain settings and today's exhausted models. Retried on the next
 * call if the DB isn't reachable yet.
 */
function ensureLoaded() {
  if (!loadPromise) {
    loadPromise = (async () => {
      const now = new Date();
      const [settings, doc] = await Promise.all([
        usageCol().findOne({ _id: SETTINGS_DOC_ID }),
        usageCol().findOne({ _id: quotaDocId(now) }),
      ]);
      adminSettings = Array.isArray(settings?.models) ? settings.models : null;
      const byKey = new Map([...modelCatalog(), ...IMAGE_OUTPUT_MODELS].map(m => [encodeModelKey(m), m]));
      for (const [key, iso] of Object.entries(doc?.exhausted ?? {})) {
        const model = byKey.get(key);
        const resetAt = new Date(iso);
        if (!model || Number.isNaN(resetAt.getTime()) || resetAt <= now) continue;
        exhaustedUntil.set(model, resetAt);
      }
    })().catch(() => {
      loadPromise = null;
    });
  }
  return loadPromise;
}

// ---------------------------------------------------------------------------
// Exhausted state + budget
// ---------------------------------------------------------------------------

function exhaustedResetAt(model, now) {
  const resetAt = exhaustedUntil.get(model);
  if (!resetAt) return null;
  if (resetAt <= now) {
    exhaustedUntil.delete(model);
    return null;
  }
  return resetAt;
}

function goneResetAt(model, now) {
  const resetAt = goneUntil.get(model);
  if (!resetAt) return null;
  if (resetAt <= now) {
    goneUntil.delete(model);
    return null;
  }
  return resetAt;
}

/** Plan 730: usable by the fallback loop = neither out of its daily quota nor gone. */
function usableForFallback(model, now) {
  return exhaustedResetAt(model, now) === null && goneResetAt(model, now) === null;
}

function markExhausted(model, now) {
  const resetAt = nextResetAt(now);
  exhaustedUntil.set(model, resetAt);
  persistExhausted(model, resetAt, now);
  return resetAt;
}

/**
 * Per-model status for GET /usage: quota state plus today's budget. `used` counts this
 * server's calls on Google's quota day; a model Google reports exhausted has 0 remaining
 * whatever the count says (other callers on the key, e.g. the seeder, spend it too).
 */
async function getModelStatus(names) {
  await ensureLoaded();
  const now = new Date();
  const calls = (await readQuotaDoc(now)).calls ?? {};
  return (names ?? modelChain()).map(name => {
    const resetAt = exhaustedResetAt(name, now);
    const dailyBudget = MODEL_DAILY_BUDGETS[name] ?? null;
    const used = calls[encodeModelKey(name)] ?? 0;
    const remaining = resetAt !== null ? 0 : dailyBudget === null ? null : Math.max(0, dailyBudget - used);
    return { name, exhausted: resetAt !== null, resetAt: resetAt ? resetAt.toISOString() : null, dailyBudget, used, remaining };
  });
}

/**
 * The admin view: every catalog model in chain order, on/off, with today's status, then the
 * removed models an old saved chain or GEMINI_MODELS still names (removed: true, always off).
 */
async function getChainSettings() {
  await ensureLoaded();
  const settings = chainSettings();
  const status = await getModelStatus(settings.map(e => e.name));
  const kept = settings.map((e, i) => ({ ...status[i], enabled: e.enabled, vision: isVisionModel(e.name), removed: false }));
  const removed = removedModels().map(name => ({
    name, exhausted: false, resetAt: null, dailyBudget: null, used: 0, remaining: null,
    enabled: false, vision: false, removed: true,
  }));
  return [...kept, ...removed];
}

/**
 * Returns an error string for a bad admin chain list, or null. A removed model may appear only
 * switched off (the admin screen lists it); saving drops it.
 */
function validateChainSettings(models) {
  if (!Array.isArray(models)) return 'models must be an array';
  const catalog = modelCatalog();
  if (models.some(e => typeof e?.name === 'string' && !catalog.includes(e.name) && e.enabled === true)) return 'removed model';
  models = models.filter(e => catalog.includes(e?.name) || typeof e?.name !== 'string' || e.enabled !== false);
  const names = models.map(e => e?.name);
  if (models.some(e => typeof e?.enabled !== 'boolean')) return 'every model needs a boolean "enabled"';
  if (names.some(n => !catalog.includes(n))) return 'unknown model';
  if (new Set(names).size !== names.length) return 'duplicate model';
  if (!models.some(e => e.enabled)) return 'at least one model must stay on';
  return null;
}

/**
 * Saves the admin's chain ([{ name, enabled }] in order; null = back to the default).
 * Returns an error string for a bad list, or null. Applies at once on this server.
 */
async function saveChainSettings(models) {
  await ensureLoaded();
  if (models === null) {
    await usageCol().deleteOne({ _id: SETTINGS_DOC_ID });
    adminSettings = null;
    return null;
  }
  const error = validateChainSettings(models);
  if (error) return error;
  const catalog = modelCatalog();
  const clean = models.filter(e => catalog.includes(e.name)).map(e => ({ name: e.name, enabled: e.enabled }));
  await usageCol().updateOne({ _id: SETTINGS_DOC_ID }, { $set: { models: clean, updatedAt: new Date() } }, { upsert: true });
  adminSettings = clean;
  return null;
}

/** Chain-wide budget for today: sum of the known per-model budgets, used, and remaining. */
function summarizeBudget(models) {
  const known = models.filter(m => m.dailyBudget !== null);
  const budget = known.reduce((sum, m) => sum + m.dailyBudget, 0);
  const remaining = known.reduce((sum, m) => sum + m.remaining, 0);
  return { budget, used: budget - remaining, remaining };
}

// ---------------------------------------------------------------------------
// The call
// ---------------------------------------------------------------------------

/** The first model in `candidates` that isn't out of its daily quota, or null. */
function firstUsable(candidates, now) {
  return candidates.find(m => exhaustedResetAt(m, now) === null) ?? null;
}

/** 'all_exhausted' with the earliest reset among `candidates`. */
function allExhausted(candidates) {
  const resets = candidates.map(m => exhaustedUntil.get(m)).filter(Boolean).sort((a, b) => a - b);
  return { kind: 'all_exhausted', resetAt: resets[0] ? resets[0].toISOString() : null };
}

/**
 * Every real HTTP call writes one ledger row (plan 566); `usage: { businessId, userId?, feature }`
 * is required (a call without it throws under vitest). Sends `body` to ONE model — the server never switches models by
 * itself (plan 395, Human 2026-10-09: switching models is the user's decision) EXCEPT for a caller that passes
 * `fallback: true` — the unattended front desk (plan 701), which has no user to ask — and then only among the
 * free-tier catalog models on the shared key. Plan 614: the same model is tried
 * again, up to 4 calls in all, when a failure goes away by itself (network drop, 429 not daily, 5xx). With
 * `fallback` an overloaded answer (network, timeout, 429 not daily, 500/502/503/504) moves the next attempt to the next
 * usable model of the chain (wrapping; one usable model = the same model); `deadlineMs` ends the request when less
 * than 2000 ms would be left for the next call. Plan 754 (R-30): with `fallback`, `firstLimitMs` cuts the FIRST
 * HTTP call of the request after that many milliseconds when a next model with a large free bucket is usable, and
 * moves to it; the cut marks nothing and is recorded as `slow`. `onCall` is told about every HTTP call. Only the
 * front desk passes them. The model is
 * `model` when the user picked one (it must be an enabled chain model), else the first in
 * the chain. If that model is out of its daily quota — known already, or learned from this
 * call's 429 — the result is 'model_exhausted' naming the next usable model, and the user
 * decides whether to send again on it. A requested model no longer in the catalog is refused
 * without a call (plan 412). `imageOutput` (plan 773) asks for a picture back: the call goes to IMAGE_OUTPUT_MODELS
 * instead of the chain. Never throws. Returns:
 *   { kind: 'ok', model, data }
 *   { kind: 'image_off', code: 'IMAGE_AI_OFF' }  (plan 808: `imageOutput` without `imageAllowed`; no call made)
 *   { kind: 'business_cap', model, cap, used }  (plan 617: monthly cap reached; no call made)
 *   { kind: 'model_removed', model }
 *   { kind: 'model_exhausted', model, nextModel, resetAt }
 *   { kind: 'all_exhausted', resetAt }          (ISO string or null)
 *   { kind: 'gemini_error', model, status, message }
 *   { kind: 'timeout' | 'network', model }
 */
async function callGeminiInner({
  body, timeoutMs, log, eventPrefix, needsVision = false, needsMedia, imageOutput = false, imageAllowed = false, model: requested, usage, fallback = false, deadlineMs,
  firstLimitMs, onCall,
}) {
  let meter = true;
  if (!usage || !isAiFeature(usage.feature)) {
    if (process.env.VITEST) throw new Error('callGemini: usage.feature required');
    log.error({ event: 'ai.usage.missing', eventPrefix });
    meter = false;
  }
  // Plan 736: a signed-in call must carry the request's allowance holder (usageOf in routes/ai.js adds it).
  // The simulator's test conversations run as the user 'sim': nobody is signed in, so there is no allowance to carry.
  if (process.env.VITEST && typeof usage?.userId === 'string' && usage.userId && usage.userId !== 'sim' && !usage.allowance) {
    throw new Error('callGemini: usage.allowance required for a signed-in call');
  }
  // Plan 808: the paid picture model is never reached unless the caller says the user may (second lock after requireImageAi).
  if (imageOutput && !imageAllowed) {
    log.warn({ event: `${eventPrefix}.image_off` });
    return { kind: 'image_off', code: 'IMAGE_AI_OFF' };
  }
  let medium = needsVision ? 'image' : null;
  if (needsMedia !== undefined) {
    if (ALL_MEDIA.includes(needsMedia)) medium = needsMedia;
    else if (process.env.VITEST) throw new Error('callGemini: unknown needsMedia');
    else log.error({ event: 'ai.media.unknown', eventPrefix });
  }
  await ensureLoaded();
  if (typeof requested === 'string' && !isCatalogModel(requested)) {
    log.warn({ event: `${eventPrefix}.model_removed`, model: requested });
    return { kind: 'model_removed', model: requested };
  }
  const apiKey = keyFor(usage?.businessId);
  const candidates = imageOutput
    ? [...IMAGE_OUTPUT_MODELS]
    : modelChain().filter(m => !medium || modelTakes(m, medium));
  const now = new Date();
  if (!firstUsable(candidates, now)) {
    if (medium && candidates.length === 0) log.warn({ event: 'ai.media.no_model', medium });
    return allExhausted(candidates);
  }

  const model = candidates.includes(requested) ? requested : candidates[0];
  // Plan 617: a business over its monthly token cap gets no request (C-AICAP). A ledger problem never blocks AI.
  const capId = usage?.businessId;
  if (typeof capId === 'string' && capId && capId !== '__platform__' && capId !== '__master__' && mongoose.connection.readyState === 1) {
    try {
      const state = await capState(mongoose.connection.db, capId, Date.now());
      if (state.over) {
        if (meter) recordAiUsage({ usage, model, ok: false, errorCode: 'business_cap', latencyMs: 0, log });
        log.info({ event: 'ai.cap.refused', feature: usage.feature });
        return { kind: 'business_cap', model, cap: state.cap, used: state.used };
      }
    } catch {
      log.warn({ event: 'ai.cap.check_failed', businessId: capId });
    }
  }
  const knownReset = exhaustedResetAt(model, now);
  if (knownReset && fallback) {
    // Plan 701: nobody is there to choose the next model; start on the first usable one (one exists: checked above).
    const start = candidates.find(m => usableForFallback(m, now));
    if (!start) return allExhausted(candidates);
    return callWithFallback({
      model: start, body, timeoutMs, deadlineMs, log, eventPrefix, apiKey, usage, meter, candidates, now, firstLimitMs, onCall,
    });
  }
  if (knownReset) {
    return { kind: 'model_exhausted', model, nextModel: firstUsable(candidates, now), resetAt: knownReset.toISOString() };
  }
  const reserved = await reserveAllowance(usage, log, now);
  if (reserved === 'scan_over') {
    // Plan 803: the business's invoice-scan number is spent; no request to Google, nothing counted.
    if (meter) recordAiUsage({ usage, model, ok: false, errorCode: 'ai_scan_allowance_exhausted', latencyMs: 0, log });
    log.info({ event: 'ai.scan_allowance.refused', feature: usage.feature });
    return { kind: 'scan_allowance_exhausted', model, renewsOn: usage.allowance.renewsOn };
  }
  if (reserved === 'over') {
    if (meter) recordAiUsage({ usage, model, ok: false, errorCode: 'ai_budget_exhausted', latencyMs: 0, log });
    log.info({ event: 'ai.allowance.refused', feature: usage.feature });
    const scope = usage.allowance?.overScope === 'business' ? 'business' : 'user';
    return scope === 'business'
      ? { kind: 'ai_budget_exhausted', model, scope, renewsOn: usage.allowance.renewsOn }
      : { kind: 'ai_budget_exhausted', model, scope };
  }

  // Plan 614: a failure that goes away by itself (Google overloaded or unavailable, a dropped connection) is
  // tried again, up to MAX_ATTEMPTS calls in all. Every attempt is a real call and is counted and logged on its own.
  if (fallback) {
    // Plan 730: a model that answered "gone" earlier today is skipped; none usable -> all_exhausted as today.
    const start = usableForFallback(model, now) ? model : candidates.find(m => usableForFallback(m, now));
    if (!start) return allExhausted(candidates);
    return callWithFallback({
      model: start, body, timeoutMs, deadlineMs, log, eventPrefix, apiKey, usage, meter, candidates, now, firstLimitMs, onCall,
    });
  }
  let result;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    result = await callOnce({ model, body, timeoutMs, log, eventPrefix, apiKey, usage, meter, candidates, now, onCall });
    if (!isTransient(result) || attempt === MAX_ATTEMPTS) break;
    log.warn({ event: `${eventPrefix}.retry`, model, attempt, kind: result.kind, status: result.status });
    await sleep(retryDelayMs(attempt));
  }
  return result;
}

/**
 * The public entry. Plan 803: every 429 that means "the free daily model quota" (`model_exhausted`, `all_exhausted`)
 * says whether the call was an invoice scan, so the screen can show the scan's own busy-today message. Set here once,
 * so no result path (early, fallback, retry loop) misses it. See callGeminiInner for the result kinds; also
 * `{ kind: 'scan_allowance_exhausted', model, renewsOn }` (plan 803: the business's scan number is spent; no call made).
 */
async function callGemini(options) {
  const result = await callGeminiInner(options);
  if (result && (result.kind === 'model_exhausted' || result.kind === 'all_exhausted')) {
    return { ...result, scan: isScanFeature(options?.usage?.feature) };
  }
  return result;
}

/**
 * Plan 736: takes one call from the signed-in user's lifetime AI allowance, once per request (`usage.allowance` is
 * the request's holder from trackAiAllowance). Returns 'over' when the user has used it all, 'scan_over' (plan 803)
 * when an invoice scan's number is spent, else false. A platform admin
 * (`usage.unlimited`) is never counted; a database error or Mongo not connected never blocks AI.
 */
async function reserveAllowance(usage, log, clock) {
  const userId = usage?.userId;
  if (typeof userId !== 'string' || !userId) return false;
  if (!usage.allowance) return false;
  if (usage.unlimited === true || usage.allowance.reserved) return false;
  if (mongoose.connection.readyState !== 1) return false;
  try {
    // Plan 796: a real business is counted per month on the business; an invoice scan is never counted here.
    const opts = { businessId: usage.businessId, feature: usage.feature, now: clock instanceof Date ? clock.getTime() : Date.now() };
    const state = await reserveAiCall(mongoose.connection.db, usage.allowance, userId, opts);
    return state === 'over' || state === 'scan_over' ? state : false;
  } catch {
    log.warn(isScanFeature(usage.feature)
      ? { event: 'ai.scan_allowance.check_failed', businessId: usage.businessId }
      : isRealBusiness(usage.businessId)
      ? { event: 'ai.allowance.check_failed', businessId: usage.businessId }
      : { event: 'ai.allowance.check_failed', userId });
    return false;
  }
}

const MAX_ATTEMPTS = 4;
const MIN_CALL_MS = 2000;
// Plan 754 (R-30): a call cut for slowness may move only to a model with at least 100 free requests a day, and only
// while that model has used less than half of them today (decisions D80, D81: free tier only; the small buckets are
// not spent early).
const SLOW_SWITCH_MIN_BUDGET = 100;
const SLOW_SWITCH_BUDGET_SHARE = 0.5;
const FALLBACK_STATUSES = new Set([429, 500, 502, 503, 504]);

/** Plan 701: with `fallback`, a call worth moving to another model: network, timeout, 429 (not daily) or 5xx. */
function isOverloaded(result) {
  if (result.kind === 'network' || result.kind === 'timeout') return true;
  return result.kind === 'gemini_error' && FALLBACK_STATUSES.has(result.status);
}

/** Plan 730: with `fallback`, a model Google no longer serves: a 404, or a message saying "no longer available". Not a retry case. */
function isGone(result) {
  return result.kind === 'gemini_error' && (result.status === 404 || /no longer available/i.test(result.message ?? ''));
}

/** The next usable model after `current` in chain order, wrapping around; `current` itself when it is the only one. */
function nextUsableAfter(candidates, current, now) {
  const at = candidates.indexOf(current);
  for (let i = 1; i <= candidates.length; i++) {
    const m = candidates[(at + i) % candidates.length];
    if (usableForFallback(m, now)) return m;
  }
  return null;
}

/** Plan 754 (R-30): the model a call cut for slowness may move to from `current`, or null (then nothing is cut). */
async function slowTarget(candidates, current, now) {
  const next = nextUsableAfter(candidates, current, now);
  if (!next || next === current) return null;
  const budget = MODEL_DAILY_BUDGETS[next] ?? 0;
  if (budget < SLOW_SWITCH_MIN_BUDGET) return null;
  const used = (await readQuotaDoc(now)).calls?.[encodeModelKey(next)] ?? 0;
  return used >= budget * SLOW_SWITCH_BUDGET_SHARE ? null : next;
}

/** Plan 701: the retry loop of a caller that passes `fallback` (the front desk). At most MAX_ATTEMPTS calls in all. */
async function callWithFallback({
  model, body, timeoutMs, deadlineMs, log, eventPrefix, apiKey, usage, meter, candidates, now, firstLimitMs, onCall,
}) {
  const startedAt = Date.now();
  const hasDeadline = typeof deadlineMs === 'number';
  let current = model;
  let result;
  const mayCut = typeof firstLimitMs === 'number' && firstLimitMs > 0 && firstLimitMs < timeoutMs;
  const slowTo = mayCut ? await slowTarget(candidates, current, new Date()) : null;
  let slowed = false;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const remaining = hasDeadline ? deadlineMs - (Date.now() - startedAt) : Infinity;
    const cuts = attempt === 1 && !!slowTo;
    const limit = Math.min(cuts ? firstLimitMs : timeoutMs, remaining);
    result = await callOnce({
      model: current, body, timeoutMs: limit, log, eventPrefix, apiKey, usage, meter, candidates, now, onCall,
      slowLimit: cuts && limit === firstLimitMs,
    });
    if (attempt === MAX_ATTEMPTS) break;
    let next;
    let wait;
    if (result.slow) {
      // The next model is another model: no pause.
      next = slowTo;
      wait = 0;
      slowed = true;
    } else if (result.kind === 'model_exhausted') {
      next = result.nextModel;
      wait = 0;
    } else if (isGone(result)) {
      const resetAt = nextResetAt(new Date());
      goneUntil.set(current, resetAt);
      log.warn({ event: 'ai.model.gone', model: current, resetAt: resetAt.toISOString() });
      next = nextUsableAfter(candidates, current, new Date());
      if (next === current) next = null;
      wait = 0;
    } else if (isOverloaded(result)) {
      next = nextUsableAfter(candidates, current, new Date());
      wait = retryDelayMs(attempt);
    } else {
      break;
    }
    // A request whose first call was cut never reaches a small bucket: back to its first model, which was only slow.
    if (slowed && next && (MODEL_DAILY_BUDGETS[next] ?? 0) < SLOW_SWITCH_MIN_BUDGET) next = model;
    if (!next) break;
    if (hasDeadline && deadlineMs - (Date.now() - startedAt) - wait < MIN_CALL_MS) break;
    let kind = result.kind;
    if (isGone(result)) kind = 'gone';
    if (result.slow) kind = 'slow';
    const fields = { from: current, to: next, attempt, kind, status: result.status };
    if (next !== current) log.warn({ event: `${eventPrefix}.fallback`, ...fields });
    else log.warn({ event: `${eventPrefix}.retry`, model: current, attempt, kind: result.kind, status: result.status });
    if (wait > 0) await sleep(wait);
    current = next;
  }
  return result;
}
const TRANSIENT_STATUSES = new Set([429, 500, 502, 503, 504]);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
/** 0.5 s, 1 s, 2 s between attempts; no wait under the test runner. */
const retryDelayMs = attempt => (process.env.VITEST ? 0 : 500 * 2 ** (attempt - 1));

/** True for a failure worth another try: a network drop, or Google answering 429 (not the daily quota) or 5xx. */
function isTransient(result) {
  if (result.kind === 'network') return true;
  return result.kind === 'gemini_error' && TRANSIENT_STATUSES.has(result.status);
}

/** One real HTTP call: one usage count and one ledger row (plan 566), whatever the outcome. */
async function callOnce({
  model, body, timeoutMs, log, eventPrefix, apiKey, usage, meter, candidates, now, slowLimit = false, onCall,
}) {
  const startedAt = Date.now();
  const record = (ok, errorCode, data) => {
    if (!meter) return;
    recordAiUsage({ usage, model, ok, errorCode, data, body, latencyMs: Date.now() - startedAt, log });
  };
  /** Plan 754: every way out tells `onCall` about this call. */
  const done = result => {
    if (typeof onCall !== 'function') return result;
    const ok = result.kind === 'ok';
    try {
      onCall({
        model, ms: Date.now() - startedAt, ok, ...(!ok && { reason: result.slow ? 'slow' : result.kind }),
        ...(result.status !== undefined && { status: result.status }), ...(slowLimit && { limitMs: timeoutMs }),
      });
    } catch {
      // A caller's callback never changes the result.
    }
    return result;
  };

  await incrementUsage(model);
  log.info({ event: `${eventPrefix}.gemini_call`, model });

  let res;
  try {
    res = await fetch(`${modelUrl(model)}?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      if (slowLimit) {
        // Cut by our own limit: nothing is marked exhausted or gone.
        record(false, 'slow');
        log.warn({ event: `${eventPrefix}.slow`, model, limitMs: timeoutMs });
        return done({ kind: 'timeout', model, slow: true });
      }
      record(false, 'timeout');
      log.warn({ event: `${eventPrefix}.timeout`, model });
      return done({ kind: 'timeout', model });
    }
    record(false, 'network');
    log.error({ err, event: `${eventPrefix}.failed`, model });
    return done({ kind: 'network', model });
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    if (res.status === 429 && isDailyQuota(errBody)) {
      record(false, 'quota');
      const resetAt = markExhausted(model, now);
      const nextModel = firstUsable(candidates, now);
      log.warn({ event: 'ai.model.exhausted', model, nextModel, resetAt: resetAt.toISOString() });
      if (!nextModel) return done(allExhausted(candidates));
      return done({ kind: 'model_exhausted', model, nextModel, resetAt: resetAt.toISOString() });
    }
    record(false, `http_${res.status}`);
    const message = errBody?.error?.message ?? '';
    log.error({ event: `${eventPrefix}.gemini_failed`, model, status: res.status, geminiMessage: message });
    return done({ kind: 'gemini_error', model, status: res.status, message });
  }

  let data;
  try {
    data = await res.json();
  } catch {
    record(false, 'unreadable');
    log.error({ event: `${eventPrefix}.gemini_failed`, model, status: res.status, geminiMessage: 'unreadable response body' });
    return done({ kind: 'gemini_error', model, status: res.status, message: 'unreadable response body' });
  }
  record(true, undefined, data);
  return done({ kind: 'ok', model, data });
}

/** The text of the first candidate's first part, or '' — what every route parses. */
function responseText(data) {
  return data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
}

/** The picture types a model's picture answer may have. */
const ANSWER_IMAGE_TYPES = ['image/png', 'image/jpeg'];

/** The first candidate's last picture as `{ mimeType, base64 }`, or null; a "thought" draft picture is not the answer. */
function responseImage(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return null;
  const part = parts.findLast(
    p => !p?.thought && p?.inlineData?.data && ANSWER_IMAGE_TYPES.includes(p.inlineData.mimeType)
  );
  return part ? { mimeType: part.inlineData.mimeType, base64: part.inlineData.data } : null;
}

/** Test-only: forget all exhausted state and reload from Mongo on the next call. */
function resetForTests() {
  exhaustedUntil.clear();
  goneUntil.clear();
  adminSettings = null;
  loadPromise = null;
  baseUrlLogged = false;
}

/** Test-only: set the admin's chain without Mongo. */
function setChainSettingsForTests(models) {
  adminSettings = models;
}

module.exports = {
  DEFAULT_MODELS,
  IMAGE_OUTPUT_MODELS,
  MODEL_DAILY_BUDGETS,
  callGemini,
  geminiBaseUrl,
  getChainSettings,
  getModelStatus,
  saveChainSettings,
  validateChainSettings,
  getUsageCount,
  isCatalogModel,
  isDailyQuota,
  isVisionModel,
  MODEL_MEDIA,
  modelTakes,
  modelCatalog,
  modelChain,
  modelUrl,
  nextResetAt,
  removedModels,
  quotaDayKey,
  summarizeBudget,
  responseImage,
  responseText,
  todayKey,
  resetForTests,
  setChainSettingsForTests,
};
