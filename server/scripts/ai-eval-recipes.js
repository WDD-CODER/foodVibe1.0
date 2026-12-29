'use strict';
/**
 * ai-eval-recipes.js — opt-in live eval of AI recipe generation (plan 370).
 *
 * Sends a fixed set of prompts to the app's AI provider through the app's own caller, several runs each, with the same system prompt
 * and generation config as POST /api/v1/ai/generate, then checks that the portions and
 * amounts are realistic. Not part of `npm test` and never run in CI: it makes real model
 * calls (5 prompts × 5 runs = 25+, counted against the provider's quota).
 *
 * No few-shot examples are sent (no DB connection), so this measures the prompt rules alone.
 * The app's daily usage counter (GEMINI_USAGE) is not incremented.
 *
 * Calls are paced for the free tier (~15/min), so a full run takes a few minutes.
 *
 * Usage (needs AI_API_KEY or GEMINI_API_KEY in server/.env or the environment):
 *   node server/scripts/ai-eval-recipes.js [--runs=5] [--only=1,2] [--model=gemini-3.1-flash-lite]
 *
 * --check-models: instead of the eval, one real recipe call ("חביתה") to every selectable model
 * (the provider's catalog), parsed and validated like the route. Prints status, time and the
 * answer per model; exit 1 if any model fails. ~1 call per model.
 *   node server/scripts/ai-eval-recipes.js --check-models
 *
 * --probe-models: one GET v1beta/models plus one tiny call per free-tier candidate (and every
 * listed Gemma model), Gemini only; prints status, answering modelVersion and 429 quota ids (plan 412).
 *   node server/scripts/ai-eval-recipes.js --probe-models
 *
 * --model picks the one model to evaluate (default: the first in the chain, AI_MODELS or
 * the provider's default order). No fallback here: each model is measured on its own (plan 395).
 *
 * --only picks prompts by their 1-based position in CASES. The free tier allows only 20 calls
 * per model per day, so a full 5×5 run has to be split across days (e.g. --only=1,2,3 today,
 * --only=4,5 tomorrow). On the daily-quota 429 the script stops at once with exit 3.
 *
 * Prints a pass-rate table and exits 1 if any prompt passes in fewer than 4 of 5 runs
 * (scaled to --runs), 2 if the key is missing, 3 if the daily quota ran out.
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const { callAi, modelCatalog, modelChain } = require('../services/ai/ai-client');
const { hasAiKey, keyFor, provider } = require('../services/ai/provider-config');
const {
  RECIPE_GENERATION_CONFIG,
  SYSTEM_PROMPT,
  extractJsonPayload,
  normalizeIngredientUnits,
  validateRecipeDraft,
  estimateGramsPerPortion,
} = require('../services/ai-recipe-helpers');

const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').split('=')[1];
const MODEL = (process.argv.find((a) => a.startsWith('--model=')) || '').split('=')[1] || modelChain()[0];
const RUNS = Number((process.argv.find((a) => a.startsWith('--runs=')) || '').split('=')[1]) || 5;
const MIN_PASS_RATIO = 4 / 5;
const TIMEOUT_MS = 30000;
const EGG_NAME_PATTERN = /ביצ|\begg/i;
// The free tier allows ~15 requests a minute: pace the calls, and on a 429 wait and try again.
const CALL_GAP_MS = 4500;
const RATE_LIMIT_WAIT_MS = 30000;
const RATE_LIMIT_RETRIES = 3;

const GRAMS_PER_PORTION = { min: 100, max: 450 };
const EGGS_PER_PORTION = { min: 2, max: 3 };

/** yield: exact count or [min, max]; omelet: check eggs per portion; totalEggs: the stated egg count. */
const CASES = [
  { prompt: 'חביתה', yield: [1, 2], omelet: true },
  { prompt: 'חביתה ל-2', yield: 2, omelet: true },
  { prompt: 'חביתה מ-3 ביצים', yield: [1, 2], omelet: true, totalEggs: 3 },
  { prompt: 'שקשוקה ל-4', yield: 4 },
  { prompt: 'סלט ירקות קצוץ', yield: [1, 12] },
];

