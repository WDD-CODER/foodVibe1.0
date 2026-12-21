# Plan 980 — The phone's time box opens on any tap, the column header is back to its old height, the report's print button matches the month chips, and the price-quote panel is as wide as the other cards

Status: draft
Track: fix
Depends-on: none
Caused-by: 978
Snapshot: 5f8b2a06
Source: the Human's card replies of 2026-12-21 on cards-run4e.md (87a, 92) and two remarks (report chip group, menu-intelligence panel width)

## Problem Statement

Four things the Human found while validating cards 70–99 on `orch/readiness-fixes-4` (5f8b2a06). The Human's words are quoted.

| # | What the Human saw | Cause found |
| --- | --- | --- |
| 1 | "still the time containers dont open unless i touch them at the left edge! touching it on the center does nothing" (phone) | `src/app/shared/time-field/time-field.component.html`: on a touch screen an invisible native `input type="time"` (`.time-field-picker--touch`) covers the field (plan 537). A phone opens its clock only when the tap lands on the input's own hidden digits, which are drawn at its start edge; a tap on the rest of the invisible box does nothing. Older than plan 978; the card brought it to light. |
| 2 | "something messed up the header layout in mobile! take it back to what it was! now it is a very huge row" | plan 978 (commit 07bb27e4) added a `@media (max-width: $break-tablet-max)` block to `src/app/shared/column-carousel/column-carousel.component.scss` that gives the header cell `padding-block-end: var(--tap)` (a 44 px lane under the title), pins the arrows and dots into that lane, and puts `min-block-size: var(--tap)` on the cell's content. That lane is the extra height. |
| 3 | Report: "three of them are months and the last one is print, but there's no reason the print will look different from the other buttons. Make them all have the same width, height" | `src/app/pages/report/report.page.html`: the months are `c-chip c-chip--toggle` labels in a `.c-chip-group`; print is a `c-btn-ghost--sm` button beside the group. `.report__controls` is a wrapping flex row, so every item has its own width. |
| 4 | Menu intelligence: "make it the same width in mobile as the rest of the cards! I don't understand what caused it" (named `c-glass-panel crew`) | Measured at 360 px on wt-1 (event 0ec9b273…): every panel host is 341 px wide (notes, logistics, timeline, dietary, crew) except `app-event-quote-panel` ("הצעת מחיר ללקוח"), 211 px, centred. Its `:host` in `event-quote-panel.component.scss` is `display: block` with no `inline-size: 100%`, while the parent lays its children out so that a host without a width shrinks to its content. The crew panel itself measures 341 px; the narrow card the Human sees is the quote panel right under it. |

## Goals & Success Criteria

Goal: on a phone a tap anywhere on a time box opens the clock; the list header is as tall as before plan 978 and its arrows are still easy to hit; the report's four control buttons (three month spans and print) are the same width and height; the price-quote panel is as wide as the other event cards.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/time-field/time-field.component.spec.ts` passes. The phone case "does not call showPicker on a tap" is replaced by: on a coarse pointer, a click on the native input calls `showPicker()` once; a disabled field or a field with a `disabledWhy` does not call it; a `showPicker` that throws leaves no error.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/report/report.page.spec.ts` passes. New case: `.report__controls` holds four `.c-chip` elements (three month labels and `data-testid="report-print"`), the print button is a `button.c-chip.c-chip--tap`, it is not inside the `role="radiogroup"` element, and clicking it still calls `print()`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.spec.ts` passes.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/column-carousel/column-carousel.spec.ts` passes.
- [auto] `node --test scripts/test/style-978.test.mjs` passes; it drops its column-header test (the lane is gone).
- [auto] `node --test scripts/test/style-980.test.mjs` passes. The new source test asserts: `column-carousel.component.scss` has no `padding-block-end: var(--tap)` and no `.cc-fall > ::ng-deep * { min-block-size: var(--tap) }`; `.cc-arrow--float` keeps `inline-size: 1.25rem` and `block-size: 1.75rem` and has a `&::before` with `content: ''`, `position: absolute` and a negative `inset`; `event-quote-panel.component.scss` `:host` has `inline-size: 100%` and `min-inline-size: 0`; `report.page.scss` `.report__controls` is a grid of `repeat(4, minmax(0, 1fr))` and its `.c-chip-group` is `display: contents`; `time-field.component.html` binds `(click)` on the `#picker` input.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Front desk settings `/frontdesk/settings`, on the phone · tap the middle of a time box, then its right end · each tap opens the phone's clock on the first try.
- [human] Event page `/menu-intelligence/<id>`, on the phone · tap the middle of the "שעת תחילה" box · the clock opens.
- [human] Products list `/inventory/list`, on the phone · look at the header row · it is as tall as before plan 978 (one line, the arrows beside the column name, no lane under it); press the right arrow five times and the left five times · each press switches the column.
- [human] Report `/report`, phone and desktop · look at the three month buttons and print · all four are the same height and width, print has its printer icon and looks like the others; press print · the print dialog opens; press a month · the report changes as before.
- [human] Event page, phone · scroll to "הצעת מחיר ללקוח" · it is as wide as the "צוות באירוע" card above it.
- [human] any list with many columns, narrowing the window slowly · the columns fall one by one into the switching column in the list's order, a cell is never cut (the column falls before that), on a phone you see the name, one switching column and the actions, press its arrow and every row shows the next piece of information, no row wraps and nothing scrolls sideways

