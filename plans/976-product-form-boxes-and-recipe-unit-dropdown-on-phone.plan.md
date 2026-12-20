# Plan 976 — The product form's waste box and option tiles lay out as asked, and the recipe row's unit dropdown keeps its outline and never covers the cost on a phone

Status: draft
Track: fix
Depends-on: none
Caused-by: 972, 973
Snapshot: a51113b5
Source: Human card feedback 2026-12-20 (run 4c cards)

## Problem Statement

Two findings from the Human's cards of run 4c. Plan 972 (the field look of the product form) caused the first, plan 973 (the recipe ingredients table on a narrow card) the second.

**(a) The product form** (`src/app/pages/inventory/components/product-form/product-form.component.scss`, markup in `product-form.component.html`):
- `.two-col-grid` (used twice: the waste and yield box at html line ~370, and the supplier-and-barcode pair `.unit-extra-grid` of a purchase unit at line ~246) is `display: grid; grid-template-columns: 1fr 1fr`. The Human wants the waste and yield boxes without that two-column template.
- The two boxes inside it, `.product-field.yield-logic`, are `display: grid; grid-template-rows: repeat(auto-fit, minmax(24px, 1fr)); place-content: center`. The Human wants `display: grid; place-content: center` only.
- `.product-field` (`display: flex; flex-direction: column; gap: var(--space-2)`) keeps its gap everywhere except inside `.two-col-grid`.
- The optional-fields section `.form-section.form-section--optional` is five tiles wide (`repeat(5, minmax(0, 1fr))`, plan 604) and two wide on a phone (`$break-phone-max`); on the narrowest phones it must be one tile wide.

**(b) The recipe builder on a phone.** In `recipe-ingredients-table.component.html` each ingredient row's unit box is `<app-custom-select class="grid-select" variant="chip" [typeToFilter]="true">` in `.col-unit`. The Human reports on a phone: it "has lost its outline and covers the price/cost".
What the code shows (read on `a51113b5`):
- Plan 973 (commit `d8aeda17`, later `7b844d84`) ends the stylesheet with `@container ingredients (width <= 400px)` which moves `.col-quantity` to columns 1–2 and `.col-unit` to columns 3–5 of the row's grid, and `.col-cost` to its own row 3. The grid it inherits from the card block (`@container ingredients (max-width: 700px)`) is `2.75rem minmax(8.5rem, 1.4fr) minmax(0, 1fr) minmax(0, 1fr) 2.75rem` with `column-gap: var(--space-3)`: in a 320 px card the two fixed 2.75rem columns plus the 8.5rem minimum leave about 24 px for the two `1fr` columns together, so the unit's cell (columns 3–5) is about 80 px wide, a chip select (`width: fit-content`, its input sized by `chipInputSize_()`) wider than that cell, so in the narrowest rows the unit box overflows its cell and crowds the amount box and the cost line under it. Row 3 is an implicit row (`grid-template-rows: auto auto` names only two), so the cost's place depends on the auto rows.
- The outline: since plan 817 the select's own trigger is `border: 1px solid var(--field-edge, var(--border-default))`, but the table overrides it twice with `border: none`: `.grid-select { border: none; outline: none; background-color: var(--bg-pure); padding: var(--space-2) }` on the host and `:host ::ng-deep .col-unit .custom-select-trigger { background-color: var(--bg-pure); border: none }` (specificity 0,3,0 beats the trigger's own 0,2,0). Both rules date from March 2026; nothing in plan 973 adds an outline back. The white fill of the host plus the white trigger inside it, on the row's glass background, is a borderless white box with a second padded white box around it. This is the likely reason there is "no outline" to the eye.
- Plan 972 did not touch `custom-select` (its diff touched chip-search-dropdown, product-form, dashboard-overview and equipment-form only), so the cause is in the table's stylesheet (and, if a measurement says so, the select's own).

The first task of (b) is to measure, in a spec, which of these is the cause at each width, before changing the layout.

## Goals & Success Criteria