function countEggs(draft) {
  return draft.ingredients
    .filter((ing) => ing && ing.unit === 'unit' && typeof ing.name === 'string' && EGG_NAME_PATTERN.test(ing.name))
    .reduce((sum, ing) => sum + (typeof ing.amount === 'number' ? ing.amount : 0), 0);
}

/** Returns the list of failed checks for one draft; empty means the run passed. */
function checkDraft(draft, testCase) {
  const failures = [];
  if (draft.recipe_type !== 'dish') failures.push(`recipe_type=${draft.recipe_type}`);
  if (draft.yield_unit !== 'portion') failures.push(`yield_unit=${draft.yield_unit}`);

  const portions = draft.yield_amount;
  const yieldOk = Array.isArray(testCase.yield)
    ? portions >= testCase.yield[0] && portions <= testCase.yield[1]
    : portions === testCase.yield;
  if (!yieldOk) failures.push(`yield_amount=${portions}`);

  if (testCase.omelet && portions > 0) {
    const eggsPerPortion = countEggs(draft) / portions;
    if (eggsPerPortion < EGGS_PER_PORTION.min || eggsPerPortion > EGGS_PER_PORTION.max) {
      failures.push(`eggs/portion=${eggsPerPortion.toFixed(1)}`);
    }
  }
  if (testCase.totalEggs !== undefined && countEggs(draft) !== testCase.totalEggs) {
    failures.push(`eggs=${countEggs(draft)}`);
  }

  const grams = estimateGramsPerPortion(draft);
  if (grams === null || grams < GRAMS_PER_PORTION.min || grams > GRAMS_PER_PORTION.max) {
    failures.push(`g/portion=${grams === null ? 'n/a' : Math.round(grams)}`);
  }

  if (!Array.isArray(draft.steps) || draft.steps.length < 2) failures.push('steps<2');
  return failures;
}

/** The script measures answers, not the server: the caller's log lines are dropped. */
const SILENT = { info: () => {}, warn: () => {}, error: () => {} };

