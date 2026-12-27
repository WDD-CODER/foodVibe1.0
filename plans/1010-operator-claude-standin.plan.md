# Plan 1010 — Claude stands in for the model while the operator assistant is developed

Status: draft
Depends-on: 1009
Snapshot: 54989ed1

> Size note for the Planner: 16 paths in scope, but 2 are existing test files listed only so a Worker may repair them (`server/test/gemini-client.test.js`, `server/test/operator-route.test.js`; none of their cases is meant to change) and 4 are folder-map, registry or manifest lines. The builder edits 2 server files, writes 1 small server file, 3 script files and 2 test files, then records them. The two test files are long (about 17 and 5 cases). If a run is too big, the natural cut is after A5: A1–A5 (the switch, the stand-in and its how-to) is useful alone, and A6–A8 (the tests and the records) is the second half.

## Problem Statement

The operator assistant (plans 1006–1009) calls Gemini. Gemini's free tier gives 20 calls a day on the strong models, and one assistant turn is 2 to 5 calls. Checking a Hebrew phrasing, a prompt change or a new tool therefore burns the day's tokens, and the later plans (1011–1016: many tools, skills, scenario evals) need hundreds of model calls to be tried. Today nothing can be tried without spending Gemini tokens: the address of the model is a constant in `server/services/gemini-client.js`.

This plan lets a developer run the real app, the real route and the real tools with **Claude answering instead of Gemini**, through the `claude` program already installed on the developer's PC (the developer's own subscription). A prototype proved the idea: a prompt holding the tool descriptions, piped into `claude -p --model haiku --output-format json --no-session-persistence --json-schema …`, returned `structured_output: {"call":{"name":"count_items","args":{"type":"suppliers"}}}` in about 21 seconds.

Three parts: (1) the address of the model, and how long the operator call waits, can be set by environment variable **outside production only**; (2) a small local server, `scripts/operator-sim/claude-standin.mjs`, that speaks Gemini's `generateContent` shape and answers through `claude -p`; (3) a replay cache, so a request that was answered once is answered again from a file, at no cost, in no time, and the same way every time. **Development only**: nothing here is reachable in production, and nothing is sent anywhere except to the local `claude` program.

## Goals & Success Criteria

**Primary:** with three environment variables set and `pnpm run operator:standin` running, a member's question in the assistant is answered by Claude through the unchanged app route; a repeat of the same question is answered from the cache in under a second; with `NODE_ENV=production` the same variables change nothing.