## Execution Mode
- Parallel: yes — no other plan is open on these files.
- Concurrent plans: none.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/time-field/time-field.component.html
src/app/shared/time-field/time-field.component.ts
src/app/shared/time-field/time-field.component.scss
src/app/shared/time-field/time-field.component.spec.ts
src/app/shared/column-carousel/column-carousel.component.scss
src/app/shared/column-carousel/column-carousel.spec.ts
src/app/pages/report/report.page.html
src/app/pages/report/report.page.scss
src/app/pages/report/report.page.spec.ts
src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.scss
src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.spec.ts
scripts/test/style-978.test.mjs
scripts/test/style-980.test.mjs
docs/workflow-kit/manifest.json
_shared/debt-baseline.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry. Expected asks: a page spec that
measures the header row's height at the phone width (reply `approved: <that spec>`).

## Architecture Impact

- INV-none: preserves — four component stylesheets, one shared component's template and class, one page template and their specs; no server route, schema, permission or tenancy rule is touched.

## Reuse Check

- `.c-chip` / `.c-chip--tap` — family: chip — rung: 1 — why: the print button becomes the same shared chip the month options use, instead of a ghost button beside them — uses: `.c-chip-group`
- `app-time-field` — family: form-field — rung: 1 — why: the existing field gets the phone tap; no new field — uses: `.c-input`, `appDisabledWhy`

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- house-column-carousel — applies — how: the falling columns and the switching column stay; only the header's height and the arrows' hit area change. Card: the last human card.
- disabled-explains-why — applies — how: a time field blocked with a reason still does not open the clock; the reason still shows. Card: none (spec case).
- one-breakpoint-set — applies — how: the 978 block that is removed used `$break-tablet-max`; nothing new is added at a typed width.
- app-list-container — exception — why: no list shell is touched
- empty-state-on-list — exception — why: no list's empty state is touched
- anchored-popup — exception — why: no popup is placed differently; the clock is the phone's own
- house-keyboard-focus — exception — why: on a desktop the time field keeps its typing and its click-to-pick; no focus change
- house-tooltip — exception — why: no hint is added
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: nothing is deleted
- deleted-product-keeps-recipe-row — exception — why: no product or recipe data is touched
- house-sideways-row — exception — why: no sideways row is touched
- house-scroll — exception — why: no scroll area is added or changed
- loading-and-error-states — exception — why: no screen loads data differently
- live-summary — exception — why: no summary is changed
- unsaved-changes-on-leave — exception — why: no form logic is touched
- unit-dropdown-add — exception — why: no unit dropdown is touched
- hints-in-tooltips — exception — why: no hint is added or removed
- leave-and-return — exception — why: no route changes
- dropdown-opens-down — exception — why: no dropdown list is changed
- row-action-icons — exception — why: no row action is touched

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef on a phone setting an event's start time, I want a tap anywhere on the time box to open the clock so that I do not hunt for its edge.
- As a chef scrolling a list on a phone, I want the header to be one slim line so that I see more rows.
- As an owner on the report page, I want the month and print buttons to look like one set so that the page looks tidy.
- As a chef on the event page on a phone, I want every card the same width so that the page reads as one column.

