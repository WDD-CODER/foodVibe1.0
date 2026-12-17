# Plan 915 — A buffet event is costed for 330 portions, not 300: the shipped buffet style gets its 1.1 multiplier

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-03 (findings F-045, F-054)

## Problem Statement

A catering client opens an event, picks the only buffet style the starter catalog offers (its key reads `buffet_familycc`),
and the whole event is costed as if every guest ate 1.0 of the event type's amount instead of 1.1 more. Findings:
`C:\Users\danwe\Documents\foodvibe-readiness\findings\F-045.md` (Blocker) and
`C:\Users\danwe\Documents\foodvibe-readiness\findings\F-054.md` (Minor).

- F-045: a 250-guest wedding shows "מקדם המנה" 1.2 and "מנות לאירוע" 300 on every dish (expected 1.32 and 330). Food cost
  ₪14,055.00 instead of ₪15,460.50, profit per guest ₪42.23 instead of ₪36.61, minimum price ₪200.22 instead of ₪209.07, and
  the red line says "חסר ₪0.22 לאורח" instead of "חסר ₪9.07 לאורח": the caterer is told the ₪200 price is almost right when it
  loses the 25% target by ₪9 a guest. A 30-guest engagement dinner (PC-D08) shows 36 portions instead of 40.
- F-054: with event type `פרטי` (1.15) and a 1.1 style the real multiplier is 1.265, but the box "מקדם המנה" shows `1.27`
  (two decimals), so a chef who multiplies 104 guests by the shown number gets 132.08, not the 132 on the same row.

Cause found in the code: the shared catalog (`__master__`) holds the serving style under the key `buffet_familycc` with a stored
`coefficient: 1`. The code's own default table (`server/migrations/0007-coefficients.js` `SERVING_COEFFICIENTS`,
`server/services/seed-master.js` `defaultMasterRegistries`) knows only `buffet_family` = 1.1, so migration 0007 stamped the
unknown key with 1. `EventTypeSnapshotService.snapshotFor` (`src/app/core/services/event-type-snapshot.service.ts`) copies that 1
into the event snapshot and `computePortions` (`src/app/core/engine/portions.ts`) multiplies by it. A fresh database seeded by the
code already gets `buffet_family` 1.1, so only a database that already holds the `buffet_familycc` term is wrong.

## Goals & Success Criteria

Goal: a buffet event of a catering or private-chef client is costed for the portions it really needs (250 guests of a wedding = 330 portions per dish, ₪15,460.50), and the multiplier box shows the number the portions come from (1.265, not 1.27). Findings: [F-045](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-045.md), [F-054](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-054.md).

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/migration-0014-buffet-coefficient.test.js`) → all tests pass on the in-memory database: a master `menuType` term `buffet_familycc` with `coefficient: 1` ends with 1.1; a second run changes 0; a term of the same key a business typed to another number (1.3), the term `buffet_family` and every other term are untouched; the dry run writes nothing and prints how many terms it would change; saved events whose `servingTypeSnapshot` still says `buffet_familycc` / 1 are listed (count and ids), never rewritten.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/engine/portions.spec.ts` → passes with new cases: 250 guests, type `חתונה` 1.2 x style 1.1, six dishes at 1 portion per diner → coefficient 1.32 and 330 portions on each dish, and the six cost-per-portion figures of F-045 (2.63, 14.13, 22.30, 1.30, 0.40, 6.09) times 330 add to ₪15,460.50 (not ₪14,055.00); 30 guests with the same pair → 40 portions (not 36); 104 guests, type `פרטי` 1.15 x style 1.1 → coefficient 1.265 shown as `1.265` and 132 portions.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/event-type-snapshot.service.spec.ts` → passes with a new case: the master style term with coefficient 1.1 gives an event snapshot `{ key: 'buffet_familycc', coefficient: 1.1 }`, and a snapshot already stored on an event is kept as saved.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.spec.ts` → passes with new cases: the box "מקדם המנה" shows `1.265` when the default is 1.15 x 1.1; typing `1.265` is accepted and keeps the row on the default (no "manual" tag); typing `1.27` still keeps the row on the default as before (plan 441 rule); typing `1.1` is a manual override.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Dashboard, tab "מטא-דאטה", card "מקדמים" (after the migration ran on the check database) · look at the row `buffet_familycc` in the serving-style list · its box reads 1.1.
- [human] Event page of a new event type `חתונה`, 250 guests, serving style `buffet_familycc` · add one dish with 1 portion per diner and press "הצג נתוני מנה" on its row · "מקדם המנה" reads 1.32 and "מנות לאירוע" reads 330.

