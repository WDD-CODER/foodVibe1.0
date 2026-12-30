'use strict';
/**
 * The one place the server calls an AI provider (plan 395; plan 1019: any provider, through its adapter).
 *
 * A caller passes a neutral request (`neutral.js`) and gets a neutral answer; the adapter of the provider that
 * `provider-config.js` names translates both. This file holds what is the same for every provider: the model chain,
 * the daily quotas, the retries, the fallback, the caps, the allowance and the ledger row. Plan 1026: a second provider
 * (`AI_FALLBACK_PROVIDER`) answers what the main one cannot do, and once when the main one is down.
 *
 * Google's free tier gives each model its own daily bucket (20 to 500 calls/day on our key).
 * The admin orders the models (chain); every request makes exactly ONE model call, on the
 * user's chosen model or the chain's first. When that model is out of its daily quota
 * (until the provider's quota day resets) the caller gets 'model_exhausted' plus the next
 * usable model, and the user decides whether to switch — the server never retries on
 * another model by itself (Human decision, 2026-10-09: no unattended spend) (the front desk is the exception:
 * plan 701 `fallback`, plan 754 `firstLimitMs`).
 *
 * Exhausted state lives in memory and is mirrored on today's quota doc in GEMINI_USAGE
 * (see "Usage docs" below) so a restart doesn't burn a call re-discovering it.
 * Mongo errors are never blocking.
 */

const mongoose = require('mongoose');
const { isAiFeature } = require('../../constants/ai-features');
const { recordAiUsage } = require('../ai-usage');
const { capState } = require('../ai-cap');
const config = require('./provider-config');
const { isUnserved, mayFallBack } = require('./failover');
const { reserveAiCall, isRealBusiness, isScanFeature } = require('../ai-allowance');

const ADAPTERS = Object.freeze({
  gemini: require('./adapters/gemini'),
  claude: require('./adapters/claude'),
  openai: require('./adapters/openai'),
});

/** Every medium a feature may ask for; an adapter lists the ones its provider takes. */
const KNOWN_MEDIA = Object.freeze(['image', 'audio', 'pdf']);

/** The adapter in use; with an unknown provider the default one, so the model lists still answer (no call is made then). */
function adapter(name = config.provider() ?? config.DEFAULT_PROVIDER) {
  return ADAPTERS[name];
}

/** The provider in use that owns `model`, by its name; the main one when no name pattern fits. */
function providerOf(model) {
  const main = config.provider() ?? config.DEFAULT_PROVIDER;
  return [main, config.fallbackProvider()].find(name => name && adapter(name).models.namePattern.test(model)) ?? main;
}

/** The provider of a ledger row: written only while there is a fallback, when a row could be of either. */
const ledgerProvider = name => (config.fallbackProvider() ? name : undefined);

const USAGE_COLLECTION = 'GEMINI_USAGE';

const SETTINGS_DOC_ID = 'chain-settings';

/** model -> Date it becomes usable again */
const exhaustedUntil = new Map();
/** Plan 730: model -> Date the quota day resets; a model that answered 404 / "no longer available". Read only by the fallback. */
const goneUntil = new Map();
/** The admin's saved chain ([{ name, enabled }] in order), or null when none is saved. */
let adminSettings = null;
let loadPromise = null;

// ---------------------------------------------------------------------------
// Chain + reset time
// ---------------------------------------------------------------------------

/** True when the server may call `model` of the provider at all. */
function isCatalogModel(model, name) {
  return adapter(name).models.catalog.includes(model);
}

/**
 * The chain before any admin choice: the catalog models of the models setting in its
 * order, else the whole catalog. Removed names in the setting are skipped.
 */
function baseChain(name) {
  const configured = [...new Set(config.configuredModels(name).filter(model => isCatalogModel(model, name)))];
  return configured.length > 0 ? configured : adapter(name).models.catalog;
}

/** Every model the admin may pick from — the fixed catalog, no runtime discovery. */
function modelCatalog(name) {
  return [...adapter(name).models.catalog];
}

/** True for a model of a provider that is not in use now: nobody retired it. */
function isOtherProvidersModel(name) {
  const current = adapter();
  return Object.values(ADAPTERS).some(a => a !== current && a.models.namePattern.test(name));
}

