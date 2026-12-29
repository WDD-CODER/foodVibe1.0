'use strict';
/**
 * Plan 1019: Google Gemini behind the neutral AI layer: its models, its address, and the translation of a neutral
 * request (`../neutral.js`) to Google's body and of Google's answer back. It makes no call and keeps no quota.
 */
const { logger } = require('../../../logger');

const GOOGLE_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

/** Plan 1010: the only hosts GEMINI_BASE_URL may name; the key travels in the address, so it never leaves this PC. */
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
let baseUrlLogged = false;

/** `{ url, host }` for an accepted override, else `{ reason: 'production' | 'not_local' | 'invalid' }`. */
function readOverride(value) {
  if (process.env.NODE_ENV === 'production') return { reason: 'production' };
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return { reason: 'invalid' };
  }
  if (!LOCAL_HOSTS.has(parsed.hostname)) return { reason: 'not_local' };
  if (parsed.protocol !== 'http:' || parsed.search || parsed.hash) return { reason: 'invalid' };
  return { url: (parsed.origin + parsed.pathname).replace(/\/+$/, ''), host: parsed.host };
}

/**
 * Plan 1010: where Gemini is asked. Google, unless GEMINI_BASE_URL names a program on this PC outside production
 * (scripts/operator-sim). Read at every call; what happened to the variable is logged once per process.
 */
function geminiBaseUrl() {
  const value = process.env.GEMINI_BASE_URL;
  if (!value) return GOOGLE_BASE_URL;
  const override = readOverride(value);
  if (!baseUrlLogged) {
    baseUrlLogged = true;
    if (override.url) logger.info({ event: 'gemini.base_url.override', host: override.host });
    else logger.warn({ event: 'gemini.base_url.ignored', reason: override.reason });
  }
  return override.url ?? GOOGLE_BASE_URL;
}

function modelUrl(model) {
  return `${geminiBaseUrl()}/${model}:generateContent`;
}

// ---------------------------------------------------------------------------
// Models
// ---------------------------------------------------------------------------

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
 * an old saved chain entry or a name of the models setting — is "removed" and never called (plan 412).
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
  return MODEL_MEDIA[model]?.includes(medium) ?? (medium === 'image' && VISION_MODEL_PATTERN.test(model));
}

const models = Object.freeze({
  catalog: DEFAULT_MODELS,
  dailyBudgets: MODEL_DAILY_BUDGETS,
  imageOutput: IMAGE_OUTPUT_MODELS,
  /** A model name of this provider, retired ones too. */
  owns: name => /^(gemini|gemma)-/.test(name),
  takes: modelTakes,
});

const capabilities = Object.freeze({
  media: ALL_MEDIA,
  tools: true,
  json: true,
  imageOutput: true,
  /** Google resets the free daily quotas at midnight here. */
  quotaTimeZone: 'America/Los_Angeles',
});

// ---------------------------------------------------------------------------
// Neutral request -> Google's body
// ---------------------------------------------------------------------------

const ROLE_OF = { user: 'user', assistant: 'model' };
const CALLING_MODE_OF = { auto: 'AUTO', none: 'NONE', any: 'ANY' };

function toGooglePart(part) {
  switch (part.type) {
    case 'text':
      return { text: part.text };
    case 'image':
    case 'audio':
    case 'pdf':
      return { inlineData: { mimeType: part.mimeType, data: part.data } };
    case 'tool_call': {
      const { id, name, args, providerData } = part;
      return { functionCall: { name, args, ...(id !== undefined && { id }) }, ...providerData };
    }
    case 'tool_result': {
      const { id, name, result } = part;
      return { functionResponse: { name, ...(id !== undefined && { id }), response: result } };
    }
    default:
      throw new Error(`unknown part type: ${part.type}`);
  }
}

function generationConfigOf({ json, temperature, maxOutputTokens, imageOutput }) {
  return {
    ...(temperature !== undefined && { temperature }),
    ...(maxOutputTokens !== undefined && { maxOutputTokens }),
    ...(json && { responseMimeType: 'application/json' }),
    ...(imageOutput && { responseModalities: ['IMAGE'] }),
  };
}

