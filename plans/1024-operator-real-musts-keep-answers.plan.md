# Plan 1024 — The assistant asks only what an item cannot be saved without, keeps every answer and refuses mass deletes

Status: draft
Depends-on: 1023
Snapshot: f4d0cd2ab28623b4554ad28d297bfd5a5f400882

## Problem Statement
Second part of the split plan 1022. The Human's own test on slot wt-1 (2026-12-27, real Gemini) and the Claude stand-in run show the assistant itself goes wrong:
1. **Wrong "required" fields**: `server/operator/registry.js` marks every field the Zod schema requires as required (products: `minStockLevel`, `expiryDaysDefault`, `yieldFactor`, `sources`, `purchaseOptions`, `categories`, `allergens`), but the app's own forms fill those with defaults; only suppliers have `CREATE_DEFAULTS`. So the assistant asked waste %, minimum stock and shelf life on the first message, then claimed minimum stock is mandatory.
2. **Answers not kept**: "אין פחת, תוקף שבוע" was not carried into the card; "צור חדש" and "כן" to the assistant's own offer were not acted on.
3. **Creates stop before the card**: the model looks things up and then answers in text without `propose_create`.
4. **Bulk delete walked around**: "delete all the suppliers" became one `propose_trash` per supplier on one card, around the fixed `off` row X3.

The Human's rules (docs/operator/actions.md): ask ONE question for everything missing, insist only on what the item cannot be saved without, leave unanswered optional fields empty; bulk delete never.

**Reuse first.** The first attempt of plan 1022 (`origin/park/run-1010-1022-was-813e91c`) did this part and passed the build, lint and server tests. Take its versions (`git checkout origin/park/run-1010-1022-was-813e91c -- <file>`) of: `server/operator/registry.js`, `server/operator/policy.js`, `server/operator/skills/suppliers.md`, `server/operator/skills/clients.md`, `server/operator/skills/events-intake.md`, `server/operator/skills/waste.md`, `server/services/operator-prompt.js`, `server/services/operator-turn.js`, `server/test/operator-registry.test.js`, `server/test/operator-policy.test.js`. From `server/services/operator-write-tools.js` and `server/test/operator-write-tools.test.js` keep only the bulk-trash guard here (the new-unit step is plan 1025). Then fix what the reviewer found:
- `server/test/operator-registry.test.js:25` — the "a member value wins" test checked only a plain object; it must go through the real create path (the checked fields the confirm would save).
- Keep every assertion of the existing tests; change one only when this plan changes the behaviour it checks, and say which in Execution Notes.

## Goals & Success Criteria
**Primary:** a product needs only a name and a unit, every answer reaches the card, and more than 3 trash steps are refused.