/**
 * Names in the admin's saved chain or the models setting that are no longer in the catalog.
 * After a change of provider the old provider's models are left out: they still exist, only not here.
 */
function removedModels() {
  const named = [...(adminSettings ?? []).map(e => e?.name), ...config.configuredModels()];
  const isRemoved = n => typeof n === 'string' && !isCatalogModel(n) && !isOtherProvidersModel(n);
  return [...new Set(named.filter(isRemoved))];
}

/** The list without a saved chain: the base chain on, the rest of the catalog off. */
function baseSettings(catalog, provider) {
  const base = new Set(baseChain(provider));
  return [...base, ...catalog.filter(m => !base.has(m))].map(name => ({ name, enabled: base.has(name) }));
}

/**
 * The admin's full list, in order, with on/off: the saved settings (models still in the
 * catalog), then any catalog model the settings don't mention, off. Without settings: the
 * base chain on, the rest of the catalog off. Removed models are left out (removedModels).
 */
function chainSettings(provider) {
  const catalog = modelCatalog(provider);
  // Plan 1020: a chain saved for another provider names none of these models; it counts as no saved chain.
  const saved = (adminSettings ?? []).filter(e => catalog.includes(e?.name));
  if (saved.length === 0) return baseSettings(catalog, provider);
  const savedNames = new Set(saved.map(e => e.name));
  return [...saved, ...catalog.filter(m => !savedNames.has(m)).map(name => ({ name, enabled: false }))];
}

/** The ordered chain callAi walks: the admin's enabled models, else the base chain. Catalog only. */
function modelChain(provider) {
  const enabled = chainSettings(provider).filter(e => e.enabled).map(e => e.name);
  return enabled.length > 0 ? enabled : baseChain(provider);
}

/** True when the model takes the medium ('image' | 'audio' | 'pdf'). */
function modelTakes(model, medium) {
  return adapter(providerOf(model)).models.takes(model, medium);
}

const isVisionModel = model => modelTakes(model, 'image');

/** The model's free requests a day, or null when nobody knows. */
const dailyBudgetOf = model => adapter(providerOf(model)).models.dailyBudgets[model] ?? null;

/** Milliseconds the reset time zone is ahead of UTC at `date` (negative west of it). */
function zoneOffsetMs(date, provider) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: adapter(provider).capabilities.quotaTimeZone,
    hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(date);
  const get = type => Number(parts.find(p => p.type === type).value);
  const wallAsUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return wallAsUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** The next midnight after `now` in the provider's quota time zone, when the free daily quotas reset. */
function nextResetAt(now = new Date(), provider = undefined) {
  const local = new Date(now.getTime() + zoneOffsetMs(now, provider));
  const nextMidnightWall = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1);
  const guess = nextMidnightWall - zoneOffsetMs(now, provider);
  // Re-read the offset at the guess so a DST change before midnight lands exactly on 00:00.
  return new Date(nextMidnightWall - zoneOffsetMs(new Date(guess), provider));
}

// ---------------------------------------------------------------------------
// Usage docs (GEMINI_USAGE)
//   { _id: 'YYYY-MM-DD' (UTC), count }        — total calls; shared with the Python seeder
//   { _id: 'quota-YYYY-MM-DD' (LA date), calls: { <model>: n }, exhausted: { <model>: iso } }
//                                              — per model, on the provider's quota day
// ---------------------------------------------------------------------------

function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10); // "YYYY-MM-DD"
}

/** The quota day: the calendar date in the provider's quota time zone. */
function quotaDayKey(date = new Date(), provider = undefined) {
  const { quotaTimeZone: timeZone } = adapter(provider).capabilities;
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(date); // "YYYY-MM-DD"
}

function quotaDocId(date = new Date(), provider = undefined) {
  return `quota-${quotaDayKey(date, provider)}`;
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
      usageCol().updateOne({ _id: quotaDocId(now, providerOf(model)) }, { $inc: { [`calls.${encodeModelKey(model)}`]: 1 } }, { upsert: true }),
    ]);
  } catch {
    // don't crash the AI call over the counter
  }
}

async function persistExhausted(model, resetAt, now) {
  try {
    await usageCol().updateOne(
      { _id: quotaDocId(now, providerOf(model)) },
      { $set: { [`exhausted.${encodeModelKey(model)}`]: resetAt.toISOString() } },
      { upsert: true }
    );
  } catch {
    // the in-memory map still holds it
  }
}