- [auto] `pnpm run test:server` → exit 0, and its output names `server/test/operator-standin.test.js` and `server/test/operator-standin-route.test.js` with no failed test; the files `server/test/gemini-client.test.js` and `server/test/operator-route.test.js` still pass (listed in the scope only so a Worker may repair one if a change here breaks it).
- [auto] `server/test/operator-standin.test.js` "the base URL is read outside production only": with `GEMINI_BASE_URL` `http://127.0.0.1:3999/v1beta/models` and `NODE_ENV` `development`, `modelUrl('m')` is `http://127.0.0.1:3999/v1beta/models/m:generateContent`; with `NODE_ENV` `production` it is `https://generativelanguage.googleapis.com/v1beta/models/m:generateContent`; with the variable unset it is the Google address.
- [auto] `server/test/operator-standin.test.js` "only a local address is accepted": `GEMINI_BASE_URL` `https://example.com/v1beta/models`, `http://192.168.1.5:3999/x` and `not a url` all give the Google address; `http://localhost:3999/v1beta/models/` (trailing slash) and `http://[::1]:3999/v1beta/models` are accepted.
- [auto] `server/test/operator-standin.test.js` "the override is logged once and never shows a key": two calls of `geminiBaseUrl()` with an accepted override make one `info` log line holding `event` `gemini.base_url.override` and `host` `127.0.0.1:3999`; a refused override in production or from a foreign host makes one `warn` line with `event` `gemini.base_url.ignored`; the JSON of both lines has no `key=`.
- [auto] `server/test/operator-standin.test.js` "the operator model timeout comes from the environment": `operatorModelTimeoutMs({})` is 20000; `{ OPERATOR_MODEL_TIMEOUT_MS: '60000' }` is 60000; `'abc'`, `'5'` and `'9999999'` are 20000; `{ NODE_ENV: 'production', OPERATOR_MODEL_TIMEOUT_MS: '60000' }` is 20000.
- [auto] `server/test/operator-standin.test.js` "turns a Gemini request into one prompt": a request with a `system_instruction`, two function declarations, a user text in Hebrew, a model `functionCall` part with a `thoughtSignature`, and a user `functionResponse` part gives a prompt that holds the system text, both tool names with their descriptions, the Hebrew text, the call with its args as JSON, the result with its response as JSON, in the order of `contents`, and holds no `thoughtSignature`.
- [auto] `server/test/operator-standin.test.js` "the answer shape follows the calling mode": for `AUTO` the schema's `calls.items.properties.name.enum` is the declared names and `calls` is optional; for `ANY` `calls` is required with `minItems` 1, and with `allowedFunctionNames` the enum is only those names; for `NONE` the schema has no `calls` property and `text` is required.
- [auto] `server/test/operator-standin.test.js` "answers a function call in the Gemini shape": the answer `{ calls: [{ name: 'count_items', args: { type: 'suppliers' } }] }` becomes `candidates[0].content` `{ role: 'model', parts: [{ functionCall: { name: 'count_items', args: { type: 'suppliers' }, id } }] }` with `id` matching `^standin-[0-9a-f]{8}-0$`, `finishReason` `STOP`, and `usageMetadata` with three whole numbers (`promptTokenCount`, `candidatesTokenCount`, `totalTokenCount`); two calls give two parts with ids ending `-0` and `-1`; the same request and answer always give the same ids.
- [auto] `server/test/operator-standin.test.js` "answers a text": `{ text: 'שלום' }` becomes one part `{ text: 'שלום' }`; `{ calls: [], text: 'שלום' }` too; `{ calls: [], text: '' }` is the error `empty_answer`.
- [auto] `server/test/operator-standin.test.js` "refuses what the request did not allow": a call to a name that was not declared is the error `unknown_function`; a call when the mode is `NONE`, or a call outside `allowedFunctionNames` in mode `ANY`, is the error `calls_not_allowed`; text only in mode `ANY` is the error `call_required`.
- [auto] `server/test/operator-standin.test.js` "reads the output of the claude program": a document with an object `structured_output` gives its `calls` and `text`; a document with no `structured_output` and a `result` holding that JSON as a string gives the same; a single `call` object is read as one call; `is_error: true` is the error `claude_failed`; a `result` that is not JSON is the error `bad_output`; `usage.input_tokens` and `usage.output_tokens`, when present, become the token numbers of `usageMetadata`.
- [auto] `server/test/operator-standin.test.js` "the cache key ignores the date and the key order": two request bodies that differ only in the lines `Today is …`, `Today's date: …`, `Tomorrow's date: …`, `Current time: …` of the system text, or in the order of object keys, give the same 16-hex key; a different user text, a different tool list or a different `functionResponse` gives a different key; the model name in the URL is not part of the key.
- [auto] `server/test/operator-standin.test.js` "cache modes": with a fake `run` and a temporary folder, `record` calls `run` on a miss, writes one file `<key>.json` and answers the same request again without calling `run`; `replay` on a miss is the error `replay_miss` naming the key and does not call `run`; `off` calls `run` every time and writes nothing; the stored file holds `key`, `answer`, `claudeModel`, `recordedAt` and no prompt (the JSON text has none of the request's words).
- [auto] `server/test/operator-standin.test.js` "the server answers a generateContent request": `createStandinServer` listening on port 0 with a fake `run` answers `POST /v1beta/models/gemini-x:generateContent?key=k` with 200 and a Gemini-shaped body; `run` got one prompt and one schema; the same request again does not call `run` again; `GET /health` answers 200 `{ ok: true, cache: 'record' }`.
- [auto] `server/test/operator-standin.test.js` "the server's failures are 400, never 5xx": a `run` that throws, a `replay_miss`, a body that is not JSON and a body without `contents` each answer 400 with `error.status` `FAILED_PRECONDITION` or `INVALID_ARGUMENT` and an `error.message` naming the code (so the app's retry on 5xx never fires); another path answers 404; a request with a `Host` that is not `127.0.0.1`, `localhost` or `[::1]` answers 403; a body over 5 MB answers 413.
- [auto] `server/test/operator-standin.test.js` "one request at a time reaches claude": two requests sent together with a `run` that waits 50 ms reach it one after the other (the largest number running at once is 1).
- [auto] `server/test/operator-standin.test.js` "builds the claude command and never calls it in a test": `buildClaudeArgs({ model: 'haiku', schema })` is `['-p', '--model', 'haiku', '--output-format', 'json', '--no-session-persistence', '--json-schema', <the schema as JSON>, '--tools', '', '--disable-slash-commands', '--system-prompt', <the stand-in's own system text>]`; `runClaude` with a fake `spawn` writes the prompt to the child's stdin, ends it, and gives the parsed JSON of its stdout; the child's environment has no `ANTHROPIC_API_KEY` unless `OPERATOR_SIM_KEEP_API_KEY` is `1`; a child that does not answer within `timeoutMs` is killed and the error is `claude_timeout`; an `ENOENT` is `claude_missing`; a non-zero exit is `claude_failed`.
- [auto] `server/test/operator-standin.test.js` "never starts in production": `assertNotProduction({ NODE_ENV: 'production' })` throws a message naming the stand-in; `{ NODE_ENV: 'development' }` and `{}` do not.
- [auto] `server/test/operator-standin-route.test.js` "a turn through the stand-in answers from a tool result": the real app listening, `GEMINI_BASE_URL` pointing at a stand-in server (port 0, a fake `run` that answers a `count_items` call and then a text), two suppliers seeded, `POST /api/v1/ai/operator/turn` answers 200 with the fake's text as `reply` and `steps` `[{ tool: 'count_items', ok: true, count: 2 }]`; the second prompt the fake received holds the tool result with the number 2; the first schema's name enum holds `find_items`, `get_item`, `count_items`.
- [auto] `server/test/operator-standin-route.test.js` "the same turn again is answered from the cache": the same question a second time gives the same reply and the fake `run` is not called again (the date lines of the prompt are ignored by the key).
- [auto] `server/test/operator-standin-route.test.js` "a failing stand-in is one clean error, with no retry": a `run` that throws makes the turn answer 502 `code: 'ai_error'` and `run` was called once.
- [auto] `server/test/operator-standin-route.test.js` "a slow stand-in needs OPERATOR_MODEL_TIMEOUT_MS": a `run` that waits 1500 ms with `OPERATOR_MODEL_TIMEOUT_MS` `1000` makes the turn answer 504 `code: 'timeout'`; the same with `10000` answers 200.
- [auto] `server/test/operator-standin-route.test.js` "production ignores the override": with `NODE_ENV` `production` and `AI_OPERATOR` `1`, a turn does not reach the stand-in server (its `run` is not called; the stubbed global `fetch` is asked for the Google address).
- [auto] `node scripts/kit-manifest-check.mjs` → exit 0.
- [auto] `node scripts/reuse-lint.mjs --check-registry` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Dandan's PC, a terminal in the slot's folder, the PC signed in to Claude · run `pnpm run operator:standin`, then start the slot's server the way the README of `scripts/operator-sim` says (three variables) and open the app, owner account, the assistant from the floating button, type "כמה ספקים יש לי?" · after about 20 to 60 seconds a short answer with a number appears and the terminal of the stand-in shows one line with `call`; type the same question again · the answer is back in under a second and the stand-in's line says `hit`.

## Execution Mode
- Parallel: yes
- Concurrent plans: any plan that does not write a file of `server/services/gemini-client.js`, `server/routes/ai/operator.js`, `scripts/operator-sim/**`, `package.json`, `docs/brain/component-families.md`, `docs/brain/inventory.md` or `docs/workflow-kit/manifest.json`
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/services/gemini-client.js
server/services/operator-model-config.js
server/routes/ai/operator.js
scripts/operator-sim/claude-standin.mjs
scripts/operator-sim/lib/gemini-translate.mjs
scripts/operator-sim/lib/replay-cache.mjs
scripts/operator-sim/README.md
package.json
server/test/operator-standin.test.js
server/test/operator-standin-route.test.js
server/test/gemini-client.test.js
server/test/operator-route.test.js
server/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
server/test/ai-allowance.test.js
server/test/ai-business-allowance.test.js
server/test/ai-cap.test.js
server/test/ai-diag-menu.test.js
server/test/ai-frontdesk-fix.test.js
server/test/ai-frontdesk-suggest.test.js
server/test/ai-invoice-read.test.js
server/test/ai-key.test.js
server/test/ai-logistics-extract.test.js
server/test/ai-match-product-names.test.js
server/test/ai-menu-design.test.js
server/test/ai-menu-import.test.js
server/test/ai-menu-patch.test.js
server/test/ai-menu.test.js
server/test/ai-receipt-photo.test.js
server/test/ai-scan-allowance.test.js
server/test/ai-shots-saved.test.js
server/test/ai-shots-shared.test.js
server/test/ai-shots.test.js
server/test/ai-stock-extract.test.js
server/test/ai-usage.test.js
server/test/ai-voice-transcribe.test.js
server/test/assistant-runs-router.test.js
server/test/frontdesk-eval.test.js
server/test/frontdesk-guardrails.test.js
server/test/frontdesk-one-run.test.js
server/test/frontdesk-suggested.test.js
server/test/frontdesk-tables.test.js
server/test/frontdesk-turn.test.js
server/test/gemini-client-image-off.test.js
server/test/gemini-fallback.test.js
server/test/generate-from-url.test.js
server/test/knowledge-import.test.js
server/test/menu-design-from-image.test.js
server/test/menu-design-from-words.test.js
server/test/operator-write-route.test.js
server/test/price-list-prompt.test.js
server/test/product-import-route.test.js
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-6: preserves — every Gemini call still goes through `callGemini` in `server/services/gemini-client.js`, called from `askOperatorModel` in `server/routes/ai/operator.js`; the browser never holds a key. The new address switch changes only where that one call is sent, and only when `NODE_ENV` is not `production` and the address is on this PC (`127.0.0.1`, `localhost`, `[::1]`); the key is never logged and, being sent to a local address only, never leaves the PC. The stand-in is a separate local script, not a second model call path of the app.
- INV-2: preserves — `server/services/operator-model-config.js` holds no database call and no scoped query; it reads two environment variables.
- INV-1: preserves — no data route, no `generic.js`, no permission code is touched; the turn still reads and writes only through the app's own API as the member (plans 1006, 1008).

## Reuse Check

- operator-model-config (`operatorModelTimeoutMs`) — family: operator-assistant — rung: 3 — why: the operator assistant's own settings, one function in one new file beside `operator-turn.js`; `gemini-client.js` has no per-feature timeout setting to extend (every caller passes its own `timeoutMs`)
- claude-standin (`createStandinServer`, `runClaude`, `buildClaudeArgs`, `assertNotProduction`) — family: operator-assistant — rung: 3 — why: the development harness of that family; no other piece in the repo answers Gemini-shaped requests (the front-desk simulator and `ai-eval-frontdesk.js` fake the global `fetch` inside a test, which cannot serve a running server or a browser)
- gemini-translate (`translateRequest`, `parseClaudeResult`, `toGeminiResponse`, `requestKey`) — family: operator-assistant — rung: 3 — why: pure functions of the stand-in, kept in their own file so a test needs no server and no claude
- replay-cache (`createReplayCache`) — family: operator-assistant — rung: 3 — why: a file cache keyed by a request hash; no cache of model answers exists (`ai-cap.js` caches a number, `gemini-client.js` caches quota state)

## Adopt Check

- none — why: `package.json` is in scope for three script names only, no new package; the stand-in uses `node:http`, `node:child_process`, `node:crypto` and `node:fs`. The record-and-replay libraries named in `docs/operator/research/online.md` §6 (agentverify, evalcraft, TracePact) record a model's answers for a Python or a JS agent loop of their own; here the cached unit is one Gemini HTTP request, about 100 lines, and a young dependency would own a file format the next plans (1015) build on.

## Defaults

- confirm-destructive-action — exception — why: nothing is deleted or discarded; a stand-in answer only proposes, and plan 1008's confirm card stays the only step before a write
- unsaved-changes-on-leave — exception — why: no form and no screen
- deleted-product-keeps-recipe-row — exception — why: no product and no delete is touched
- ai-knows-now — exception — why: the request body the stand-in forwards still carries `todayBlock` from `operator-prompt.js` untouched; the cache key ignores those four lines on purpose, so a recorded answer is reused on another day
- loading-and-error-states — exception — why: server and scripts only, nothing is shown; the trigger word comes from the `server/` paths
- one-breakpoint-set — exception — why: no stylesheet; the trigger word comes from the `server/routes/` paths
- unit-dropdown-add — exception — why: no dropdown and no unit is written
- empty-state-on-list — exception — why: no screen and no list is shown; the trigger word comes from the tool list and the cache folder
- app-list-container — exception — why: no page and no list container; the word "list" here is a list of tools
- row-action-icons — exception — why: no row and no icon; the same trigger word

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Symbols this plan relies on: `GEMINI_BASE_URL` (the constant at about line 26), `modelUrl`, `callOnce` (the one `fetch`), `callGemini`, `resetForTests`, `isTransient` and `TRANSIENT_STATUSES`, `keyFor` (`server/services/gemini-client.js`, `server/services/ai-key.js`); `askOperatorModel` with `timeoutMs: 20000` and the `POST /turn` handler (`server/routes/ai/operator.js`); `respondFromGeminiFailure` (`server/routes/ai.js`: `gemini_error` → 502, `timeout` → 504); `buildOperatorBody`, `OPERATOR_SYSTEM_PROMPT` (`server/services/operator-prompt.js`) and `todayBlock` (`server/services/frontdesk-prompt.js`: the lines `Today is`, `Today's date:`, `Tomorrow's date:`, `Current time:`, `Time zone:`); `runOperatorTurn` and its `functionResponse` shape (`server/services/operator-turn.js`); `buildTestApp`, `teardownTestApp`, `signTestToken`, `testDb` (`server/test/helpers/app.js`); `server/logger.js`; the family heading `operator-assistant` in `docs/brain/component-families.md`. Plan 1011 may rename the propose tools: this plan's tests use only `find_items`, `get_item` and `count_items`.

## User Stories
- As Dandan, I want to try the assistant against Claude on my own PC, so that I do not spend the day's Gemini tokens on every prompt change.
- As a developer of the assistant, I want the same question to get the same answer from a file after the first time, so that a test run is free, fast and repeatable.
- As Dandan, I want the model switch to be impossible in production and to send nothing off my PC, so that a mistake in an environment variable can never send customers' data or the Gemini key to a stranger.

## Functional Requirements

### Must Have (P0)
- [ ] `geminiBaseUrl()` in `gemini-client.js`: the Google address, unless `GEMINI_BASE_URL` is set, `NODE_ENV` is not `production`, and the value is an `http` address whose host is `127.0.0.1`, `localhost` or `[::1]` (a trailing slash is cut); logged once per process (`gemini.base_url.override` with the host, or `gemini.base_url.ignored` with the reason), never with a key; `resetForTests` lets the log happen again. `modelUrl` uses it, read at every call.
- [ ] `operatorModelTimeoutMs(env)` in `server/services/operator-model-config.js`: 20000, or `OPERATOR_MODEL_TIMEOUT_MS` when it is a whole number from 1000 to 600000 and `NODE_ENV` is not `production`; `askOperatorModel` passes it as `timeoutMs`. Nothing else in the route changes.
- [ ] The stand-in server on `127.0.0.1`, port 3999 (`--port` or `OPERATOR_SIM_PORT`), refuses to start when `NODE_ENV` is `production`: `POST /v1beta/models/<model>:generateContent` in, a Gemini-shaped answer out; `GET /health`; the Gemini request parts it understands: `system_instruction`, `contents` with `text`, `functionCall` and `functionResponse` parts, `tools[].functionDeclarations`, `toolConfig.functionCallingConfig.mode` (`NONE`, `AUTO`, `ANY`) and `allowedFunctionNames`; `generationConfig` and any `thoughtSignature` are ignored.
- [ ] Claude is asked once per request through `claude -p --model <OPERATOR_SIM_MODEL or haiku> --output-format json --no-session-persistence --json-schema <schema> --tools "" --disable-slash-commands --system-prompt <fixed text>`, the prompt on stdin, run in the operating system's temporary folder (so no `CLAUDE.md` of this project is read), `ANTHROPIC_API_KEY` removed from the child's environment (the subscription is used, not an API bill), one request at a time, `OPERATOR_SIM_CLAUDE_TIMEOUT_MS` (default 180000), program path `CLAUDE_BIN` or `claude`.
- [ ] The answer is `{ calls: [{ name, args }], text }` by JSON schema: one or more function calls, or a text. The function names are an enum of the declared names, and the mode decides the shape (A2). The Gemini answer carries `functionCall { name, args, id }` parts or one `text` part, and `usageMetadata`; ids are `standin-<8 hex of the request key>-<index>` so a recorded conversation hashes the same every time.
- [ ] The replay cache `scripts/operator-sim/cache/` (`OPERATOR_SIM_CACHE_DIR` overrides it): modes `record` (default: a hit is replayed, a miss asks Claude and stores the answer), `replay` (a miss is an error naming the key), `off`; one file per key, only the key, the answer, the Claude model and the time; never the prompt.
- [ ] Every stand-in failure is an HTTP 400 with a Gemini-shaped `error`, so the app's retry on 5xx never repeats a 60-second call.
- [ ] README `scripts/operator-sim/README.md`, and the three npm script names in the root `package.json` (A5).

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: none — no screen: development scripts and server code only
- No translation keys. The stand-in's console lines are English and carry the short key, `hit` or `call`, the seconds and the number of calls, never a prompt or an answer.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let a developer set the model's address and how long the assistant waits — in `gemini-client.js` replace the use of the constant `GEMINI_BASE_URL` by `geminiBaseUrl()` (the Google address stays the default constant `GOOGLE_BASE_URL`): read `process.env.GEMINI_BASE_URL` and `NODE_ENV` at each call; accept only `http:` addresses whose `hostname` is `127.0.0.1`, `localhost` or `[::1]`, cut trailing slashes; log once with `require('../logger')` (`info` `gemini.base_url.override { host }`, or `warn` `gemini.base_url.ignored { reason: 'production' | 'not_local' | 'invalid' }`), reset by `resetForTests`; `modelUrl` calls it and `geminiBaseUrl` is exported. New `server/services/operator-model-config.js` with `operatorModelTimeoutMs(env = process.env)`. In `askOperatorModel` the literal `20000` becomes `operatorModelTimeoutMs()` — server/services/gemini-client.js, server/services/operator-model-config.js, server/routes/ai/operator.js
- [x] A2: Turn a Gemini request into one prompt and a Claude answer back into a Gemini answer — `scripts/operator-sim/lib/gemini-translate.mjs` (pure, no network, no files): `translateRequest(body)` → `{ prompt, schema, mode, toolNames }`; the prompt is the text of the system instruction, then the tool list (name, description, parameters as compact JSON), then the conversation in order (user text, the model's calls with their args, each result with its response), then a closing instruction in English: answer only with the JSON of the schema, call a tool only when it is needed, never invent a tool, answer in the user's language; a `thoughtSignature` is dropped. The schema is `{ type: 'object', properties: { calls: { type: 'array', items: { type: 'object', properties: { name: { type: 'string', enum: <names> }, args: { type: 'object' } }, required: ['name', 'args'] } }, text: { type: 'string' } } }` with `required` and `minItems` by mode: `AUTO` none, `ANY` `calls` required and at least one (names cut to `allowedFunctionNames` when given), `NONE` no `calls` property and `text` required. `parseClaudeResult(doc)` reads `structured_output` (an object), else `result` as JSON, accepts a single `call` as one call, takes `usage` when present, and throws `StandinError(code)` with `claude_failed`, `bad_output`, `empty_answer`, `unknown_function`, `calls_not_allowed` or `call_required`. `toGeminiResponse(answer, { key, model, usage, promptChars })` builds `candidates`, `finishReason`, `usageMetadata` (characters divided by 4, rounded up, when Claude gave no usage) and `modelVersion`. `requestKey(body)` is the first 16 hex of the SHA-256 of the body with object keys sorted, with the four `Today …` lines of the system text replaced by one fixed word — scripts/operator-sim/lib/gemini-translate.mjs
- [x] A3: Remember answers so a repeat costs nothing — `scripts/operator-sim/lib/replay-cache.mjs`: `createReplayCache({ dir, mode })` with `get(key)`, `put(key, entry)`; `mode` is `record`, `replay` or `off` (anything else is refused); the folder is created on the first write; a file is written to a temporary name and renamed; an unreadable or malformed file counts as a miss and is reported once by name — scripts/operator-sim/lib/replay-cache.mjs
- [x] A4: Run the stand-in server and ask the local Claude program — `scripts/operator-sim/claude-standin.mjs`: `assertNotProduction(env)`, `buildClaudeArgs({ model, schema })`, `runClaude({ prompt, schema, model, spawn, env, timeoutMs, bin })` (spawns without a shell, writes the prompt to stdin, collects stdout and a capped stderr, kills on the timeout, parses stdout as JSON; errors `claude_missing`, `claude_timeout`, `claude_failed`, `bad_output`), `createStandinServer({ run, cacheDir, cacheMode, claudeModel })` returning an `http.Server` that is not yet listening: path `/v1beta/models/<model>:generateContent` only, `Host` check, 5 MB body limit, requests queued so one reaches `run` at a time, every error a 400 `{ error: { code: 400, message, status } }` with the stand-in's code in the message, one console line per request. The file runs `main()` only when it is the program being run: it reads `--port`, `--cache`, `--model`, listens on `127.0.0.1` and prints the address and the three variables to set — scripts/operator-sim/claude-standin.mjs
- [x] A5: Write the how-to and the script names — `scripts/operator-sim/README.md`: what it is for, the PowerShell lines to run it (one per line: the stand-in; then in the slot's terminal `$env:GEMINI_API_KEY`, `$env:GEMINI_BASE_URL`, `$env:OPERATOR_MODEL_TIMEOUT_MS` and the server start), the cache modes, every environment variable with its default, the security note (below), and the known limits (about 20 seconds per call, a turn of 3 rounds takes a minute; Claude is not Gemini, so an answer here proves the server, the tools and the prompt, not Gemini's own quality; the browser or a proxy may cut a request that waits over a minute). Root `package.json`, append to `scripts`: `operator:standin` (record), `operator:standin:replay` (`--cache=replay`), `operator:standin:fresh` (`--cache=off`) — scripts/operator-sim/README.md, package.json
- [x] A6: Prove the pieces with no server and no Claude — `server/test/operator-standin.test.js`: the files `.mjs` are loaded with `await import(pathToFileURL(...))`; a fake `run` and a fake `spawn`; temporary folders from `fs.mkdtempSync`; one `it` per [auto] item that names this file; the log lines are read by spying on the `info` and `warn` methods of `server/logger.js` — server/test/operator-standin.test.js
- [x] A7: Prove the real route through the stand-in — `server/test/operator-standin-route.test.js`: starts as `server/test/operator-route.test.js` does (`buildTestApp()`, `app.listen(0)`, `process.env.PORT`), `GEMINI_API_KEY` set to a dummy, `GEMINI_BASE_URL` set to the address of a `createStandinServer` listening on port 0 with a fake `run` and a temporary cache folder; suppliers seeded with `testDb()`; the `NODE_ENV` of the production test is restored after it; one `it` per [auto] item that names this file — server/test/operator-standin-route.test.js
- [x] A8: Record the new pieces — add `server/services/operator-model-config.js` and the two test files to the folder map; add the stand-in to the `operator-assistant` family ("Plan 1010: development only — `scripts/operator-sim/claude-standin.mjs` answers Gemini-shaped requests through `claude -p`, with a replay cache; the app reaches it only through `GEMINI_BASE_URL`, never in production") and its functions to the family's `Pieces` line; classify the three new files of `scripts/operator-sim/` and the README in `docs/workflow-kit/manifest.json` (tier `project`, action `stay`, as the neighbouring project-only scripts are); regenerate the inventory with `node scripts/inventory.mjs` — server/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json

## Technical Considerations
- Dependencies: plan 1009 (the operator route and widget on the run branch), `server/services/gemini-client.js`, `server/routes/ai/operator.js`. The `claude` program on the developer's PC (`C:\Users\danwe\.local\bin\claude.exe` today); no npm package.
- New files needed: `server/services/operator-model-config.js`, `scripts/operator-sim/claude-standin.mjs`, `scripts/operator-sim/lib/gemini-translate.mjs`, `scripts/operator-sim/lib/replay-cache.mjs`, `scripts/operator-sim/README.md`, `server/test/operator-standin.test.js`, `server/test/operator-standin-route.test.js`.
- Model changes: none. No entity, no schema, no collection.
- Backend / API: no route is added; the app's `POST /api/v1/ai/operator/turn` is unchanged. The stand-in's own HTTP surface (`/v1beta/models/<model>:generateContent`, `/health`) is a development tool and is bound to `127.0.0.1`.
- Auth and validation: the stand-in has no user and no token; it is reachable only from this PC (loopback bind, `Host` check) and refuses to start in production. The app side accepts the override only for a loopback host, so the key in the request address (`?key=…`) goes to a program on the same PC, never to another host.
- Security note (also in the README): the stand-in sends nothing anywhere itself except to the `claude` program on the same PC, started as a child process. That program then talks to Anthropic with the developer's own sign-in, exactly as when the developer uses Claude Code, so everything in the prompt (the system text, the tool results, which are the business data the tools read) goes to Anthropic. Run it against demo or fixture data, not real customers' data; the cache stores answers only and no prompt, and an answer may repeat names from the data, so a cache made from real data is not committed. `ANTHROPIC_API_KEY` is removed from the child so a stray key cannot start an API bill. `--tools ""` gives the child no file or shell tool, and it runs in the temporary folder.
- Production: the switch is refused twice (the app ignores it when `NODE_ENV` is `production`; the stand-in will not start). Render sets `NODE_ENV=production`. A staging service that does not set it would accept a loopback override, which still reaches only its own machine.
- Data / migration: none.
- Model option (plan check): not applicable as a feature choice. This plan is the tool that lets the feature's model call be tried without Gemini cost; the stand-in is Claude by the developer's subscription (no per-call cost on Dandan's Gemini key; it uses the subscription's own usage allowance), about 20 seconds a call, and the cache makes the second run free. Code could not stand in for a model, so there is no code option to compare.
- Known limits: Claude's tool choices differ from Gemini's, so a pass here is not a pass on Gemini (plan 1015 keeps a Gemini mode for the final pass); a stand-in turn of 3 rounds takes about a minute and `OPERATOR_MODEL_TIMEOUT_MS` must be set (60000) or each call is cut at 20 s and answers 504; one request at a time; `--json-schema` and `--tools ""` behave as `claude --help` of 2026-12-25 says, but their handling of an unusual schema keyword was not tried here (no model call was run in the planning chat) — the first `[human]` item is that try.
- Project checks: `pnpm run test:server`; `node scripts/kit-manifest-check.mjs`; `node scripts/reuse-lint.mjs --check-registry`; `node scripts/log-query.mjs --since=plan-start --level=error`; folder map (`server/breadcrumbs.md` in scope); Reuse Check rows with a family; no page, so no recipe, no dictionary key and no hotspot.

## Out of Scope
- The scenario evals and their runner (plan 1015), which use this stand-in.
- Any change to the tools, the prompt, the turn or the confirm route; any new model call in the app.
- A stand-in for the other Gemini features (recipes, invoices, front desk). The code is general enough that `GEMINI_BASE_URL` reaches them too, but their request shapes (JSON mode, images, PDFs) are not translated, and nothing here promises it.
- Streaming (`streamGenerateContent`), `countTokens`, embedding calls, image input, the Gemini `thought` parts.
- Running the stand-in in CI, on Render or on any server; a hosted stand-in; another model than Claude.
- Pricing, caps and the `aiUsage` ledger: a stand-in turn is metered like any turn on the dev database; no change.

## Critical Questions
- Q: How does the app reach the stand-in? A: `GEMINI_BASE_URL`, an environment variable read at every call, accepted only outside production and only for a loopback host (decided by Claude: the plan's brief asked for the override and the refusal in production; the loopback rule is added because the key travels in the request address and must never go to another host).
- Q: Which wire shape does the stand-in answer? A: Gemini's `generateContent`, so the app, the tools and the turn loop run unchanged (decided by Claude: the alternative, a second adapter inside the app, would put development code into production files).
- Q: How does Claude answer in a tool-calling shape? A: one `claude -p` call per request with `--json-schema` forcing `{ calls, text }`, and the app's own loop runs the tools (decided by Claude: the prototype proved it; `claude -p` with its own tools or MCP would run the tools itself and skip the app's loop, which is what we test).
- Q: One call or several calls per answer? A: the schema allows several function calls in one answer, as Gemini does (decided by Claude: `runOperatorTurn` already handles several `functionCall` parts).
- Q: What is the default cache mode? A: `record` — a hit is replayed, a miss asks Claude and stores the answer (decided by Claude: the simplest mode that makes the second run free; `replay` and `off` are one flag away).
- Q: Is the cache committed? A: the folder is plan 1015's to fill with the recordings of the fixture data; this plan commits no cache file (decided by Claude: a recording made from real data must never be committed, and the recordings of the evals need the fixtures of 1015).
- Q: What does the cache key hold? A: the request body with keys sorted, the four date lines of the system text replaced, and nothing of the model name or the API key (decided by Claude: without that, every recording would expire at midnight, and a different model in the chain would change the key for no reason).
- Q: Which Claude model? A: `haiku` by default, `OPERATOR_SIM_MODEL` or `--model` to change it (decided by Claude: the prototype used haiku, and the real model is a small Gemini flash).
- Q: Which HTTP status for a stand-in failure? A: 400 for every one (decided by Claude: `callGemini` retries 429 and 5xx up to four times, and four retries of a 60-second call would turn one failure into four minutes).
- Q: Does the API key variable of Claude reach the child? A: no, `ANTHROPIC_API_KEY` is removed unless `OPERATOR_SIM_KEEP_API_KEY=1` (decided by Claude: the point of the stand-in is the subscription, not a per-token bill).
- Q: Which timeout setting for the operator call? A: `OPERATOR_MODEL_TIMEOUT_MS`, 1000 to 600000, default 20000, ignored in production (decided by Claude: no production setting is added).

## Execution Notes

Builder, run-1010 (2026-12-25).

- `vitest run test/operator-standin.test.js` → 17 passed; `test/operator-standin-route.test.js` → 5 passed.
- The other 44 server files of `builder-tests.mjs`, one run per file → all pass (`gemini-client` and `operator-route` among them, unchanged).
- `node --test scripts/test/ci-scope-check.test.mjs` → 9 pass; `ng test --include=…` for hero-fab (28), operator-widget (17), operator-chat service (14) → all pass. e2e specs not run (no app; not this plan's).
- `kit-manifest-check` (worktree and main copy), `scope-check`, `kit-checks` (9 checks), `override-check`, `plan-ledger-check`, `breadcrumbs-check`, `reuse-lint --check-registry`, `inventory --check`, `lint:icons`, `lint:no-native-select` → exit 0.
- `log-query --since=plan-start --level=error` → `SKIP: no database configured`, exit 0. `ci-scope-check --checkout-branch` → skipped (CI variables not set), exit 0.
- `NODE_ENV=production node scripts/operator-sim/claude-standin.mjs` → refuses to start, exit 1.
- No real `claude` call was made: the first `[human]` item is that try.
- `docs/brain/inventory.md` regenerated with no change.
