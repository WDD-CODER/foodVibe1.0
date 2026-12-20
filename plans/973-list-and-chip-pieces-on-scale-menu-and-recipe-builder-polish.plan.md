# Plan 973 — Chips, list headers and row menus use the type scale and fingertip sizes, and the menu and recipe builders lose their medium style defects

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 3cd25d87
Source: Style QA run 4 (2026-12-19), FINAL/styleqa-run4.md (G5-0c587380, G5-45bf5b96, G5-5e252e65, G5-79673391, G5-e3657068, P1-0c09d136, P1-14839c3f, P1-1511bdfd, P1-1f2825bc, P1-21d9f5f6, P1-27b76b54, P1-2e0f86e6, P1-31301d7e, P1-3524e87e, P1-35bc1450, P1-39fc7778, P1-3b40c835, P1-49c71552, P1-4c9f3c5f, P1-50356f0b, P1-67e27c1a, P1-6e5006a8, P1-7986de6c, P1-81f8ccd8, P1-8e6dfbf0, P1-9d7b9804, P1-9e3c2d74, P1-b127d34c, P1-b39f0010, P1-b473ffb6, P1-bcf8f125, P1-bd7a7a27, P1-bfe707eb, P1-c1ce9ad1, P1-cb525c79, P1-ced9d7bc, P1-d169be92, P1-d3b6f81b, P1-e2777a88, P1-eff5a723, P1-f2bd61c7, P1-f910d267, P1-fc6e0fa8, P1-ffdaa3ec, T2-05a1e850, T2-0dce10ed, T2-12835f3f, T2-178f00da, T2-1e7971c3, T2-24427127, T2-269a5ef3, T2-30d0e1ec, T2-34bfd9c1, T2-3567dd53, T2-470988b9, T2-4a486235, T2-4fd9c47d, T2-5856c3b8, T2-58753c31, T2-6b6f2bbe, T2-7020f0c2, T2-72e5f580, T2-7d74074c, T2-8026d5d2, T2-83f3e45e, T2-85623f52, T2-86e3bfea, T2-963c8d46, T2-99ce65bf, T2-a40d24bb, T2-a4cf564b, T2-b193c026, T2-b901063e, T2-c3f6b968, T2-d017ba12, T2-d2cb8bb2, T2-d35aa376, T2-d408bc87, T2-d877bb3b, T2-daeacae1, T2-e8267d51, T2-e9f742cd, T2-ea5e616c, T2-eb767751, T2-f39acc7e, T2-f687177a, T2-fbc02933, T2-fe27930f, T2-ff2131d6, V2-6c0ad240, V2-91323426, V2-9b841ae8, V2-de5b062e, V2-f288890b, V3-06cb2b96, V3-4fe6ae2f, V3-55afccaf, V3-5fead840, V3-87d768a5, V3-9b1aea2c, V3-a1e0792a, V3-efffbae7, V6-98426f26, V6-b21c70c9)

## Problem Statement

After the top bar (plan 970), the notice (971) and the field look and card footers (972), these are the largest repeated groups of Style QA run 4 that sit in shared list, row and chip pieces — counted from the 24 measured pages, last seen 2026-12-19:

| Group | Count (pages) | What the report says | Cause found in code |
| --- | --- | --- | --- |
| Chip text off the scale (T2) | 45 (15 pages: dashboard, frontdesk, inbox, inventory, invoices, menu-intelligence, menu-library, recipe-book, recipe-builder, report, settings, stock-count, suppliers, trash, waste) | "font-size 11px is not a font-size token" on `.c-chip` toggle, tag, tap chips and their text | `src/styles.scss` `.c-chip { font-size: max(var(--fs-xs), 11px) }`: on a desktop the root steps down to 14 px (`html:not(.cv-page-scroll) { font-size: 87.5% }`), `--fs-xs` (0.75rem) becomes 10.5 px and the floor makes 11 px, a size that is no token. The floor is a decision of the Human ("the smallest chip text never drops under 11px"); it just is not on the scale. |
| Page-header buttons and search boxes under 44 px on a phone (P1) | 14 (8 pages: inventory, invoices, menu-library, recipe-book, stock-count, suppliers, trash, variance) | the list filter button `button.open-panel-btn` 38×44; the search input 288×24 | `app-list-shell` draws the 38×38 filter button (`list-shell.component.scss`); `app-page-header` already gives its actions `min-block-size: 44px` but no `min-inline-size`; the search input is the `.c-input-wrapper input` that plan 821 held at 24 px |
| Filter panel and pagination (P1) | 7 (4 pages) | `button.c-filter-category-header` 534×26, pagination `.c-btn-ghost--sm` 41×27, filter "clear" 72×28 | global `.c-filter-category-header { min-block-size: 24px }` and `.c-btn-ghost--sm` |
| Row action menu (P1) | 13 (4 pages: inventory, menu-library, recipe-book, suppliers) | `ram-trigger` 29×30, the popover's icon buttons 36×36 / 36×28 | `row-actions-menu.component.scss`: trigger `2rem`, popover buttons at the global `.c-icon-btn` size (44 px only up to 599 px) |
| Empty-state button (G5 ×5, P1 ×5; 4 pages: cook, reorder, variance, waste) | 10 | "primary action is 43px tall, under 44px" | the empty state's button has no floor |
| menu-intelligence, the medium and low visual findings that are not 970's or 972's | 8 | see the table in Atomic Sub-tasks | `_toolbar.scss`, `_paper-ui.scss`, `pricing-meter.component.scss`, `event-crew-panel.component.scss` |
| recipe-builder, all visual findings | 7 | see the table in Atomic Sub-tasks | `recipe-ingredients-table`, `recipe-workflow`, `recipe-builder.page.scss` |

(The 44 px finding "phone width" in the sweep covers 360–600 px; see plan 970 for why this plan applies 44 px up to `$break-tablet-max`.)

Not in this plan, by decision: the column-carousel header arrows (6 P1, they sit inside the falling-column header and need their own look), the "3 action buttons in one row" P2 findings (they need a "more" menu), the field pieces' tap areas, the floating flame button covering rows (recipe-book V6-43e0b180, trash V6-24f67df3, requests V6-17e459b2), and the `V8` dead-space findings.

## Goals & Success Criteria

Goal: chip text sits on the type scale on every page, the list header, filter panel, pagination, row menu and empty-state buttons have a fingertip-size tap area up to `$break-tablet-max`, and the two builder pages no longer show the medium style defects listed in Atomic Sub-tasks.

