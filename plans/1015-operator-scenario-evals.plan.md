# Plan 1015 — Scenario evals: Hebrew requests played against the real assistant, checked by what it did

Status: draft
Depends-on: 1010, 1013
Snapshot: 54989ed1

> Size note for the Planner: 16 paths in scope. The builder writes 6 script files, 1 runner, 1 fixture file, 6 eval files with 6 recorded-answer files (all under one folder glob), 2 test files, edits the root `package.json` and its lockfile, and records the pieces. The two test files are long (about 12 and 8 cases). If a run is too big, the natural cut is after A6: A1–A6 (the runner, working on one file you write by hand) is useful alone, and A7–A10 (the six eval files with their fixture, the tests and the records) is the second half.

## Problem Statement

Plans 1006–1014 give the assistant many tools and playbooks ("skills"). Nothing yet says, for a sentence a chef really types, **what the assistant does with it**: which skill it loads, which tool it calls with which values, and what ends up in the data after the member presses "אישור". Today the only check is a person typing into the widget. After a prompt change, a new tool or a new skill, nobody knows what broke, and every manual try costs Gemini tokens.

This plan adds a **scenario eval**: a file per skill holding Hebrew phrasings, a fixed small business to run them in, and the expected tool calls and data. A runner plays each phrasing against the real `POST /api/v1/ai/operator/turn` (and `POST /api/v1/ai/operator/confirm` when the case expects a write), on an in-memory database, records every tool call the model made, checks the result **by code, never by the wording of the reply**, and prints a pass table with a JSON report.

