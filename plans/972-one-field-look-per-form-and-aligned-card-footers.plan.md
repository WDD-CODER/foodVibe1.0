# Plan 972 — Every field of a form looks the same, and the four dashboard cards end on one line

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 3cd25d87
Source: Style QA run 4 (2026-12-19), FINAL/styleqa-run4.md (V3-16655320, V3-09606f50, V3-61c2dfc6, V3-9afbaf7c, V2-7545bbf4, V2-d91b519e, V3-93779f5b, V3-cec40e14, V3-226ac5e5, V3-a96b2663, V3-e71c0d6c, P1-b5992049, P1-31ae8552, P1-7cdfcc16, P1-7ab0c560)

## Problem Statement

Style QA run 4 reviewed screenshots and found two kinds of "things on one page that should look alike but do not".

**1. Fields in one form with two looks.** The house look for a form field is the `.c-input` look: muted fill (`--bg-muted`), no border at rest, white with a teal border on focus
(`.interface-design/system.md`: "Inputs are filled (`--bg-muted`) with no visible border"; plan 817 "one field look per form": `app-form-field` sets `--field-fill`,
`--field-edge`, `--field-pad-block` and `app-custom-select` reads them, `src/app/shared/form-field/form-field.component.scss`, `src/app/shared/custom-select/custom-select.component.scss`).
- Product form, 4 findings (V3-16655320 at 360, V3-09606f50 at 360 empty, V3-61c2dfc6 and V3-9afbaf7c at 1440): "category is white with a thin border while the price and base-unit fields are pale grey-teal filled". Screenshot: `.claude/styleqa/screens/product-form-default-360-1.png`. Cause: the category field is `app-chip-search-dropdown` inside a hand-made `.product-field` (not `app-form-field`), and its box `.csd-box` hard-codes `background: var(--bg-glass)` and `border: 1px solid var(--border-default)` (`src/app/shared/chip-search-dropdown/chip-search-dropdown.component.scss`, plan 807 copied the older outlined select look and never learned plan 817's variables).
- Equipment form, 2 findings (V2-7545bbf4, V2-d91b519e, 375 and 1366): "quantity and notes use a grey filled look while name and category are white outlined". The screenshot (`equipment-form-default-375-1.png`) shows the cause is not two looks: the name field is the form's first field and has focus when the form opens (house rule: "the first field gets focus on open", recipe-form), so it is white with its teal ring; category is the grey select. Nothing to restyle; a card below checks the form at rest.
- Equipment form, 2 findings (V3-93779f5b, V3-cec40e14): "the two toggle buttons are stacked with a large uneven gap" — the scaling toggle (inside the scaling block, under its title and hint) and the consumable toggle ("פריט מתכלה") are two separate `c-chip-group` rows 24 px apart, far from each other with the scaling fields between.

**2. Dashboard cards whose footers do not line up.** The low-stock card has one more line (`kpi_low_stock_what` as `.c-stat-tile__note`), so in the grid row its divider and its "view inventory" button sit lower than the other three
(V3-226ac5e5 monthly-plan 1440, V3-a96b2663 restaurant-menu 1440, V3-e71c0d6c sales-import 1440; the same `app-dashboard-overview` shows on the dashboard page, and on these three when a module is not open). Each `article.c-stat-tile` is a grid whose rows stretch, so the extra note row spreads the free height differently
(`src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html`, `.kpi-foot`).
The same four tiles' footer buttons are 28 px high at 600 px (P1-b5992049 dashboard, P1-31ae8552 monthly-plan, P1-7cdfcc16 restaurant-menu, P1-7ab0c560 sales-import): the existing 44 px floor (`.kpi-link`) stops at `$break-phone-max` (599 px) but the checker's phone width includes 600 px.

## Goals & Success Criteria

Goal: in the product form every field (text, number, select, category box) has one look at rest and on focus; the equipment form shows its two toggles together; the four dashboard cards end on one line at every width, on all four pages that show them, and their footer buttons are at least 44 px high on a phone and a tablet.
Source findings: see Source ([styleqa-run4.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\styleqa-run4.md)).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/chip-search-dropdown/chip-search-dropdown.component.spec.ts` passes. New cases (real browser styles): inside a wrapper element that sets `--field-fill: rgb(241, 245, 249)`, `--field-edge: transparent` and `--field-pad-block: 0.625rem`, the `.csd-box` computed `background-color` is `rgb(241, 245, 249)` and its `border-top-color` is transparent; with no wrapper the box keeps today's look (`--bg-glass` fill and a `--border-default` border); a focused box (`:focus-within`) shows the focus border colour `--border-focus`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts` passes. New case (a 1200 px wide host, the low-stock count shown): the four `.kpi-foot` elements have the same `getBoundingClientRect().top` (within 1 px) and the four `article.kpi-tile` the same height.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/product-form/product-form.component.spec.ts` passes. New case: the form container's computed `--field-fill` is the muted fill and the category box's computed `background-color` equals that of the price field's wrapper `.c-input-wrapper`.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [auto] `node scripts/styleqa/run.mjs --layers=static,sweep --pages=dashboard,monthly-plan,restaurant-menu,sales-import,product-form,equipment-form` → the report lists none of P1-b5992049, P1-31ae8552, P1-7cdfcc16, P1-7ab0c560 (and no new L-finding on these pages). If the builder cannot run it because the app is not up, this line stays the loop's Phase 3 re-check below.
- [human] Product form, add (`/inventory/add`), 360 px and 1440 px · click outside every field so none is focused, then look at the name, category, price and base-unit fields · all four share one look: pale grey-teal fill, no visible border; click into the category box · it turns white with a teal border like the other fields do on focus.
- [human] Equipment form, add (`/inventory/equipment/add`), 375 px · click on empty space so no field is focused, then look at the name, category, quantity and notes boxes · all share one grey fill; the two toggles "פריט מתכלה" and "הפעל סקלה" sit close together as chips, not 50 px apart.
- [human] Dashboard (`/dashboard`), 1440 px · look at the four cards "סה"כ מוצרים", "סה"כ מתכונים/מנות", "מלאי נמוך", "מתכונים ממתינים" · their dashed divider lines and their buttons are on one straight line; the same on `/monthly-plan` and `/restaurant-menu/sales/import` when they show these cards.

Re-checked by (Phase 3, run by the loop, not the builder): `node scripts/styleqa/run.mjs --layers=static,sweep --pages=dashboard,monthly-plan,restaurant-menu,sales-import,product-form,equipment-form` for the P1 ids, and the loop's Style QA visual review on product-form, equipment-form, monthly-plan, restaurant-menu, sales-import for V3-16655320, V3-09606f50, V3-61c2dfc6, V3-9afbaf7c, V3-93779f5b, V3-cec40e14, V3-226ac5e5, V3-a96b2663, V3-e71c0d6c; V2-7545bbf4 and V2-d91b519e are expected to stay as a reviewer reading of the focus ring and are answered by the equipment card.

## Execution Mode
- Parallel: yes — shares no file with 970, 971, 973. Open plan 966 and the merged 945 touch `dashboard-overview` / `product-form` only in other places (see Execution Notes).
- Concurrent plans: 970, 971, 973.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/chip-search-dropdown/chip-search-dropdown.component.scss
src/app/shared/chip-search-dropdown/chip-search-dropdown.component.spec.ts
src/app/pages/inventory/components/product-form/product-form.component.scss
src/app/pages/inventory/components/product-form/product-form.component.spec.ts
src/app/pages/equipment/components/equipment-form/equipment-form.component.html
src/app/pages/equipment/components/equipment-form/equipment-form.component.scss
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.scss
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is stylesheets, two templates and specs of client pages and one shared dropdown; no server route, schema, permission or tenancy rule is touched.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the category box joins the existing one-field-look mechanism of plan 817 (the `--field-fill` / `--field-edge` / `--field-pad-block` variables of family `form-field`, `docs/brain/component-families.md`), and the dashboard tiles get one local class `kpi-tile` beside the existing `.c-stat-tile`. uses: `--field-fill`, `--field-edge`, `--field-pad-block`, `--bg-muted`, `--bg-glass`, `--border-default`, `--border-focus`, `--shadow-focus`, `--space-1`, `--space-2`, `--tap`, `.c-chip--toggle`, `.c-stat-tile`, `$break-tablet-max`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: the 44 px floor of `.kpi-link` uses the shared `$break-tablet-max` already imported in `dashboard-overview.component.scss`; no typed width.
- hints-in-tooltips — exception — why: no hint is added or changed
- dropdown-opens-down — exception — why: no dropdown list is changed; only the look of the closed category box (its list opens as before)
- unsaved-changes-on-leave — exception — why: no form logic, route or guard changes; only the look of existing fields and the order of two toggles
- empty-state-on-list — exception — why: no list or empty state is touched
- unit-dropdown-add — exception — why: no unit dropdown is touched
- app-list-container — exception — why: no list page is touched
- row-action-icons — exception — why: no list row action is touched
- house-keyboard-focus — exception — why: markup order of the two equipment toggles changes but no control gains or loses focus behaviour; the category box keeps its focus ring (the new case checks it)
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-tooltip — exception — why: no hint or tooltip is touched
- house-scroll — exception — why: no scroll area is touched
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: no screen loads data differently

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef filling in a product, I want every box in the form to look like a box I can type in, the same way, so that I do not wonder which one is different.
- As a chef at the dashboard, I want the four cards to end on one line so that the page looks tidy and I find the buttons in the same place.

## Functional Requirements

### Must Have (P0)
- [ ] `.csd-box` in `chip-search-dropdown.component.scss` reads `background: var(--field-fill, var(--bg-glass))`, `border: 1px solid var(--field-edge, var(--border-default))` and `padding-block` from `--field-pad-block` (fallback its current value), so a form that sets the variables gets the `.c-input` look and every other use (the quick-edit panel) keeps today's look; the box gets the same focus look as the custom select (`:focus-within` → `border-color: var(--border-focus)`, `box-shadow: var(--shadow-focus)`) if it has none today.
- [ ] The product form's root container (`.product-form-container`) sets `--field-fill: var(--bg-muted)`, `--field-edge: transparent`, `--field-pad-block: 0.625rem` (the values `app-form-field` sets), so the category box, and any other select-like box in the form, match the price and unit fields.
- [ ] The equipment form shows its two toggles together: the consumable toggle's `c-chip-group` moves from after the scaling block to right after the quantity field and before the scaling block (title, hint, scaling toggle and its three fields stay together); the two `.c-chip-group` rows keep `--space-2` between them.
- [ ] The four dashboard tiles share one footer line: each `article.c-stat-tile` gets the local class `kpi-tile` (`display: flex; flex-direction: column; gap: var(--space-1)`), and `.kpi-foot` gets `margin-block-start: auto` plus `padding-block-start: var(--space-3)` (the tile's minimum gap above the divider becomes `--space-2` via a `.kpi-tile > .kpi-foot` `margin-block-start: auto` and the tile's `gap`).
- [ ] `.kpi-link` has `min-block-size: var(--tap)` up to `$break-tablet-max` (today up to `$break-phone-max`).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-form — product-form (its fields take the one field look of the recipe's `form-field` family; no frame change)
- Page recipe: recipe-form — equipment-form (the toggle chips sit in the form's order: fields, toggles, scaling block)
- Page recipe: recipe-board — dashboard, monthly-plan, restaurant-menu, sales-import (the four KPI tiles of `app-dashboard-overview` share one surface, one gap and one footer line)
- RTL: logical properties only (`margin-block-start`, `padding-block-start`, `min-block-size`); the tiles keep their RTL order.
- No dictionary key is added; the equipment toggles keep their keys `is_consumable` and `scaling_enabled`.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let the category box read the form's field look — in `chip-search-dropdown.component.scss` change `.csd-box` `background` to `var(--field-fill, var(--bg-glass))`, `border` colour to `var(--field-edge, var(--border-default))`, the `.no-chips` `padding-block` to `var(--field-pad-block, var(--space-2))`; add a `&:focus-within { border-color: var(--border-focus); box-shadow: var(--shadow-focus) }` rule if none exists; keep the hover rule — `src/app/shared/chip-search-dropdown/chip-search-dropdown.component.scss`
- [x] A2: Give the product form one field look — add `--field-fill: var(--bg-muted); --field-edge: transparent; --field-pad-block: 0.625rem;` as the first lines of `.product-form-container` (comment: plan 817 one field look per form; the variables `app-form-field` sets on its host) — `src/app/pages/inventory/components/product-form/product-form.component.scss`
- [x] A3: Put the equipment form's two toggles together — in `equipment-form.component.html` move the `div.c-chip-group` holding `isConsumable` to directly after the `owned_quantity` `app-form-field` (before `div.scaling-block`); in `equipment-form.component.scss` add `.form-body > .c-chip-group + .scaling-block { padding-block-start: var(--space-2) }` so the block still reads as its own group — `src/app/pages/equipment/components/equipment-form/equipment-form.component.html`, `src/app/pages/equipment/components/equipment-form/equipment-form.component.scss`
- [x] A4: Align the four dashboard cards' footers — in `dashboard-overview.component.html` add the class `kpi-tile` to the four `article.c-stat-tile`; in the scss add `.kpi-tile { display: flex; flex-direction: column; gap: var(--space-1) }` and `.kpi-tile > .kpi-foot { margin-block-start: auto }` (the tile's flex gap `--space-1` plus the foot's own `padding-block-start` keep the spacing above the divider); change the existing `@media (max-width: $break-phone-max) { .kpi-link { min-block-size: 44px } }` to `$break-tablet-max` and `var(--tap)` — `src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html`, `src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.scss`
- [x] A5: Cover the three changes with specs — chip-search-dropdown (variables from a wrapper, default look without one, focus ring), dashboard-overview (four footers on one top edge with the low-stock note, tiles of one height), product-form (container variable, category box fill equals the price field's) — `src/app/shared/chip-search-dropdown/chip-search-dropdown.component.spec.ts`, `src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts`, `src/app/pages/inventory/components/product-form/product-form.component.spec.ts`
- [ ] A6: Run the sweep and read the result — `node scripts/styleqa/run.mjs --layers=static,sweep --pages=dashboard,monthly-plan,restaurant-menu,sales-import,product-form,equipment-form`; write in Execution Notes which of the four P1 ids are gone — no file

## Technical Considerations
- Dependencies: `app-chip-search-dropdown` is used by the product form and by `app-quick-edit-product-panel` (`src/app/shared/quick-edit-product-panel/`); the panel does not set the variables, so it keeps the outlined look (a card does not need to cover it, but the builder looks at it once). `app-dashboard-overview` is rendered by the dashboard, monthly-plan, restaurant-menu and sales-import pages.
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query Done-when item present; no `.c-*` class defined in a component stylesheet (the new class is `kpi-tile`); logical properties and tokens only; no dictionary key.

## Out of Scope
- The other form pages (supplier form, venue form) — they already sit on `app-form-field`; if the sweep shows a mixed look there, it is the next plan's.
- Field tap areas under 44 px at the phone width (`app-form-field` 36, `app-custom-select` 20, `app-counter` 15, `app-date-field` 12, `app-time-field` 8 findings) — a later plan.
- The front-desk settings number fields (V3-9ce10d2b, V6-c1ada6a1), the waste form gap (V3-c1f0efba), the stock-count header (V3-84ae5308, V8-84ffc8b3), the "large empty gap under the performance heading" (V8-21bc0722, V8-b83eae65, V8-a66404f2, V8-fbcaadb9) and the uneven gap before the prep card (V3-1c5a9d7b, V3-87caad31).
- The top bar and tab rows (plan 970), the notice box (plan 971), list pieces, menu-intelligence and recipe-builder (plan 973).

## Critical Questions
- Q: Which look wins in the product form, the grey filled one or the white outlined one? A: decided by Planner (recommended): the grey filled look, because `.interface-design/system.md` says inputs are filled with no visible border and plan 817 already moved every select that sits in `app-form-field` to it.
- Q: Restyle the equipment form's name field, which looks white? A: decided by Planner (recommended): no — it is white because it has focus on open (the house rule for forms); the card checks the form at rest.
- Q: Where do the equipment toggles go? A: decided by Planner (recommended): the consumable toggle moves up beside the quantity, the scaling toggle stays with its rule block.

## Execution Notes
- behaviour: the product form's variables are set on `.product-form-container`, so any select-like box added to the form later gets the same look.
- behaviour: the quick-edit product panel keeps its outlined look (it does not set the variables).
- behaviour: the dashboard tiles become flex columns so the footer is pushed to the bottom of the tile; the tile height still comes from the grid row.
- behaviour: V2-7545bbf4 and V2-d91b519e are not changed in code (focus ring of the first field).
- size: 9 files.
- Overlap: open plan 966 touches `recipe-ingredients-table`, not these files; merged plans 945 (dashboard numbers) and 917/929 (product form) are on the run branch already.
- cause note: Caused-by unknown — found by Style QA, not by a card.

### Build evidence (builder)
- chip-search-dropdown spec → TOTAL: 18 SUCCESS; dashboard-overview spec → TOTAL: 33 SUCCESS; product-form spec → TOTAL: 50 SUCCESS; equipment-form spec → TOTAL: 14 SUCCESS.
- `node --test` design-feature-inventory, style-709, style-712, style-888 → 27 pass, 0 fail. `pnpm run build` → output written.
- A3: the plan's selector `.form-body > .c-chip-group` matches nothing (the groups sit in `.form-section`), so the existing `.scaling-block` `padding-block-start` is `--space-2` instead. The scaling title and hint (and the chip groups' own 1rem padding) still sit between the two toggles, so they are not close together as the equipment `[human]` item words it.
- A4: done with fixed grid rows on the tile (`.kpi-grid > article` `grid-template-rows`, `.kpi-foot` `grid-row: 4`) instead of a flex column: the flex block fails kit-checks (`style-duplicate-block`, and `.kpi-tile` as an undeclared class). The `kpi-tile` class stays in the template as the spec's hook.
- A5: the product-form case compares the category box with the price input `.c-input` (the plain price field has no `.c-input-wrapper`).
- A6 not run: the app at http://localhost:4200 does not answer (static layer only); the four P1 ids stay for the Phase 3 re-check.
- behaviour: the category box turns white on focus in the product form only (`--field-focus-fill`) — reverse: remove that variable.
- resume 2026-12-20: pnpm run build exit 0; four node tests 27 pass; four component specs 33, 14, 50, 18 SUCCESS; style sweep run twice exit 1, http://localhost:4200 ECONNREFUSED (static layer only).
