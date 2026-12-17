# Plan 941 — Target stock levels stay after a reload, and a target typed for one weekday says it is for that weekday only

Status: draft
Track: fix
Depends-on: 935
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-25 (findings F-037, F-076)

## Problem Statement

An owner types her target levels on the page "כמויות יעד ליום" (`/inventory/par`). The readiness run found two traps:

- [F-037](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-037.md) (Major): after a reload or a new sign-in every target box read 0 and "הזמנה לפי המלאי" said "עדיין לא הוגדרו רמות מלאי" (the server had `par: {"base":20}` for tomatoes). Cause then: `ProductDataService.normalizeProduct` rebuilt each loaded product from a fixed list of fields and left out `par`.
- [F-076](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-076.md) (Major): the page opened on today's weekday chip, so a target typed there ("4" for onions on a Wednesday) was saved for Wednesday only (`par: {"byWeekday":[null,null,null,4,null,null,null]}`), nothing on screen said so, and typing on "כל הימים" after a reload erased the Wednesday number.

What main already does (read on the snapshot): plan 908 (merged before the snapshot) made `normalizeProduct` copy `par` (`src/app/core/services/product-data.service.ts`, test "keeps par on a loaded product") and made the page open on "כל הימים" (`day_` starts as `'all'` in `par-levels.component.ts`). `withPar` keeps the other weekdays when the base is typed. So the two harms are mostly gone on main; the findings were made on an older build.

What is left, and what this plan does:
1. A page opened on a weekday chip (the link `?day=3`, or a chip the owner presses) still saves for that weekday only and says nothing: the owner sees only the small button "חזרה ליעד של כל הימים" after the save. This plan adds one line under the chips that names the weekday and says how to set the whole week.
2. The two fixes of plan 908 are pinned by specs with the findings' own numbers (seven targets that survive a reload, the Wednesday-only object, the base typed later), so a later change cannot bring the harm back. The loop's Phase 3 re-proves it on the real pages.

## Goals & Success Criteria

Goal: an owner's target levels are still there after a reload, and a target typed for one weekday says it is for that weekday only. Findings: [F-037](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-037.md), [F-076](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-076.md).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/product-data.service.spec.ts` → passes with a new case: seven stored rows with `par: {base: N}` (chicken 25, beef 15, cucumbers 6, tomatoes 20, potatoes 25, onion 10, basil 1; the numbers of RS-D11) all come back from `searchProducts` and from the base load with the same `par` (none is dropped).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/par-level.util.spec.ts` → passes with new cases: `{byWeekday:[null,null,null,4,null,null,null]}` gives `parFor` 4 on day 3 and 0 on the other six days and on 'all' (F-076); `withPar` of that object on 'all' with 4 gives `{byWeekday:[null,null,null,4,null,null,null], base: 4}` (the Wednesday number stays); `withPar({base: 6}, 'all', 6)` stays `{base: 6}`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/par-levels/par-levels.component.spec.ts` → passes with new cases: on "כל הימים" there is no weekday line; with `?day=3` the line `par_one_day_note` is shown with the weekday name in it and "כל הימים" is named as the way to set the whole week; pressing the chip "כל הימים" removes it; a tomatoes target of 20 with 8 on hand reads "חסר 12" (F-037).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Page "כמויות יעד ליום" (`/inventory/par`) · press the chip "כל הימים", type 20 for עגבניות, press Tab, reload the page · the box for עגבניות still reads 20.
- [human] Page "הזמנה לפי המלאי" (`/inventory/reorder`) · open it right after that reload, without typing anything · it lists supplier cards and does not say "עדיין לא הוגדרו רמות מלאי".
- [human] Page "כמויות יעד ליום" · press the chip "ד" · under the chips a line says the target here is for Wednesday only and that "כל הימים" sets the whole week; press "כל הימים" and the line goes.

Proved later by (Phase 3, run by the loop, not the builder): kept script rs-d06 (truth rows RS-D06-14 to RS-D06-30, the targets after a reload and the order cards of RS-D06-22 to RS-D06-30), kept script pc-d13 (truth rows PC-D13-11 to PC-D13-13, the target typed for the whole week).

## Execution Mode
- Parallel: no.
- Concurrent plans: 935 (same page files; this plan runs after it).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/services/product-data.service.spec.ts
src/app/core/utils/par-level.util.spec.ts
src/app/pages/inventory/components/par-levels/par-levels.component.ts
src/app/pages/inventory/components/par-levels/par-levels.component.html
src/app/pages/inventory/components/par-levels/par-levels.component.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — one computed line and its spec on the page of target levels; no stored data, route or tenancy rule is touched.

## Reuse Check

