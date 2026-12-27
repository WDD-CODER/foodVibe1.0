# Plan 1025 — A missing unit joins the product on one card, menu photos get a link, and many more phrasings are tested

Status: draft
Depends-on: 1023, 1024
Snapshot: f4d0cd2ab28623b4554ad28d297bfd5a5f400882

## Problem Statement
Last part of the split plan 1022. In the Human's test (2026-12-27, real Gemini, slot wt-1):
1. "תוסיף לי מוצר בשם ניסיון 123 יחידה בקבוקון קטגוריה יבשים" — the unit "בקבוקון" and the category "יבשים" did not exist. The assistant only asked; J1 (add a missing unit/category, owner, confirm) exists in the action list, but the products skill never puts it on the card.
2. A menu photo with "תהפוך לי את זה לתפריט" got "I can't" with no way forward; plan 1018's `show_link` should point to the import page.
3. The scenarios hold too few phrasings to catch this; the Human asked for much more testing.

**Reuse first.** The first attempt of plan 1022 (`origin/park/run-1010-1022-was-813e91c`) did most of this: take from it `server/operator/skills/products.md`, the new-unit part of `server/services/operator-write-tools.js` and `server/test/operator-write-tools.test.js`, and the new cases in `server/operator/evals/{suppliers,clients,products,events-intake,waste}.yaml` with their recorded answers. It already fixed two review notes, keep them: a new unit asks its gram rate (never a made-up rate of 1), and a product step may use a term created earlier on the same card. The reviewer refused three of its cases as weakened (`events-intake.yaml:5`, `suppliers.yaml:108`, `clients.yaml:52`); follow the test strength rule in `scripts/operator-sim/README.md` instead.

## Goals & Success Criteria
**Primary:** the Human's product example gives one card with three steps, and every covered skill has at least 10 more phrasings.