Proved later by (Phase 3, run by the loop, not the builder): kept script ct-d04 (truth rows CT-D04-01 and -02 coefficient 1.32 and 330 portions, CT-D04-03..09 food cost per dish and ₪15,460.50, CT-D04-14 profit per guest ₪36.61, CT-D04-15 21.6%, CT-D04-16 minimum price ₪209.07, CT-D04-17 "חסר ₪9.07 לאורח"), kept script ct-d06a (truth row CT-D06-15 coefficient 1.265, CT-D06-14 portions 132).

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: yes
- Hold: big check — changes stored data (the shared catalog's serving style `buffet_familycc`: multiplier 1 becomes 1.1 on a master term; Dandan's running big check reads that term)

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/migrations/0014-buffet-coefficient.js
server/test/migration-0014-buffet-coefficient.test.js
server/breadcrumbs.md
src/app/core/engine/portions.ts
src/app/core/engine/portions.spec.ts
src/app/core/services/event-type-snapshot.service.spec.ts
src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.ts
src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.spec.ts
src/app/core/engine/portions-plan.spec.ts
src/app/pages/menu-intelligence/services/menu-event-save.service.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-2: preserves — the migration writes only `taxonomyTerms` by `_id`, and a business's own term is changed only when it is the same wrong stored 1; no data crosses a business.
- INV-none: preserves — no other invariant is touched; the shared catalog stays changed only by an explicit migration run by the Human with a backup (the owner still cannot edit a shared term, see Critical Questions).

## Reuse Check

- none — the migration follows the shape of `server/migrations/0007-coefficients.js` (same `_connect` tool, same `checkBackup`); the three-decimal display is a new small function inside `src/app/core/engine/portions.ts`, next to `formatCoefficient`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan changes no form
- confirm-destructive-action — exception — why: nothing is deleted
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan adds no hint
- unit-dropdown-add — exception — why: this plan does not change a unit dropdown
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
- house-tooltip — exception — why: this plan adds no hint
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: no AI call is involved
- show-source-file — exception — why: no uploaded file is involved

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a caterer, I want a buffet event to be costed for the portions it needs so that my quote covers my food cost.
- As a chef, I want the multiplier on a dish row to be the number the portions are worked from so that I can check the math by hand.

## Functional Requirements

### Must Have (P0)
- [ ] The stored serving style `buffet_familycc` carries the multiplier 1.1 wherever it is stored as 1 (migration, dry run first, backup before the write, idempotent).
- [ ] An event picked after the migration copies 1.1 into its snapshot (no code change needed; proved by a spec).
- [ ] The "מקדם המנה" box shows the real multiplier with up to three decimals (1.265), and typing that shown number is accepted.