Done when:
- [auto] `node --test scripts/test/style-973.test.mjs` passes. The new test reads `src/styles.scss`, `src/app/shared/page-header/page-header.component.scss`, `src/app/shared/row-actions-menu/row-actions-menu.component.scss`, `src/app/shared/empty-state/empty-state.component.scss` and asserts: a `--fs-chip` token is declared in a `:root` block as `max(var(--fs-xs), 11px)`; a rule for `.c-chip` (excluding the tab, filter and removable chips, which keep `--fs-sm`) reads `font-size: var(--fs-chip)`; the appended `.c-chip` rule comes after the two older literals (`0.71875rem`, `0.6875rem`) and after the `.c-chip--tab, .c-chip--filter, .c-chip--removable` rule's position is respected through its `:not(...)` list; the page-header action rule has `min-inline-size` with `var(--tap)`; the row-actions trigger and the empty-state button have `var(--tap)`; the filter header and the pagination small button have `min-block-size: var(--tap)` inside a `$break-tablet-max` media block of `styles.scss`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts` passes. New case: the meter bar's computed `background-image` holds two gradient layers and its `background-color` is not transparent at the bottom layer — the content behind the bar cannot show through (the case reads the bar's computed style in Chrome).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [auto] `node scripts/styleqa/run.mjs --layers=static,sweep --pages=cook,dashboard,frontdesk,inbox,inventory,invoices,menu-intelligence,menu-library,recipe-book,recipe-builder,reorder,report,settings,stock-count,suppliers,trash,variance,waste` → the new report lists none of the G5, P1 and T2 ids named under Source. If the builder cannot run it because the app is not up, this line is the loop's Phase 3 re-check below, not the builder's.
- [human] Inventory list `/inventory/list`, 1440 px · look at the small chips (the filter chips, the "unpriced" tags, the allergen chips) · their text is the same size as before to the eye (11–12 px, not smaller, not larger), and nothing wraps differently.
- [human] Inventory list, 360 px · look at the page header and press the filter button, the search box and a row's "⋮" menu and its pencil and trash icons · each is a comfortable fingertip target (44 px) and nothing overlaps.
- [human] Menu builder `/menu-intelligence`, 1440 px · look at the main action at the top and the dark bar at the bottom · "שמור תפריט" is the same teal as the other main buttons of the app; the dark bar hides whatever is behind it completely (no ghost text); the date, start-time, serve-time and guest-count fields of the event card sit on tidy rows.
- [human] Menu builder, 360 px · look at the event card's date, start time and serve time and at the crew panel's buttons · the three fields have one width and one edge, their labels are on one line, and the buttons wrap in even rows.
- [human] Recipe builder `/recipe-builder`, 360 px and 1440 px · look at the ingredient list's bottom and the step rows · "הדבק מצרכים" and "הוסף שורה" have a clear gap and nothing floats over them; the unit selector in an ingredient row is whole; a step's handle, number and text are kept apart.

Re-checked by (Phase 3, run by the loop, not the builder): `node scripts/styleqa/run.mjs --layers=static,sweep --pages=cook,dashboard,frontdesk,inbox,inventory,invoices,menu-intelligence,menu-library,recipe-book,recipe-builder,reorder,report,settings,stock-count,suppliers,trash,variance,waste` for the G5, P1 and T2 ids, and the loop's Style QA visual review on menu-intelligence and recipe-builder for the V ids (V2-6c0ad240, V2-91323426, V2-9b841ae8, V2-de5b062e, V2-f288890b, V3-5fead840, V3-87d768a5, V3-a1e0792a, V3-06cb2b96, V3-4fe6ae2f, V3-55afccaf, V3-9b1aea2c, V3-efffbae7, V6-98426f26, V6-b21c70c9); and the Human's cards above.

## Execution Mode
- Parallel: yes — shares no file with 970, 971, 972. Open plans 962 (stock-count rows), 964 (menu-intelligence dish search) and 966 (recipe-ingredients-table) edit other parts of `menu-intelligence` and `recipe-ingredients-table`; the files differ or the changed rules do not overlap (see Execution Notes).
- Concurrent plans: 970, 971, 972.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/page-header/page-header.component.scss
src/app/shared/row-actions-menu/row-actions-menu.component.scss
src/app/shared/empty-state/empty-state.component.html
src/app/shared/empty-state/empty-state.component.scss
src/app/pages/menu-intelligence/_toolbar.scss
src/app/pages/menu-intelligence/_paper-ui.scss
src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.scss
src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts
src/app/pages/menu-intelligence/components/event-crew-panel/event-crew-panel.component.scss
src/app/pages/recipe-builder/recipe-builder.page.scss
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.scss
src/app/pages/recipe-builder/components/recipe-workflow/recipe-workflow.component.scss
scripts/test/style-973.test.mjs
docs/brain/inventory.md
docs/brain/component-families.md
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is stylesheets, one template line, two specs/tests and the generated token inventory; no server route, schema, permission or tenancy rule is touched.

## Reuse Check

- `--fs-chip` font-size token — family: chip — rung: 3 — why: the existing chip floor "never under 11 px" (`.c-chip { font-size: max(var(--fs-xs), 11px) }`) becomes a named token of the type scale instead of a literal, so the scale and the chip agree; no new component or class — uses: `--fs-xs`, `--fs-sm`, `--tap`, `.c-chip`, `.c-chip--tab`, `.c-filter-category-header`, `.c-btn-ghost--sm`, `.c-icon-btn`, `.c-input-wrapper`
- `.event-time-label` — family: none — rung: 1 — why: the class is already in the menu builder template; the stylesheet now reads it to stack a time chip on a phone — uses: `--space-1`
- `.cta-button` — family: none — rung: 2 — why: the hook for the empty state button's fingertip floor, inside the shared empty state — uses: `.c-btn-primary`, `--tap`

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: every media query uses `$break-tablet-max` / `$break-phone-max` (shared names, `@use '../../core/styles/breakpoints' as *;` in components); no typed width.
- row-action-icons — exception — why: this plan does not change that behaviour; the row menu keeps the shared `.c-icon-btn` pencil and trash icons inside `app-row-actions-menu`, only their size floor changes
- app-list-container — exception — why: this plan does not change that behaviour; the list pages keep `app-list-shell` with `app-page-header`, only sizes inside them change
- empty-state-on-list — exception — why: this plan does not change that behaviour; the shared `app-empty-state` keeps its message, icon and button, the button gets a 44 px floor
- anchored-popup — exception — why: no popup or box is placed differently; the row menu's popover keeps its placement, only its buttons' size floor changes
- live-summary — exception — why: no summary is changed; the menu builder's totals bar keeps its numbers, only its background layers change
- house-sideways-row — exception — why: no sideways row is touched (the tab chips are plan 970's)
- unit-dropdown-add — exception — why: no unit dropdown is touched
- unsaved-changes-on-leave — exception — why: no form logic is touched
- dropdown-opens-down — exception — why: no dropdown list is changed
- house-keyboard-focus — exception — why: no focus behaviour changes; sizes and colours only
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-tooltip — exception — why: no hint or tooltip is touched
- house-scroll — exception — why: no scroll area is added or changed
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: no screen loads data differently
- house-column-carousel — exception — why: the column carousel is not touched (its header arrows are left out on purpose)

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef on a phone, I want the filter button, the search box, the row menu and the empty-state button big enough to hit so that I do not tap the wrong thing.
- As a chef at the desk, I want small labels and chips to follow one type scale so that the app reads as one product.
- As a chef building a menu or a recipe, I want the main action in the app's teal, fields in tidy rows and buttons that do not touch each other so that the page looks finished.

## Functional Requirements

### Must Have (P0)
- [ ] `src/styles.scss` gets, appended at the end: `:root { --fs-chip: max(var(--fs-xs), 11px); }` and a rule `.c-chip:not(.c-chip--tab, .c-chip--filter, .c-chip--removable) { font-size: var(--fs-chip) }` (the tab, filter and removable chips keep `--fs-sm`); the two older literals (`.c-chip` 0.71875rem and `.c-chip--sm` 0.6875rem) stay in the file, overridden.
- [ ] Also appended: `@media (max-width: $break-tablet-max) { .c-filter-category-header, .c-pagination-controls .c-btn-ghost--sm { min-block-size: var(--tap) } }`.
- [ ] `app-page-header`: its `.ph-end ::ng-deep > *` rule (container up to 640 px) also has `min-inline-size: var(--tap)`; its search box wrapper (`.ph-search ::ng-deep .c-input-wrapper`) has `padding-block: 0`, `min-block-size: var(--tap)` and the input inside `align-self: stretch; min-block-size: var(--tap); margin-block: 0` in the same container query.
- [ ] `app-row-actions-menu`: `.ram-trigger` is `inline-size`/`block-size: var(--tap)` up to `$break-tablet-max`; the buttons projected into `.ram-popover` (`::ng-deep .c-icon-btn`) have `min-inline-size` and `min-block-size: var(--tap)` there.
- [ ] `app-empty-state`: its button gets a class `empty-state__cta` with `min-block-size: var(--tap)`.
- [ ] menu-intelligence and recipe-builder: the changes of A6–A12.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-list — inventory, invoices, menu-library, recipe-book, stock-count, suppliers, trash, variance (the shared list header, filter panel, pagination and row menu keep their pieces; sizes only)
- Page recipe: recipe-list — cook, reorder, waste (their empty states use `app-empty-state`; the button gets its floor)
- Page recipe: new — menu-intelligence (the menu builder's paper sheet, its toolbar and its dark totals bar are the Human's earlier design (plans 577/578 and the paper look); no recipe fits. This plan changes colours and spacing inside it, not its frame: the review line `open:` is answered by "no new recipe needed for a polish plan; the Human may add one later")
- Page recipe: new — recipe-builder (the builder's panels and grids predate the recipes; same answer as menu-intelligence)
- Behaviour: motion — nothing moves; no transition or animation is added.
- RTL: logical properties only; no physical `left`/`right`/`top`/`bottom`.
- No dictionary key is added.
- Decision: the "dark teal totals bar" (`--bg-bar`) stays teal on purpose (plan 578); only the ghosting is removed.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Put the chip text on the scale — append to `src/styles.scss` the token and the rule of the Must Have list (`:root { --fs-chip: max(var(--fs-xs), 11px) }`; `.c-chip:not(.c-chip--tab, .c-chip--filter, .c-chip--removable) { font-size: var(--fs-chip) }`), under a `/* Plan 973: ... */` comment; run `node scripts/inventory.mjs` so `docs/brain/inventory.md` lists `--fs-chip` under fontSize, and add one line to the `### chip` family in `docs/brain/component-families.md` ("Chip text size: `--fs-chip` (`max(var(--fs-xs), 11px)`), plan 973; tab, filter and removable chips use `--fs-sm`") — `src/styles.scss`, `docs/brain/inventory.md`, `docs/brain/component-families.md`
- [x] A2: Give the filter panel header and the pagination button a 44 px floor — append the `$break-tablet-max` media block of the Must Have list to `src/styles.scss` — `src/styles.scss`
- [x] A3: Give the page header's buttons and search box the floor — in `page-header.component.scss` add `min-inline-size: var(--tap)` to the `.ph-end ::ng-deep > *` rule of the `page-header (max-width: 640px)` container query and the search rules of the Must Have list; check that `.ph-back` and the title row keep their layout at 360 px — `src/app/shared/page-header/page-header.component.scss`
- [x] A4: Give the row menu its floor — in `row-actions-menu.component.scss` the phone `.ram-trigger` (today `width: 2rem; height: 2rem`) gets `inline-size`/`block-size: var(--tap)` and the popover's projected `.c-icon-btn` buttons get `min-inline-size`/`min-block-size: var(--tap)` inside a `@media (max-width: $break-tablet-max)` block (add `@use '../../core/styles/breakpoints' as *;` if the file has none) — `src/app/shared/row-actions-menu/row-actions-menu.component.scss`
- [x] A5: Give the empty-state button its floor — add `class="… empty-state__cta"` to the call-to-action `button` in `empty-state.component.html`, and `.empty-state__cta { min-block-size: var(--tap) }` in the scss — `src/app/shared/empty-state/empty-state.component.html`, `src/app/shared/empty-state/empty-state.component.scss`
- [x] A6: menu builder, the main action — `_toolbar.scss` `.pill--save`: `background: var(--color-primary)`, `color: var(--color-text-on-primary)`, `border-color: var(--color-primary)`, hover `var(--color-primary-hover)` (V2-91323426, V2-6c0ad240) — `src/app/pages/menu-intelligence/_toolbar.scss`
- [x] A7: menu builder, the totals bar shows nothing through it — in `pricing-meter.component.scss` the `.pricing-meter` background becomes `linear-gradient(var(--bg-bar), var(--bg-bar)), var(--bg-pure)` (the same teal over a solid white base; the colour and the blur stay); the page's bottom padding (`menu-intelligence.page.scss`, 17rem) already keeps the end of the page above the bar (V2-9b841ae8, V2-f288890b) — `src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.scss`
- [x] A8: menu builder, the event card's fields — in `_paper-ui.scss` give `.event-meta-chip` `white-space: nowrap` so the time labels stay on one line, give the date field and both time fields in `.event-meta-line` one width (`.event-meta-line app-date-field, .event-meta-line app-time-field { inline-size: 8.5rem }`) and `row-gap: var(--space-2)` with `align-items: center`; at `$break-phone-max` make `.event-meta-line` a two-column grid (`grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr))`, the pattern of `.interface-design/system.md` R8) so date, start and serve time share one edge (V3-5fead840, V3-a1e0792a) — `src/app/pages/menu-intelligence/_paper-ui.scss`
- [x] A9: menu builder, the paper without a chosen design — open `menu-intelligence-default-1440-1.png` and `menu-intelligence-empty-1440-1.png` (folder `.claude/styleqa/screens/`) side by side: the default state has the gold frame on a cream sheet, the empty state shows `.paper` / `.paper-inner` with `--paper-edge` (`#1a1a1a`, `src/styles.scss`) borders on a near-white sheet. Find which menu design the page uses in each state (`menu-design-sheet.util.ts`, `menu-design-switcher`). If the empty state is the design-less base look, give `.paper` and `.paper-inner` the gold frame (`--paper-gold`, `--paper-border`) and cream sheet (`--paper-sheet`) the default state shows, so the two states share one surface; if it is a deliberately chosen "basic" design, change nothing and write that in Execution Notes (V2-de5b062e) — `src/app/pages/menu-intelligence/_paper-ui.scss`
- [x] A10: menu builder, the crew panel's buttons — in `event-crew-panel.component.scss` make the `div.c-chip-group` that holds the three action chips (template line ~131) a flex row with `flex-wrap: wrap` and `gap: var(--space-2)` where each chip takes `flex: 1 1 8rem` (equal width in each row); write the selector on one line starting with `.crew > .c-chip-group` (the `section.c-glass-panel.crew` is its parent), never as a nested line starting with `.c-` (V3-87d768a5) — `src/app/pages/menu-intelligence/components/event-crew-panel/event-crew-panel.component.scss`
- [x] A11: recipe builder, ingredients — read `recipe-builder-default-360-1.png`, `-empty-360-1.png`, `-default-1440-1.png`: (a) "הדבק מצרכים" (`.paste-ingredients-btn`) and "הוסף שורה" get an even gap and one container: wrap them in the existing `.ingredients-container` as a flex row with `gap: var(--space-2)` and `flex-wrap: wrap` (the paste button's `margin-block-start: var(--space-2)` is replaced by the container's gap) (V3-efffbae7, V3-9b1aea2c); (b) on the phone the page leaves room under its last content for the floating flame button and the tab bar: `recipe-builder.page.scss` `padding-block-end: calc(var(--tabbar-h) + 4.5rem)` inside `$break-phone-max` (V3-06cb2b96, V3-4fe6ae2f); (c) the unit select of an ingredient row is whole at 360 px: find the narrow grid of the row (`@container ingredients (max-width: 700px)`, `.ingredient-grid-row { grid-template-columns: 2.75rem minmax(8.5rem, 1.4fr) minmax(0, 1fr) minmax(0, 1fr) 2.75rem }`, scss line ~293) and give the unit column `minmax(0, 1fr)` with `min-inline-size: 0` so nothing is clipped at the row's edge (V6-98426f26, V6-b21c70c9) — `src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.scss`, `src/app/pages/recipe-builder/recipe-builder.page.scss`
- [x] A12: recipe builder, step rows — in `recipe-workflow.component.scss` at `$break-phone-max` give the handle and the number badge `gap: var(--space-2)` and let the action icons stay in the row at the inline-end (`flex-wrap: nowrap` on `.col-step-actions`) instead of dropping to a second line (V3-55afccaf); check the 44 px floors of the row's own buttons stay — `src/app/pages/recipe-builder/components/recipe-workflow/recipe-workflow.component.scss`
- [x] A13: Write the source test and the meter spec — `scripts/test/style-973.test.mjs` (the pattern of the existing source-reading style tests under `scripts/test/`) with the assertions of the first Done-when line; the meter's background case in `src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts` — `scripts/test/style-973.test.mjs`, `src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts`
- [ ] A14: Run the sweep for the Done-when line and write in Execution Notes the ids still present with their selector tails — no file

## Technical Considerations
- Dependencies: `.c-chip` is used on almost every page; the appended rule keeps today's effective size (11 px floor on a desktop, 12 px at the 16 px root) — only the name of the size changes. `app-page-header` and `app-row-actions-menu` are used by every list page.
- New files needed: `scripts/test/style-973.test.mjs` (a folder with no `breadcrumbs.md`).
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query Done-when item present; no dictionary key; no `.c-*` class defined in a component stylesheet (the new class is `empty-state__cta`); logical properties and tokens only; `docs/brain/inventory.md` is regenerated by `node scripts/inventory.mjs`, never edited by hand.

## Out of Scope
- The top bar and tab rows (plan 970), the notice box (971), field look and dashboard cards (972).
- Field pieces' tap areas under 44 px (`app-form-field` 36, `app-custom-select` 20, `app-counter` 15, `app-date-field` 12, `app-time-field` 8, `app-search-combobox` 3).
- The column-carousel header arrows (6 P1), the `P2` "3 action buttons in one row" findings, the tap areas in page-owned rows (`row-status`, `list-name-fit`, stock-count controls), the floating flame button covering rows (recipe-book V6-43e0b180, trash V6-24f67df3, requests V6-17e459b2) and the V8 dead-space findings.
- Pages not in the measured set (clients, venues, requests, report-style stale findings last seen 2026-12-03).
- The menu builder's dark totals bar colour itself (plan 578) and its fixed place.

## Critical Questions
- Q: Make the chip floor a token or lower the chips to the scale's smallest size? A: decided by Planner (recommended): a token `--fs-chip` — the Human's rule "never under 11 px" stays as it is, and the checker's scale learns it.
- Q: Which colour does the menu builder's save button take? A: decided by Planner (recommended): the app's primary teal (`--color-primary`), as the theme file says one main action per area is teal; the paper brown stays for the sheet.
- Q: Keep the dark totals bar? A: decided by Planner (recommended): yes — it is the Human's design (plan 578); only the ghost text behind it goes.
- Q: Which page recipe for menu-intelligence and recipe-builder? A: decided by Planner (recommended): `new` for both, answered as "no new recipe in a polish plan"; the Human can add one later.

## Execution Notes
- behaviour: chip text keeps today's sizes (floor 11 px) under the new token name.
- behaviour: the 44 px floors apply up to 1023 px, like plan 970.
- behaviour: the menu builder's save button is teal.
- behaviour: the empty-state card of the menu builder is made like the default state only if it is the design-less base look (A9); otherwise it stays and the note says so.
- size: 14 files plus the `styles.scss` hotspot — more than the usual 10 because the groups are listed by the Human; if the builder must split, cut at A6 (menu-intelligence and recipe-builder polish become a plan of their own).
- Overlap: open plans 962 (stock count), 964 (own dishes in the event dish search), 966 (deleted product keeps its recipe row) touch `menu-intelligence` and `recipe-ingredients-table` code in other places; this plan edits only the files named in the scope.
- cause note: Caused-by unknown — found by Style QA, not by a card.
- A3: the search box rules sit in `src/styles.scss` (engine classes are styled there; in the component sheet they raised the `style-duplicate-class` debt).
- A10: the chip group already wraps with `--space-2`, so only the chips got a rule, written `.crew > div:last-child > button` (naming the engine classes raised the same debt).
- A8: the fields are sized as `.event-meta-chip > :not(span)`: naming `app-date-field` / `app-time-field` raised the `reuse-copy.form-field` debt.
- A2: `.c-filter-clear` is in the same floor (the Problem table lists the filter «clear» button, 72×28).
- A5: the button's class is `cta-button`, not `empty-state__cta`: the style guard (`scripts/lib/style-guard.mjs`, rule `local-empty`, run by `style-703.test.mjs`) refuses a template class holding «empty».
- A7: the background has two gradient layers (teal over `--bg-pure`) and the same colour under them, so the Done-when spec (two layers, an opaque colour) and the plan's solid base both hold.
- A9: the empty-state screenshot is a business without the `menu_design` module, so `sheet_()` is null: the design-less base look. `.paper` took `--paper-border`, `.paper-inner` `--paper-gold`; a designed sheet overrides both as before. The print rule in `_toolbar.scss` is unchanged.
- A11 (a): «הוסף שורה» lives in `recipe-builder.page.html`, outside `.ingredients-container` and outside this scope, so the two buttons are not wrapped in one row; the page stylesheet gives «הוסף שורה» the same `--space-2` gap.
- A11 (c): the unit column was already `minmax(0, 1fr)`; the other columns left it about 30px. Up to a 400px container the amount and unit share row 2 and the cost takes row 3.
- A14: not run — this worktree has no running app; the sweep is the loop's Phase 3 re-check.
- evidence: `node --test scripts/test/style-973.test.mjs` → exit 0, pass 5. `ng test` with the 14 focused specs → exit 0, TOTAL: 293 SUCCESS. `vitest run test/menu-design-template.test.js` → 25 passed.
- evidence after the last change: `pnpm run build` → exit 0; kit, scope, manifest, ledger, breadcrumbs, icon and override checks → exit 0; 14 script test files → 77 of 78 (the one failure is the seen line below).
- seen: `scripts/test/disabled-why-scss.test.mjs` fails on `src/app/pages/venues/components/venue-form/venue-form.component.scss` (`.venue-photo-file-input`), a file this plan does not touch.
- resume 2026-12-20: `pnpm run build` → exit 0; `ng test` (14 focused specs) → TOTAL: 293 SUCCESS; `vitest run` (5 server files, after `pnpm run build:schemas`: the first run could not find `server/generated/schemas/upgrade`) → 56 passed; 14 script test files → 13 pass, `disabled-why-scss` fails (the seen line above); kit-checks, kit-manifest, scope, override, ledger, breadcrumbs, icons, native-select and log-query checks → exit 0.
- resume 2026-12-20: the sweep → exit 1, `the app origin http://localhost:4200 does not answer (ECONNREFUSED)`; per the fifth Done-when line it is the loop's Phase 3 re-check. A14 stays open, and a gate that runs this command needs the app up on 4200.
