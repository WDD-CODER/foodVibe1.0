# Plan 967 — Target levels: pick several weekdays at once and set one target for all of them

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 9666f878
Source: run-4 validation 2026-12-18, FINAL/cards-run4-results.md (card ㉔, new request; diagnosis B 5b)

## Problem Statement

On `/inventory/par` ("כמויות יעד ליום") the day chips are single-select (`day_` signal, `pickDay` in
`src/app/pages/inventory/components/par-levels/par-levels.component.ts`). A kitchen that needs the same target on
Monday, Tuesday and Wednesday must pick each day and type the number three times for every product. The stored shape
`par = { base, byWeekday[7] }` (`parLevelSchema` in `shared/schemas/entities/common.schema.ts`, helpers in
`src/app/core/utils/par-level.util.ts`) already holds a number per weekday, so only the page has to change.

## Goals & Success Criteria

Goal: a chef can select several day chips at once (e.g. Mon+Tue+Wed), type one target for a product and have it saved to
all the selected days in one save, can pick every day in one tap, and always sees in a title which day or days the list
is for. The Human's words (card ㉔): "select several day chips at once (Mon+Tue+Wed) and set one target for all; a
'select all days' option; a title saying which day(s) the list is for." Source:
[cards-run4-results.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\cards-run4-results.md).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/par-level.util.spec.ts` passes. New cases: `withParDays({ base: 3 }, [1, 2, 3], 40)` → `{ base: 3, byWeekday: [null, 40, 40, 40, null, null, null] }`; `withParDays` with `null` clears exactly those weekdays and keeps the others; `parForDays(par, [1, 2, 3])` is 40 when the three agree and `null` when they differ; `hasOwnParAny(par, [1, 5])` is true when day 5 has its own number.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/par-levels/par-levels.component.spec.ts` passes. New cases: tapping "שני", "שלישי", "רביעי" selects all three (three chips carry `active`), typing 40 for "אורז" and pressing Enter calls `saveProduct` once with `par.byWeekday` = `[null, 40, 40, 40, null, null, null]` and an unchanged `base`; the title `[data-testid="par-list-title"]` reads the new text naming "שני, שלישי, רביעי"; tapping "כל הימים" marks all seven weekday chips (seven carry `active`), the title names every day, and a typed 40 sets `base` 40 and clears `byWeekday` to all null; tapping a selected day chip again removes it (a last remaining day cannot be removed, the page then returns to "כל הימים"); a product whose Mon is 5 and Tue is 7 shows an empty box with the placeholder "משתנה" while both are selected, and typing 6 saves 6 to both; "חזרה ליעד של כל הימים" clears all selected weekdays that have their own number in one save; opening with `?day=1,2,3` selects the three days and `?day=5` still selects Friday.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/inventory/par` (owner) · tap "שני", then "שלישי", then "רביעי" · three chips look selected; the title above the list reads "יעד ל: שני, שלישי, רביעי"; type `40` in the "אורז" row and press Enter, "נשמר" appears; tap only "שני" · the row shows 40; tap "שבת" · the row is empty with the placeholder showing the base target.
- [human] `/inventory/par` (owner) · tap "כל הימים" · all seven day chips light up, the title reads "יעד לכל הימים", typing a number sets the target for the whole week.

Re-checked by: the Human's card ㉔ (re-sent after the run).

## Execution Mode
- Parallel: yes — shares no file with plans 964–966 and 968 (reorder reads the same util only through `parFor`, which is not changed).
- Concurrent plans: 964, 965, 966, 968.
- Isolated DB: no
- No stored-data change (not a hold): the shape `{ base, byWeekday[7] }` stays; one save writes the same fields it writes today, for several weekdays at once.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/par-level.util.ts
src/app/core/utils/par-level.util.spec.ts
src/app/pages/inventory/components/par-levels/par-levels.component.ts
src/app/pages/inventory/components/par-levels/par-levels.component.html
src/app/pages/inventory/components/par-levels/par-levels.component.scss
src/app/pages/inventory/components/par-levels/par-levels.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is one inventory page and one util; `parLevelSchema` in `shared/schemas` is not changed (several weekdays are written into the same `byWeekday` array), no route, permission or tenancy rule is touched, and only the owner still saves (`canEdit_`).

## Reuse Check

- none — no new component, util file, pipe, service or `.c-*` class: the three small functions (`withParDays`, `parForDays`, `hasOwnParAny`) join the existing `par-level.util.ts` (helpers family) beside `parFor` and `withPar`; the multi-select chips and the title are written in the existing page with the existing chips and `app-scroll-rail`. uses: .c-chip, .c-chip--tab

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want to select Monday, Tuesday and Wednesday together and type one target so that I do not repeat the same number for every weekday.
- As a chef, I want one tap for "all days" so that a weekly target is set at once.
- As a chef, I want a title that says which day or days I am editing so that I never save a number to the wrong day.

## Functional Requirements

### Must Have (P0)
- [ ] The weekday chips toggle: a tap adds or removes that weekday from the selection; "כל הימים" is a select-all: tapping it marks all seven weekday chips (Human: "have an option to select all days and then it should just mark all of them"); with all seven marked a typed number is saved as the standing `base` and clears the weekday overrides; tapping one chip while all seven are marked unmarks only that one.
- [ ] A typed target is saved, in one save per product or preparation, to every selected weekday (or to `base` under "כל הימים").
- [ ] A title above the list names the selection: "יעד לכל הימים", or "יעד ל: " followed by the selected weekdays in week order, joined by ", ".
- [ ] A box shows the common target of the selected days; when they differ it is empty with the placeholder "משתנה".
- [ ] The link keeps the selection: `?day=all`, `?day=5` (as today) and `?day=1,2,3`.

### Should Have (P1)
- [ ] The note under the chips (plan 941) also names several days: "היעד כאן חל רק על שני, שלישי, רביעי. כדי לקבוע יעד לכל השבוע בחרו "כל הימים"".

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or reframed; the chip rail, a title line and the box behaviour of an existing page change.
- New keys in `public/assets/data/dictionary.json` (append; the old keys stay): `par_list_title_all`: "יעד לכל הימים"; `par_list_title_days`: "יעד ל: {days}"; `par_mixed`: "משתנה"; `par_one_day_note_many`: "היעד כאן חל רק על {days}. כדי לקבוע יעד לכל השבוע בחרו \"כל הימים\"".
- The title is a `h2`-level line with `data-testid="par-list-title"` under the chip rail; the page's `h1` stays "כמויות יעד ליום".
- A selected chip uses the existing `active` class; the rail keeps its sideways scroll (house-sideways-row) and logical CSS only.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add the util functions that work on several weekdays at once — `withParDays(par, days, value)` writes the value (or null to clear) into each given weekday of `byWeekday` in one new `ParLevel`; `parForDays(par, days)` returns the common effective target or `null` when the days differ; `hasOwnParAny(par, days)`; spec with the Mon+Tue+Wed 40 case and a mixed case — `src/app/core/utils/par-level.util.ts`, `src/app/core/utils/par-level.util.spec.ts`
- [x] A2: Let the page hold a set of selected weekdays — replace the single `day_` signal by `days_: signal<'all' | readonly (0|1|2|3|4|5|6)[]>`; `toggleDay(d)` adds or removes (never leaves the set empty: the last removal returns to `'all'`), `pickAll()` sets `'all'`; read and write `?day=` as `all` or a comma list and keep `?day=5`; `baseDate_` uses the nearest of the selected weekdays — `src/app/pages/inventory/components/par-levels/par-levels.component.ts`
- [x] A3: Save and show one target for all selected days — `build` uses `parForDays` (target 0 and `mixed: true` when the days differ), `commit` always saves when `mixed`, `save` and `clearDay` write through `withParDays` once per document, `own` uses `hasOwnParAny` — `src/app/pages/inventory/components/par-levels/par-levels.component.ts`
- [x] A4: Draw the multi-select chips, the title, the mixed placeholder and the longer note — chips call `toggleDay`/`pickAll` and keep their test ids (`par-day-all`, `par-day-0`…`par-day-6`), add the title line `par-list-title` and the placeholder `par_mixed` when a row is mixed; `oneDayNote_` names several days with `par_one_day_note_many` — `src/app/pages/inventory/components/par-levels/par-levels.component.html`, `src/app/pages/inventory/components/par-levels/par-levels.component.scss`, `src/app/pages/inventory/components/par-levels/par-levels.component.ts`
- [x] A5: Add the four dictionary keys named under UI/UX Notes — `public/assets/data/dictionary.json`
- [x] A6: Cover the new behaviour with specs and update the old single-day ones — the cases listed under Done-when; the existing cases for `?day=5`, clear-day and the every-day default keep passing — `src/app/pages/inventory/components/par-levels/par-levels.component.spec.ts`

## Technical Considerations
- Dependencies: `par-level.util.ts` (also used by `reorder.component.ts` and the daily prep page through `parFor`, which keeps its signature), `KitchenStateService.saveProduct` / `saveRecipe`.
- New files needed: none.
- Model changes: none (`ParLevel` unchanged); a row gains a UI-only `mixed` flag.
- Backend / API: none.
- Auth and validation: none new; the owner-only save stays (`canEdit_`, `staffWhy_`).
- Security surface: none.
- Data / migration: none.
- Project checks: reuse (helpers family, no new piece), dictionary keys named, log-query item present, no new file so no `breadcrumbs.md`.

## Out of Scope
- Changing the stored shape, the reorder page or the daily prep page's reading of the target.
- Bulk "copy Monday to every day" or a per-weekday table view.
- Saving the same number to several products at once.

## Critical Questions
- Q: Does "select all days" write the seven weekdays or the standing `base`? A: the Human's words: select-all marks all seven chips. Stored as `base` with the weekday overrides cleared, which is the same week and keeps the shape and the reorder page as they are.
- Q: What does a box show when the selected days have different targets? A: decided by Planner (recommended): empty with the placeholder "משתנה"; typing a number sets all selected days to it.
- Q: Does a tap on a selected chip remove it? A: decided by Planner (recommended): yes; removing the last one goes back to "כל הימים" so the page is never without a target day.

## Execution Notes
- behaviour: "כל הימים" marks all seven weekday chips; all seven marked is stored as `base` with the weekday overrides cleared.
- behaviour: a mixed box saves even when the typed number equals one of the days' numbers (nothing to compare against).
- behaviour: the "back to all days" button shows when any selected weekday has its own number and clears all of them in one save.
- behaviour: prep rows count "use by" from the nearest selected weekday.
- size: 6 files plus the dictionary hotspot.
- behaviour: the page opens (and `?day=all` reloads) with only the "כל הימים" chip lit, so the first weekday tap picks that day alone; the seven weekday chips are marked only after "כל הימים" is tapped — reverse: start `allMarked_` as true.
- behaviour: a number typed on the default "כל הימים" page also clears the weekday overrides, and a product whose weekdays differ shows "משתנה" there with 0 missing.
- evidence: `ng test --include=src/app/core/utils/par-level.util.spec.ts` → exit 0, 19 SUCCESS.
- evidence: `ng test --include=…/par-levels.component.spec.ts` → exit 0, 28 SUCCESS.
- evidence: `pnpm run build` → exit 0. The other spec files from `builder-tests.mjs` passed (Angular one by one; 10 server files with vitest, 319 passed). `pnpm run lint` is left to the gate (eslint on the changed files is clean). e2e specs not run.