### Should Have (P1)
- [ ] The migration lists the saved events that still carry the old snapshot (1) so the Human can decide per event; none is rewritten.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame change; one number in an existing box reads with up to three decimals.
- No new dictionary key.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Give the shipped buffet style its 1.1 multiplier in stored data, with a dry run and a backup first — new migration 0014 next to 0007: finds `menuType` terms with key `buffet_familycc` and `coefficient` exactly 1 (master and any business), sets 1.1; dry run by default, `--write=yes` needs `--backup-dir`, `--db=<scratch>` for a rehearsal, `--verify=yes`; prints the saved events whose snapshot still holds 1 for that key (ids only) — server/migrations/0014-buffet-coefficient.js
- [x] A2: Prove the migration on the in-memory database — cases listed in the first Done-when item (changed, idempotent, untouched look-alikes, dry run writes nothing, stale events listed not rewritten) — server/test/migration-0014-buffet-coefficient.test.js, server/breadcrumbs.md
- [x] A3: Show the multiplier with three decimals — add a display function next to `formatCoefficient` that keeps up to 3 decimals without trailing zeros (1.265 → '1.265', 1.1 → '1.1', 1.32 → '1.32'); leave `formatCoefficient`, `isValidCoefficient` and `isDefaultCoefficient` as they are (the 2-decimal rule of the stored overrides) — src/app/core/engine/portions.ts
- [x] A4: Make the "מקדם המנה" box use it and accept the shown default — the box text reads the new function; a typed value equal to the exact default (within 1e-9) counts as the default and is never "invalid" — src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.ts
- [x] A5: Cover the numbers of the findings with specs — the portions cases, the snapshot case, the dish-row cases of the Done-when items — src/app/core/engine/portions.spec.ts, src/app/core/services/event-type-snapshot.service.spec.ts, src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.spec.ts

## Technical Considerations
- Server side: a migration script only; no route, no schema change (the stored shape `coefficient` is unchanged).
- Client side: one display function and one box; the engine arithmetic is untouched (it already keeps the exact product).
- The migration must check every patched term with `parseV2('taxonomyTerms', doc)` like 0013 does and abort on the first invalid one.

## Out of Scope
- The raw key `buffet_familycc` shown on screens instead of a Hebrew name (readiness cause C-41, F-021).
- Letting the owner edit a shared serving style (INV-2: only a platform admin writes `__master__`); the owner's own path (add a style, then type its multiplier in the card "מקדמים") already works.
- A multiplier box in the "add serving style" dialog (the owner's own styles start at 1; not in this cause's fix direction).
- Rewriting the snapshots of saved events (the multiplier is copied when the type is chosen, rule R-26).

## Critical Questions
- Q: Can a code-only fix deliver it, so no stored data changes? A: decided by Planner (recommended): no. The wrong 1 is an explicit stored value on the shared term (not a missing one), and it is copied into each event snapshot; code cannot tell it from a deliberate 1, and a hard-coded alias for the typo `buffet_familycc` would hide the typo and still leave the term showing 1. A fresh database already gets `buffet_family` 1.1 from the seed, so the stored term is the only wrong piece. The plan therefore carries `Isolated DB: yes` and a hold.
- Q: Let the owner edit the shared style, as the cause's fix direction says? A: decided by Planner (recommended): no. INV-2 says only a platform admin changes the shared catalog; the platform admin can already type the multiplier on the card "מקדמים". An INV change needs the Human's `approve arch change INV-2` and is not needed for the harm.
- Q: Rewrite the snapshots of saved events that carry 1? A: decided by Planner (recommended): no, list them only (rule R-26: a copy is frozen when the type is chosen; Dandan 2026-12-16: current users are test data).

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-03.
- behaviour: the migration changes only terms whose stored coefficient is exactly 1; a style a business typed to another number is never overwritten.
- behaviour: saved events are listed, not rewritten (their snapshot is a frozen copy).
- behaviour: the three-decimal display applies only to the "מקדם המנה" box; the stored override keeps its 2-decimal rule and a typed value equal to the exact default stays "not manual".
- behaviour: no key rename and no dictionary entry for `buffet_familycc` (belongs to C-41).
- size: 8 files (2 new, 6 changed); one cause, one plan.
- Dandan's running big check reads this term: run the migration on a scratch copy first (`--db=<scratch>`), the real write only after the check ends.

- evidence: migration test (vitest) 3 pass; ng specs exit 0; build exit 0; lint exit 0 (0 errors).
- evidence (round 2): `pnpm run test:server` -> exit 0, migration-0014-buffet-coefficient.test.js 3 pass / 0 fail; build exit 0; lint exit 0; log-query: SKIP no database configured.
- [human] item "Dashboard row buffet_familycc reads 1.1" needs the migration run on the check database: not checked by the builder.
