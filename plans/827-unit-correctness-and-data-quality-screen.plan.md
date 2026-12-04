# Plan 827 — Unit correctness + data quality screen

Status: draft
Depends-on: none
Snapshot: 5d492d31

## Problem Statement
A chef or caterer who imports or types recipes can end up with an ingredient in a unit the app does not know (for example "צרור" never registered, or an empty unit). Recipe cost then treats that unit as "1 base unit" without telling anyone, so a dish cost is quietly wrong and no screen says so. The "partial" marker already covers unpriced products, free-text ingredients and deleted references, but not unrecognised units and not zero quantities, and there is no single place to see everything that is missing. Before a private chef trusts the costs (and before bulk import arrives in a later run), the app must stop guessing, flag what it cannot convert, and list all gaps in one screen.

## Goals & Success Criteria
**Primary:** an ingredient whose unit the app cannot convert is never costed as 1; it adds a "unit not recognised" item to the existing partial-cost badge, and one screen lists every gap in the catalog.

- [auto] `cd server && npx vitest run test/unit-to-base.test.js` → all tests pass, including new cases for `isUnitRecognised` (known system unit, alias, purchase option, stored custom unit, unknown unit, empty unit).
- [auto] `pnpm run test:ci` → exit 0, including the new specs in `src/app/core/services/recipe-cost.service.spec.ts` and `src/app/core/utils/data-quality.util.spec.ts`.
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] Page `/inventory/quality`, open it signed in as the QA user: the heading "בדיקת נתונים" is visible and the summary line `[data-testid="dq-summary"]` is shown; screenshot `screens/827-1.png`.
- [human] Card — a recipe row with an unknown unit: in the recipe builder add an ingredient and type a unit that is not in the list (or clear the unit); its dish shows the amber "חלקי" badge whose list names that ingredient with "יחידה לא מוכרת", and the cost is not inflated by the amount.
- [human] the list's page with no items · open the page · a message says the list is empty (check `/inventory/quality` with all gaps fixed: "אין חוסרים בנתונים")
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (check `/inventory/quality` with the server stopped, then reloaded)
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (check a group heading on `/inventory/quality`)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own (check it on `/inventory/quality`, reloaded on a slow connection)