/** One recipe call, parsed and validated like the route does. Returns { draft } or { error }. */
async function generateOnce(prompt, model = MODEL) {
  // A chain of this one model: the caller never answers with another one.
  process.env.AI_MODELS = model;
  const call = await callAi({
    request: {
      messages: [{
        role: 'user',
        parts: [{ type: 'text', text: SYSTEM_PROMPT + '\n\n## הבקשה הנוכחית — החזר JSON בלבד עבורה:\n' + prompt }],
      }],
      ...RECIPE_GENERATION_CONFIG,
    },
    timeoutMs: TIMEOUT_MS,
    log: SILENT,
    eventPrefix: 'ai.eval_recipes',
    usage: { businessId: '__platform__', feature: 'eval' },
    model,
  });
  if (call.kind === 'all_exhausted' || call.kind === 'model_exhausted') return { error: 'daily quota', dailyQuota: true, retry: false };
  if (call.kind === 'provider_error') return { error: `http ${call.status}`, status: call.status, retry: false };
  if (call.kind !== 'ok') return { error: call.kind, retry: false };
  const parsed = extractJsonPayload(call.answer.text);
  if (parsed.error) return { error: `json ${parsed.error}`, retry: true };
  normalizeIngredientUnits(parsed.value);
  const errors = validateRecipeDraft(parsed.value);
  if (errors.length > 0) return { error: `invalid: ${errors[0]}`, retry: true };
  return { draft: parsed.value };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Paced call that waits out free-tier rate limits (429) before giving up. */
async function pacedCall(prompt) {
  for (let attempt = 0; ; attempt++) {
    await sleep(CALL_GAP_MS);
    const result = await generateOnce(prompt);
    if (result.status !== 429 || attempt >= RATE_LIMIT_RETRIES) return result;
    process.stdout.write('~');
    await sleep(RATE_LIMIT_WAIT_MS);
  }
}

/** Same retry rule as the route: one more try when the content was unusable. */
async function generate(prompt) {
  const first = await pacedCall(prompt);
  return first.retry ? pacedCall(prompt) : first;
}

/** --check-models: one recipe call per selectable model; does each one answer with a valid recipe? */
async function checkModels() {
  const prompt = 'חביתה';
  const rows = [];
  for (const model of modelCatalog()) {
    const started = Date.now();
    const result = await generateOnce(prompt, model);
    const ms = Date.now() - started;
    const answer = result.draft
      ? `${result.draft.nameHebrew} · ${result.draft.yield_amount} ${result.draft.yield_unit} · ${result.draft.ingredients.length} ingredients · ${result.draft.steps.length} steps`
      : result.error;
    rows.push({ model, ok: Boolean(result.draft), ms, answer });
    process.stdout.write(result.draft ? '.' : 'x');
    await sleep(CALL_GAP_MS);
  }
  process.stdout.write('\n\n');
  console.log('| Model | Result | Time | Answer |');
  console.log('| --- | --- | --- | --- |');
  for (const row of rows) console.log(`| ${row.model} | ${row.ok ? 'OK' : 'FAIL'} | ${(row.ms / 1000).toFixed(1)}s | ${row.answer} |`);
  const failed = rows.filter((row) => !row.ok);
  console.log(`\n${failed.length === 0 ? 'Every model answered with a valid recipe' : `${failed.length} model(s) failed`}.`);
  process.exitCode = failed.length === 0 ? 0 : 1;
}

async function main() {
  if (!hasAiKey()) {
    console.error('AI_API_KEY is not set (server/.env or environment). Skipping live eval.');
    process.exit(2);
  }
  if (process.argv.includes('--check-models')) return checkModels();
  if (process.argv.includes('--probe-models')) {
    if (provider() !== 'gemini') {
      console.error('--probe-models works with the gemini provider only.');
      process.exit(2);
    }
    const { probeModels } = require('../services/ai/adapters/gemini-probe');
    return probeModels({ apiKey: keyFor(), timeoutMs: TIMEOUT_MS, gapMs: CALL_GAP_MS });
  }

  const minPasses = Math.ceil(RUNS * MIN_PASS_RATIO);
  console.log(`Model: ${MODEL}`);
  const rows = [];
  const cases = ONLY ? CASES.filter((c, i) => ONLY.split(',').includes(String(i + 1))) : CASES;
  for (const testCase of cases) {
    let passes = 0;
    const notes = [];
    for (let run = 1; run <= RUNS; run++) {
      const result = await generate(testCase.prompt);
      if (result.dailyQuota) {
        console.error(`
Daily quota for ${MODEL} used up at "${testCase.prompt}" run ${run}. Try again tomorrow, or use --only / --runs.`);
        process.exitCode = 3;
        return;
      }
      const failures = result.error ? [result.error] : checkDraft(result.draft, testCase);
      if (failures.length === 0) passes++;
      else notes.push(`#${run}: ${failures.join(', ')}`);
      process.stdout.write(failures.length === 0 ? '.' : 'x');
    }
    rows.push({ prompt: testCase.prompt, passes, ok: passes >= minPasses, notes });
  }
  process.stdout.write('\n\n');

  console.log(`| Prompt | Passed | Result | Failures |`);
  console.log(`| --- | --- | --- | --- |`);
  for (const row of rows) {
    console.log(`| ${row.prompt} | ${row.passes}/${RUNS} | ${row.ok ? 'PASS' : 'FAIL'} | ${row.notes.join('; ') || '—'} |`);
  }

  const failed = rows.filter((row) => !row.ok);
  console.log(`\n${failed.length === 0 ? 'All prompts passed' : `${failed.length} prompt(s) below ${minPasses}/${RUNS}`}.`);
  process.exitCode = failed.length === 0 ? 0 : 1;
}

if (require.main === module) {
  main();
}

module.exports = { checkDraft, countEggs, CASES };
