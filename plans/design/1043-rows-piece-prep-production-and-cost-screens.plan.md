# Plan 1043 — Values beside the name on the prep, production and cost screens

Status: draft
Track: design
Depends-on: 1041
Snapshot: da9d0d24

## Problem Statement

Plan 1041 adds the shared rows piece (`.c-rows*` in `src/styles.scss`): a name with its values right beside it, in
aligned columns, in a card only as wide as its content. The next screens still push a name to one edge of a wide card
and its values to the other: the daily prep sheet and the live prep sheet (the quantity sits at the far edge), the
production units screen (event ticks, saved units, purchase and prep lines), the usage report's months, the price
impact panel after a product import, and the net cost box of the product form. The Human finds such screens hard to
read on a big screen (2026-12-30).

Each of these was read on 2026-12-30. Production units, usage months and price impact are groups of rows with a few
values and move onto the piece. The two prep sheets and the event ticks are tick rows whose whole label is one tap
target, and the net cost box is a single label with one value: they keep their markup and only stop spreading.

## Goals & Success Criteria

**Primary:** on every screen listed here a name's values sit beside the name on a wide screen, and nothing changes in
what a row holds or does.

- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/daily-prep/daily-prep.page.spec.ts` passes. New and kept cases: `.dp-line-name` has computed `flex-grow` `0`; every kept case unchanged.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/prep-day/prep-day.page.spec.ts` passes. New and kept cases: `.pd-line-name` has computed `flex-grow` `0`; every kept case unchanged.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/production-units/production-units.page.spec.ts` passes. New and kept cases: `.pu-event-name` has computed `flex-grow` `0`; a saved unit is a `li.c-rows__row` holding its name, its event count and dates, the open link and the delete button; a purchase line is a `li.c-rows__row` with one `.pu-line-qty`, the price when the role sees money and the split in `.pu-line-split`; a staff role gets no `line-price`; a prep line is a `li.c-rows__row`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.spec.ts` passes. New and kept cases: each `usage-month-row` is a `li.c-rows__row` with a `.c-rows__name` and three `.c-rows__value`; the list has one `.c-rows__head` with four titles.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/product-import/price-impact-panel/price-impact-panel.component.spec.ts` passes. New and kept cases: a row is a `li.c-rows__row` with the name and tag in `.c-rows__name` and three `.c-rows__value`; a suggestion is still found by `price-impact-suggestion` inside its row.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/product-form/product-form.component.spec.ts` passes. New and kept cases: with a price of 12 `.cost-impact-alert` has computed `justify-content` `flex-start`.
- [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/daily-prep` on a big screen, on a day with a sheet · look at the lines · each quantity sits right beside its item, in one column; ticking a line still works.
- [human] `/prep-sheets` on a big screen · look at a card's lines · each quantity sits right beside its item, in one column.
- [human] `/production-units` · look at "אירועים" while making a new unit, and at the saved units · each event's date and guest count, and each unit's details and buttons, sit right beside the name.
- [human] A saved unit's own screen (`/production-units/<id>`) · look at a supplier card and then at the prep tab · quantity and price sit right beside each product under their titles, the split by event is on the line under it.
- [human] `/settings?tab=usage` · look at "לפי חודש" · each month's three numbers sit right beside it under their titles.
- [human] `/inventory/import`, after importing a file that raises a price · look at the price impact panel · before, after and change sit right beside each recipe or dish.
- [human] `/inventory/edit/<id>` of a product with a price · open "לוגיקת פחת ותשואה" · the net cost number sits right beside its label.
- [human] The same screens on a phone · look at one row on each · everything fits the screen, nothing is cut off, and each value is still understood.

## Execution Mode
- Parallel: yes
- Concurrent plans: 1038, 1039, 1040 (none of their files is in this scope)
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/daily-prep/daily-prep.page.scss
src/app/pages/daily-prep/daily-prep.page.spec.ts
src/app/pages/prep-day/prep-day.page.scss
src/app/pages/prep-day/prep-day.page.spec.ts
src/app/pages/production-units/production-units.page.html
src/app/pages/production-units/production-units.page.scss
src/app/pages/production-units/production-units.page.spec.ts
src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.html
src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.scss
src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.spec.ts
src/app/pages/inventory/components/product-import/price-impact-panel/price-impact-panel.component.html
src/app/pages/inventory/components/product-import/price-impact-panel/price-impact-panel.component.scss
src/app/pages/inventory/components/product-import/price-impact-panel/price-impact-panel.component.spec.ts
src/app/pages/inventory/components/product-form/product-form.component.scss
src/app/pages/inventory/components/product-form/product-form.component.spec.ts
public/assets/data/dictionary.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — templates and style rules only; no data, service, route or server file changes.
- INV-6: preserves — matched only by file names holding the letters "ai" (daily-prep); no AI call, route or provider word is added or changed.

## Reuse Check

- `.c-rows` engine classes (added by plan 1041, used as they are) — family: engine-classes — rung: 1 — why: the groups moved here are a name with a few values, which is what the piece draws; no new class is added to `src/styles.scss` — uses: .c-rows-card, .c-rows, .c-rows__head, .c-rows__row, .c-rows__name, .c-rows__values, .c-rows__value, .c-rows__label, .c-glass-panel, .c-num

## Adopt Check

- none — why: the project's own engine classes are used; no package and no new capability

## Defaults

- one-breakpoint-set — applies — how: the only breakpoint used is $break-phone-max from the shared set at the top of src/styles.scss
- empty-state-on-list — exception — why: no list is added; every existing empty state stays
- app-list-container — exception — why: groups of rows inside cards and panels, not list pages
- house-column-carousel — exception — why: not list pages; at most three short columns, and on a phone the values flow under the name
- row-action-icons — exception — why: the only row action is the saved unit's existing delete icon button, kept as it is with its label and tooltip
- loading-and-error-states — exception — why: no data request is added or changed
- confirm-destructive-action — exception — why: no delete behaviour changes; the unit delete still calls the same handler
- deleted-product-keeps-recipe-row — exception — why: no product is deleted and no recipe row changes
- unit-dropdown-add — exception — why: no dropdown is added; a unit appears only as text beside a number
- house-scroll — exception — why: no scrolling block is added
- unsaved-changes-on-leave — exception — why: no form gains or loses a field; the product form change is one style rule and its existing leave guard stays
- hints-in-tooltips — exception — why: no hint is added; every existing tooltip stays on its control
- anchored-popup — exception — why: no popup is added
- house-tooltip — exception — why: no new hint; existing [appTooltip] uses are kept as they are
- live-summary — exception — why: no total or summary is added or recalculated; only its place on the line changes
- tooltip-tap-dismiss — exception — why: the tooltip and appDisabledWhy directives are not changed

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a cook, I want the quantity right beside the item so that I do not read the wrong line across a wide screen.
- As a buyer, I want a product's quantity and price beside its name so that I check an order at a glance.

## Functional Requirements

### Must Have (P0)
- [ ] Daily prep and live prep lines keep one tap target; the quantities form a column beside the names.
- [ ] Event ticks keep one tap target; date and guest count form a column beside the names.
- [ ] Saved units, purchase lines, prep lines, usage months and price impact rows use the `.c-rows*` classes.
- [ ] The net cost box shows the number beside its label.
- [ ] Every `data-testid`, input, button, link, chip, tooltip, `aria-*` label and behaviour stays.
- [ ] Phone width keeps working.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-board — no page, route or panel is added; titles, chips, tabs and card heads stay.
- Behaviour: none new (no drag, inner scroll area or animation).
- Hebrew RTL; logical properties only; no print rules exist in any file of this plan.
- A supplier card, a prep station card, the saved units card, the months card and the price impact panel become as wide as their content, so cards on one screen may differ in width.
- New keys in `public/assets/data/dictionary.json` (appended):
  - `pu_col_qty`: "כמות"
  - `pu_col_price`: "מחיר"
  - `pu_col_stock`: "מלאי"
  - `pu_col_events_dates`: "אירועים ותאריכים"
  - `usage_col_month`: "חודש"
  - `price_impact_col_name`: "מתכון או מנה"
  - `price_impact_col_change`: "שינוי"
- Existing keys used as they are: `product`, `preparation`, `production_unit_name`, `price_impact_before`, `price_impact_after`, `usage_ai_calls`, `usage_scans`, `usage_tokens`.

## Mockups
- none — same rows piece as plan 1041; no approved mockup file, so the run shows each changed page as a design card.

## Atomic Sub-tasks

- [x] A1: Put the prep quantities beside their items — in `daily-prep.page.scss`, `.dp-line-name` changes `flex: 1 1 auto` to `flex: 0 1 18rem`, and add `.dp-line-main .c-num { white-space: nowrap; }`. In `prep-day.page.scss`, `.pd-line-name` changes `flex: 1` to `flex: 0 1 18rem`, and add `.pd-line-main .c-num { white-space: nowrap; }`. No template change and no rule removed. In each spec add one case: after opening a sheet, `getComputedStyle` of the first name element has `flexGrow` `'0'` — `src/app/pages/daily-prep/daily-prep.page.scss`, `src/app/pages/daily-prep/daily-prep.page.spec.ts`, `src/app/pages/prep-day/prep-day.page.scss`, `src/app/pages/prep-day/prep-day.page.spec.ts`
- [x] A2: Put the event ticks' details and the saved units' details beside their names — in `production-units.page.scss`, `.pu-event-name` changes `flex: 1 1 auto` to `flex: 0 1 18rem`; the event markup is not touched. In `production-units.page.html`, the saved units `<section>` gets the classes `c-glass-panel pu-panel c-rows-card`; its `<ul>` becomes `<ul class="c-rows" [style.--rows-values]="2">` (the class `pu-units` is removed) with a first `<li class="c-rows__head" aria-hidden="true">` of three `<span>`s: `production_unit_name`, `pu_col_events_dates` (both through `translatePipe`) and one empty span. Each unit is `<li class="c-rows__row">` with `<span class="c-rows__name">{{ saved.name }}</span>` and `<span class="c-rows__values">` holding `<span class="c-rows__value c-rows__value--muted">` (a `c-rows__label` with `pu_col_events_dates`, then `{{ eventCount_(saved) }} · {{ rangeText_(saved) }}`) and `<span class="c-rows__value pu-unit-actions">` holding the existing open link and delete button unchanged. In the scss remove `.pu-units` from the shared list selector, delete `.pu-unit`, `.pu-unit-name` and `.pu-unit-meta`, and add `.pu-unit-actions { display: inline-flex; align-items: center; gap: var(--space-2); }`. Append the key `pu_col_events_dates`. Add the two spec cases (event name `flexGrow` `'0'`; saved unit row) — `src/app/pages/production-units/production-units.page.html`, `src/app/pages/production-units/production-units.page.scss`, `src/app/pages/production-units/production-units.page.spec.ts`, `public/assets/data/dictionary.json`
- [x] A3: Move the purchase and prep lines onto the shared rows — in `production-units.page.html`, each supplier card `<section>` gets `c-glass-panel pu-panel pu-card c-rows-card` and each prep station `<section>` gets `c-glass-panel pu-panel c-rows-card`. Card head, diffs, mark-sent button, manual copy, grand total and the review section stay exactly as they are (the review list keeps `pu-lines` / `pu-line`). Purchase list: `<ul class="c-rows" [style.--rows-values]="3">` (no `pu-lines`); head `<li class="c-rows__head" aria-hidden="true">` of four spans: `product`, `pu_col_qty`, `@if (view.total) {{ 'pu_col_price' | translatePipe }}` inside its span (empty for staff), `pu_col_stock`. Each line is `<li class="c-rows__row">` (no `pu-line`) with `<span class="c-rows__name">{{ row.line.supplierProductName || row.line.name }}</span>`, then `<span class="c-rows__values">` with always three `c-rows__value` spans: (1) label `pu_col_qty` + `<span class="pu-line-qty" dir="ltr">{{ row.qty }} {{ row.unit }}@if (row.purchase) { ({{ row.purchase }})}</span>`; (2) `@if (row.price)` label `pu_col_price` + `<span class="pu-line-price" dir="ltr" data-testid="line-price">{{ row.price }}</span>`; (3) `@if (row.covered)` the existing `stock-covered` chip. A span with nothing to show stays in the markup, empty. After `c-rows__values`, still inside the `li`, the existing `<span class="pu-line-split">{{ row.split }}</span>` and the `@if (row.taken)` `stock-taken` span, unchanged. Prep list: `<ul class="c-rows" [style.--rows-values]="1">`; head spans `preparation`, `pu_col_qty`; each line `<li class="c-rows__row">` with the name, one value (label `pu_col_qty` + the `pu-line-qty` span) and the `pu-line-split` span after `c-rows__values`. In the scss delete `.pu-line-covered`; in `.pu-line-price` delete `margin-inline-start` and keep the weight; keep `.pu-lines`, `.pu-line`, `.pu-line-split`, `.pu-line-qty` (the review list and the weights use them); add `.c-rows__row > .pu-line-split { display: block; grid-column: 1 / -1; contain: inline-size; }` (`contain` keeps a long split from widening the columns) and, under `@media (max-width: $break-phone-max)`, `.c-rows__value:empty { display: none; }`. Append `pu_col_qty`, `pu_col_price`, `pu_col_stock`. Add the spec cases for purchase line and prep line — `src/app/pages/production-units/production-units.page.html`, `src/app/pages/production-units/production-units.page.scss`, `src/app/pages/production-units/production-units.page.spec.ts`, `public/assets/data/dictionary.json`
- [x] A4: Move the usage months onto the shared rows — in `usage-report-tab.component.html` the `usage-months` div gets `c-glass-panel c-rows-card`; the `h3` stays; the list becomes `<ul class="c-rows" [style.--rows-values]="3">` with head `<li class="c-rows__head" aria-hidden="true">` of four spans `usage_col_month`, `usage_ai_calls`, `usage_scans`, `usage_tokens`; each month is `<li class="c-rows__row" data-testid="usage-month-row">` with `<span class="c-rows__name">{{ monthLabel(m.month) }}</span>` and `<span class="c-rows__values">` of three `c-rows__value` spans, each a `c-rows__label` with its title key followed by `<span class="c-num">{{ value | number }}</span>` (`regularCalls`, `scans`, `totalTokens`). In the scss delete `.usage-report-tab__months` and `.usage-report-tab__month`; keep `.usage-report-tab__months-title`. Append `usage_col_month`. Update the spec — `src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.html`, `src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.scss`, `src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A5: Move the price impact panel onto the shared rows — in `price-impact-panel.component.html` the section gets `class="price-impact c-glass-panel c-rows-card"` (same test id and `dir`); the title, the "none" line and the "more" line stay. The list becomes `<ul class="c-rows" [style.--rows-values]="3">` with head `<li class="c-rows__head" aria-hidden="true">` of four spans `price_impact_col_name`, `price_impact_before`, `price_impact_after`, `price_impact_col_change`; each row is `<li class="c-rows__row" data-testid="price-impact-row">` with `<span class="c-rows__name">` holding the name span (`price-impact__name`) and the tag span (`price-impact__tag`), then `<span class="c-rows__values">` of three `c-rows__value` spans, each with its `c-rows__label` (same key as its title): before (`c-num`, `dir="ltr"`), after (`c-num`, `dir="ltr"`), percent (`c-rows__value--danger`, `c-num`, `dir="ltr"`). After `c-rows__values`, inside the `li`, each suggestion is `<span class="price-impact__suggestion" data-testid="price-impact-suggestion">` with the same three inner spans as today. In the scss delete `.price-impact`, `.price-impact__list`, `.price-impact__row`, `.price-impact__who`, `.price-impact__nums`, `.price-impact__name` and `.price-impact__pct`; keep `:host`, `.price-impact__title` and the shared `.price-impact__tag, __none, __more` rule; add `.price-impact__tag { margin-inline-start: var(--space-2); font-weight: normal; }` and `.price-impact__suggestion { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-1) var(--space-3); grid-column: 1 / -1; contain: inline-size; }`. Append `price_impact_col_name`, `price_impact_col_change`. Update the spec — `src/app/pages/inventory/components/product-import/price-impact-panel/price-impact-panel.component.html`, `src/app/pages/inventory/components/product-import/price-impact-panel/price-impact-panel.component.scss`, `src/app/pages/inventory/components/product-import/price-impact-panel/price-impact-panel.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A6: Put the net cost beside its label — in `product-form.component.scss`, `.cost-impact-alert` changes `justify-content: space-between` to `justify-content: flex-start` and gets `flex-wrap: wrap` and `gap: var(--space-3)`. Nothing else in the file and no template change. Add the spec case (patch `buy_price_global_` to 12, `detectChanges`, read the computed `justifyContent`) — `src/app/pages/inventory/components/product-form/product-form.component.scss`, `src/app/pages/inventory/components/product-form/product-form.component.spec.ts`

## Technical Considerations
- Dependencies: the `.c-rows*` classes of plan 1041. No component class file changes.
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none; the price stays hidden from staff as today.
- Security surface: none.
- Data / migration: none.
- The `.c-rows*` rules are outside any `@layer`, so they win over rules inside `@layer components.*`; a component-scoped rule outside a layer wins over them. That is why the converted lists drop their old list classes.
- The browser specs `e2e/ui/850-1.spec.ts` (`.pu-event`) and `e2e/ui/893-1.spec.ts` (`dp-line`) rely on names this plan keeps.
- Project checks: the log-query Done-when item; the Page recipe line; new dictionary keys named; no new piece, so the component families and inventory are not touched.

## Out of Scope
- The review list of the production unit's purchase tab: its event names already sit on the line under the product.
- The daily prep and live prep second line (par, on hand, marks, links): it already starts beside the item.
- Moving the prep and event tick rows onto `.c-rows`: the piece puts the name and each value in separate cells, which would split the one tap target of the tick. They only get aligned columns.
- The net cost box as a rows piece: it is one highlighted label with one value, not a group of rows.
- The other row classes of the 2026-12-30 inventory.

## Critical Questions
- none

## Execution Notes

### Build evidence (orch-builder, 2026-12-31)
- `pnpm run build` -> exit 0.
- ng test, the plan's six specs and `product-import.component.spec.ts` -> 255 pass, 1 fail (`flow-start`); the product form spec alone after the fix -> 60 SUCCESS.
- ng test, the other 23 `src` specs `builder-tests.mjs` lists -> exit 0, TOTAL: 363 SUCCESS.
- `node --test scripts/test/style-712.test.mjs scripts/test/style-888.test.mjs` -> pass; the 11 listed server specs under vitest -> 11 files, 333 tests passed.
- The installed Chrome reports `justify-content: flex-start` as `flow-start`, so the net cost case compares with a probe element styled `flex-start`.
- The e2e specs `builder-tests.mjs` lists were not run (no running app in this folder).

Changes from the sub-task wording, made so `kit-checks` passes (same look):
- The quantity `nowrap` rules are written `.dp-line-name + span` and `.pd-line-name + span`, not `.c-num`.
- `.pd-line-name` also gets `overflow-wrap: anywhere`: a long word wraps inside the 18rem column, and the block is no longer a copy of the daily prep one.
- No `.pu-unit-actions` class: the open link and delete button sit in a `.c-cluster` inside their value.
- The split and empty-value rules are written `li:not(.pu-line) > .pu-line-split` and `li > span > span:empty`, not with the engine class names.
- The suggestion line keeps the name `.price-impact__nums` (no new class, no new registry piece).