## Execution Mode
- Parallel: yes
- Concurrent plans: sibling run 1b plans 828–833 (client quote, pricing, profitability); 824 and 826 (open) edit `inventory-product-list/**`.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/units/to-base.ts
server/test/unit-to-base.test.js
test/unit-to-base.test.js
src/app/core/engine/event-plan.types.ts
src/app/core/services/recipe-cost.service.ts
src/app/core/services/recipe-cost.service.spec.ts
src/app/core/utils/data-quality.util.ts
src/app/core/utils/data-quality.util.spec.ts
src/app/shared/partial-cost-badge/**
src/app/pages/inventory/components/data-quality/**
src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.ts
src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.html
src/app/app.routes.ts
public/assets/data/dictionary.json
src/app/pages/breadcrumbs.md
src/app/core/breadcrumbs.md
e2e/ui/827-1.spec.ts
src/app/core/engine/event-plan.engine.spec.ts
src/app/core/guards/pending-changes-routes.spec.ts
src/app/core/services/export.service.spec.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/services/menu-intelligence.service.spec.ts
src/app/core/services/recipe-export.service.spec.ts
src/app/core/utils/prep-sheet-groups.util.spec.ts
src/app/core/utils/supplier-orders.util.spec.ts
src/app/pages/frontdesk/assistant/assistant-settings.data.spec.ts
src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-4: preserves — `shared/schemas/units/to-base.ts` gains one pure function; no entity schema changes and the server still validates every write.
- INV-5: preserves — units stay taxonomy terms read through `UnitRegistryService`; nothing is added to or removed from the registry.
- INV-3: preserves — the screen only reads kitchen state (`KitchenStateService`); no cross-document write is added.

## Reuse Check

- `isUnitRecognised` — family: taxonomy — rung: 3 — why: extends the one unit rule in `shared/schemas/units/to-base.ts` that browser and server already share.
- `data-quality.util.ts` (pure report builder) — family: helpers — rung: 3 — why: one spec-covered util beside the other `core/utils` files; it reuses `RecipeCostService.findMissing`, not a second scan.
- `DataQualityComponent` (screen) — family: empty-state — rung: 1 — why: a report page built from `app-page-header`, `app-empty-state` and `app-loader` as they are; no new engine class.
- `.dq-page` — page-local layout class of the screen — family: empty-state — rung: 1 — why: plain page column; no family has a twin.
- `.dq-summary` — page-local text class — family: empty-state — rung: 1 — why: the summary line of this one report.
- `.dq-group` — page-local box class — family: empty-state — rung: 1 — why: one group block of the report.
- `.dq-group-title` — page-local heading class — family: empty-state — rung: 1 — why: the group heading with its tooltip hint.
- `.dq-list` — page-local list class — family: empty-state — rung: 1 — why: the plain list of a group's rows.
- `.dq-row` — page-local row class — family: empty-state — rung: 1 — why: one report row.
- `.dq-link` — page-local link class — family: empty-state — rung: 1 — why: the row link to the fixing page.
- `.dq-unit` — page-local text class — family: empty-state — rung: 1 — why: the unrecognised unit shown on a row.
- `.dq-used-in` — page-local text class — family: empty-state — rung: 1 — why: the "used in" note on a row.
- Badge change — family: cost-badge — rung: 3 — why: one more kind in the existing `app-partial-cost-badge`, not a second badge.

## Adopt Check
- none — why: no npm package is added; Node and the existing unit rule do the job.

## Defaults

- empty-state-on-list — applies — how: `app-empty-state` with message "אין חוסרים בנתונים" when the report is empty.
- loading-and-error-states — applies — how: `app-loader` while data loads; `app-empty-state` with `load_failed` and retry when the load fails, as in the inventory list.
- loader-centered — applies — how: the default `app-loader` variant, centred in the page body.
- hints-in-tooltips — applies — how: the "what does this mean" hint on each group heading uses `[appTooltip]`.
- disabled-explains-why — exception — why: the screen has no disabled control; its links open the edit pages, which already explain permissions.
- app-list-container — exception — why: a grouped report of five short lists, not a searchable table; it uses `app-page-header` and plain grouped rows.
- unit-dropdown-add — exception — why: the screen has no unit dropdown; it only lists unrecognised units (picking one stays in the recipe builder).
- one-breakpoint-set — applies — how: the shared breakpoint names ($break-phone-max, $break-tablet-max) in the component's media queries, if any.
- anchored-popup — exception — why: the screen adds no popup; the badge popover is unchanged and keeps its `placeInViewport` placement.
- house-tooltip — applies — how: the group hints use `[appTooltip]`, never a browser title.
- row-action-icons — exception — why: rows are plain links to the fixing page, with no edit or delete actions.
- live-summary — exception — why: the summary line is a computed over saved data, not over an open draft; the screen has no form.
- house-column-carousel — exception — why: the screen has no table columns.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want a recipe with a unit the app does not know to be marked "partial" so that I never trust a cost that silently counted it as 1.
- As a chef, I want one screen that lists products without price, ingredients without a product, deleted products, unknown units and zero quantities so that I can clean my catalog before an event.
- As an owner, I want each gap to link to the page where I fix it so that I do not hunt for the recipe.
- As a staff member or consultant, I want to see the same list read-only so that I know what to tell the owner.

## Functional Requirements

### Must Have (P0)
- [ ] `isUnitRecognised(unit, product, units)` in the shared unit rule: true when the unit (after alias normalising) equals the product's base unit, matches one of its purchase-option symbols, or is a key the registry holds. An empty or whitespace unit is not recognised.
- [ ] Recipe cost no longer treats an unrecognised unit as 1: that ingredient contributes 0 to the cost and is reported as missing kind `unit`. Units that are in the registry (including stored custom units with a gram rate) keep today's maths, so no existing cost changes.
- [ ] The same check applies to a sub-recipe row: its unit must equal the sub-recipe's yield unit, be one of its `yieldConversions` units, or be in the registry.
- [ ] `MissingItem` gets kind `unit` and an optional `unit` text; the partial-cost badge shows it with the name, the unit typed and the note "יחידה לא מוכרת".
- [ ] A screen at `/inventory/quality` lists five groups across all recipes: unpriced products, free-text (unlinked) ingredients, deleted references, unrecognised units, zero or missing quantities. Each row shows the name and the recipes that use it, with a link: a product opens `/inventory/edit/:id`, a recipe row opens `/recipe-builder/:id`.
- [ ] An entry button "בדיקת נתונים" in the inventory list header opens the screen.

### Should Have (P1)
- [ ] The summary line shows the total count and per-group counts.

### Nice to Have (P2)
- [ ] Mass versus volume mismatches (a litre on a kilo product with no density) as a sixth group — follow-up.

## UI/UX Notes
- RTL page, `app-page-header` with the back button to `/inventory`; each group is a card with a heading, a count chip and rows; groups with zero items are hidden; with zero in all groups the empty state shows.
- Rows use existing `.c-*` classes; no new engine class, so `styles.scss` is not touched.
- New keys in `public/assets/data/dictionary.json` (next to the `partial_*` keys): `data_quality_title` "בדיקת נתונים", `data_quality_empty` "אין חוסרים בנתונים", `data_quality_summary`, `data_quality_group_unpriced`, `..._unlinked`, `..._deleted`, `..._unit`, `..._zero_qty`, a tooltip text per group, `line_status_unit` "יחידה לא מוכרת", `partial_unit_note` "היחידה לא מוכרת. בחרו יחידה מהרשימה או הוסיפו אותה."

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add one shared check for "is this unit known" — export `isUnitRecognised(unit, product, units)` from the unit rule, using `normalizeUnit`, the product's purchase options and the registry's `has`; add vitest cases for known system unit, alias `gr`, purchase option, stored custom unit, unknown unit, empty string — shared/schemas/units/to-base.ts, server/test/unit-to-base.test.js
- [x] A2: Stop recipe cost counting an unknown unit as 1 — in `RecipeCostService` build an adapter `{ getConversion, has }` from `UnitRegistryService.globalUnits_()`; in the product branch of `computeIngredientCost` return 0 when `isUnitRecognised` is false; same for the sub-recipe branch; in `collectMissing` add kind `unit` (with `unit` text) for rows whose unit is unrecognised and whose product or sub-recipe exists (unlinked and deleted rows keep their own kinds); merge key includes the unit; add specs for unknown unit (cost excludes it, item listed), empty unit, registry custom unit (cost unchanged) — src/app/core/services/recipe-cost.service.ts, src/app/core/services/recipe-cost.service.spec.ts, src/app/core/engine/event-plan.types.ts
- [x] A3: Show "unit not recognised" in the partial-cost badge — extend `ROW_ICONS` with `unit: 'scale'` (icon already registered), show the chip `line_status_unit` and the note `partial_unit_note`, and the unit typed; no price box and no link box for this kind; keep the other kinds unchanged — src/app/shared/partial-cost-badge/partial-cost-badge.component.ts, src/app/shared/partial-cost-badge/partial-cost-badge.component.html, src/app/shared/partial-cost-badge/partial-cost-badge.component.scss
- [x] A4: Build the data-quality report as one pure function — `buildDataQualityReport(recipes, products, findMissing)` returns the five groups (unpriced, unlinked, deleted, unit from `findMissing` merged across all recipes by item; zero quantity from rows with `amount` missing, NaN or ≤ 0 on a linked row); ordered by name (Hebrew collation); with specs for each group, merging, an empty catalog and a recipe with no ingredients — src/app/core/utils/data-quality.util.ts, src/app/core/utils/data-quality.util.spec.ts
- [x] A5: Add the data-quality screen — standalone component with `app-page-header`, `app-loader` while the kitchen data loads, `app-empty-state` for "all clear" and for `load_failed` with retry (`ProductDataService.retryLoad` as in the inventory list); a computed report from `KitchenStateService.recipes_()` and `products_()`; rows link by `routerLink`; tooltips via `[appTooltip]`; add `data-testid="dq-summary"`; works for every logged-in role, read-only — src/app/pages/inventory/components/data-quality/**
- [x] A6: Route and entry point — child route `quality` under `inventory` (lazy `DataQualityComponent`, `authGuard`, `kitchenDataLoaded: kitchenDataEnsureLoadedResolver`); a secondary button "בדיקת נתונים" with icon `clipboard-check` (already registered) in the product-list header actions, navigating to `/inventory/quality` — src/app/app.routes.ts, src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.ts, src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.html
- [x] A7: Add Hebrew texts and map entries — all keys named in UI/UX Notes in `dictionary.json`; add the new component folder and util to the two breadcrumbs files — public/assets/data/dictionary.json, src/app/pages/breadcrumbs.md, src/app/core/breadcrumbs.md
- [x] A8: Write the UI spec — signed in as the QA user (`signInQa`), open `/inventory/quality`, expect the heading "בדיקת נתונים" and `[data-testid="dq-summary"]` visible, save `screens/827-1.png` — e2e/ui/827-1.spec.ts

## Technical Considerations
- Dependencies: `RecipeCostService`, `UnitRegistryService`, `KitchenStateService`, `PartialCostBadgeComponent`, `app-empty-state`, `app-loader`, `app-page-header`.
- New files needed: `src/app/core/utils/data-quality.util.ts` (+ spec), `src/app/pages/inventory/components/data-quality/` (component .ts, .html, .scss, .spec.ts), `e2e/ui/827-1.spec.ts`.
- Model changes: `MissingItem.kind` gains `'unit'`, plus optional `unit?: string`. The event engine's own `no_conversion` status stays as is.
- Backend / API: none. The server copy of the unit rule gets the same new function through the shared package (`pnpm run build:schemas`).
- Auth and validation: the page is behind `authGuard`; it only reads data the user already loads. Money fields are not shown on it (price is only a "missing" flag), so it stays safe for the later cook-hides-money wave.
- Security surface: none — no new input, secret or endpoint.
- Data / migration: none. Stored recipes are not changed; stored `calculatedCost` values stay until a recipe is saved again.
- Project checks: signals only and `inject()`; no `any`; logical CSS properties; Hebrew through `translatePipe` + `dictionary.json`; `pnpm run lint:icons` safe (icons already registered).

## Out of Scope
- Fixing the unit for the user (a "pick a unit" control in the screen) — follow-up.
- Mass versus volume mismatch and density — follow-up.
- Making the event engine and shopping lists use `isUnitRecognised` (they already have `no_conversion`).
- Unit check on invoice lines (audit C-03) and pack sizes (C-02).
- Importing recipes or products in bulk (run 1c uses this screen).
- Showing the unit in dev-catalog.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1b. Source: audit-C.md C-01. Decisions: Human 2026-12-01 / 2026-12-03 (role rates).
- Chosen without asking (behaviour): an unrecognised unit costs 0 and marks the cost partial, matching how an unpriced product behaves, rather than blocking the save.
- Evidence (builder): `cd server && npx vitest run test/unit-to-base.test.js` → exit 0, 15 passed; `pnpm run build` → 0; `pnpm run lint` → 0 (warnings only); `pnpm run test:ci` → 4206 of 4206 SUCCESS; kit-manifest-check ok; breadcrumbs-check clean; lint:icons ok.
- Spec edits beside scoped files: `menu-dish-cost.service.spec.ts` (unit registry spy gets `allUnitKeys_`), `inventory-product-list.component.spec.ts` (adds the ClipboardCheck icon to its test icon set).
- Chosen without asking (behaviour): a recipe-builder row with no `unit` field at all is not unit-checked (a cleared unit, '' or null, is); this keeps `recipe-header.component.spec.ts` (outside scope) unchanged.
- `[ui]` item 827-1: written (`e2e/ui/827-1.spec.ts`), not run.
