# Plan 909 — Demo data that stays fresh, an AI allowance reset for demo businesses, and the failing UI specs fixed

Status: active
Track: feature
Depends-on: 908
Caused-by: 887
Snapshot: 6d0e3d87

## Problem Statement

Pre-check of 2026-12-14 and the 2026-12-15 list:

- Demo data ages: `server/scripts/seed-pilot-demo.js` (~127-140) inserts only missing `_id`s, so counts written at
  3 and 9 days old (`server/scripts/lib/demo-pilot-data.js` ~384-393) were 11 and 15 days old on the pre-check, and the
  variance card (plan 867) could not run. Patches that only fill empty fields skip a rice sack purchase unit (~316) when
  rice already has units, the two priced suppliers the 889 card needs are not ensured, and the salmon dish's changed cost
  (~209) is on a document inserted only once. Every demo business has role rates, so the crew card's "no roles" hint can
  never show. The public request slug `pilot-catering` is skipped when the business already has a profile.
- The local AI monthly limit is hit (429 `ai_monthly_cap_reached`, `server/services/ai-cap.js`; also
  `aiMonthUsed` in `server/services/ai-allowance.js`), which blocked every import and photo card (invoices, menu
  photo, price list).
- Failing UI specs on the slot: 887-1 (public request page), 888-1 (a 2 px shift under the error line), 889-1 (needs the
  sack data), 892-1 (the dropdown does not close on a click on the editor title), 897-1 (clicks a link in the recipe
  book list, whose rows are not links).

## Goals & Success Criteria

Goal: one seed run makes every demo card runnable on a local database, and the pilot UI specs pass on a seeded slot.

