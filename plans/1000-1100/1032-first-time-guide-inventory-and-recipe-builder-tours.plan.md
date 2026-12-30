# Plan 1032 — First-time guide: inventory and recipe builder tours

Status: done
Track: feature
Depends-on: 1031
Snapshot: 8314a2ce45e752c710309644936b192958b53419

## Problem Statement

The tour engine and the dashboard tour (the plan this one depends on) show a new user where to start. The two screens he
reaches next are the products list and the recipe builder, and both are dense: the products list has search, filters,
bulk actions and a column carousel, and the recipe builder has four sections. A new user needs the same short guide
there: what this screen is for, the one or two controls that matter first, and how he gets to a saved, costed recipe.

## Goals & Success Criteria

**Primary:** the first visit to `/inventory/list` and to `/recipe-builder` each starts a short Hebrew guide built on the
shared tour engine, with no new engine code.

- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` exits 0.
- [auto] `pnpm run test:ci` passes, including a new case in `src/app/shared/tour/tour-registry.spec.ts`: `TOURS` holds the ids `dashboard`, `inventory-list` and `recipe-builder`, every tour has a `readyAnchor`, every id and every route is unique, and every `titleKey` and `textKey` of every step exists in `public/assets/data/dictionary.json`.
- [auto] `node scripts/reuse-lint.mjs --check-registry` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `/inventory/list` · with `localStorage.fv_tour_force` set to `1` before the page loads, open the page · the text «רשימת המוצרים שלכם» is visible.
- [ui] `/recipe-builder` · with `localStorage.fv_tour_force` set to `1` before the page loads, open the page · the text «כך בונים מתכון» is visible.
- [human] A staff account opens a new recipe for the first time · the guide has no «עלות» step and no word about prices.
- [human] On desktop and on a phone, each step of both tours points at the right control, the box does not cover it, and the texts read naturally in Hebrew.

## Execution Mode
- Parallel: no — it builds on the files of the plan it depends on.
- Concurrent plans: none in the same run before its dependency is merged into the run branch.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing
entry without escalating).

```scope
src/app/shared/tour/**
public/assets/data/dictionary.json
src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.html
src/app/pages/recipe-builder/recipe-builder.page.html
src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.html
e2e/ui/1032-*.spec.ts
e2e/helpers/qa-session.ts
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside the
`## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope; offer
`approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the plan adds tour data, `data-tour` attributes in three templates and dictionary keys; no server code, no schema, no data access.

## Reuse Check

- none — two tour data files and `data-tour` attributes for the `tour` family that plan 1031 adds; no new shared piece — uses: none (no styling)

## Adopt Check

- none — why: no new family and no `package.json` in scope; the tours use the wrapper the previous plan added

## Defaults

- loading-and-error-states — exception — why: attributes only; no screen's loading or error state changes
- app-list-container — exception — why: attributes only; the products list keeps its list shell as it is
- one-breakpoint-set — exception — why: no stylesheet and no @media is written
- house-column-carousel — exception — why: one attribute on an existing header cell; the columns are unchanged
- row-action-icons — exception — why: no row action is added or changed
- empty-state-on-list — exception — why: attributes only; the list's empty state is unchanged

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol (do not re-run the
whole reality check from scratch) and print one line per commit: `ok` or `conflict: <what>`. All `ok` → continue. STOP for
a go only on a `conflict` (a symbol, line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef who opens the products list for the first time, I want to be shown how to find and add a product so that my prices get into the app.
- As a chef who opens the recipe builder for the first time, I want to be shown the order of the work so that I reach a saved recipe with a cost.

## Functional Requirements

### Must Have (P0)
- [x] Tour `inventory-list` on route `/inventory/list` with the four steps of `## UI/UX Notes`.
- [x] Tour `recipe-builder` on route `/recipe-builder` (the new-recipe page and an existing recipe, `/recipe-builder/:id`) with the five steps of `## UI/UX Notes`.
- [x] Both tours are registered in `TOURS`, so the header button replays them and «אל תציגו לי סיורים» covers them.
- [x] No line is added to `src/app/pages/recipe-builder/recipe-builder.page.ts` (growth-frozen): the tours need template attributes only.

### Should Have (P1)
- [x] none

### Nice to Have (P2)
- [x] none

## UI/UX Notes
- Page recipe: recipe-list — products list (no frame change: attributes only; the tour box floats over the page)
- Page recipe: recipe-form — recipe builder (no frame change: attributes only; the tour box floats over the page)
- Hebrew RTL and the box look come from the `tour` family; this plan adds no style.
- New keys in `public/assets/data/dictionary.json` (append only):
  - `tour_inv_intro_title`: «רשימת המוצרים שלכם» · `tour_inv_intro_text`: «כל מה שהעסק קונה נמצא כאן, עם ספק ויחידת מידה.»
  - `tour_inv_search_title`: «חיפוש» · `tour_inv_search_text`: «מקלידים שם של מוצר, והרשימה מצטמצמת מיד.»
  - `tour_inv_add_title`: «הוספת מוצר» · `tour_inv_add_text`: «מכאן מוסיפים מוצר חדש, עם ספק ויחידת מידה.»
  - `tour_inv_price_title`: «מחיר» · `tour_inv_price_text`: «המחיר של כל מוצר. ממנו מחושבת העלות של כל מתכון.»
  - `tour_rb_intro_title`: «כך בונים מתכון» · `tour_rb_intro_text`: «ממלאים פרטים, מוסיפים מרכיבים ושומרים.»
  - `tour_rb_header_title`: «פרטי המתכון» · `tour_rb_header_text`: «שם המתכון והכמות שהוא מפיק.»
  - `tour_rb_ingredients_title`: «מרכיבים» · `tour_rb_ingredients_text`: «מוסיפים מוצרים מהרשימה, עם כמות ויחידה.»
  - `tour_rb_cost_title`: «עלות» · `tour_rb_cost_text`: «העלות של המתכון. היא מתעדכנת לבד עם כל מרכיב.»
  - `tour_rb_save_title`: «שמירה» · `tour_rb_save_text`: «שומרים, והמתכון נכנס לספר המתכונים.»
- Prices and costs appear only in the price step (its column is absent for staff) and in the cost step (`ownerOnly`): the app hides money from staff.
- Tour `inventory-list`, ready when `[data-tour="inv-search"]` is on screen, steps in order:
  1. no anchor — `tour_inv_intro_*`
  2. `[data-tour="inv-search"]` — `tour_inv_search_*`
  3. `[data-tour="inv-add"]` — `tour_inv_add_*`
  4. `[data-tour="inv-price"]` — `tour_inv_price_*` (dropped by the engine where the price column is hidden: staff, and a phone that shows another column)
- Tour `recipe-builder`, ready when `[data-tour="rb-header"]` is on screen, steps in order:
  1. no anchor — `tour_rb_intro_*`
  2. `[data-tour="rb-header"]` — `tour_rb_header_*`
  3. `[data-tour="rb-ingredients"]` — `tour_rb_ingredients_*`
  4. `[data-tour="rb-cost"]` — `tour_rb_cost_*` (`ownerOnly: true`)
  5. `[data-tour="rb-save"]` — `tour_rb_save_*` (dropped by the engine for a user the edit gate hides the button from)

## Mockups
- none — the two tours use the tour box of the previous plan as it is; only its texts and the control it points at differ

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Inventory anchors — in `inventory-product-list.component.html` add `data-tour="inv-search"` to the `<div class="c-input-wrapper">` inside `<ng-container shell-search>`, `data-tour="inv-add"` to the `<button class="c-btn-primary" (click)="onAddProduct()">` inside `<ng-container shell-actions>`, and `data-tour="inv-price"` to the header cell of the price column inside `<app-column-carousel-header>`. Attributes only; no other change to the template. — `src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.html`
- [x] A2: Recipe builder anchors — in `recipe-builder.page.html` add `data-tour="rb-ingredients"` to the `<div class="rb-section-head">` above `<app-recipe-ingredients-table>` (the title row, not the whole section: a long recipe is taller than the screen and the box would cover it) and `data-tour="rb-save"` to the `<button class="c-btn-primary main-submit-btn">`. In `recipe-header.component.html` add `data-tour="rb-header"` to `<div class="center-controls">` and `data-tour="rb-cost"` to the `<div class="metric-group">` that holds `<span class="label">{{ 'cost' | translatePipe }}</span>`. Attributes only; do not touch `recipe-builder.page.ts`. — `src/app/pages/recipe-builder/recipe-builder.page.html`, `src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.html`
- [x] A3: The two tours — `src/app/shared/tour/tours/inventory-list.tour.ts` exports `INVENTORY_LIST_TOUR` (`id: 'inventory-list'`, `route: '/inventory/list'`) and `src/app/shared/tour/tours/recipe-builder.tour.ts` exports `RECIPE_BUILDER_TOUR` (`id: 'recipe-builder'`, `route: '/recipe-builder'`), each with the `readyAnchor` and the steps of `## UI/UX Notes`, shaped like `dashboard.tour.ts`. Add both to `TOURS` in `src/app/shared/tour/tour-registry.ts`. Write `src/app/shared/tour/tour-registry.spec.ts` with the case of the Done-when item (it reads `public/assets/data/dictionary.json` the way other specs in `src/app` read it, or imports it as JSON). — `src/app/shared/tour/**`
- [x] A4: Texts — append every key of `## UI/UX Notes` to `public/assets/data/dictionary.json`. — `public/assets/data/dictionary.json`
- [x] A5: Registry — in the `tour` entry of `docs/brain/component-families.md` list the three tours (`dashboard`, `inventory-list`, `recipe-builder`) and the page each belongs to; regenerate `docs/brain/inventory.md` with `node scripts/inventory.mjs`. — `docs/brain/component-families.md`, `docs/brain/inventory.md`
- [x] A6: The `[ui]` tests — `e2e/ui/1032-1.spec.ts` (products list) and `e2e/ui/1032-2.spec.ts` (recipe builder): sign in with `signInQa` (`e2e/helpers/qa-session.ts`), set `localStorage.fv_tour_force` to `1` with an init script, open the page, expect the quoted text of the Done-when item to be visible and save a screenshot. — `e2e/ui/1032-1.spec.ts`, `e2e/ui/1032-2.spec.ts`

## Technical Considerations
- Dependencies: the `tour` family (`TourService`, `TOURS`, `TourDef`) from the plan this one depends on.
- New files needed: `src/app/shared/tour/tours/inventory-list.tour.ts`, `src/app/shared/tour/tours/recipe-builder.tour.ts`, `src/app/shared/tour/tour-registry.spec.ts`, `e2e/ui/1032-1.spec.ts`, `e2e/ui/1032-2.spec.ts`.
- Model changes: none
- Backend / API: none
- Auth and validation: none
- Security surface: none
- Data / migration: none
- Project checks: the error-log Done-when item; Reuse Check (rung 2, registry entry updated, so `docs/brain/component-families.md` is in scope); page recipe lines; `public/assets/data/dictionary.json` append-only; growth-frozen `recipe-builder.page.ts` untouched; Hebrew strings as named keys.

## Out of Scope
- Any change to the tour engine, its look or the header button.
- Tours for other pages (menu library, events, bookings, settings, stock count, Front Desk).
- Explaining filters, bulk edit, the column carousel, import, data quality, preparation steps or the recipe's fourth section.
- Different texts per business kind or role.

## Critical Questions
- Q: Which two pages come after the dashboard? A: the products list and the recipe builder — chosen by Claude on Dandan's request, 2026-12-29: with the dashboard they are the screens every business kind has, and they follow the first-day path product → recipe → cost
- Q: Does the recipe builder tour also start on an existing recipe (`/recipe-builder/:id`)? A: yes, once, like the new-recipe page; the route is matched as a prefix — Decided by Claude, reverse by matching the exact path in `recipe-builder.tour.ts`

## Execution Notes
- Planner 2026-12-29: `test:server`, `test:ci`, the build and the lint are run by the gate, after the builder. List each one only in checksRun, with status not-run, never in notDone.
- Planner 2026-12-29: test files of existing code in the scope are there only for a provider or import a changed service needs; `e2e/helpers/qa-session.ts` and `server/test/auth-terms.test.js` are patterns to read, not to change.
- Builder: Step 0 — 17b47963 ok, 52943d0e ok (registry, dictionary and styles additions; nothing this plan names was removed or renamed).
- Builder: `pnpm run build` → exit 0.
- Builder: `ng test` with one `--include` per focused spec (25 files) → 404 of 404 SUCCESS, with `tour-registry.spec.ts` among them.
- Builder: server focused tests (`vitest run`, 11 files) → 333 passed; `node --test` on `style-711/715/888` → 15 pass, 0 fail.
- Builder: `e2e/ui/1032-1.spec.ts` and `1032-2.spec.ts` written, not run (no running app in this folder).
- Builder (fix round 1): on phones `.center-controls` is `display: contents`, so `data-tour="rb-header"` moved from it to its `.top-row`. The tester's `phone-recipe-tour.mjs` → OK; `ng test` of the new `tour-anchors.spec.ts` with the registry and service specs → 22 of 22 (the new case fails on the old markup); `style-888.test.mjs` → 10 pass.
- Builder (fix round 2): the final gate failed in `tour-anchors.spec.ts` with a `SecurityError`: the case read `cssRules` of a cross-origin stylesheet another spec left in the page. It now skips such a sheet.

- Closed 2026-12-30: the Human answered the four cards with done; merged to main in #835.