/** Today's quota doc, or {} when there is none or the DB is unreachable. */
async function readQuotaDoc(now = new Date(), provider = undefined) {
  try {
    return (await usageCol().findOne({ _id: quotaDocId(now, provider) })) ?? {};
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
      const providers = config.providersInUse();
      const [settings, ...docs] = await Promise.all([
        usageCol().findOne({ _id: SETTINGS_DOC_ID }),
        ...providers.map(name => usageCol().findOne({ _id: quotaDocId(now, name) })),
      ]);
      adminSettings = Array.isArray(settings?.models) ? settings.models : null;
      const byKey = new Map(providers
        .flatMap(name => [...modelCatalog(name), ...adapter(name).models.imageOutput])
        .map(m => [encodeModelKey(m), m]));
      for (const [key, iso] of docs.flatMap(doc => Object.entries(doc?.exhausted ?? {}))) {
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
  const resetAt = nextResetAt(now, providerOf(model));
  exhaustedUntil.set(model, resetAt);
  persistExhausted(model, resetAt, now);
  return resetAt;
}

/**
 * Per-model status for GET /usage: quota state plus today's budget. `used` counts this
 * server's calls on the quota day; a model the provider reports exhausted has 0 remaining
 * whatever the count says (other callers on the key, e.g. the seeder, spend it too).
 */
async function getModelStatus(names) {
  await ensureLoaded();
  const now = new Date();
  const calls = (await readQuotaDoc(now)).calls ?? {};
  return (names ?? modelChain()).map(name => {
    const resetAt = exhaustedResetAt(name, now);
    const dailyBudget = dailyBudgetOf(name);
    const used = calls[encodeModelKey(name)] ?? 0;
    const remaining = resetAt !== null ? 0 : dailyBudget === null ? null : Math.max(0, dailyBudget - used);
    return { name, exhausted: resetAt !== null, resetAt: resetAt ? resetAt.toISOString() : null, dailyBudget, used, remaining };
  });
}

/**
 * The admin view: every catalog model in chain order, on/off, with today's status, then the
 * removed models an old saved chain or the models setting still names (removed: true, always off).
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
 * is required (a call without it throws under vitest). Sends `request` to ONE model — the server never switches models by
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
 * without a call (plan 412). `request.imageOutput` (plan 773) asks for a picture back: the call goes to
 * the adapter's picture models instead of the chain. Never throws. Returns:
 *   { kind: 'ok', model, answer }              (the neutral answer; with a fallback provider set also `provider`, who answered)
 *   { kind: 'not_configured' }                 (plan 1019: AI_PROVIDER names a provider the server has no adapter for; no call made)
 *   { kind: 'provider_not_ready', provider }   (plan 1021: the provider's adapter is only a placeholder; no call)
 *   { kind: 'unsupported' }                    (plan 1020: the provider takes no such medium or makes no pictures; no call)
 *   { kind: 'image_off', code: 'IMAGE_AI_OFF' }  (plan 808: `request.imageOutput` without `imageAllowed`; no call made)
 *   { kind: 'business_cap', model, cap, used }  (plan 617: monthly cap reached; no call made)
 *   { kind: 'model_removed', model }
 *   { kind: 'model_exhausted', model, nextModel, resetAt }
 *   { kind: 'all_exhausted', resetAt }          (ISO string or null)
 *   { kind: 'provider_error', model, status, message }
 *   { kind: 'timeout' | 'network', model }
 */
async function callAiInner({
  request, timeoutMs, log, eventPrefix, needsVision = false, needsMedia, imageAllowed = false, model: requested, usage, fallback = false, deadlineMs,
  firstLimitMs, onCall, on, once = false,
}) {
  const imageOutput = request.imageOutput === true;
  let meter = true;
  if (!usage || !isAiFeature(usage.feature)) {
    if (process.env.VITEST) throw new Error('callAi: usage.feature required');
    log.error({ event: 'ai.usage.missing', eventPrefix });
    meter = false;
  }
  // Plan 736: a signed-in call must carry the request's allowance holder (usageOf in routes/ai.js adds it).
  // The simulator's test conversations run as the user 'sim': nobody is signed in, so there is no allowance to carry.
  if (process.env.VITEST && typeof usage?.userId === 'string' && usage.userId && usage.userId !== 'sim' && !usage.allowance) {
    throw new Error('callAi: usage.allowance required for a signed-in call');
  }
  // Plan 808: the paid picture model is never reached unless the caller says the user may (second lock after requireImageAi).
  if (imageOutput && !imageAllowed) {
    log.warn({ event: `${eventPrefix}.image_off` });
    return { kind: 'image_off', code: 'IMAGE_AI_OFF' };
  }
  let medium = needsVision ? 'image' : null;
  if (needsMedia !== undefined) {
    if (KNOWN_MEDIA.includes(needsMedia)) medium = needsMedia;
    else if (process.env.VITEST) throw new Error('callAi: unknown needsMedia');
    else log.error({ event: 'ai.media.unknown', eventPrefix });
  }
  if (!on) return { kind: 'not_configured' };
  const apiKey = config.keyFor(usage?.businessId, on);
  // Plan 1026: with a fallback, a main provider that has no key is not asked at all.
  if (config.notReadyProvider(on) || (!apiKey && config.fallbackProvider())) return { kind: 'provider_not_ready', provider: on };
  const { capabilities } = adapter(on);
  if ((medium && !capabilities.media.includes(medium)) || (imageOutput && !capabilities.imageOutput)) {
    log.info({ event: 'ai.feature.unsupported', eventPrefix });
    return { kind: 'unsupported' };
  }
  await ensureLoaded();
  if (typeof requested === 'string' && !isCatalogModel(requested, on)) {
    log.warn({ event: `${eventPrefix}.model_removed`, model: requested });
    return { kind: 'model_removed', model: requested };
  }
  const candidates = imageOutput
    ? [...adapter(on).models.imageOutput]
    : modelChain(on).filter(m => !medium || modelTakes(m, medium));
  const now = new Date();
  if (!firstUsable(candidates, now)) {
    if (medium && candidates.length === 0) log.warn({ event: 'ai.media.no_model', medium });
    return allExhausted(candidates);
  }

  const usable = once ? candidates.find(m => usableForFallback(m, now)) : null;
  if (once && !usable) return allExhausted(candidates);
  const model = usable ?? (candidates.includes(requested) ? requested : candidates[0]);
  // Plan 617: a business over its monthly token cap gets no request (C-AICAP). A ledger problem never blocks AI.
  const capId = usage?.businessId;
  if (typeof capId === 'string' && capId && capId !== '__platform__' && capId !== '__master__' && mongoose.connection.readyState === 1) {
    try {
      const state = await capState(mongoose.connection.db, capId, Date.now());
      if (state.over) {
        if (meter) recordAiUsage({ usage, model, ok: false, provider: ledgerProvider(on), errorCode: 'business_cap', latencyMs: 0, log });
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
      model: start, request, timeoutMs, deadlineMs, log, eventPrefix, apiKey, usage, meter, candidates, now, firstLimitMs, onCall,
    });
  }
  if (knownReset) {
    return { kind: 'model_exhausted', model, nextModel: firstUsable(candidates, now), resetAt: knownReset.toISOString() };
  }
  const reserved = await reserveAllowance(usage, log, now);
  if (reserved === 'scan_over') {
    // Plan 803: the business's invoice-scan number is spent; no request to the provider, nothing counted.
    if (meter) recordAiUsage({ usage, model, ok: false, provider: ledgerProvider(on), errorCode: 'ai_scan_allowance_exhausted', latencyMs: 0, log });
    log.info({ event: 'ai.scan_allowance.refused', feature: usage.feature });
    return { kind: 'scan_allowance_exhausted', model, renewsOn: usage.allowance.renewsOn };
  }
  if (reserved === 'over') {
    if (meter) recordAiUsage({ usage, model, ok: false, provider: ledgerProvider(on), errorCode: 'ai_budget_exhausted', latencyMs: 0, log });
    log.info({ event: 'ai.allowance.refused', feature: usage.feature });
    const scope = usage.allowance?.overScope === 'business' ? 'business' : 'user';
    return scope === 'business'
      ? { kind: 'ai_budget_exhausted', model, scope, renewsOn: usage.allowance.renewsOn }
      : { kind: 'ai_budget_exhausted', model, scope };
  }

  if (once) {
    const limit = Math.min(timeoutMs, deadlineMs ?? Infinity);
    return callOnce({ model, request, timeoutMs: limit, log, eventPrefix, apiKey, usage, meter, candidates, now, onCall });
  }

  // Plan 614: a failure that goes away by itself (the provider overloaded or unavailable, a dropped connection) is
  // tried again, up to MAX_ATTEMPTS calls in all. Every attempt is a real call and is counted and logged on its own.
  if (fallback) {
    // Plan 730: a model that answered "gone" earlier today is skipped; none usable -> all_exhausted as today.
    const start = usableForFallback(model, now) ? model : candidates.find(m => usableForFallback(m, now));
    if (!start) return allExhausted(candidates);
    return callWithFallback({
      model: start, request, timeoutMs, deadlineMs, log, eventPrefix, apiKey, usage, meter, candidates, now, firstLimitMs, onCall,
    });
  }
  let result;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    result = await callOnce({ model, request, timeoutMs, log, eventPrefix, apiKey, usage, meter, candidates, now, onCall });
    if (!isTransient(result) || attempt === MAX_ATTEMPTS) break;
    log.warn({ event: `${eventPrefix}.retry`, model, attempt, kind: result.kind, status: result.status });
    await sleep(retryDelayMs(attempt));
  }
  return result;
}

/**
 * Plan 1026: the main provider, then the fallback one (`mayFallBack`). A feature the main provider lacks is asked of the
 * fallback as of any provider; a main provider that is down is answered by ONE call to the fallback, and when that call
 * fails too the main provider's failure stands. A caller that must not mix the two inside one conversation (the operator
 * assistant) says which one with `pinned`: 'main' or 'fallback'. With no fallback set nothing here changes a result.
 */
async function callProviders({ pinned, ...options }) {
  const main = config.provider();
  const spare = config.fallbackProvider();
  if (!spare) return callAiInner({ ...options, on: main });
  const { deadlineMs, model, log, eventPrefix } = options;
  const run = async (on, extra) => {
    // The member's chosen model may be one of the other provider: here it is no choice, not a removed model.
    const other = on === main ? spare : main;
    const chosen = typeof model === 'string' && isCatalogModel(model, other) ? undefined : model;
    const result = await callAiInner({ ...options, model: chosen, on, ...extra });
    return result.kind === 'ok' ? { ...result, provider: on } : result;
  };
  if (pinned === 'fallback') return run(spare, { once: true });
  const startedAt = Date.now();
  const first = await run(main);
  if (pinned === 'main' || !mayFallBack(first)) return first;
  const left = typeof deadlineMs === 'number' ? deadlineMs - (Date.now() - startedAt) : undefined;
  if (left < MIN_CALL_MS) return first;
  log.warn({ event: 'ai.provider.fallback', eventPrefix, from: main, to: spare, kind: first.kind, status: first.status });
  if (isUnserved(first)) return run(spare, { deadlineMs: left });
  const second = await run(spare, { once: true, deadlineMs: left });
  return second.kind === 'ok' ? second : first;
}

/**
 * The public entry. Plan 803: every 429 that means "the free daily model quota" (`model_exhausted`, `all_exhausted`)
 * says whether the call was an invoice scan, so the screen can show the scan's own busy-today message. Set here once,
 * so no result path (early, fallback, retry loop) misses it. See callAiInner for the result kinds; also
 * `{ kind: 'scan_allowance_exhausted', model, renewsOn }` (plan 803: the business's scan number is spent; no call made).
 */
async function callAi(options) {
  const result = await callProviders(options);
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
const FALLBACK_STATUSES = new Set([429, 500, 502, 503, 504, 529]);

/** Plan 701: with `fallback`, a call worth moving to another model: network, timeout, 429 (not daily) or 5xx. */
function isOverloaded(result) {
  if (result.kind === 'network' || result.kind === 'timeout') return true;
  return result.kind === 'provider_error' && FALLBACK_STATUSES.has(result.status);
}

/** Plan 730: with `fallback`, a model the provider no longer serves: a 404, or a message saying "no longer available". Not a retry case. */
function isGone(result) {
  return result.kind === 'provider_error' && (result.status === 404 || /no longer available/i.test(result.message ?? ''));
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
  const budget = dailyBudgetOf(next) ?? 0;
  if (budget < SLOW_SWITCH_MIN_BUDGET) return null;
  const used = (await readQuotaDoc(now, providerOf(next))).calls?.[encodeModelKey(next)] ?? 0;
  return used >= budget * SLOW_SWITCH_BUDGET_SHARE ? null : next;
}

/** Plan 701: the retry loop of a caller that passes `fallback` (the front desk). At most MAX_ATTEMPTS calls in all. */
async function callWithFallback({
  model, request, timeoutMs, deadlineMs, log, eventPrefix, apiKey, usage, meter, candidates, now, firstLimitMs, onCall,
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
      model: current, request, timeoutMs: limit, log, eventPrefix, apiKey, usage, meter, candidates, now, onCall,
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
      const resetAt = nextResetAt(new Date(), providerOf(current));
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
    if (slowed && next && (dailyBudgetOf(next) ?? 0) < SLOW_SWITCH_MIN_BUDGET) next = model;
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
const TRANSIENT_STATUSES = new Set([429, 500, 502, 503, 504, 529]);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
/** 0.5 s, 1 s, 2 s between attempts; no wait under the test runner. */
const retryDelayMs = attempt => (process.env.VITEST ? 0 : 500 * 2 ** (attempt - 1));

/** True for a failure worth another try: a network drop, or the provider answering 429 (not the daily quota) or 5xx. */
function isTransient(result) {
  if (result.kind === 'network') return true;
  return result.kind === 'provider_error' && TRANSIENT_STATUSES.has(result.status);
}

/** One real HTTP call: one usage count and one ledger row (plan 566), whatever the outcome. */
async function callOnce({
  model, request, timeoutMs, log, eventPrefix, apiKey, usage, meter, candidates, now, slowLimit = false, onCall,
}) {
  const startedAt = Date.now();
  const provider = providerOf(model);
  const record = (ok, errorCode, tokens) => {
    if (!meter) return;
    recordAiUsage({ usage, model, provider: ledgerProvider(provider), ok, errorCode, tokens, request, latencyMs: Date.now() - startedAt, log });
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

  const { buildRequest, parseResponse, classifyError } = adapter(provider);
  const { url, headers, body } = buildRequest(request, { model, apiKey });
  await incrementUsage(model);
  log.info({ event: `${eventPrefix}.gemini_call`, model });

  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers,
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
    const { message, dailyQuota } = classifyError(res.status, errBody);
    if (dailyQuota) {
      record(false, 'quota');
      const resetAt = markExhausted(model, now);
      const nextModel = firstUsable(candidates, now);
      log.warn({ event: 'ai.model.exhausted', model, nextModel, resetAt: resetAt.toISOString() });
      if (!nextModel) return done(allExhausted(candidates));
      return done({ kind: 'model_exhausted', model, nextModel, resetAt: resetAt.toISOString() });
    }
    record(false, `http_${res.status}`);
    log.error({ event: `${eventPrefix}.gemini_failed`, model, status: res.status, geminiMessage: message });
    return done({ kind: 'provider_error', model, status: res.status, message });
  }

  let data;
  try {
    data = await res.json();
  } catch {
    record(false, 'unreadable');
    log.error({ event: `${eventPrefix}.gemini_failed`, model, status: res.status, geminiMessage: 'unreadable response body' });
    return done({ kind: 'provider_error', model, status: res.status, message: 'unreadable response body' });
  }
  const answer = parseResponse(data, request);
  record(true, undefined, answer.usage);
  return done({ kind: 'ok', model, answer });
}

/** Test-only: forget all exhausted state and reload from Mongo on the next call. */
function resetForTests() {
  exhaustedUntil.clear();
  goneUntil.clear();
  adminSettings = null;
  loadPromise = null;
  config.resetForTests();
  for (const one of Object.values(ADAPTERS)) one.resetForTests();
}

/** Test-only: set the admin's chain without Mongo. */
function setChainSettingsForTests(models) {
  adminSettings = models;
}

module.exports = {
  adapter,
  callAi,
  getChainSettings,
  getModelStatus,
  saveChainSettings,
  validateChainSettings,
  getUsageCount,
  isCatalogModel,
  isVisionModel,
  modelTakes,
  modelCatalog,
  modelChain,
  nextResetAt,
  removedModels,
  quotaDayKey,
  summarizeBudget,
  todayKey,
  resetForTests,
  setChainSettingsForTests,
};