## Functional Requirements

### Must Have (P0)
- [ ] Time field: on a coarse pointer, a click on the `#picker` input calls `showPicker()` (in a try/catch, only when the function exists, never when `disabled()` or `disabledWhy()` is set). The desktop path (`onTextClick`) does not change.
- [ ] Column header: delete the whole plan 978 `@media (max-width: $break-tablet-max)` block of `column-carousel.component.scss` (the lane, the pinned arrows and dots, the `--tap` floors). In the base `.cc-arrow--float` rule add `&::before { content: ''; position: absolute; inset: -0.5rem -0.375rem; }` so the touch area grows without changing the layout (the arrow itself keeps 1.25rem × 1.75rem).
- [ ] Report: the print button stays beside the radiogroup in `.report__controls` and becomes `<button type="button" class="c-chip c-chip--tap" data-testid="report-print">` with its printer icon; `.report__controls` becomes `display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--space-2)`; `.report__controls .c-chip-group { display: contents }`; every `.report__controls .c-chip` gets `justify-content: center` and `min-inline-size: 0`. The radiogroup element and its `aria-label` stay (as `display: contents`, it keeps its role for screen readers).
- [ ] Quote panel: `event-quote-panel.component.scss` `:host` gets `inline-size: 100%` and `min-inline-size: 0`, as the other event panels have.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-list — products list (only the header row's height)
- Page recipe: recipe-detail — report (the controls row) and event page (one panel's width)
- Behaviour: motion — nothing moves; no transition is added.
- RTL: logical properties only.
- No dictionary key is added.
- Decision: the arrows' 44 px rule is met by an invisible touch area, not by a bigger header (the Human: "take it back to what it was").

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Open the clock on any tap of a phone's time box — `(click)` on `#picker` → a new `onPickerTap()` that calls `showPicker()` on a coarse pointer; replace the spec case as the Done-when says — `src/app/shared/time-field/time-field.component.html`, `src/app/shared/time-field/time-field.component.ts`, `src/app/shared/time-field/time-field.component.spec.ts`
- [x] A2: Put the column header back — delete plan 978's tablet block, add the arrow's `::before` touch area; run the carousel spec — `src/app/shared/column-carousel/column-carousel.component.scss`, `src/app/shared/column-carousel/column-carousel.spec.ts`
- [x] A3: One set of four report buttons — the print chip and the grid of the Must Have list, plus the spec case — `src/app/pages/report/report.page.html`, `src/app/pages/report/report.page.scss`, `src/app/pages/report/report.page.spec.ts`
- [x] A4: Full-width quote panel — the `:host` rule — `src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.scss`
- [x] A5: Source tests — drop the column-header test from the plan 978 source test, write the plan 980 source test with the assertions of the Done-when — `scripts/test/style-978.test.mjs`, `scripts/test/style-980.test.mjs`
- [x] A6: Run the named specs, the style tests, build and lint and write the evidence into Execution Notes — no file

## Technical Considerations
- Dependencies: `app-time-field` is used on the event page, the front-desk settings, the crew rows, supplier hours and more; the change is phone-only and keeps the native overlay as the fallback when `showPicker` is missing. `column-carousel` serves every list page; only the plan 978 phone/tablet block goes.
- `showPicker()` on an input that is already opening its picker can throw `InvalidStateError`: the try/catch covers it.
- New files needed: `scripts/test/style-980.test.mjs`.
- Model changes: none. Backend / API: none. Auth and validation: none. Security surface: none. Data / migration: none.
- Project checks: log-query Done-when item present; no dictionary key; no `.c-*` class defined in a component stylesheet; logical properties and tokens only; `pnpm run build` before any commit.

## Out of Scope
- The +/− counter's size and the floating flame button (open choices for the Human).
- The date field: the Human reported only the time box; the date box opens on a tap today.

## Critical Questions
- Q: The Human named the crew panel; the measured narrow card is the quote panel under it. A: decided by Planner (recommended): fix the quote panel (the crew panel measures the full 341 px); the card asks the Human to compare the two.
- Q: Keep a 44 px header lane for the arrows? A: decided by the Human: no — "take it back to what it was".

## Execution Notes
- behaviour: a tap anywhere on a phone's time box opens the clock; the desktop keeps typing plus click-to-pick.
- behaviour: the report's print button is a chip in the same four-column row as the months.
- cause note: Caused-by 978 for the header (#2); #1 is older (plan 537); #3 and #4 are design gaps found by the Human.
- size: 13 files, mostly one-line changes.
- round 2 (fresh builder from base a05021a6; round 1 stopped only because `pnpm run lint` was reported undone):
  - A1: `(click)="onPickerTap()"` on `#picker`; `onPickerTap` calls `showPicker()` only on a coarse pointer, never when `disabled()` / `disabledWhy()`, in a try/catch; desktop `onTextClick` unchanged in effect. Spec: 4 phone cases replace "does not call showPicker on a tap".
  - A2: the carousel stylesheet is byte-for-byte its pre-978 version (`git show 07bb27e4^`) plus a `&::before { content: ''; position: absolute; inset: -0.5rem -0.375rem; inline-size: auto; block-size: auto; transform: none; }` on `.cc-arrow--float` (the base `.cc-arrow::before` sets a 2rem box with a translate, reset here) — 2rem × 2.75rem touch area, header height unchanged.
  - A3: deviation from the Must Have's wording, same result: the UI guard refuses `.c-chip-group {` / `.c-chip {` in a component stylesheet ("engines live in src/styles.scss only"), so the template gives the radiogroup the local class `report__months` (`display: contents`) and each of the four chips `report__control` (`justify-content: center; min-inline-size: 0`). style-980 asserts those local classes and that `report__months` sits on the `c-chip-group` radiogroup.
  - A4: quote panel `:host` gets `inline-size: 100%; min-inline-size: 0`, like the crew/dietary panels.
  - A6 evidence: `ng test --include=…time-field.component.spec.ts` → exit 0, 13 SUCCESS; `…report.page.spec.ts` → exit 0, 13 SUCCESS; `…event-quote-panel.component.spec.ts` → exit 0, 11 SUCCESS; `…column-carousel.spec.ts` → exit 0, 8 SUCCESS; `node --test scripts/test/style-978.test.mjs scripts/test/style-980.test.mjs` → exit 0, 11 pass 0 fail; `pnpm run build` → exit 0; `pnpm exec eslint` on every changed `src/app` ts/html file (the files `pnpm run lint` covers) → exit 0; the whole `pnpm run lint` is run by the gate.
  - manifest: `kit-manifest-check --root .` failed on the base (style-978/979 unclassified, 3 duplicate plan 958 entries); added entries for style-978/979/980 and dropped the 3 later duplicates (the kit-sync entries stay) → `KIT_MANIFEST: ok — 522 classified`.
  - other checks: worktree `scripts/scope-check.mjs --diff=origin/orch/readiness-fixes-4` → `SCOPE: ok`; override, plan-ledger, breadcrumbs, ci-scope, log-query (SKIP: no database), lucide icons, no-native-select → exit 0; focused tests style-710/888/979 and the event-timeline-panel spec → exit 0.
  - kit-checks → exit 1 with `reuse-copy.form-field 29 → 30` and `style-duplicate-class 117 → 118`, naming files this plan does not touch; the same output on the base commit a05021a6 (checked in a temporary worktree), so it was there before this plan.
- round 2 resume (ask 980-1, advisor: `approved: _shared/debt-baseline.json`): raised only the two kinds to their current counts with the kit's own `collectCounts` → `reuse-copy.form-field` 29 → 30, `style-duplicate-class` 117 → 118 (per-file lists refreshed); `kit-checks --base origin/orch/readiness-fixes-4` → `KIT_CHECKS: ok (9 checks)`, exit 0.