Goal: **(a)** the product form's waste and yield boxes, and its optional tiles, lay out as the Human specified; **(b)** the recipe row's unit dropdown has a visible outline at rest and on focus, never covers or touches the cost or the amount, and never leaves its row, at every phone width.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/product-form/product-form.component.spec.ts` passes. New cases (the waste box is expanded first): (1) `.two-col-grid` that holds the waste and yield boxes computes `display: grid` and exactly one column track; (2) each `.product-field.yield-logic` there computes `display: grid`, `place-content: center`, and no explicit row template (`grid-template-rows: none`); (3) a `.product-field` inside that `.two-col-grid` has a row gap of 0, while one outside it (the collapsible supplier field) keeps `var(--space-2)`; (4) the `.two-col-grid.unit-extra-grid` of a purchase unit (with "suppliers and barcode" ticked) still has two column tracks when the window is 600 px or wider (otherwise the case ends `pending` with that reason); (5) `.form-section--optional` has one column track when `window.matchMedia('(max-width: 389px)')` matches, and more than one when it does not (the case asserts whichever holds for the window it runs in).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts` passes. New describe "unit dropdown on a phone (plan 976)": a row rendered with the host set to each of the inline sizes 280, 320, 360, 390, 400, 401, 520 and 700 px (the existing plan 812 case shows how: `host.style.inlineSize`, `display: block`, `detectChanges`) satisfies, by `getBoundingClientRect()` (1 px tolerance): the unit trigger (`.col-unit .custom-select-trigger`) lies fully inside its row's box on the inline axis; the trigger's box does not intersect the box of `.col-cost`, nor `.col-quantity`'s box; the trigger computes a border of at least 1 px, style `solid`, whose colour is not transparent and equals `var(--border-default)` (read with a probe element, as the plan 972 case of the product form spec does); after focusing the unit input the border colour equals `var(--border-focus)` and a box shadow is set.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [human] Product form `/inventory/add`, 1440 px · tick the box «לוגיקת פחת וניצולת» open · the two boxes «אחוז פחת» and «מקדם ניצולת» sit one under the other, each as wide as the form, with its label, number box and help line close together and centred in the box.
- [human] Product form `/inventory/add`, 375 px · look at the row of option tiles under the purchase part (supplier, allergens, waste/yield, minimum stock, expiry…) · the tiles sit one per row, full width; at 800 px they sit side by side as before.
- [human] Recipe builder, a recipe with three ingredient rows, 360 px · look at the row of any ingredient · the unit box (for example «גרם») has a thin visible outline, the amount box is next to it or above it, the cost is on its own line under them and nothing overlaps; tap the unit box · its outline turns the focus colour.
- [human] Same recipe, 320 px · the same row · the unit box stays inside the card and still does not cover the amount or the cost.

Re-checked by: the Human's cards above (re-sent after the run).

