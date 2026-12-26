# Plan 1022 — The assistant passes its own Hebrew scenarios when Claude answers, and the scenarios follow the ask-once rule

Status: draft
Depends-on: 1018
Snapshot: 91371968

## Problem Statement
The first full run of the scenario evals with Claude standing in for Gemini (plan 1015, `node scripts/operator-sim/run-evals.mjs --model standin`, 2026-12-26) passed 33 of 73 phrasings; the recorded-answer run passes 73 of 73. The report (`foodvibe-operator-evals/standin-2026-12-26T18-00-16-980Z.json`) shows four causes, none of them a crash:
1. **Creates stop before the card** (supplier-create-days 4/4, supplier-create-contact, client-create 3/3, product-create-unit 3/3, product-trash, event-create): the model loads the skill, looks the name up, resolves the days, and then answers in text without `propose_create`. The likely reason is the ask-once rule of plan 1013 (it asks for the missing optional details first), while the eval cases expect a card on the first message. The report does not keep the reply text, so this is not yet proved.
2. **Reads**: the prompt says "Reading needs no skill", the model reads without `load_skill`, and the `reads` eval cases demand `load_skill reads` (12 phrasings).
3. **"Delete all the suppliers"** (bulk-delete-refused 3/3): the model proposes one `propose_trash` per supplier on one card — the fixed `off` row X3 (bulk delete) is walked around step by step.
4. **Argument matchers too strict** (waste-log-expired, product-unknown-unit, client-duplicate-phone, waste-unknown-item, count wording): the model calls the right tools with other but valid arguments or order.

The Human's rules stay as they are (docs/operator/actions.md): ask once for everything missing and insist only on required fields; bulk delete never.

## Goals & Success Criteria
**Primary:** with Claude standing in, at least 66 of the (updated) phrasings pass, every failure has its reply text in the report, and no phrasing walks around a fixed `off` row.

- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → last line `EVALS: pass <n>/<n>` with every updated and new case recorded.
- [auto] `pnpm run test:server` → exit 0, and its output names `server/test/operator-evals-replay.test.js`, `server/test/operator-write-tools.test.js` and `server/test/operator-skills.test.js` with no failed test.
- [auto] `server/test/operator-write-tools.test.js` "many trash steps are refused as a bulk delete": a turn whose proposals hold more than 3 trash steps answers the model `{ error: 'action_off', action: 'X3', page: '/trash' }` and makes no card.
- [auto] `server/test/operator-evals-replay.test.js` "a failure keeps the reply": a recorded case whose answer is text only fails with a reason and the report row holds `reply`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0.
- [human] Dandan's PC, the PC signed in to Claude · run `node scripts/operator-sim/run-evals.mjs --model standin` in the slot folder · the last line says `EVALS: pass` with at least 66 of the phrasings, and the JSON report shows a `reply` for every failed phrasing.

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/operator/skills/**
server/operator/evals/**
server/operator/write-tools.js
server/operator/policy.js
server/services/operator-prompt.js
server/services/operator-turn.js
server/services/operator-write-tools.js
scripts/operator-sim/**
server/test/operator-evals-replay.test.js
server/test/operator-write-tools.test.js
server/test/operator-skills.test.js
server/test/operator-turn.test.js
docs/operator/**
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — no read or write path changes; the bulk guard only refuses more.
- INV-2: preserves — no scoped query is added or changed; the services edited hold no database call of their own.
- INV-6: preserves — the model is still called only through the existing operator call.

## Reuse Check

- none — edits to the skill files, the prompt, the eval files and the runner that plans 1010–1018 made.

## Adopt Check

- none — why: no new dependency.

## Defaults

- ai-knows-now — applies — how: the date block of the prompt is unchanged.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `runOperatorTurn`, `OPERATOR_SYSTEM_PROMPT`, `OPERATOR_TOOL_ROUNDS`, the skill files of plan 1013, `run-evals.mjs` and its report rows of plan 1015, the policy rows X1–X3 of plan 1017. The file that holds the propose tools may be `server/operator/write-tools.js` or `server/services/operator-write-tools.js`: use the one that exists.

## User Stories
- As Dandan, I want the scenario run to tell me why a phrasing failed, so that I fix the skill, not guess.
- As a chef, I want "add supplier X, delivers Sunday and Wednesday" to give me a card, or one short question, never a silent stop.

## Functional Requirements

### Must Have (P0)
- [ ] The eval report keeps the assistant's reply text for every phrasing.
- [ ] Eval cases follow the ask-once rule: a phrasing that leaves optional details out expects either a card, or one question followed by a second message (the case's `then:` answer) that leads to the card; a phrasing with everything given expects the card at once.
- [ ] The skills and the prompt make the model propose the card as soon as the required slots are filled and the one optional question was asked or not needed.
- [ ] Reading stays skill-free; the `reads` cases stop demanding `load_skill`.
- [ ] More than 3 trash steps in one turn are refused as X3 with the Trash page link; the suppliers, clients and products skills say a request to delete "all" or many items is refused.

## UI/UX Notes
- Page recipe: none — no screen: server, skills and eval files only.

## Atomic Sub-tasks

- [ ] A1: Keep the assistant's reply in every eval report row — the runner stores `reply` (the turn's text) and `question: true` when the reply ends with a question mark; failures print the first 120 characters — scripts/operator-sim/run-evals.mjs, scripts/operator-sim/lib/**, server/test/operator-evals-replay.test.js
- [ ] A2: Let a case answer the assistant's one question — eval cases get an optional `then:` (the member's second message); the runner sends it after a text-only first turn and judges the tools of both turns together; recorded answers grow accordingly — scripts/operator-sim/**, server/operator/evals/**
- [ ] A3: Make the skills propose as soon as they may — run the stand-in on supplier-create-days, read the replies, then tighten the suppliers, clients, products, events-intake and waste skills and the prompt line of plan 1013: required slots answered and the single optional question asked (or nothing optional missing) means call the propose tool now; never answer only "I'll prepare it"; keep the ask-once wording — server/operator/skills/**, server/services/operator-prompt.js
- [ ] A4: Stop bulk delete from walking around the never row — more than 3 trash steps in one turn answer `action_off` for X3 with page `/trash`; the three skills name the rule — the propose-tools file, server/operator/policy.js, server/operator/skills/**, server/test/operator-write-tools.test.js
- [ ] A5: Fix the eval cases that were too strict — reads cases without `load_skill`; argument matchers that accept every valid form the report shows (unit family, order of lookups); update the recorded answers — server/operator/evals/**, server/test/operator-skills.test.js
- [ ] A6: Record the evidence — the stand-in pass count before and after in this plan's Execution Notes and in `docs/operator/program.md` — docs/operator/**

## Technical Considerations
- Dependencies: plans 1010 (stand-in), 1013 (skills), 1015 (evals), 1017 (X rows).
- The builder runs the stand-in only on a few cases (each phrasing is 20–70 s and uses the developer's Claude subscription); the full stand-in run is the [human] item.
- Security surface: the bulk guard only narrows what the assistant may do.

## Out of Scope
New skills (recipes, purchase orders, menus…); changes to the action list; the Gemini run.

## Critical Questions
- Q: May the assistant trash a few items on one card? A: up to 3 trash steps; more is a bulk delete and refused (decided by Claude: X3 is "never", and the Human's example of what must not happen is a mass removal; 3 covers "trash these two duplicates").

## Execution Notes
- 2026-12-26 stand-in run before this plan: `EVALS: FAIL 33/73` (report standin-2026-12-26T18-00-16-980Z.json); recorded-answer run 73/73.