Done when:
- [auto] `pnpm run test:server` passes (server/test/seed-pilot-demo.test.js and server/test/seed-qa-business.test.js included).
- [ui] `e2e/ui/887-1.spec.ts`, `e2e/ui/888-1.spec.ts`, `e2e/ui/889-1.spec.ts`, `e2e/ui/892-1.spec.ts` and `e2e/ui/897-1.spec.ts` pass against a seeded slot.
- [human] On a freshly seeded slot · open the stock variance page, the event crew card of the QA business and a menu photo import · the variance shows the missing and extra products, the crew card shows its "no roles" hint, and the photo import runs without a monthly-limit error.
- [auto] `pnpm run build` and `pnpm run lint` pass.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: yes

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/scripts/seed-pilot-demo.js
server/scripts/seed-qa-business.js
server/scripts/lib/demo-pilot-data.js
server/scripts/lib/demo-data.js
server/test/seed-pilot-demo.test.js
server/test/seed-qa-business.test.js
docs/demo-files/README.md
e2e/ui/887-1.spec.ts
e2e/ui/888-1.spec.ts
e2e/ui/889-1.spec.ts
e2e/ui/892-1.spec.ts
e2e/ui/897-1.spec.ts
src/app/pages/inventory/components/stock-count/**
src/app/pages/inventory/components/product-form/**
docs/brain/inventory.md
docs/brain/component-families.md
docs/workflow-kit/manifest.json
_shared/debt-baseline.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — demo documents keep their owner business.
- INV-2: preserves — every reset is scoped to the demo business ids.
- INV-3: preserves — no cross-document write in the app.
- INV-6: preserves — no AI call; only the local usage counters of demo businesses are reset by the seed.

## Reuse Check

- none — changes inside the existing seed scripts and specs

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: this plan does not change that behaviour
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As the Human validating cards, I want one seed run to make every demo card work, today and next week.

## Functional Requirements

### Must Have (P0)
- [x] Each seed run re-dates the demo counts, receipts, waste and sales days relative to now (by their demo ids), so the variance card always has counts 3 and 9 days old.
- [x] The seed ensures rice has a sack purchase unit tied to one of two priced suppliers, and the salmon dish has its changed-cost snapshot, even when older demo documents exist.
- [x] The QA business has no role rates (so the crew card's no-roles hint shows); the pilot business keeps its rates.
- [x] The public request profile and slug are ensured on the pilot business even when an older profile exists.
- [x] The seed resets this month's AI usage of the demo businesses only (`aiUsage` rows and `aiMonthUsed`), and refuses to run against a non-local database as it does today.
- [x] Specs: 887-1, 888-1 (fix the 2 px shift in the app if it is real, else allow sub-2 px), 889-1, 892-1 (close the dropdown the way a user does), 897-1 (open a recipe the way the list does).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen change except a fix 888-1 or 892-1 may need.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] H1: Re-date the demo counts and stock movements on every seed run so the variance card works any day — demo ids — server/scripts/lib/demo-pilot-data.js, server/scripts/seed-pilot-demo.js, server/test/seed-pilot-demo.test.js
- [x] H2: Ensure the sack unit, two priced suppliers and the changed-cost dish even on an older demo database — patches that update — server/scripts/lib/demo-pilot-data.js, server/test/seed-pilot-demo.test.js
- [x] H3: Leave the QA business without role rates and ensure the public request page — seed QA and pilot profiles — server/scripts/seed-qa-business.js, server/scripts/lib/demo-data.js, server/test/seed-qa-business.test.js
- [x] H4: Reset the monthly AI usage of the demo businesses when seeding — local database only — server/scripts/seed-pilot-demo.js, server/scripts/seed-qa-business.js
- [x] H5: Fix the five failing pilot UI specs and the app spots they find — 887-1, 888-1, 889-1, 892-1, 897-1 — e2e/ui/887-1.spec.ts, e2e/ui/888-1.spec.ts, e2e/ui/889-1.spec.ts, e2e/ui/892-1.spec.ts, e2e/ui/897-1.spec.ts

## Technical Considerations
- The AI cap has a 60 s in-process cache (`ai-cap.js` TTL_MS): a running server may need a minute after the seed.
- Builders do not run [ui] specs; the Planner runs them against a seeded slot before the cards.

## Out of Scope
- Raising the real AI limits of live businesses.

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-15, card replies on the combined pilot-w3 + style-w3 validation list (wt-3, orch/style-w3), then "write the plans to all needed ... so I resume them one by one later".
- left-out list: variance, crew no-roles hint, AI-blocked cards; pre-check spec bugs.
- Step 0: REALITY drift listed commits up to 545ab14e (908); snapshot 6d0e3d87 is in HEAD and every file the plan names exists - all ok.
- decision: behaviour: re-dated documents (counts, receipts, waste, sales days) are replaced whole by their demo id on every run, so an edit to them in the app is lost on the next seed - reverse: replace only the date fields.
- decision: behaviour: rice's second priced supplier is «תבלינים ושמנים» at 12.5 (more than «מחסן יבש» 11, so the cheapest price and every seeded cost stay the same) - reverse: change the row in demo-data.js.
- decision: behaviour: the QA seed removes role rates stored on the QA business, also ones added by hand - reverse: `roles: true` in seed-qa-business.js.
- decision: behaviour: an existing public profile (pilot and QA) gets the seed's slug, status «pilot» when it was draft or suspended, and the four request kinds when disabled; a slug held by another business is left to it - reverse: drop ensureProfiles from the seeds.
- decision: behaviour: the AI reset deletes this month's aiUsage rows of the demo business (its usage report for the month empties too) and sets aiMonthUsed to 0; scan counters are not touched - reverse: drop resetAiMonth from the seeds.
- decision: seen: 888-1 was not an app shift - typing scrolled the page and the spec compared viewport positions; the spec now measures inside the row. No app change.
- decision: seen: 892-1 clicked an `h2` the area editor does not have (its title is a `span.c-note`); 897-1 export lives in the round action button, and the preview host has no box of its own.
- decision: seen: the two events dated today are still inserted once only (not re-dated); out of this plan's list.
- [human] validated 2026-12-16 by the Human ("its all done"): variance, crew no-roles hint, menu photo import.
- decision: behaviour: the variance page opens on the two newest final counts; two counts made in the app on 09/12 in the demo business sit between the seeded ones, so the opening count is picked in the page's picker (no code change; the Human found it) - reverse: the seed removes the demo business's own non-seed final counts.
- [ui] 887-1, 888-1, 889-1, 892-1, 897-1: 5 passed against wt-3 (4203/3003) after `pnpm run seed:pilot-demo` + `pnpm run seed:qa`, 2026-12-16.
