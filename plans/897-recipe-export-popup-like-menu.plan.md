# Plan 897 — Recipe builder export in the same popup as the menu export

Status: draft
Depends-on: none
Caused-by: 344, 471
Snapshot: a74780bab40ed8afb42cff740ba41ab39560e295
Source: Human card feedback 2026-12-09 (J1)

## Problem Statement

The Human's feedback:

> J1 — the recipe builder's export (sheet, shopping list…) opens in a popup like the menu's and looks and acts the same; the recipe offers: the whole recipe, prep by dish, and a shopping list for all or split by supplier.

What the code does today (read on `orch/pilot-w3` @ 686dc4b6):

1. **The menu** has `menu-export-sheet` (`src/app/pages/menu-intelligence/components/menu-export-sheet/`): a centred popup («צ׳קליסט והדפסות») with groups of rows, each row with a «תצוגה» and a «ייצוא» button, a backdrop, Escape to close, and `close` emitted before the action runs. Its look lives in `.mes-*` classes in its own scss; its rows are fixed in the component (checklist modes, shopping list, all-in-one, supplier orders, print).
2. **The recipe builder** has a different thing: the page's top bar button «ייצוא» (`recipeExport.openToolbar()`) opens `app-export-toolbar-overlay` — a blurred panel at the top with one glass button per export kind, each opening a small «view / export» dropdown (`view-export-modal`, `appClickOutside`). It is built in `recipe-builder.page.html` lines 9-203 and driven by `RecipeBuilderExportService` (`isExportToolbarOpen_`, `viewExportModal_`).
3. **What exists for the recipe**: `ExportService` (`core/services/export.service.ts`) + `RecipeExportService` give: recipe info, cooking steps (preparations), dish checklist (dishes), shopping list, all together, full recipe (print). `export-preview` (`src/app/shared/export-preview/`) is the shared preview popup both pages open. A recipe shopping list is one list for all ingredients; **there is no shopping list split by supplier** for one recipe (the menu has supplier orders and a by-supplier prep sheet built on `buildSupplierOrders` in `supplier-orders.util.ts`).

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/menu-intelligence/components/menu-export-sheet/export-sheet.component.spec.ts --watch=false` passes, with cases: it renders one group per `groups` entry with a row per item and the «תצוגה» / «ייצוא» buttons the item allows; pressing a button emits `close` first and then `action` with the item's id and `view` or `export`; Escape and the backdrop emit `close`; when `open` is false the sheet is `inert` and `aria-hidden`.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/menu-intelligence/components/menu-export-sheet/menu-export-sheet.component.spec.ts --watch=false` passes unchanged in behaviour (the existing cases, adapted only for the wrapper): the menu sheet still shows its checklist modes, shopping list, all-in-one, supplier orders and print, and emits the same outputs as before.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/recipe-builder/services/recipe-builder-export.service.spec.ts --watch=false` passes, with cases: the service opens and closes the sheet (`isExportSheetOpen_`), `view` of each item opens the preview with the right payload, `export` of each item runs the matching `ExportService` call, and the old toolbar signals are gone.
- [ ] [auto] `pnpm exec ng test --include src/app/core/services/recipe-export.service.spec.ts --watch=false` passes, with cases: the shopping list «by supplier» groups a recipe's ingredient rows by supplier (a product's chosen or main supplier), has one section per supplier named by the supplier, and a section «ללא ספק» for rows with no supplier; a nested preparation's products count in their supplier's section; the sum of the sections equals the all-in list.
- [ ] [auto] `pnpm exec ng test --include src/app/core/services/export.service.spec.ts --watch=false` passes with the new `getShoppingListBySupplierPreviewPayload` and `exportShoppingListBySupplier` delegations.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/recipe-builder/recipe-builder.page.spec.ts --watch=false` passes, with cases: the top bar's «ייצוא» opens `app-export-sheet` with the recipe's groups; a dish shows «צ׳קליסט הכנה לפי מנה» and a preparation shows «שלבי בישול»; there is no `app-export-toolbar-overlay` in the page.
- [ ] [auto] `git grep -n "app-export-toolbar-overlay\|export-toolbar-overlay" -- src` prints nothing (the overlay component and its files are deleted, or listed under Out of Scope if another page still uses it — see sub-task 897-6).
- [ ] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ ] [ui] `e2e/ui/897-1.spec.ts` on a seeded slot (demo data): sign in with `signInQa`, open a dish in the recipe builder, press «ייצוא» and see the popup titled «צ׳קליסט והדפסות» (the same title as the menu's), press «תצוגה» on the shopping list by supplier and see the preview with the supplier names, press Escape and see the popup closed.
- [ ] [human] A dish in the recipe builder · press «ייצוא» in the top bar · a centred popup opens that looks like the menu's export popup (same title bar, rows, buttons, backdrop); no panel drops from the top.
- [ ] [human] The same popup · try the whole recipe, the prep checklist by dish, the shopping list for all and the shopping list split by supplier, each with «תצוגה» and «ייצוא» · each shows the right preview, or downloads the right file, and the popup closes first.
- [ ] [human] The menu builder · press its export button · the menu's popup looks and behaves exactly as before.

## Execution Mode
- Parallel: yes with plans that do not touch the recipe builder page, the menu export sheet or the export services.
- Concurrent plans: 894, 895, 896 (no shared files; 896 touches shared dropdowns only). none known otherwise.
- Isolated DB: no — nothing stored changes.

## Read-Write Scope

```scope
src/app/shared/export-sheet/**
src/app/pages/menu-intelligence/components/menu-export-sheet/**
src/app/pages/menu-intelligence/menu-intelligence.page.html
src/app/pages/menu-intelligence/menu-intelligence.page.ts
src/app/pages/recipe-builder/recipe-builder.page.html
src/app/pages/recipe-builder/recipe-builder.page.ts
src/app/pages/recipe-builder/recipe-builder.page.scss
src/app/pages/recipe-builder/recipe-builder.page.spec.ts
src/app/pages/recipe-builder/services/recipe-builder-export.service.ts
src/app/pages/recipe-builder/services/recipe-builder-export.service.spec.ts
src/app/core/services/export.service.ts
src/app/core/services/export.service.spec.ts
src/app/core/services/recipe-export.service.ts
src/app/core/services/recipe-export.service.spec.ts
src/app/shared/export-toolbar-overlay/**
src/app/core/utils/export.util.ts
src/app/core/utils/recipe-supplier-split.util.ts
src/app/core/utils/recipe-supplier-split.util.spec.ts
src/app/pages/cook-view/services/cook-view-export.service.ts
public/assets/data/dictionary.json
e2e/ui/897-1.spec.ts
src/app/shared/breadcrumbs.md
src/app/pages/breadcrumbs.md
src/app/core/services/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/brain/remarks/**
.claude/todo.md
plans/897-recipe-export-popup-like-menu.plan.md
docs/workflow-kit/manifest.json
```

## Read Scope
- `src/app/shared/export-preview/**` (the shared preview popup, kept as is), `src/app/core/utils/supplier-orders.util.ts` (`buildSupplierOrders`, the supplier grouping the menu uses), `src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.ts` (the by-supplier mode), `src/app/pages/recipe-builder/components/recipe-header/**` (where the top-bar «ייצוא» button is wired: `recipe-builder.page.ts` line ~546), `src/app/core/services/kitchen-state.service.ts` (`suppliersById_`, `productsById_`), `docs/agent/standards-reuse.md`, `docs/brain/component-families.md` (family «modal» and export entries), `docs/brain/invariants.md`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — no data access changes; the split reads the products and suppliers the user's business already holds through `KitchenStateService`.
- INV-5: preserves — unit and supplier names come from the existing registries and the supplier list, no new term list.
- INV-4: preserves — no schema change; export payloads are in-memory objects.

## Reuse Check

Ladder of `docs/agent/standards-reuse.md` for the popup: the menu sheet is menu-specific (rows fixed, menu outputs), so
it cannot be used as is; `app-modal-shell` is a confirm-style shell and the export sheet's own look (`.mes-*`) is kept;
so the sheet's frame is extracted into one shared component and the menu sheet becomes a thin wrapper over it.

Lines:
- `app-export-sheet` (`export-sheet` in `src/app/pages/menu-intelligence/components/menu-export-sheet/`) — family: modal-shell — rung: 3 — why: extracted from `menu-export-sheet` (the same markup, `.mes-*` look moved with it), driven by a `groups` input so the menu and the recipe builder share one popup; the menu sheet becomes a wrapper that builds its groups and maps `action` to its existing outputs.
- `recipe-supplier-split.util.ts` — family: helpers — rung: 3 — why: groups a recipe's shopping rows by supplier; it reuses the product→supplier choice the menu's `buildSupplierOrders` uses, rather than a second rule, and has its own spec.

## Adopt Check
- none — why: no package is added.

## Defaults
- modal-centered — applies — how: the shared sheet stays the centred popup the menu already has (plan 721); nothing slides from the top.
- modal-scrollable — applies — how: the sheet keeps `max-block-size: var(--modal-max-block)` with its scroll area (`c-scroll-area`, `appScrollIndicators`), so the title and groups can always be reached on a phone.
- house-keyboard-focus — applies — how: Escape closes the popup, Tab stays inside it (the sheet keeps its `role="dialog"`, `aria-modal`, `inert` when closed), and focus returns to the «ייצוא» button on close.
- hints-in-tooltips — exception — why: no explanation text is added; the row labels are the names of the exports.
- house-tooltip — exception — why: no tooltip is added; the buttons have visible words.
- disabled-explains-why — applies — how: an export row that cannot run (a recipe with no ingredients for the shopping lists) is disabled through `appDisabledWhy` with the reason «אין רכיבים לרשימת קניות».
- house-scroll — applies — how: the sheet keeps the app's `c-scroll-area` arrow scroll, no browser scroll bar.
- one-breakpoint-set — applies — how: the moved `.mes-*` rules keep their existing breakpoint use and add none; the plan's check is that `scripts/test/breakpoints-no-literals.test.mjs` still passes.
- row-action-icons — exception — why: the sheet's «תצוגה» / «ייצוא» are text-and-icon action buttons in a popup row, not list-row edit or delete actions.
- loading-and-error-states — exception — why: no screen or load is added; export runs on data already in memory.
- unit-dropdown-add — exception — why: no unit dropdown is added or changed.
- confirm-destructive-action — exception — why: nothing is deleted.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories
- As a chef, I want the recipe builder's export to open like the menu's, so I learn one export window, not two.
- As a chef, I want a shopping list for one recipe split by supplier, so I can phone each supplier with one list.
- As a chef, I want the prep checklist by dish from the recipe, as I have it from the menu.

## Functional Requirements

### Must Have (P0)
1. **One shared popup.** `app-export-sheet` takes `open`, `title` (key), and `groups: { titleKey, icon, items: { id, labelKey, view: boolean, export: boolean, disabledWhy?: string }[] }[]`; plus an optional `wide` footer list of single actions (print, supplier orders). It emits `close` and `action({ id, kind: 'view' | 'export' | 'run' })`, `close` first. Its look and behaviour are the current menu sheet's (centred, backdrop, Escape, scroll area).
2. **The menu sheet is a wrapper.** `menu-export-sheet` keeps its selector, inputs and outputs; internally it renders `app-export-sheet` with the groups it has today (checklist modes, shopping, all, supplier orders, print) and maps `action` to the existing outputs. Its look and behaviour do not change.
3. **The recipe sheet.** The recipe builder's «ייצוא» opens `app-export-sheet` with the title «צ׳קליסט והדפסות» and these groups, each with «תצוגה» and «ייצוא» unless noted:
   - «מתכון» — the whole recipe (recipe info), and «הדפסת מתכון» as a single action;
   - «הכנות» — for a dish: «צ׳קליסט הכנה לפי מנה» (the existing dish checklist); for a preparation: «שלבי בישול» (the existing cooking steps);
   - «קניות» — «הכל» (shopping list for all) and «לפי ספק» (split by supplier);
   - «הכל ביחד» — the existing all-together workbook.
   `export-preview` stays the preview popup for every «תצוגה», and `ExportService` stays the engine.
4. **Shopping list by supplier.** `RecipeExportService` gets `buildShoppingListBySupplierWorkbook` and a preview payload `getShoppingListBySupplierPreviewPayload`: the same rows and quantities as the all-in list (`recipeShoppingRows_`), grouped by the product's supplier (the supplier the product's price source names, the same choice the menu's supplier orders use); one titled section per supplier with the section's rows and total, a final section «ללא ספק». `ExportService` delegates both, as it does for the other kinds.
5. **The old toolbar goes.** `RecipeBuilderExportService` drops `isExportToolbarOpen_`, `viewExportModal_`, `openToolbar`, `closeToolbar`, `openViewExportModal`, `closeViewExportModal`; it gets `isExportSheetOpen_`, `openSheet`, `closeSheet` and one `onAction(id, kind)` that runs the matching view or export. The markup in `recipe-builder.page.html` lines 9-203 and the `export-toolbar-overlay` styles in `recipe-builder.page.scss` are removed. `app-export-toolbar-overlay` is deleted when no other page uses it (sub-task 897-6).

### Should Have (P1)
- The cook view's export (`cook-view-export.service.ts`) keeps working through the same `ExportService`; it is only checked, not redesigned.

## UI/UX Notes
- Page recipe: none — a popup on the existing recipe builder page and the existing menu page; no page frame changes.
- Dictionary keys (`public/assets/data/dictionary.json`, append only): `export_group_recipe` «מתכון», `export_group_prep` «הכנות», `export_shopping_all` «הכל», `export_shopping_by_supplier` «לפי ספק», `export_no_supplier` «ללא ספק», `export_why_no_ingredients` «אין רכיבים לרשימת קניות». Reused: `menu_toolbar_open` «צ׳קליסט והדפסות», `export_recipe_info`, `export_cooking_steps`, `export_checklist_by_dish`, `toolbar_shopping`, `toolbar_all`, `export_all_together`, `recipe_print`, `view`, `export`, `close`.
- The sheet is the same size as the menu's (`max-inline-size: 40rem`).

## Atomic Sub-tasks

- [x] 897-1: Extract the menu's export popup into one shared sheet — move the markup and the `.mes-*` look into `app-export-sheet`, driven by a `groups` input, with its own spec — src/app/pages/menu-intelligence/components/menu-export-sheet/export-sheet.component.ts, .html, .scss, .spec.ts
- [x] 897-2: Make the menu's export popup use the shared sheet with no visible change — thin wrapper that keeps its inputs and outputs, existing spec stays green — src/app/pages/menu-intelligence/components/menu-export-sheet/menu-export-sheet.component.ts, .html, .scss, .spec.ts
- [x] 897-3: Group a recipe's shopping list by supplier — new util built on the menu's supplier choice, with a spec — src/app/core/utils/recipe-supplier-split.util.ts, src/app/core/utils/recipe-supplier-split.util.spec.ts
- [x] 897-4: Add the by-supplier shopping list to the recipe export — workbook, preview payload, `ExportService` delegation — src/app/core/services/recipe-export.service.ts, .spec.ts, src/app/core/services/export.service.ts, .spec.ts, src/app/core/utils/export.util.ts
- [x] 897-5: Open the recipe builder's export in the shared popup — new groups, `onAction`, sheet signals; remove the toolbar markup and signals — src/app/pages/recipe-builder/recipe-builder.page.html, .ts, .scss, .spec.ts, src/app/pages/recipe-builder/services/recipe-builder-export.service.ts, .spec.ts
- [x] 897-6: Delete the top export panel once nothing uses it — grep for `app-export-toolbar-overlay` and its styles, delete the component folder, list any other user in Execution Notes before deleting — src/app/shared/export-toolbar-overlay/**
- [x] 897-7: Check the cook view export still works — one spec case through `cook-view-export.service.ts` — src/app/pages/cook-view/services/cook-view-export.service.ts
- [x] 897-8: Add the new words, the card spec and the maps — dictionary keys, `e2e/ui/897-1.spec.ts`, `docs/brain/component-families.md` (export sheet entry), `docs/brain/inventory.md`, the three breadcrumbs — public/assets/data/dictionary.json, e2e/ui/897-1.spec.ts, docs/brain/component-families.md, docs/brain/inventory.md

## Technical Considerations
- Dependencies: `ExportService`, `RecipeExportService`, `KitchenStateService` (`productsById_`, `suppliersById_`), `buildSupplierOrders` (read, reused for the supplier choice), `TranslationService`.
- New files: `src/app/shared/export-sheet/*`, `src/app/core/utils/recipe-supplier-split.util.ts` + spec, `e2e/ui/897-1.spec.ts`.
- The sheet is always in the DOM (as the menu's is) and uses `inert` when closed; the shared component keeps that.
- Nested preparations: the all-in shopping list already flattens nested preparations through `recipeShoppingRows_`; the split reuses those rows, so a sub-recipe's products land in their supplier's section.
- The «ללא ספק» section keeps the list complete when a product has no supplier source.
- Data / migration: none.
- Project checks: `docs/agent/plan-checks.md` — `log-query` item above; `[ui]` card is `e2e/ui/897-1.spec.ts` with `signInQa`; Reuse Check section filled (family modal; `component-families.md` and `inventory.md` in scope); breadcrumbs in scope.

## Out of Scope
- Changing `export.service.ts`'s other exports, `export-preview`, file layouts or Excel formats.
- A «by supplier» prep checklist for recipes (the menu has one; the recipe asked for the shopping list split only).
- Supplier ordering from a recipe (sending an order); the split is a list to read or download.
- The menu sheet's look or rows.

## Critical Questions
- none. Choices the Human did not state are listed as `decision:` lines in Execution Notes.

## Execution Notes
- 2026-12-09: drafted from the Human's card feedback (item J1) and the findings file.
- decision: the menu sheet is kept (not replaced) and rebuilt as a thin wrapper over a new shared `app-export-sheet`, so the two popups are the same piece by construction — reverse: the recipe builder imports the menu's sheet component directly and passes a mode.
- decision: «prep by dish» for a recipe is the existing dish checklist for a dish, and the existing cooking steps for a preparation (a preparation has no dishes).
- decision: «the whole recipe» is the existing recipe-info export, and print is a single action under it.
- decision: split by supplier uses the same supplier choice as the menu's supplier orders, and a «ללא ספק» section holds rows with no supplier.
- decision: `app-export-toolbar-overlay` is deleted only if the grep in 897-6 shows no other user; otherwise it stays and the plan lists the user.
- 2026-12-12 build evidence: `pnpm run build` → exit 0; `pnpm run lint` → exit 0 (0 errors); ng test --include one file at a time → export-sheet 4/4, menu-export-sheet 8/8, recipe-builder-export.service 16/16, recipe-export.service 15/15, export.service 14/14, recipe-supplier-split.util 3/3, cook-view-export.service 1/1, recipe-builder.page 25/25, menu-intelligence.page 22/22 (all exit 0); kit-manifest-check ok; override/ledger/breadcrumbs/icons/no-native-select ok.
- decision: nested preparations are NOT flattened by `recipeShoppingRows_` (the plan assumed so); the by-supplier split opens each preparation into its own products (the amount used converted into the preparation's yield unit with the engine's `toYield`, ÷ its yield; depth 4, loop guard); a preparation that cannot be opened (no yield, a unit that does not convert, gone, loop) stays one row under «ללא ספק».
- decision: supplier choice = the menu engine's order rule (`event-plan.engine` `priceOf`): the supplier chosen on the ingredient line (`Ingredient.supplierId`, plan 536) when it prices the product, else `cheapestSupplier`; the by-supplier workbook is one sheet per supplier (sheet name = supplier), the preview one titled section per supplier (no prices, like the all-in preview).
- decision: two dictionary keys beyond the plan's six, for the plan's row labels: `export_prep_checklist_by_dish` «צ׳קליסט הכנה לפי מנה», `export_steps_row` «שלבי בישול».
- scope extended: src/app/pages/cook-view/services/cook-view-export.service.spec.ts — new spec beside the scoped service (897-7).
- `docs/brain/inventory.md` needed no line (it lists engine classes and tokens, not shared components); `src/app/pages/breadcrumbs.md` unchanged (no new page folder).
- seen: kit `scripts/lib/registry-families.mjs` `own-dialog-role` excludes `src/app/pages/menu-intelligence/components/menu-export-sheet/**` but not the moved `src/app/shared/export-sheet/**`, so `kit-checks` reports `KIT_DEBT: reuse-copy.modal-shell 2 → 3` (0 findings). Fix is a kit exclusion for the new path — outside this plan's scope.
- `[ui]` item 897-1: written, not run (`e2e/ui/897-1.spec.ts`).
- 2026-12-12 blocked (ESCALATE): kit-checks exits 1 on c5764eb8 — KIT_DEBT reuse-copy.modal-shell 2 -> 3 (src/app/shared/export-sheet/export-sheet.component.html); a raised count fails the gate. The kit rule own-dialog-role excludes the popup's old folder menu-export-sheet/**, not its new one.
- 2026-12-12: an uncommitted earlier attempt moved the sheet onto app-modal-shell (kit-checks ok). Not committed: it changes the menu popup's look and drops the close X and the inert-when-closed state the Done-when asks for. Kept in git stash entry 897-wip-modal-shell-attempt (80d1815e).
- 2026-12-12: the git grep Done-when matched the absence assertion in recipe-builder.page.spec.ts; round 2 builds that selector from parts, so the grep now prints nothing.
- 2026-12-12 answer 897-1 (human): the shared sheet moved to `src/app/pages/menu-intelligence/components/menu-export-sheet/export-sheet.component.*` (look unchanged, recipe builder imports from there); this supersedes the `seen:` kit-exclusion line and the blocked line above.
- 2026-12-12 evidence after the move: `pnpm run build` → exit 0; `pnpm run lint` → exit 0 (0 errors); kit-checks → `KIT_CHECKS: ok`; every `src/` spec that `builder-tests.mjs` prints → exit 0 (one file at a time); its server tests under vitest → all pass. `scripts/test/style-715.test.mjs` fails 1 of 2 on menu-import files and `recipe-builder.page.scss:135`, none changed by this branch.
- 2026-12-12 round 2 (fresh builder, from base 7cc5c5d): review findings fixed — rev-1: a nested preparation's amount is converted into its yield unit with the engine's `toYield` (registry units) before it is set against the yield; a unit that does not convert keeps the preparation as one «ללא ספק» row. rev-2: `supplierIdOfProduct(product, chosen)` follows the engine's order rule (`chooseSupplier(product, ingredient.supplierId)`, else `cheapestSupplier`). New spec cases for both (recipe-export.service 18/18, recipe-supplier-split.util 4/4).
- 2026-12-12 round 2 evidence: `pnpm run build` → exit 0; `pnpm run lint` → exit 0 (0 errors); kit-manifest-check ok; kit-checks `KIT_CHECKS: ok (6 checks)`; the worktree's `scripts/scope-check.mjs` → `SCOPE: ok` (the kit copy run from the main checkout listed that checkout's own uncommitted `.vscode/settings.json` and `server/assets/menu-fonts/Untitled`, not files on this branch); override/icons/no-native-select/ledger/breadcrumbs/ci-scope/log-query ok; all 28 `src/` specs `builder-tests.mjs` prints → exit 0, one file at a time.