## Execution Mode
- Parallel: yes with 974 and 975; no with 977 (both edit the recipe ingredients table's spec): plan 977 lists `Depends-on: 976`.
- Concurrent plans: 974, 975.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/inventory/components/product-form/product-form.component.scss
src/app/pages/inventory/components/product-form/product-form.component.spec.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.scss
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts
src/app/shared/custom-select/custom-select.component.scss
src/app/shared/custom-select/custom-select.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is two page-component stylesheets with their specs and, only if a measurement shows the cause there, the select's own stylesheet and spec; no server route, schema, permission or tenancy rule is touched.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. The unit box stays the shared `app-custom-select` (family `search-combobox`'s "pick one value of a short fixed list" entry in `docs/brain/component-families.md`); the form pieces stay `.product-field` / `app-form-field`. uses: `--space-*`, `--border-default`, `--border-focus`, `--shadow-focus`, `--bg-pure`, `$break-phone-small-max`, `$break-phone-max`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: the 375 px rule uses `$break-phone-small-max` (389 px, the small-phone step; 375 lies inside it) from `src/app/core/styles/_breakpoints.scss`, already `@use`d in `product-form.component.scss`; the table keeps its container queries (a width of the card, not of the screen) and adds no `@media` width.
- unsaved-changes-on-leave — exception — why: no form logic is touched; the product form keeps its guard, only the layout of two boxes and the option tiles changes
- unit-dropdown-add — exception — why: the unit box keeps its add-unit option unchanged (`addNewValue`, `allowTypedAdd` in the template are not touched); only its look and place change
- dropdown-opens-down — exception — why: no list placement is changed; the unit box's list opens as before
- house-keyboard-focus — exception — why: the focus ring stays the select's own (`border-color: var(--border-focus)` and `--shadow-focus`); no focus behaviour changes
- confirm-destructive-action — exception — why: nothing is deleted or removed
- deleted-product-keeps-recipe-row — exception — why: no product or recipe data is touched; the removed-product row look is unchanged
- loading-and-error-states — exception — why: no screen loads data here; layout only
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-tooltip — exception — why: no hint or tooltip is touched
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: nothing scrolls in a new way
- empty-state-on-list — exception — why: no list is touched
- app-list-container — exception — why: no list page is touched
- row-action-icons — exception — why: the row's trash button is unchanged
- anchored-popup — exception — why: no floating box is placed differently

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef filling in a product, I want the waste and yield boxes and the optional tiles to fit my screen so that I can fill them in without hunting.
- As a chef on my phone building a recipe, I want to see which unit a line has and what it costs, with nothing covering anything, so that I can trust the numbers.

## Functional Requirements

### Must Have (P0)
- [x] (a) `.two-col-grid` keeps `display: grid` and `gap: var(--space-4)` and no longer sets `grid-template-columns` (the waste and yield boxes stack in one column).
- [x] (a) `.unit-extra-grid` keeps its two columns by its own rule (`grid-template-columns: 1fr 1fr`; one column on a phone as today), so the suppliers-and-barcode pair of a purchase unit does not change (see Critical Questions).
- [x] (a) `.product-field.yield-logic` is `display: grid; place-content: center` with no `grid-template-rows`.
- [x] (a) `.product-field` inside `.two-col-grid` has `gap: 0`; every other `.product-field` keeps `gap: var(--space-2)`.
- [x] (a) At `$break-phone-small-max` and below `.form-container .form-section.form-section--optional` is `grid-template-columns: repeat(1, minmax(0, 1fr))`, placed after the phone two-column rule so it wins.
- [x] (b) The unit box has a 1 px `var(--border-default)` outline at rest and `var(--border-focus)` with `var(--shadow-focus)` on focus, in every row width; the two `border: none` overrides in the table's stylesheet are removed or replaced, and the host `.grid-select` no longer draws a second box around the trigger.
- [x] (b) At every card width from 280 px to 700 px the unit box lies inside its row and its box does not meet the amount's or the cost's box.

