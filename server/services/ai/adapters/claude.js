'use strict';
/**
 * Plan 1020: Anthropic's Claude behind the neutral AI layer: its models and the translation of a neutral request
 * (`../neutral.js`) to the Messages API body and of its answer back. It makes no call and keeps no quota.
 * Request shape read on 2026-12-29 from https://platform.claude.com/docs/en/api/messages/create,
 * .../about-claude/models/overview and .../build-with-claude/preserved-thinking/prefix-checks.
 */
const API_URL = 'https://api.anthropic.com/v1/messages';
const API_VERSION = '2023-06-01';
/** Lets a request say what happens to an earlier thinking block whose system text or tools have changed since. */
const THINKING_BINDING_BETA = 'thinking-binding-controls-2026-08-01';

/** `max_tokens` is required by the API. The current models think by default, and thinking counts toward it. */
const DEFAULT_MAX_TOKENS = 8192;

const JSON_RULE = 'Answer with JSON only: one JSON value, with no words before or after it and no code fences.';

// ---------------------------------------------------------------------------
// Models
// ---------------------------------------------------------------------------

/** Cheapest first: the chain's first model takes every request the user did not move to another. */
const DEFAULT_MODELS = Object.freeze(['claude-haiku-5-5', 'claude-sonnet-5-6']);

/** Claude reads pictures and PDFs; it takes no audio and makes no pictures. */
const MEDIA = Object.freeze(['image', 'pdf']);

const models = Object.freeze({
  catalog: DEFAULT_MODELS,
  /** A paid API: no free requests a day. */
  dailyBudgets: Object.freeze({}),
  imageOutput: Object.freeze([]),
  /** A model name of this provider, retired ones too. */
  owns: name => name.startsWith('claude-'),
  takes: (model, medium) => DEFAULT_MODELS.includes(model) && MEDIA.includes(medium),
});

const capabilities = Object.freeze({
  media: MEDIA,
  tools: true,
  json: true,
  imageOutput: false,
  /** No daily quota to reset; the usage counters turn over at midnight here. */
  quotaTimeZone: 'UTC',
});

// ---------------------------------------------------------------------------
// Neutral request -> Messages API body
// ---------------------------------------------------------------------------

/** `any` is not sent: claude-sonnet-5-6 refuses a forced tool call, and no feature asks for one. */
const TOOL_CHOICE_OF = { auto: 'auto', none: 'none', any: 'auto' };

const base64Source = ({ mimeType, data }) => ({ type: 'base64', media_type: mimeType, data });

function toBlock(part) {
  switch (part.type) {
    case 'text':
      return { type: 'text', text: part.text };
    case 'image':
      return { type: 'image', source: base64Source(part) };
    case 'pdf':
      return { type: 'document', source: base64Source(part) };
    case 'tool_call':
      return { type: 'tool_use', id: part.id, name: part.name, input: part.args };
    case 'tool_result':
      return {
        type: 'tool_result',
        tool_use_id: part.id,
        content: JSON.stringify(part.result),
        ...(part.result?.error && { is_error: true }),
      };
    default:
      // `audio` never gets here: the capability check refuses it before a request is built.
      throw new Error(`unknown part type: ${part.type}`);
  }
}

/** An earlier answer of the model goes back exactly as it came (`providerData.content`), thinking blocks and all. */
function contentOf(parts) {
  const given = parts.find(part => part.providerData?.content)?.providerData.content;
  return given ?? parts.filter(part => part.type !== 'text' || part.text !== '').map(toBlock);
}

const isThinking = block => block.type === 'thinking' || block.type === 'redacted_thinking';

/** The HTTP request of a neutral request. The key is in a header: headers are never logged. */
function buildRequest(request, { model, apiKey }) {
  const { system, messages, tools, toolChoice, json, maxOutputTokens } = request;
  const rules = [system, json && JSON_RULE].filter(Boolean).join('\n\n');
  const turns = messages
    .map(({ role, parts }) => ({ role, content: contentOf(parts) }))
    .filter(turn => turn.content.length > 0);
  // The operator changes its system text and tools between the rounds of one turn (load_skill), which voids the
  // earlier thinking: the API then drops those blocks instead of refusing the request.
  const replaysThinking = turns.some(turn => turn.role === 'assistant' && turn.content.some(isThinking));
  return {
    url: API_URL,
    headers: {
      'Content-Type': 'application/json',
      // Only printable characters: a header error would quote the value into the log.
      'x-api-key': apiKey.replace(/[^\x21-\x7e]/g, ''),
      'anthropic-version': API_VERSION,
      ...(replaysThinking && { 'anthropic-beta': THINKING_BINDING_BETA }),
    },
    body: {
      model,
      max_tokens: maxOutputTokens ?? DEFAULT_MAX_TOKENS,
      ...(rules && { system: rules }),
      messages: turns,
      ...(tools?.length && {
        tools: tools.map(({ name, description, parameters }) => ({
          name, description, input_schema: parameters ?? { type: 'object', properties: {} },
        })),
        ...(toolChoice && { tool_choice: { type: TOOL_CHOICE_OF[toolChoice] } }),
      }),
      ...(replaysThinking && {
        thinking: { type: 'adaptive', block_binding: { prefix_mismatch_behavior: 'drop_block' } },
      }),
    },
  };
}

// ---------------------------------------------------------------------------
// Messages API answer -> neutral answer
// ---------------------------------------------------------------------------

/** A JSON answer the model still wrapped in code fences, without them. */
function stripFences(text) {
  const fenced = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/i.exec(text);
  return fenced ? fenced[1] : text;
}

function usageOf(usage) {
  const inputTokens = (usage?.input_tokens ?? 0)
    + (usage?.cache_creation_input_tokens ?? 0) + (usage?.cache_read_input_tokens ?? 0);
  const outputTokens = usage?.output_tokens ?? 0;
  return { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens };
}

/** The answer body as the neutral answer. The first tool call keeps the whole content, to be sent back with it. */
function parseResponse(data, request) {
  const content = Array.isArray(data?.content) ? data.content.filter(Boolean) : [];
  const text = content.filter(block => block.type === 'text').map(block => block.text).join('');
  const toolCalls = content.filter(block => block.type === 'tool_use').map(({ id, name, input }, at) => ({
    id,
    name,
    args: input ?? {},
    ...(at === 0 && { providerData: { content } }),
  }));
  return { text: request?.json ? stripFences(text) : text, toolCalls, image: null, usage: usageOf(data?.usage) };
}

/** What a refused call means. A 429 here is a rate or spend limit, never a free daily quota. */
function classifyError(_status, body) {
  return { message: body?.error?.message ?? '', dailyQuota: false };
}

/** An answer body that carries `text`: what a scripted run of the evals gets instead of the network. */
function scriptedResponse(text) {
  return { content: [{ type: 'text', text }] };
}

/** Test-only: the adapter holds no state. */
function resetForTests() {}

module.exports = {
  buildRequest,
  parseResponse,
  classifyError,
  models,
  capabilities,
  scriptedResponse,
  resetForTests,
  API_URL,
  DEFAULT_MODELS,
};