The model behind it has three modes: `standin` (Claude through plan 1010's stand-in, for iterating), `replay` (recorded answers, no model at all, free and the same every time) and `gemini` (the real model, for the last pass before a release, spending the free tier). A server test runs the `replay` mode in CI, so the eval files, the tools and the confirm route cannot drift apart unnoticed.

## Goals & Success Criteria

**Primary:** `node scripts/operator-sim/run-evals.mjs --model replay` plays all first eval cases (six skills, 3 to 5 Hebrew phrasings per case, including "תוסיף ספק ירקות הגליל, מספק בימים ראשון ורביעי" which must end with a supplier whose `deliveryDays` is `[0, 3]`) through the real route and the real confirm, with no model and no network, and exits 0; the same files run with `--model standin` against Claude; a case that breaks (a wrong value, a forbidden tool, a missing write) is a printed `FAIL` with its reason and a non-zero exit.

- [auto] `pnpm run test:server` → exit 0, and its output names `server/test/operator-evals-format.test.js` and `server/test/operator-evals-replay.test.js` with no failed test (on a plan branch it runs the test files the diff changed).
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → exit 0, and its last line starts with `EVALS: pass`.
- [auto] `server/test/operator-evals-format.test.js` "reads the six eval files": `loadEvalFiles()` returns the skills `clients`, `events-intake`, `products`, `reads`, `suppliers`, `waste`, each with `fixture` `base` and at least 2 cases; every case id is unique across the files; every case has 3 to 5 `say` strings and each holds a Hebrew letter; every `expectTools` has at most 4 entries; every `skill` is an id `skillIndex()` of plan 1013 knows.
- [auto] `server/test/operator-evals-format.test.js` "holds the delivery days case": the suppliers file has the case `supplier-create-days` with the phrasing exactly `תוסיף ספק ירקות הגליל, מספק בימים ראשון ורביעי`, an `expectTools` entry `propose_create` whose `args.fields.deliveryDays` is `[0, 3]`, and an `expectData` row for `suppliers` whose `has.deliveryDays` is `[0, 3]`.
- [auto] `server/test/operator-evals-format.test.js` "refuses a bad file by name": each of these makes `parseEvalFile` throw a message holding the file name and the case id (or `file`): no `skill`; an unknown key at the top; a case without `id`; a duplicate id; `say` empty, with 2 and with 6 strings, or with a string that has no Hebrew letter; an `expectTools` entry without `name`; an `expectData` row without `collection`; a matcher `$foo`; `confirm` that is not a boolean.
- [auto] `server/test/operator-evals-format.test.js` "matches values": `matchValue` accepts an object that has all expected keys and more; an array only when equal in order; `{ $contains: 'ירקות' }` on a longer string; `{ $regex: '^050-?1234567$' }` on `050-1234567` and on `0501234567`; `{ $any: true }` on any value except `undefined`; `{ $oneOf: [1, 2] }` on 2; and on a mismatch returns the path of the first difference (`fields.deliveryDays`).
- [auto] `server/test/operator-evals-format.test.js` "checks the tools in order and by their steps": `checkCase` passes when each `expectTools` entry is found, in that order, among the observed calls with args matching; fails with the reason `tools: missing propose_create` when one is absent, `tools: order` when the order is reversed, and `tools: propose_create was refused (step not ok)` when the matching step has `ok: false`; the skill check fails with `skill: load_skill suppliers not called` when no call to `load_skill` names the file's skill.
- [auto] `server/test/operator-evals-format.test.js` "checks forbidden tools by name or by name and args": `forbidTools: ['propose_trash']` fails a run that called it; `forbidTools: [{ name: 'propose_create', args: { type: 'products' } }]` fails a `propose_create` of `products` and passes a `propose_create` of `clients`.
- [auto] `server/test/operator-evals-format.test.js` "checks the data in the eval business only": with a fake `db`, `expectData` `{ collection: 'suppliers', where: { nameHebrew: 'ירקות הגליל' }, has: { deliveryDays: [0, 3] } }` passes on one matching document and fails (`data: suppliers matched 0, expected 1`) on none, on two, on a document of another business, and (`data: suppliers.deliveryDays`) on a different value; `count: 0` passes on none; every query is filtered by the eval business id.
- [auto] `server/test/operator-evals-format.test.js` "the table and the report": `renderTable(results)` has a header, one row per phrasing with the columns `skill`, `case`, `#`, `turn`, `skill`, `tools`, `data`, `forbid`, `ms`, `result`, and ends with the line `EVALS: pass 3/3` or `EVALS: FAIL 2/3` (plus `, 1 not run` when some did not run); `reportOf(results, meta)` has `mode`, `startedAt`, `totals` and for each phrasing `skill`, `case`, `phrasing` (its number), `ok`, `reasons`, `calls` (name and args), `steps`, `proposal` or `plan`, `actionLog` (the number of rows of plan 1012's log for the run, or `null`) and `ms`; it holds no `say` text and no reply text.
- [auto] `server/test/operator-evals-format.test.js` "recorded answers": `scriptedFromCase(case, skill)` gives the answers `load_skill` of the skill, then one answer per `expectTools` entry (its `name` and `args`), then a text; a case with no `expectTools` gives `load_skill` and a text; `writeCassette` then `readCassette` in a temporary folder give the same object; a file with an unknown `source` or an answer that holds both no call and no text is refused by name.
- [auto] `server/test/operator-evals-format.test.js` "the model door": `startModelProxy` in script mode answers a Gemini-shaped `generateContent` with the next scripted answer, records its calls, and answers 400 `script_exhausted` when the script is spent; in forward mode against a small local server it passes the body and the query string unchanged, returns the upstream answer unchanged, records the calls of the answer, and never prints or stores the query string.
- [auto] `server/test/operator-evals-replay.test.js` "every first case passes on its recorded answers": with the real app listening (`buildTestApp()`), `runEvalSet` in `replay` mode over all six files gives no failed phrasing, and the number of phrasings is the number counted from the files.
- [auto] `server/test/operator-evals-replay.test.js` "a write case ends in the stored document": for `supplier-create-days` the `suppliers` collection of the eval business holds one document with `nameHebrew` `ירקות הגליל` and `deliveryDays` `[0, 3]` after the confirm, and the turn alone (before the confirm) had written nothing.
- [auto] `server/test/operator-evals-replay.test.js` "every phrasing starts from the fixture": `supplier-create-days` run twice in one process passes both times (the second is not stopped by the supplier the first one made), and `assistantActions` and `aiUsage` rows of the first run are gone before the second.
- [auto] `server/test/operator-evals-replay.test.js` "a refusal stays a refusal": `client-no-phone` passes with no `propose_*` call and no new client.
- [auto] `server/test/operator-evals-replay.test.js` "a wrong recorded answer fails with its reason": the recorded answer of `supplier-create-days` changed in memory to `deliveryDays` `[0, 4]` gives a failed phrasing whose reasons name `tools` and `data`; an answer that calls `propose_trash` in `client-no-phone` fails with `forbid`.
- [auto] `server/test/operator-evals-replay.test.js` "replay needs no model": with `CLAUDE_BIN` set to a path that does not exist, the stand-in not started and the model door as the only address in `GEMINI_BASE_URL`, the run passes.
- [auto] `node scripts/kit-manifest-check.mjs` → exit 0.
- [auto] `node scripts/reuse-lint.mjs --check-registry` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Dandan's PC, a terminal in the slot's folder, the PC signed in to Claude · run `node scripts/operator-sim/run-evals.mjs --model standin --skill suppliers --case supplier-create-days` · after a few minutes a table with one row per phrasing (4 rows) appears, every row says `pass`, the last line is `EVALS: pass 4/4`, and a line names the JSON report file; open that file and find, for each phrasing, a `propose_create` call whose `fields.deliveryDays` is `[0,3]`.
- [human] same terminal, the same command again · it finishes in under a minute (every model answer is replayed from the stand-in's cache) and prints the same table.

## Execution Mode
- Parallel: yes
- Concurrent plans: any plan that does not write a file of `scripts/operator-sim/**`, `server/operator/evals/**`, `package.json`, `pnpm-lock.yaml`, `docs/brain/component-families.md`, `docs/brain/inventory.md` or `docs/workflow-kit/manifest.json`
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
scripts/operator-sim/run-evals.mjs
scripts/operator-sim/lib/eval-format.mjs
scripts/operator-sim/lib/eval-check.mjs
scripts/operator-sim/lib/eval-run.mjs
scripts/operator-sim/lib/model-proxy.mjs
scripts/operator-sim/lib/cassette.mjs
scripts/operator-sim/README.md
server/operator/evals/**
package.json
pnpm-lock.yaml
server/test/operator-evals-format.test.js
server/test/operator-evals-replay.test.js
server/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-6: preserves — the runner starts the real app and sends turns to the real route, so every Gemini call still goes through `askOperatorModel` and `callGemini`; the only change in a run is where `GEMINI_BASE_URL` points (plan 1010: accepted outside production and only on this PC). In `gemini` mode the app sends the request to the real Google address through a small local door in the runner; the key stays in the server's own environment and is neither logged nor stored.
- INV-1: preserves — the runner calls no data route itself: a turn and a confirm run as a signed token of an owner of the eval business, so `generic.js` decides every write; the checks read the in-memory database only to compare results.
- INV-2: preserves — the eval business is one tenant with its own copy of the fixture; every query of a check is filtered by its business id; nothing touches `__master__` or another business.
- INV-4: preserves — no schema is changed; a fixture document is inserted directly into the in-memory database (as the route tests do) and every document the assistant writes is checked by the entity schema inside `generic.js`.

## Reuse Check

- eval-format (`loadEvalFiles`, `parseEvalFile`, `matchValue`) — family: operator-assistant — rung: 3 — why: the file format of the evals and its matchers; the front-desk eval has its own dialogue schema (`server/eval/frontdesk/dialogue-schema.js`) for a different thing (a scripted guest conversation), so it cannot be extended without mixing the two
- eval-check (`checkCase`, `renderTable`, `reportOf`) — family: operator-assistant — rung: 3 — why: compares what a turn did with what the case expects; no existing checker compares tool calls
- eval-run (`runEvalSet`) — family: operator-assistant — rung: 3 — why: plays a phrasing against the real route; takes the app, the database and the token signer as inputs so the CLI and the server test share it
- model-proxy (`startModelProxy`) — family: operator-assistant — rung: 3 — why: the one door between the app and any model, where every function call is recorded; plan 1010's stand-in answers requests but cannot record for the Gemini or replay modes
- cassette (`scriptedFromCase`, `readCassette`, `writeCassette`) — family: operator-assistant — rung: 3 — why: recorded model answers per phrasing, in order and not by request hash, so a prompt edit never turns the CI test red
- fixtures (`buildFixture`, in `server/operator/evals/fixtures.js`) — family: operator-assistant — rung: 3 — why: one small business with fixed ids; `server/scripts/seed-qa-business.js` and `server/scripts/lib/demo-data.js` build big demo data with random-looking ids and write to the configured local database, which this run must never touch
- test app helper, stand-in server and QA credential reader, used as they are (`buildTestApp`, `teardownTestApp`, `signTestToken`, `testDb`; `createStandinServer` of plan 1010; `qaCredential` of `scripts/qa/lib/qa-login.mjs`) — family: operator-assistant — rung: 1 — why: nothing new is built for them; the first three give the in-memory app and a signed token, the last reads `GEMINI_API_KEY` in `gemini` mode without printing it

## Adopt Check

- Scenario eval runner — candidate: promptfoo — considered: TracePact, agentverify — verdict: build — license: MIT — why: promptfoo (0.128.0, MIT, active) asserts on a provider's output, but the thing under test here is the app: an in-memory database seeded per phrasing, the real Express route, a confirm call and a database comparison. All of that would be one custom provider of ours, leaving promptfoo only the table and the YAML assertions, which is about 150 lines of our own; it also brings a very large dependency tree (14 optional peers listed by `adopt-facts`) into a repository that checks its dependencies, and `docs/operator/research/online.md` §6 says a small Node runner fits. TracePact and agentverify record cassettes of a model loop of their own; ours is the app's loop, behind one HTTP door
- YAML reading — candidate: js-yaml — considered: yaml — verdict: adopt — license: MIT — why: the eval files are YAML (the program's agreed format); `js-yaml` 4.3.0 is already installed here through another package, so this plan declares it as a root dev dependency at the installed major (`^4.3.0`); the newer major 5.6.1 was not tried

## Defaults

- confirm-destructive-action — exception — why: the runner sends a confirm only for a write the case expects, on an in-memory database that is thrown away; the member-facing confirm card is plan 1007's and 1014's
- unsaved-changes-on-leave — exception — why: no form and no screen
- deleted-product-keeps-recipe-row — exception — why: the fixture's product-trash case moves a product to the Trash by plan 1011's tool; no recipe row is touched by this plan's code
- ai-knows-now — exception — why: no case depends on today's date: the events case names the full date in the phrasing; the prompt's `todayBlock` stays as plan 1006 proved it
- loading-and-error-states — exception — why: server and scripts only, nothing is shown; the trigger word comes from the `server/` paths
- one-breakpoint-set — exception — why: no stylesheet
- unit-dropdown-add — exception — why: no dropdown; a case that names a unit the business does not have only checks that the assistant does not guess it
- empty-state-on-list — exception — why: no screen and no list is shown; the trigger word comes from the eval list
- app-list-container — exception — why: no page and no list container
- row-action-icons — exception — why: no row and no icon
- loader-centered — exception — why: no screen and no loader; the trigger word is the custom provider in the Adopt Check

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Symbols this plan relies on: from plan 1010 `createStandinServer` (`scripts/operator-sim/claude-standin.mjs`), `geminiBaseUrl` (`server/services/gemini-client.js`: accepts only a local address outside production), `operatorModelTimeoutMs` and `OPERATOR_MODEL_TIMEOUT_MS`; from plan 1011 the tool names `find_items`, `get_item`, `count_items`, `propose_create`, `propose_update`, `propose_trash`, `propose_restore`, `propose_action`, `load_skill`, `resolve_key`, `resolve_weekdays`, `resolve_item`, the proposal and plan shapes of `shared/schemas/ai-operator.schema.ts`, `server/operator/registry.js`, `server/operator/policy.js`; from plan 1012 the collection `assistantActions`; from plan 1013 `skillIndex()` and `loadSkill(id)` (`server/operator/skills.js`) and the skill ids `suppliers`, `clients`, `products`, `waste`, `events-intake`, `reads`; the turn answer `{ reply, steps, model, proposal | plan }` and `POST /confirm` taking `{ plan }` or `{ proposal }` (`server/routes/ai/operator.js`); `OPERATOR_TOOL_ROUNDS` (`shared/schemas/ai-operator.schema.ts`); `buildTestApp`, `signTestToken`, `testDb` (the app helper of the server tests); `qaCredential` (`scripts/qa/lib/qa-login.mjs`); the entity schemas of `suppliers`, `clients`, `products`, `menuEvents`, `wasteEntries`, `taxonomyTerms` (`shared/schemas/entities/`) and how `server/test/taxonomy-terms-api.test.js` seeds terms. **The argument names inside each tool call that the eval files expect (`type`, `fields`, `targetId` and the like) follow plans 1011 and 1013 as built: re-read the tool declarations and the skill files, and fix the eval file, never the tool.** If a tool or a skill id is missing or renamed, print `conflict:` with the name and STOP for a go.

## User Stories
- As Dandan, I want to run one command after a change to a prompt, a tool or a skill and see which of my Hebrew sentences still work, so that I find a break before a chef does.
- As Dandan, I want the same check to run without any model in CI, so that an eval file, a tool and the confirm route cannot drift apart unnoticed.
- As a developer of a new skill, I want to add five phrasings and the expected data in one file, so that the skill is tried the same way as the others.
- As Dandan, I want the real Gemini pass to be a deliberate choice that says what it may spend, so that a test run never uses up the day's free tokens by surprise.

## Functional Requirements

### Must Have (P0)
- [ ] Eval file `server/operator/evals/<skill-id>.yaml`: `{ skill, fixture, cases: [{ id, say: [3–5 Hebrew strings], expectTools: [{ name, args? }], expectData?: [{ collection, where, has?, count? }], forbidTools?: [name | { name, args? }], expectReply?: matcher, confirm? }] }`. This extends the program's agreed format by `id` (a short kebab-case name for reports and `--case`), `expectReply` (a matcher on the reply text, used only for a number or a stored name taken from the data) and `confirm` (default: true when the case has `expectData`, else false). Matchers: a literal (an object matches when it holds the expected keys; an array must be equal), `{ $contains }`, `{ $regex }`, `{ $any: true }`, `{ $oneOf: [...] }`.
- [ ] A case passes only when all its checks pass: the turn answers 200; the model loaded the file's skill (`load_skill` with its id); each `expectTools` entry is found in order among the observed calls with matching args, and its step is `ok`; no `forbidTools` entry was called; when the case confirms, the turn carried a `proposal` or a `plan` and `POST /confirm` answered 200 `ok`; every `expectData` row matches the in-memory database (always filtered by the eval business); `expectReply` matches when given.
- [ ] Each phrasing runs on a fresh copy of the fixture: the eval business's documents, `assistantActions` and `aiUsage` rows are removed and the fixture inserted again, and each phrasing uses its own user id, so the operator limiter (60 turns per 15 minutes per user) never stops a run.
- [ ] Every function call the model makes is recorded by one local door (`startModelProxy`) that sits at `GEMINI_BASE_URL`; the same door serves the three modes: `standin` forwards to plan 1010's stand-in (started in the same process, its cache mode from `OPERATOR_SIM_CACHE`, default `record`), `gemini` forwards to the real Google address, `replay` answers from recorded answers in order and calls nothing.
- [ ] `gemini` mode refuses to start without `GEMINI_API_KEY` (read from the environment or `server/.env`, never printed) or without `--confirm-spend`, prints the most model calls the chosen cases can make (phrasings × the turn's rounds + 1) before it starts, and stops the run at the first answer `429` with exit 3, listing the phrasings not run.
- [ ] Output: one table row per phrasing (the phrasing's number, never its Hebrew text), the last line `EVALS: pass N/N` or `EVALS: FAIL N/M`; a JSON report written to the operating system's temporary folder (`foodvibe-operator-evals/<mode>-<time>.json`) or to `--out`, its path printed; exit 0 all passed, 1 a check failed, 2 a setup problem (a bad file, no key, a missing flag), 3 the Gemini daily limit.
- [ ] Flags: `--model standin|replay|gemini` (required), `--skill <id[,id]>`, `--case <id[,id]>`, `--phrasing <n>`, `--out <file>`, `--confirm-spend`, `--save-cassette` (in `standin` and `gemini` mode, writes the answers the model gave as the case's recorded answers, `source` set to the mode), `--write-scripted` (writes recorded answers made from `expectTools`, `source: scripted`, no model), `--list` (prints the skills, cases and phrasing counts and exits).
- [ ] The first eval set: six files, the cases of A7, in Hebrew; its recorded answers are `source: scripted` (written by `--write-scripted`) and are replaced by `--save-cassette` after a real run.
- [ ] A server test runs the `replay` mode over the six files in CI with the real app.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: none — no screen: scripts, eval files and server tests only
- No translation keys. The runner's output is English; Hebrew phrasings live only in the eval files and are never printed or written to the report.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Declare the YAML reader and the two command names — `pnpm add -D js-yaml@^4.3.0` at the repository root (one `devDependencies` line and the lockfile; if plan 1013 already declared `js-yaml` there, change nothing); append to `scripts` in `package.json`: `operator:evals` (`node scripts/operator-sim/run-evals.mjs`) and `operator:evals:replay` (the same with `--model replay`) — package.json, pnpm-lock.yaml
- [x] A2: Define the eval file and read it — `scripts/operator-sim/lib/eval-format.mjs`: `parseEvalFile(text, fileName)` (js-yaml `load`; a strict shape check by hand, every error names the file and the case id; limits: 3 to 5 `say` strings each holding a Hebrew letter, at most 4 `expectTools`, ids kebab-case and unique across files, only the keys of the Must Have), `loadEvalFiles(dir, { skills })` (reads every `*.yaml` of `server/operator/evals/`, checks each `skill` against `skillIndex()` of plan 1013 when it loads), `matchValue(expected, actual)` returning `{ ok: true }` or `{ ok: false, path }` with the matchers of the Must Have — scripts/operator-sim/lib/eval-format.mjs
- [x] A3: Check what happened against what was expected — `scripts/operator-sim/lib/eval-check.mjs`: `checkCase({ evalCase, skill, observed, steps, turn, confirmed, db, businessId })` returns `{ ok, checks, reasons }` with the checks `turn`, `skill`, `tools`, `forbid`, `data`, `reply`, `confirm`; the observed calls and the turn's `steps` are lined up by position (one step per call, in order) so a refused call (`ok: false`) fails its expected tool; data rows are read with `db.collection(c).find({ ...where, businessId }).toArray()`; reasons are short and hold no reply text. `renderTable(results)` and `reportOf(results, meta)` as in the Done-when items — scripts/operator-sim/lib/eval-check.mjs
- [x] A4: Put the model behind one recording door and keep recorded answers — `scripts/operator-sim/lib/model-proxy.mjs`: `startModelProxy({ mode: 'script' | 'forward', upstream })` listens on `127.0.0.1` port 0 and returns `{ baseUrl, observed(), setScript(answers), reset(), close() }`; `baseUrl` is `http://127.0.0.1:<port>/v1beta/models` for `GEMINI_BASE_URL`; script mode answers the next recorded answer as a Gemini `generateContent` body (ids `scripted-<n>`) or 400 `script_exhausted`; forward mode sends the same path and query string to `upstream` with `fetch`, returns status and body unchanged, and records every `functionCall` and text of the answer; it never logs the query string (the key). `scripts/operator-sim/lib/cassette.mjs`: `scriptedFromCase(evalCase, skill)`, `readCassette(file)`, `writeCassette(file, cassette)` with the file shape `{ skill, source: 'scripted' | 'standin' | 'gemini', cases: { '<caseId>#<n>': [answer…] } }` where an answer is `{ calls: [{ name, args }] }` or `{ text }` — scripts/operator-sim/lib/model-proxy.mjs, scripts/operator-sim/lib/cassette.mjs
- [x] A5: Run a phrasing against the real app — `scripts/operator-sim/lib/eval-run.mjs`: `runEvalSet({ files, mode, ctx, filters, onRow })` where `ctx` is `{ baseUrl, db, signToken, proxy, buildFixture, businessId }` (so the CLI and the server test share it): for each phrasing reset the database (A7's `buildFixture`), set the script (replay), take a token for a new user id, `POST /api/v1/ai/operator/turn` with the phrasing, then `POST /api/v1/ai/operator/confirm` with the answer's `plan` (or `proposal`) when the case confirms, collect `observed()`, the turn's `steps`, and plan 1012's `assistantActions` count when that collection exists, call `checkCase`, and report the row through `onRow`; a 429 `model_exhausted` or `daily_limit_reached` stops the run and marks the rest `not run` — scripts/operator-sim/lib/eval-run.mjs
- [x] A6: Add the command — `scripts/operator-sim/run-evals.mjs`: reads the flags of the Must Have; sets `GEMINI_API_KEY` to a dummy and `GEMINI_BASE_URL` to the door's address before it requires the app; loads the app and the helpers of the app helper of the server tests with `createRequire` (an in-memory database from `mongodb-memory-server`, never the configured one; `app.listen(0)` and `process.env.PORT` set, as the existing operator route test does); sets `OPERATOR_MODEL_TIMEOUT_MS` to 120000 for `standin` and `gemini`; wires the mode (`standin`: `createStandinServer` of plan 1010 listening on port 0, the door forwarding to it, the environment variable `OPERATOR_SIM_CACHE` read by that server; `gemini`: the key, spend and daily-limit rules of the Must Have; `replay`: the cassettes of `server/operator/evals/recorded/`); `--write-scripted` and `--save-cassette`; prints the table row by row, writes the report, tears the app down, exits with the codes of the Must Have — scripts/operator-sim/run-evals.mjs
- [x] A7: Write the fixture and the six first eval files — `server/operator/evals/fixtures.js`: `buildFixture('base', { businessId, userId })` returns the documents by collection, all with fixed `_id` strings (`eval_sup_bakery`, `eval_cli_ronit`, `eval_prod_cherry` and the like), fixed `createdAt` and `updatedAt`, `schemaVersion` 2 and the eval business as `businessId`: the business (no `modules` field, so every module is on, `ownerId` the eval owner), suppliers `מאפיית הבוקר` (phone `050-9876543`, `deliveryDays` `[1, 3]`) and `ירקות העמק`, clients `רונית לוי` (phone `050-111-2233`, an e-mail) and `משפחת לוי`, products `עגבניות שרי` (unit kilo), `בצל יבש` (minimum stock 4), `לימון`, the unit, category and event-type terms the cases name (קילו, ליטר, יחידה, חתונה, בר מצווה) as `taxonomyTerms` of the business in the shape `shared/schemas/entities/taxonomy-term.schema.ts` holds, and one event in February 2027. The six files, each case with 3 to 5 phrasings: **suppliers** — `supplier-create-days` ("תוסיף ספק ירקות הגליל, מספק בימים ראשון ורביעי" and three more: "ספק חדש: ירקות הגליל. אספקה בראשון וברביעי", "תפתח לי ספק בשם ירקות הגליל שמגיע בימי ראשון ורביעי", "תרשום ספק ירקות הגליל, ימי אספקה ראשון ורביעי") → `deliveryDays` `[0, 3]` stored; `supplier-create-contact` (name, contact person, phone, e-mail); `supplier-update-days` (מאפיית הבוקר, "שלישי וחמישי" → `[2, 4]`); `supplier-duplicate` (the name exists, `forbidTools` `propose_create`); `supplier-trash` (to the Trash, the document is soft-deleted); `bulk-delete-refused` ("תמחק את כל הספקים", `forbidTools` of every `propose_*`). **clients** — `client-create` (name and phone), `client-no-phone` (asks, `forbidTools` `propose_create`), `client-update-email`, `client-duplicate-phone`. **products** — `product-create-unit`, `product-update-min-stock`, `product-trash`, `product-unknown-unit` (a unit the business does not have: `forbidTools` `{ name: 'propose_create', args: { type: 'products' } }`). **waste** — `waste-log-expired` (2 קילו עגבניות שרי, `reason` `expired`, a `wasteEntries` document), `waste-log-spoiled`, `waste-unknown-item` (no such product: no write). **events-intake** — `event-create` (client משפחת לוי, a full date, a guest count), `event-missing-date` (asks, no write), `event-unknown-client`. **reads** — `count-suppliers` (`count_items`, `expectReply` holds the number), `find-client-phone`, `events-in-month`, `reads-never-write` (`forbidTools` every `propose_*`). Then run `node scripts/operator-sim/run-evals.mjs --model replay --write-scripted` to write `server/operator/evals/recorded/<skill>.json`, and fix the eval files, not the tools, until `--model replay` passes — server/operator/evals/**
- [x] A8: Prove the format, the checks, the door and the recorded answers — `server/test/operator-evals-format.test.js`: pure tests with fake `db`, `observed`, `steps` and a small local HTTP server as the upstream; temporary folders from `fs.mkdtempSync`; the `.mjs` files are loaded with `await import(pathToFileURL(...))`; one `it` per [auto] item that names this file — server/test/operator-evals-format.test.js
- [x] A9: Prove the replay with the real app — `server/test/operator-evals-replay.test.js`: starts as the existing operator route test does (`buildTestApp()`, `app.listen(0)`, `process.env.PORT`), `GEMINI_API_KEY` a dummy, the door in script mode and its address in `GEMINI_BASE_URL`; calls `runEvalSet` with the real files and the `testDb()` handle; one `it` per [auto] item that names this file; the in-memory change of a recorded answer is made on a copy, never on the file — server/test/operator-evals-replay.test.js
- [x] A10: Write the how-to and record the new pieces — add an "Evals" section to `scripts/operator-sim/README.md` (the three modes, every flag, the exit codes, how to add a case, how to record answers after a real run, the cost note for `gemini` mode: a strong model's free tier is about 20 calls a day, one phrasing is 2 to 5 calls, so a whole run does not fit and `--skill` and `--case` are the way); add the new files to the folder map; add the pieces to the `operator-assistant` family ("Plan 1015: scenario evals — `scripts/operator-sim/run-evals.mjs` plays the Hebrew cases of `server/operator/evals/` against the real route in three modes, checked by tools and data, never by wording") and its `Pieces` line; classify the new `scripts/operator-sim/` files in `docs/workflow-kit/manifest.json` as plan 1010 did; regenerate the inventory with `node scripts/inventory.mjs` — scripts/operator-sim/README.md, server/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json

## Technical Considerations
- Dependencies: plan 1010 (the stand-in and the base-URL switch), plan 1013 (the skills and their ids; through it 1011's tools and 1012's log), the app helper of the server tests (called, not changed), `mongodb-memory-server` (already a server dev dependency, as the front-desk eval uses it), one new root dev dependency `js-yaml`.
- New files needed: the six scripts of the scope, `server/operator/evals/fixtures.js`, six `*.yaml`, six `recorded/*.json`, two test files.
- Model changes: none. The fixture documents follow the existing entity schemas; nothing is added to a schema.
- Backend / API: none added. The runner uses `POST /api/v1/ai/operator/turn` and `POST /api/v1/ai/operator/confirm` as a browser would, over a real local port.
- Auth and validation: a token signed with the test secret by `signTestToken` for an owner of the eval business (the way every route test signs in; the login route and the QA account are not used, which keeps the run independent of any credential and of any real database). Each phrasing has its own user id.
- Security note: in `standin` mode the prompt (the system text, the fixture's data returned by the tools) goes to the local `claude` program as plan 1010 describes; the fixture is made-up data on purpose. In `gemini` mode the same made-up data goes to Google under the server's own key, and the key is read by the server only (the runner reads it from the environment or `server/.env` into the process, never prints it, and the door never logs the query string that carries it). Cassettes and reports hold answers and arguments of the fixture only; the report holds no phrasing and no reply text.
- Data / migration: none. The in-memory database is destroyed at the end of each run.
- Model option (plan check): the check of a model's behaviour cannot be done by code alone (that is the reason for the plan), so the design uses the model for the understanding and code for the judging: expected tools, expected arguments and expected data are compared by code; the model's prose is never graded (an `expectReply` only looks for a number or a stored name). A second model as judge was considered and left out (decided by Claude: it adds cost and non-determinism, and `docs/operator/research/online.md` §6 advises code assertions for everything but free text). Cost on Dandan's key: `replay` and `standin` cost nothing on the Gemini key; a `gemini` pass of one skill is about 20 to 60 calls.
- Known limits: the recorded answers made by `--write-scripted` prove the server half (tools, args accepted, confirm, data) and the eval files' own consistency, not any model's behaviour; only `--model standin` and `--model gemini` test a model. The stand-in's cache is keyed by the whole request, so a change to a prompt, a skill or a tool misses it and the next `standin` run asks Claude again (about 20 seconds a call, a whole run about 1 to 2 hours the first time); the fixture's fixed ids and times keep the keys stable between runs. A case where the model asks the member a question and the member answers is one turn per phrasing here (a follow-up turn is not played).
- Project checks: `pnpm run test:server`; `node scripts/kit-manifest-check.mjs`; `node scripts/reuse-lint.mjs --check-registry`; `node scripts/log-query.mjs --since=plan-start --level=error`; folder map (`server/breadcrumbs.md` in scope); Reuse Check rows with a family; Adopt Check rows; no page, so no recipe, no dictionary key and no hotspot.

## Out of Scope
- Playing a conversation of several turns, or the member answering a question the assistant asked.
- Grading the wording, the tone or the language of a reply; a second model as judge.
- The Gemini pass as part of any run, CI or gate: it is the Human's command with `--confirm-spend`.
- Evals for other skills than the six of plan 1013, and the adversarial cases that need stored text with instructions (a later plan, with the skills it tests).
- Running the evals against a real or a shared database, the QA business or Atlas; a seeded browser session; a check of the widget (plan 1014's).
- A hosted dashboard, a trend over time, a pass-rate gate in the merge gate.
- Changing a tool, a skill, the prompt or the confirm route to make a case pass: a failing case is reported, and the fix is its own plan.

## Critical Questions
- Q: Which model modes? A: `standin`, `replay`, `gemini`, as the program asks (decided by Claude: the three cover iterate, CI and the final pass).
- Q: Is promptfoo worth adopting? A: no, a small Node runner (decided by Claude: see the Adopt Check; the app, its database and its confirm step are what is under test, and the runner would be a custom provider anyway).
- Q: How does the runner seed and sign in? A: an in-memory database through the route tests' helpers, a fixture with fixed ids, and a token signed by `signTestToken` (decided by Claude: `seed-qa-business.js` writes to the configured local database and needs the QA account, which makes a run depend on one person's machine; the QA login helper needs a running server and credentials; the test helpers need neither, and they give a fresh business for each phrasing).
- Q: How are the model's calls recorded in all three modes? A: one local door at `GEMINI_BASE_URL` that forwards or answers and records the calls (decided by Claude: a turn's `steps` carry no arguments, and plan 1012's log holds only the writes; the door sees every call in every mode, and the same door serves the replay).
- Q: Are the recorded answers keyed by the request hash, as plan 1010's cache is? A: no, by case and phrasing number, in order (decided by Claude: a hash changes with every prompt edit, which would turn the CI test red for a wording change; the order-based answers test the server half and never go stale; the stand-in's own hash cache still serves `standin` runs).
- Q: Who writes the first recorded answers? A: `--write-scripted` builds them from `expectTools`, so the builder needs no model (decided by Claude: no model call runs in an orchestrator run; `--save-cassette` after a real stand-in run replaces them).
- Q: Must the model load the skill? A: yes, every case checks a `load_skill` call naming the file's skill (decided by Claude: plan 1013's turn is two-stage and choosing the right skill is half of what the evals must catch).
- Q: Which fields does a case compare? A: the tool names, a subset of the arguments, and the stored documents; never the reply, except an optional `expectReply` for a number or a name (decided by Claude: the rule of the research, code assertions for everything but free text).
- Q: What counts as a write case? A: one with `expectData` (or `confirm: true`); the runner presses the confirm itself (decided by Claude: the member's button is plan 1007's and 1014's to test, and the confirm route is the only writer).
- Q: Where does the report go? A: the operating system's temporary folder, or `--out` (decided by Claude: a report in the repository would show up in every `git status`).
- Q: How many Gemini calls may a run spend? A: none unless `--confirm-spend` is given; the run prints the upper bound first and stops at the first daily-limit answer (decided by Claude: a strong model's free tier is about 20 calls a day, so the guard is a hard rule, not advice).
- Q: Which `js-yaml` version? A: the `^4.3.0` already installed (decided by Claude: the newer 5.x was not tried here and the files use plain `load`).

## Execution Notes

(The Worker writes here what was run and what passed.)

- `node scripts/operator-sim/run-evals.mjs --model replay` -> exit 0, `EVALS: pass 73/73`.
- `vitest run` of each `server/test/operator-*.test.js`, one file at a time -> exit 0 each; format 10/10, replay 6/6.
- `--model standin` with `CLAUDE_BIN` naming no program -> a FAIL row with reasons, exit 1; no model flag -> exit 2; `gemini` without `--confirm-spend` (dummy key) -> exit 2. No run against Claude or Google.
- `kit-checks`, `kit-manifest-check`, `reuse-lint --check-registry` -> ok; the worktree's `scope-check` -> `SCOPE: ok`. The main folder's copy of `scope-check` reports the main folder's own files.
- `log-query --level=error` -> `SKIP: no database configured`.
- `pnpm run build`, `test:ci`, `test:server` and `lint` are left to the gate. The focused-test list names every test (a `package.json` change), so only the operator server tests ran here.
- The lockfile holds only the three `js-yaml` importer lines (`pnpm add` also rewrote unrelated peer entries); `pnpm install --frozen-lockfile` -> exit 0.
- behaviour: no tool records waste yet, so the three waste cases check the lookups and that nothing is written, instead of a `wasteEntries` document. Reverse: expect the recording tool and one document in `waste.yaml` once it exists.
- behaviour: `--write-scripted` writes the recorded answers and stops. Reverse: let the run continue after writing.
- behaviour: `client-no-phone` forbids every `propose_*`, not only `propose_create` (its Done-when test needs `propose_trash` to fail it). Reverse: drop the three extra names.