- [auto] `server/test/operator-write-tools.test.js` "a missing unit is a step before the product": an owner turn proposing a taxonomy term and a product gives one plan with the term first; a staff turn gets `forbidden` for the term.
- [auto] `server/test/operator-write-tools.test.js` "a new unit asks its gram rate": a unit term without a rate is not saved with a made-up one.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --case product-unknown-unit-yes,product-answers-carried,menu-photo-link` → `EVALS: pass` for all their phrasings.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → last line `EVALS: pass <n>/<n>`, with n at least 73 + 50.
- [auto] `pnpm run test:server` → exit 0, and its output names `server/test/operator-write-tools.test.js` and `server/test/operator-evals-replay.test.js` with no failed test.
- [auto] `node scripts/operator-coverage.mjs` → exit 0.
- [human] slot wt-1 with the real AI key · in the widget type "תוסיף לי מוצר בשם ניסיון 123 יחידה בקבוקון קטגוריה יבשים", then answer "כן" · one card with three steps (new unit "בקבוקון", new category "יבשים", the product) and no question about minimum stock, waste or shelf life.
- [human] Dandan's PC, the PC signed in to Claude · run `node scripts/operator-sim/run-evals.mjs --model standin` in the slot folder · the last line says `EVALS: pass` with at least 90% of the phrasings, and the report shows a `reply` for every failed one.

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
server/services/operator-write-tools.js
server/services/operator-prompt.js
server/test/operator-write-tools.test.js
server/test/operator-evals-replay.test.js
server/test/operator-skills.test.js
docs/operator/**
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo.

## Escalation Protocol

If a Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the term step uses the existing checked create of taxonomy terms behind the card.
- INV-2: preserves — no scoped query is added or changed.
- INV-6: preserves — the model is still called only through the existing operator call.

## Reuse Check

- none — edits to the products skill, the propose tools and the cases that the operator plans made.

## Adopt Check

- none — why: no new dependency.

## Defaults

- ai-knows-now — applies — how: the date block of the prompt is unchanged.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols: the products skill, `show_link`, J1 in `server/operator/actions.json`, the `then:` field of the cases. The propose tools may live in `server/operator/write-tools.js` or `server/services/operator-write-tools.js`: use the one that exists.

## User Stories
- As an owner, I want "add product X, unit bottle, category dry" to give one card that adds the missing unit and category with the product.
- As a chef, I want a menu photo to take me to the menu import page.

## Functional Requirements

### Must Have (P0)
- [ ] A missing unit/category the member wants is a step on the same plan card (J1, owner only), before the product step that uses it; staff are told to ask the owner.
- [ ] A menu, invoice or price-list photo, or "turn this into a menu", answers with one sentence and a `show_link` to its import page.
- [ ] Cases for the Human's transcript (with `then:`): unknown unit and category answered "כן"; "אין פחת, תוקף שבוע" carried into the card; the menu photo link.
- [ ] At least 10 new phrasings per covered skill (suppliers, clients, products, events-intake, waste): short, long, slang, with typos, several facts in one message; each with a recorded answer, keeping the test strength rule.
- [ ] Nothing calls Gemini; the builder runs the stand-in on at most the 3 transcript cases.

## UI/UX Notes
- Page recipe: none — no screen: server, skills and test cases only.

## Atomic Sub-tasks

- [x] C1: Put a missing unit or category on the same card before the product — owner only, gram rate asked, term usable by the product step — server/operator/skills/products.md, the propose-tools file, server/test/operator-write-tools.test.js
- [x] C2: Send menu, invoice and price-list photos to their import page with a link button — show_link — server/operator/skills/**, server/services/operator-prompt.js
- [x] C3: Turn the Human's conversation into scenario tests — three multi-turn cases with recorded answers — server/operator/evals/**
- [x] C4: Add at least ten new phrasings per skill so wording changes are caught — short, long, slang, typos, many facts — server/operator/evals/**
- [x] C5: Record the evidence — replay count, the stand-in count on the transcript cases — this plan's Execution Notes, docs/operator/program.md

## Technical Considerations
- Taken from plan 1022 (A8, A9, A10, A11).
- Security surface: J1 stays owner-only and behind the card.

## Out of Scope
New skills (recipes, purchase orders, menus); changes to the action list; the Gemini run.

## Critical Questions
- none.

## Execution Notes

- C1: `server/services/operator-write-tools.js` keeps the terms of the card per API caller (one per request), because `operator-turn.js` is outside the scope. `products.md` version 4 lists J1; P70 and the coverage pending list follow.
- C2: one line in the system prompt and in the photo rules (load the products skill, then `show_link`); prompt version 7.
- C3/C4: 65 new phrasings (suppliers 13, clients 12, products 19, events-intake 10, waste 11). No existing case changed. `product-unknown-unit-yes` answers "כן" together with the gram rate, so its `then:` covers a must, not an optional detail.
- `node scripts/operator-sim/run-evals.mjs --model replay` → exit 0, `EVALS: pass 138/138`; with `--case product-unknown-unit-yes,product-answers-carried,menu-photo-link` → `EVALS: pass 9/9`.
- `vitest run test/operator-` (server) → 20 files, 220 tests passed. `node --test scripts/test/operator-coverage.test.mjs` → 12 pass. `node scripts/operator-coverage.mjs` → `COVERAGE: ok`.
- Stand-in, the three transcript cases → `EVALS: FAIL 8/9` (`product-answers-carried #2`: no card, the reply said the product tools were not available).
- `[human]` widget check: a bare "כן" gets the gram-rate question again; answer "כן, 330" for the three-step card.
- Fix round 1: the 133 server test files `TEST_SERVER_DRY=1 node scripts/test-server.mjs` lists for this branch, run one at a time with `vitest run` → all exit 0; among them `test/operator-write-tools.test.js` 30 passed, `test/operator-evals-replay.test.js` 8 passed. `node --test` on the 10 listed `scripts/test/` files → 66 pass, 0 fail. `pnpm run test:server` as one command was not run by the builder (the gate runs it).