- none — one computed text and one line of markup inside the existing target-levels component; the weekday names already exist as the keys of `DAY_KEYS`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: the page saves each box on its own; this plan adds no form
- confirm-destructive-action — exception — why: nothing is deleted
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: the line is plain text under the chips, always visible, not a hover hint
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
- tooltip-tap-dismiss — exception — why: this plan adds no tooltip
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: no AI call is involved
- show-source-file — exception — why: no uploaded file is involved

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want my target levels to still be there tomorrow so that "order by stock" has something to work from.
- As a chef, I want the page to tell me when a target is for one weekday only so that I do not find six empty days later.

## Functional Requirements

### Must Have (P0)
- [ ] Targets loaded from the server keep `par` (already true on main; pinned by a spec with the findings' numbers).
- [ ] A weekday chip shows one line saying the target typed there is for that weekday only, and how to set the whole week.

### Should Have (P1)
- [ ] Typing the base target keeps the weekday numbers (already true; pinned by a spec).

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame change; one line of text under the existing chip row of an existing page.
- New dictionary key (append): `par_one_day_note`: "היעד כאן חל רק על {day}. כדי לקבוע יעד לכל השבוע בחרו \"כל הימים\"" (the weekday name comes from the existing `day_sun` .. `day_sat` keys).
- The line shows only while a weekday chip is picked; on "כל הימים" it is absent.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Pin the reload fix with the findings' seven targets — a spec that loads seven stored products with `par: {base: N}` through the base load and the search and expects each `par` back — src/app/core/services/product-data.service.spec.ts
- [x] A2: Pin the weekday rules with the finding's numbers — specs for the Wednesday-only object, the base typed later and the base kept after a reload — src/app/core/utils/par-level.util.spec.ts
- [x] A3: Tell the owner when a target is for one weekday only — a computed text from the picked weekday and one line under the chips, shown only when a weekday chip is on — src/app/pages/inventory/components/par-levels/par-levels.component.ts, src/app/pages/inventory/components/par-levels/par-levels.component.html
- [x] A4: Prove the line and the "חסר 12" number on the page — specs for the line on and off, the chip press and tomatoes 20 with 8 on hand — src/app/pages/inventory/components/par-levels/par-levels.component.spec.ts

## Technical Considerations
- Client only. No server change: `par` is already in the product schema and the server returns it (read with the API in F-037).
- The line reads `day_()`; the weekday name is the existing `DAY_KEYS[day]` text, put into the sentence like `par_more_rows` does with `{shown}`.

## Out of Scope
- The reorder page's own empty-state wording and the order suggestions (plan 935 and 860).
- The prep-target box note "for calculation only" (plan 935, task A9).
- Changing the opening chip back to today's weekday (plan 908 chose "כל הימים" on purpose).

## Critical Questions
- Q: Is a code fix still needed for F-037, as the cause says ("copy the par field when products are loaded")? A: decided by Planner (recommended): no new code. Plan 908 already copies `par` and has a unit spec for it; this plan only adds the seven-number spec so the finding's own case is pinned. The loop's Phase 3 re-checks it on the pages.
- Q: Open the page on "all days" or say it is a one-weekday target (the cause offers both)? A: decided by Planner (recommended): both. "All days" stays the opening chip (plan 908); the line is added for a weekday chip.
- Q: Does this plan wait for plan 935? A: decided by Planner (recommended): yes — 935 also edits the page's markup and spec (a note on the prep on-hand box); 941 runs after it so the two edits do not collide.

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-25.
- behaviour: the weekday line shows only while a weekday chip is picked, in plain text under the chips (not a tooltip), so it is read before typing.
- behaviour: the sentence names the weekday in Hebrew from the existing keys and always names "כל הימים" as the way to set the whole week.
- behaviour: no change to what is saved; `withPar` and the loader stay as plan 908 left them.
- size: 5 files (0 new, 5 changed); one cause, one plan.
- Phase 3 note: the findings were made on a build before plan 908; if the kept scripts rs-d06 and pc-d13 pass on a build with 908, the F-037 and F-076 rows close without more code.
- evidence: ng test product-data.service.spec -> 10 SUCCESS; par-level.util.spec -> 15 SUCCESS; par-levels.component.spec -> 21 SUCCESS; pnpm run build -> exit 0; pnpm run lint -> 0 errors; kit/override/icons/select/ledger/breadcrumbs checks ok; log-query -> no database, skipped.
- scope extended: public/assets/data/dictionary.json — append-only hotspot, new key par_one_day_note.
- behaviour: the weekday line has no new CSS class (par-levels.component.scss is outside the scope); it is plain text under the chips — reverse: add a class and style in a later plan.
