# Plan 1023 — The scenario tests keep the assistant reply, answer its one question and accept every valid answer

Status: draft
Depends-on: none
Snapshot: f4d0cd2ab28623b4554ad28d297bfd5a5f400882

## Problem Statement
Plan 1022 was too big for one builder (11 tasks, about 15 million Claude tokens over three rounds) and is split into 1023, 1024 and 1025. This first part changes only the scenario test runner and the test cases.

The Claude stand-in run of 2026-12-26 passed 33 of 73 phrasings (report `foodvibe-operator-evals/standin-2026-12-26T18-00-16-980Z.json`). Three of its causes are in the tests, not in the assistant:
1. The report keeps no reply text, so a failure that stopped at a question cannot be told from one that said nothing.
2. Under the Human's ask-once rule the assistant may ask ONE question before the card, but a case can only judge the first message.
3. The `reads` cases demand `load_skill reads`, while the prompt says reading needs no skill; some argument matchers refuse valid forms (unit family, order of lookups, count wording) in waste-log-expired, product-unknown-unit, client-duplicate-phone and waste-unknown-item.

**Reuse first.** The first attempt of plan 1022 (branch `origin/park/run-1010-1022-was-813e91c`) passed every check for this part; take its versions of the files below (`git checkout origin/park/run-1010-1022-was-813e91c -- <file>`), then read them against the review notes before you keep them:
`scripts/operator-sim/lib/cassette.mjs`, `scripts/operator-sim/lib/eval-check.mjs`, `scripts/operator-sim/lib/eval-format.mjs`, `scripts/operator-sim/lib/eval-run.mjs`, `scripts/operator-sim/README.md`, `server/test/operator-evals-format.test.js`, `server/test/operator-evals-replay.test.js`, `server/operator/evals/reads.yaml`, `server/operator/evals/recorded/reads.json`.

**The reviewer stopped that attempt for weakened tests; never repeat these:**
- `events-intake.yaml:5` — event-create was changed to accept a question where the card is required at once.
- `suppliers.yaml:108` — a phrasing that gives every detail did not expect the card at once.
- `clients.yaml:52` — the duplicate-phone assertion was dropped.

## Goals & Success Criteria
**Primary:** every eval row keeps the reply, a case can answer the assistant's one question, and no test is weaker than before.

- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → last line `EVALS: pass <n>/<n>`.
- [auto] `pnpm run test:server` → exit 0, and its output names `server/test/operator-evals-replay.test.js` and `server/test/operator-evals-format.test.js` with no failed test.
- [auto] `server/test/operator-evals-replay.test.js` "a failure keeps the reply": a recorded case whose answer is text only fails with a reason, and the report row holds `reply`.
- [auto] `server/test/operator-evals-replay.test.js` "a case answers the one question": a recorded case with `then:` whose first turn is a question and second turn proposes the card passes; the same case without its second turn fails.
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
scripts/operator-sim/**
server/operator/evals/**
server/test/operator-evals-replay.test.js
server/test/operator-evals-format.test.js
docs/operator/program.md
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo.

## Escalation Protocol

If a Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — test runner and test data only.
- INV-2: preserves — no query is added or changed.
- INV-6: preserves — the model is still called only through the existing operator call; the runner calls the stand-in or the recorded answers, never Gemini.

## Reuse Check

- none — edits to the runner and the cases that plans 1010 and 1015 made.

## Adopt Check

- none — why: no new dependency.

## Defaults

- ai-knows-now — applies — how: the prompt is not changed by this plan.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `run-evals.mjs`, the files under `scripts/operator-sim/lib/`, the case files under `server/operator/evals/`.

## User Stories
- As Dandan, I want the scenario run to tell me what the assistant said when a phrasing failed, so that I fix the skill, not guess.

## Functional Requirements

### Must Have (P0)
- [ ] Every report row keeps `reply` (the turn's text) and `question: true` when the reply ends with a question mark; a failure prints its first 120 characters.
- [ ] A case may carry `then:` (the member's second message). The runner sends it only after a first turn that proposed nothing, and judges the tools of both turns together.
- [ ] Test strength rule, written at the top of `scripts/operator-sim/README.md` and kept by every case: a phrasing that gives everything a card needs expects the card on the first message (no `then:`); `then:` is allowed only where an optional detail is missing; a matcher may be widened only to another valid form of the same call; no assertion is removed.
- [ ] The `reads` cases stop demanding `load_skill`.
- [ ] Nothing in this plan calls Gemini; recorded answers are written in the cassette format, the stand-in runs only on a few cases.

## UI/UX Notes
- Page recipe: none — no screen: test runner and test cases only.

## Atomic Sub-tasks

- [x] A1: Keep the assistant's reply in every scenario report row so a failure shows what it said — reply, question flag, 120-character excerpt on failure — scripts/operator-sim/run-evals.mjs, scripts/operator-sim/lib/**, server/test/operator-evals-replay.test.js, server/test/operator-evals-format.test.js
- [x] A2: Let a test case answer the assistant's one question with a second message — optional then: field, judged over both turns, recorded answers grow — scripts/operator-sim/**, server/operator/evals/**
- [x] A3: Write the test strength rule down and keep every case at least as strict as before — README rule; full-detail phrasings expect the card at once — scripts/operator-sim/README.md, server/operator/evals/**
- [x] A4: Fix the cases that refused valid answers — reads without load_skill; matchers accept the other valid forms the report shows; recorded answers updated — server/operator/evals/**
- [x] A5: Record the result in the program notes — replay pass count and the new fields — docs/operator/program.md

## Technical Considerations
- Taken from plan 1022 (A1, A2, A5); 1024 and 1025 follow in the same run.
- Security surface: none.

## Out of Scope
The skills, the prompt, the registry and the write tools (plan 1024); new phrasings and the Human's transcript as cases (plan 1025).

## Critical Questions
- none.

## Execution Notes
- `node scripts/operator-sim/run-evals.mjs --model replay` -> exit 0, `EVALS: pass 73/73`.
- In `server/`: `npx vitest run test/operator` -> exit 0, 19 files, 212 passed (with `operator-evals-replay` and `operator-evals-format`).
- `then:` added to client-create, product-create-unit, supplier-create-days, supplier-create-contact (each leaves optional details out). Not to event-create, which gives every detail.
- `anyOrder: true` on the lookups of event-create and waste-log-expired; no assertion removed. `noSkill: true` only on the reads cases.
- Not widened, because it would remove an assertion: `load_skill` in product-unknown-unit and client-duplicate-phone, `resolve_item` in event-create. The new phrasings of the parked reads.yaml are left to plan 1025.
- No stand-in or Gemini run.