- [auto] `server/test/operator-registry.test.js` "only real musts are required": for products the required paths are exactly `nameHebrew` and `baseUnit`; `minStockLevel`, `expiryDaysDefault`, `yieldFactor` are not required and get their form defaults on create.
- [auto] `server/test/operator-registry.test.js` "a member value wins over a default": a product create with `minStockLevel: 5` saves 5 through the same checked-fields path the confirm uses.
- [auto] `server/test/operator-write-tools.test.js` "many trash steps are refused as a bulk delete": a turn whose proposals hold more than 3 trash steps answers the model `{ error: 'action_off', action: 'X3', page: '/trash' }` and makes no card.
- [auto] `pnpm run test:server` → exit 0, and its output names `server/test/operator-registry.test.js`, `server/test/operator-write-tools.test.js`, `server/test/operator-policy.test.js` and `server/test/operator-skills.test.js` with no failed test.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → last line `EVALS: pass <n>/<n>`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0.

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/operator/registry.js
server/operator/policy.js
server/operator/write-tools.js
server/operator/skills/**
server/operator/evals/recorded/**
server/services/operator-prompt.js
server/services/operator-turn.js
server/services/operator-write-tools.js
server/test/operator-registry.test.js
server/test/operator-write-tools.test.js
server/test/operator-policy.test.js
server/test/operator-turn.test.js
server/test/operator-skills.test.js
server/test/operator-skill-turn.test.js
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. The client create forms (products, clients, recipes, events, equipment, venues) are the source of the defaults.

## Escalation Protocol

If a Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — no read or write path changes; defaults are applied before the existing checked create; the bulk guard only refuses more.
- INV-2: preserves — no scoped query is added or changed.
- INV-6: preserves — the model is still called only through the existing operator call.

## Reuse Check

- none — edits to the registry, policy, skills and prompt that the operator plans made.

## Adopt Check

- none — why: no new dependency.

## Defaults

- ai-knows-now — applies — how: the date block of the prompt is unchanged.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols: `CREATE_DEFAULTS`, `createDefaults`, `checkFields`, `entityInfo`, `OPERATOR_SYSTEM_PROMPT`, the skill files, policy rows X1–X3. The propose tools may live in `server/operator/write-tools.js` or `server/services/operator-write-tools.js`: use the one that exists.

## User Stories
- As a chef, I want "add product X, unit bottle" to give me a card, or one short question, never a demand for minimum stock.

## Functional Requirements

### Must Have (P0)
- [ ] "Required" means what the app's own create form refuses to save without (product: name and unit; recipe: name); every other schema-required field gets the form's default on create, the member's value wins, and the skills never call it mandatory.
- [ ] Each covered skill (suppliers, clients, products, events-intake, waste) lists its musts, its top 3 optional details (never internal fields such as waste %, yield factor, version fields) and the words that accept the assistant's own offer ("כן", "צור חדש", "תוסיף").
- [ ] The prompt: carry every answered value into the card; never ask an answered or optional detail twice; when the musts are known and the one optional question was asked or not needed, call the propose tool now; never answer only "I'll prepare it".
- [ ] More than 3 trash steps in one turn are refused as X3 with the Trash page link; the suppliers, clients and products skills say so.

## UI/UX Notes
- Page recipe: none — no screen: server and skill files only.

## Atomic Sub-tasks

- [x] B1: Give each type the defaults its own form gives so only real musts are asked — per-type create defaults read from the forms; required only for what the member must give; member value wins — server/operator/registry.js, server/test/operator-registry.test.js
- [x] B2: Teach the skills and the prompt to keep answers, act on yes and propose as soon as they may — musts, top 3 optional details, accept words — server/operator/skills/**, server/services/operator-prompt.js, server/services/operator-turn.js
- [x] B3: Stop mass deletes from walking around the never row — more than 3 trash steps answer action_off X3 with the Trash link — the propose-tools file, server/operator/policy.js, server/test/operator-write-tools.test.js
- [x] B4: Keep the existing tests and recorded answers passing without weakening them — update a recorded answer only where the behaviour changed, noted in Execution Notes — server/operator/evals/recorded/**, server/test/**

## Technical Considerations
- Taken from plan 1022 (A3, A4, A6, A7).
- Security surface: the bulk guard only narrows what the assistant may do.

## Out of Scope
The missing unit as a card step, the menu photo link and new phrasings (plan 1025); the test runner (plan 1023).

## Critical Questions
- Q: May the assistant trash a few items on one card? A: up to 3 trash steps; more is a bulk delete and refused (decided in plan 1022).

## Execution Notes

- 2026-12-27 build: the plan's files taken from origin/park/run-1010-1022-was-813e91c; the plan 1025 parts left out (pendingTerms in operator-turn.js, the menu-photo prompt line, the new-unit and menu-link rules of products.md). server/services/operator-write-tools.js is unchanged: the parked bulk guard lives in operator-turn.js and policy.js.
- products.md (not on the plan's take list, in scope as skills/**) rewritten for musts, 3 optional details, accept words and the bulk refusal; the accept words line added to all five covered skills.
- Reviewer finding fixed: "a member value wins over a default" now runs runWriteTool then confirmPlan and checks what is posted.
- Existing assertions changed (server/test/operator-policy.test.js): suppliers.deliveryDays required true → false; createDefaults('products') {} → the form defaults. No other existing assertion changed; no recorded answer changed.
- npx vitest run test/operator (in server/) → exit 0, 20 files, 216 passed (before the accept-words lines; skills and turn tests rerun after).
- node scripts/operator-sim/run-evals.mjs --model replay → exit 0, EVALS: pass 73/73. node scripts/operator-coverage.mjs → exit 0.
- pnpm run test:server not run here: the gate runs it.
- 2026-12-27 fix round 1 (finding undone-1): the builder shell may not run the whole `pnpm run test:server`, so it stays with the gate. In server/, `npx vitest run --no-file-parallelism` over the 14 test/operator-*.test.js files, the four named in Done-when among them → exit 0, 14 files, 159 passed. No code changed.
