'use strict';
/**
 * Plan 412 (A1), for `ai-eval-recipes.js --probe-models` only: asks Google which models the key lists and sends one tiny
 * call to each free-tier candidate. Run by hand; the server never loads this file.
 */
const { buildRequest } = require('./gemini');

const LIST_URL = 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000';
const TINY_REQUEST = {
  messages: [{ role: 'user', parts: [{ type: 'text', text: 'Reply with the single word: ok' }] }],
  maxOutputTokens: 8,
};

/** Free-tier candidates to probe; every Gemma model the key lists is added. */
const PROBE_CANDIDATES = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.7-flash',
];

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** The quota violations of a 429 body, as "quotaId=quotaValue" strings. */
function quotaViolations(body) {
  const details = Array.isArray(body?.error?.details) ? body.error.details : [];
  return details
    .flatMap(d => (Array.isArray(d.violations) ? d.violations : []))
    .map(v => `${v.quotaId ?? '?'}=${v.quotaValue ?? '?'}`);
}

/** One tiny call. `version` is the model that answered (shows auto-routing). */
async function probe(model, { apiKey, timeoutMs }) {
  const { url, headers, body } = buildRequest(TINY_REQUEST, { model, apiKey });
  try {
    const res = await fetch(url, {
      method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs),
    });
    const json = await res.json().catch(() => ({}));
    const quota = res.ok ? '' : quotaViolations(json).join('; ') || (json?.error?.message ?? '').slice(0, 120);
    return { status: String(res.status), version: json.modelVersion ?? '', quota };
  } catch (err) {
    return { status: err?.name === 'TimeoutError' ? 'timeout' : 'network', version: '', quota: '' };
  }
}

/** Prints status, answering modelVersion and any 429 quotaId/quotaValue per candidate. Never prints the key. */
async function probeModels({ apiKey, timeoutMs, gapMs }) {
  const listRes = await fetch(`${LIST_URL}&key=${apiKey}`, { signal: AbortSignal.timeout(timeoutMs) });
  const listed = listRes.ok ? ((await listRes.json()).models ?? []) : [];
  const generative = listed
    .filter(m => (m.supportedGenerationMethods ?? []).includes('generateContent'))
    .map(m => m.name.replace(/^models\//, ''));
  console.log(`GET models: http ${listRes.status}, ${generative.length} with generateContent:`);
  console.log(generative.join(', '));

  const gemma = generative.filter(m => m.startsWith('gemma-'));
  console.log('\n| Model | Listed | Status | modelVersion | quotaId / quotaValue |');
  console.log('| --- | --- | --- | --- | --- |');
  for (const model of new Set([...PROBE_CANDIDATES, ...gemma])) {
    const { status, version, quota } = await probe(model, { apiKey, timeoutMs });
    console.log(`| ${model} | ${generative.includes(model) ? 'yes' : 'no'} | ${status} | ${version} | ${quota} |`);
    await sleep(gapMs);
  }
}

module.exports = { probeModels };