### Should Have (P1)
- [x] (b) The narrow layout keeps the same three groups as plan 973 made (name row; amount and unit row; cost row) so the row reads the same way, with column tracks that never starve (see A5).

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-form — product form (`/inventory/add`, `/inventory/edit/:id`); recipe-form — recipe builder (the ingredients table is a section of it). Neither frame changes: only the inside layout of one box, the option tiles and one narrow row.
- RTL: logical properties only (`grid-column`, `inline-size`, `gap`, `padding-inline`); no physical property.
- The waste and yield help lines (`waste_percent_help_text`, `yield_factor_help_text`) stay inside their boxes.
- No dictionary key is added.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Take the two-column template off the product form's grid pair and keep the supplier pair as it was — in `product-form.component.scss` delete `grid-template-columns: 1fr 1fr` from `.two-col-grid`, add `grid-template-columns: 1fr 1fr` to the later `.unit-extra-grid` rule (the phone block that sets `.two-col-grid { grid-template-columns: 1fr }` still wins on a phone because it comes later), and leave the phone line itself — `src/app/pages/inventory/components/product-form/product-form.component.scss`
- [x] A2: Lay the two yield boxes out as asked — in the same file delete `grid-template-rows: repeat(auto-fit, minmax(24px, 1fr))` from `.product-field { &.yield-logic { … } }` (it stays `display: grid; place-content: center`), and add `.form-container .two-col-grid .product-field { gap: 0 }` after the base `.product-field` rule — `src/app/pages/inventory/components/product-form/product-form.component.scss`
- [x] A3: Make the option tiles one per row on the narrowest phones — after the existing `@media (max-width: $break-phone-max)` block that makes the tiles two wide, add `@media (max-width: $break-phone-small-max)` with `.form-container .form-section.form-section--optional { grid-template-columns: repeat(1, minmax(0, 1fr)) }` and a comment: the Human asked for 375 px, which lies inside the small-phone step (389 px), the nearest of the shared widths; no typed width — `src/app/pages/inventory/components/product-form/product-form.component.scss`
- [x] A4: Prove the form layout — add the five cases of the Done-when to the product form spec (expand the waste box first; a case that depends on the window's width asserts the side that holds, or ends `pending` with its reason) — `src/app/pages/inventory/components/product-form/product-form.component.spec.ts`
- [x] A5: Measure the recipe row before changing it — write the "unit dropdown on a phone (plan 976)" describe first (widths 280, 320, 360, 390, 400, 401, 520, 700; assertions in the Done-when); run it and note in Execution Notes which assertions fail on the current code (the expected ones: the border at rest, and the unit box against its neighbours at 320 px) — `src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts`
- [x] A6: Give the unit box its outline back — in `recipe-ingredients-table.component.scss` remove `border: none` and `outline: none` from `.grid-select` and `border: none` from `:host ::ng-deep .col-unit .custom-select-trigger`; the trigger keeps `background-color: var(--bg-pure)` and the select's own rest and focus border (`1px solid var(--border-default)`, `var(--border-focus)` and `var(--shadow-focus)` on focus); the host `.grid-select` takes no background of its own (`background: transparent`), so there is one box, not a box in a box; keep its padding unless the A5 measurement shows the row's height changed on a desktop table — `src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.scss`
- [x] A7: Replace the plan 973 narrow block with a layout that cannot starve or overlap — in the same stylesheet, in `@container ingredients (width <= 400px)` set the row's own tracks `grid-template-columns: 2.75rem minmax(0, 1fr) minmax(0, 1fr) 2.75rem` and `grid-template-rows: auto auto auto` (no 8.5rem minimum: that is what starves the two `1fr` columns), keep `.col-name` on columns 2–4 of row 1 and `.col-actions` on column 4 of row 1, put `.col-quantity` on row 2 columns 1–2 and `.col-unit` on row 2 columns 3–4, `.col-cost` on row 3 columns 1–4, give `.col-unit` and its `.grid-select` `min-inline-size: 0; inline-size: 100%` and let the chip trigger fill its cell (`.col-unit .custom-select-wrap--chip { inline-size: 100% }` through the table's existing `::ng-deep` rule), and add a plain comment naming plan 976. If the A5 measurement points to the select's own sizing (the chip's `width: fit-content` and its input `size`) instead, fix it in `custom-select.component.scss` for any narrow cell and keep its public look — `src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.scss`, `src/app/shared/custom-select/custom-select.component.scss`
- [x] A8: Re-run the A5 describe until it is green at all eight widths, and run the whole table spec and the custom-select spec so nothing else moved; a change in `custom-select.component.scss` needs one case in the select's spec that holds the new behaviour — `src/app/shared/custom-select/custom-select.component.spec.ts`
- [x] A9: Run build and lint and write the evidence into Execution Notes — no file