/** The HTTP request of a neutral request. `url` holds the key: it is never logged. */
function buildRequest(request, { model, apiKey }) {
  const { system, messages, tools, toolChoice } = request;
  const generationConfig = generationConfigOf(request);
  return {
    url: `${modelUrl(model)}?key=${apiKey}`,
    headers: { 'Content-Type': 'application/json' },
    body: {
      ...(system && { system_instruction: { parts: [{ text: system }] } }),
      contents: messages.map(({ role, parts }) => ({ role: ROLE_OF[role], parts: parts.map(toGooglePart) })),
      ...(tools && { tools: [{ functionDeclarations: tools }] }),
      ...(toolChoice && { toolConfig: { functionCallingConfig: { mode: CALLING_MODE_OF[toolChoice] } } }),
      ...(Object.keys(generationConfig).length > 0 && { generationConfig }),
    },
  };
}

// ---------------------------------------------------------------------------
// Google's answer -> neutral answer
// ---------------------------------------------------------------------------

/** The picture types a model's picture answer may have. */
const ANSWER_IMAGE_TYPES = ['image/png', 'image/jpeg'];

/** `providerData` is everything beside the call itself (`thoughtSignature`): Google wants it back on the same part. */
function toToolCall({ functionCall: { id, name, args }, ...providerData }) {
  return {
    ...(id !== undefined && { id }),
    name,
    args: args ?? {},
    ...(Object.keys(providerData).length > 0 && { providerData }),
  };
}

/** The last picture, or null. */
function imageOf(parts) {
  const part = parts.findLast(p => p.inlineData?.data && ANSWER_IMAGE_TYPES.includes(p.inlineData.mimeType));
  return part ? { mimeType: part.inlineData.mimeType, base64: part.inlineData.data } : null;
}

function usageOf(meta) {
  const inputTokens = meta?.promptTokenCount ?? 0;
  const outputTokens = (meta?.candidatesTokenCount ?? 0) + (meta?.thoughtsTokenCount ?? 0);
  return { inputTokens, outputTokens, totalTokens: meta?.totalTokenCount ?? inputTokens + outputTokens };
}

/** Google's answer body as the neutral answer. A "thought" part (a draft text or picture) is not the answer. */
function parseResponse(data) {
  const given = data?.candidates?.[0]?.content?.parts;
  const all = Array.isArray(given) ? given.filter(Boolean) : [];
  const parts = all.filter(part => !part.thought);
  return {
    text: parts.filter(part => typeof part.text === 'string').map(part => part.text).join(''),
    toolCalls: all.filter(part => part.functionCall).map(toToolCall),
    image: imageOf(parts),
    usage: usageOf(data?.usageMetadata),
  };
}

/** True when a 429 body names a per-day quota (not the per-minute one). */
function isDailyQuota(body) {
  const details = Array.isArray(body?.error?.details) ? body.error.details : [];
  return details.some(d => Array.isArray(d.violations) && d.violations.some(v => /PerDay/.test(v.quotaId ?? '')));
}

/** What a refused call means. `dailyQuota`: the model is out until the quota day resets. */
function classifyError(status, body) {
  return { message: body?.error?.message ?? '', dailyQuota: status === 429 && isDailyQuota(body) };
}

/** Google's answer body that carries `text`: what a scripted run of the evals gets instead of the network. */
function scriptedResponse(text) {
  return { candidates: [{ content: { parts: [{ text }] } }] };
}

/** Test-only: what happened to GEMINI_BASE_URL is logged again. */
function resetForTests() {
  baseUrlLogged = false;
}

module.exports = {
  buildRequest,
  parseResponse,
  classifyError,
  models,
  capabilities,
  scriptedResponse,
  geminiBaseUrl,
  modelUrl,
  resetForTests,
  DEFAULT_MODELS,
  IMAGE_OUTPUT_MODELS,
  MODEL_DAILY_BUDGETS,
  MODEL_MEDIA,
};