## Technical Considerations
- Dependencies: `app-custom-select` (`src/app/shared/custom-select/`), `app-form-field`; container query `ingredients` on `.ingredients-container` (`container-type: inline-size`, plan 348).
- The table's media-free container queries stay as they are (they follow the card's width, which is what the unit box needs); the cards stay one card per ingredient (`@container ingredients (max-width: 700px)` is not touched).
- A change in `custom-select.component.scss` is used app-wide (filters, forms, the header's business switcher): it is allowed only for a defect that shows in any narrow cell, and it must keep the rest and focus look the other screens have.
- New files needed: none.
- Model changes: none. Backend / API: none. Auth and validation: none. Security surface: none. Data / migration: none.
- Project checks: logical properties and tokens only; no typed width in an `@media`; no dictionary key.

## Out of Scope
- The product form's other sections, the option tiles' content and their open/close behaviour.
- The ingredients table at desktop and tablet widths (above 700 px the grid is the plain seven-column table) and its action row (plan 977).
- The unit list, its add-unit popup and the dropdown list's placement (unchanged).

## Critical Questions
- Q: Removing `grid-template-columns: 1fr 1fr` from `.two-col-grid` would also stack the suppliers and barcode pair (`.two-col-grid.unit-extra-grid`) of a purchase unit, which plan 888 lines up side by side. Keep that pair two wide? A: decided by Planner (recommended): yes — the Human's change names the waste and yield boxes; the pair keeps its own `grid-template-columns: 1fr 1fr` through `.unit-extra-grid`, one column on a phone as today.
- Q: The Human wrote "max-width 375px". The shared breakpoint set has no 375 step. A: decided by Planner (recommended): use `$break-phone-small-max` (up to 389 px); every phone from 376 to 389 px also gets one tile per row. A literal 375 would break the one-breakpoint-set default and its lint.
- Q: Where is the cause of the missing outline and the overlap? A: decided by Planner (recommended): not provable from the code alone, so the first task is a measuring spec (A5); the table's own `border: none` rules and the starved `1fr` tracks of the 973 block are the two candidates, and both are fixed. The select's own stylesheet is in scope only if a measurement points there.
- Q: Which layout for a row under 400 px? A: decided by Planner (recommended): three groups kept from plan 973 (name; amount and unit; cost) on a four-track grid without the 8.5rem minimum, because the minimum is what leaves the unit's cell about 80 px wide at 320 px.

## Execution Notes
- behaviour: the waste and yield boxes stack in one column on every width (no template means one column).
- behaviour: the suppliers-and-barcode pair keeps two columns (its own rule), one on a phone.
- behaviour: one option tile per row up to 389 px (not 375 px exactly).
- behaviour: the recipe row's unit box gets a visible 1 px outline at rest, the focus colour on focus, on every width of the table (desktop and tablet rows too, because the override that hid it applied to every width).
- size: 6 files (2 stylesheets and 2 specs of pages, the select's stylesheet and spec only if needed).
- Overlap: plan 977 also edits the table's spec (and its html) — it runs after this one (`Depends-on: 976` there). The product form stylesheet and the table stylesheet are edited by no other open plan. Plans 972 and 973 are the causes (merged on the run branch).
- 973's layout moved the cost to its own row; the Human did not ask to move it back, so row 3 stays.
- 976 by hand (A5 measurement on the old code): all 8 widths failed — the unit trigger had border 0 / style none (the two `border: none` overrides) and at the narrowest widths it left its row (left edge -30 px against the row); overlap with the cost/amount was a symptom of the starved tracks.
- 976 by hand: besides the table stylesheet, `custom-select.component.scss` needed `.custom-select-trigger--input:focus-within` (the typeahead's focus is on the inner input, so the box never showed `--border-focus` / `--shadow-focus`); one case added to its spec.
- 976 by hand: the "no grid-template-rows" case reads the declared value from the stylesheet rules, because a grid's computed row template is its resolved tracks, never `none`.
- 976 by hand evidence: 3 specs (table, product form, custom-select) `TOTAL: 143 SUCCESS` (select spec alone `TOTAL: 25 SUCCESS` with the new case), `pnpm run build` ok (Output location printed), `pnpm run lint` 0 errors, 83 warnings.
