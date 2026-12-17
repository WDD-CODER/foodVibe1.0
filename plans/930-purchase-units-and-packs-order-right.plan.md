# Plan 930 — Purchase units and packs: easy to add, kept from an import, and ordered in whole packs, never in spoons or grams

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-07 (findings F-028, F-004, F-011, F-029, F-083, F-080)

## Problem Statement

A chef who sells and buys in packs (a crate of tomatoes, a carton of cream, a tray of eggs) hits six problems around her own purchase units.
Findings (folder `C:\Users\danwe\Documents\foodvibe-readiness\findings\`): [F-028](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-028.md) (Major), [F-004](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-004.md), [F-011](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-011.md), [F-029](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-029.md), [F-083](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-083.md), [F-080](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-080.md) (all Minor).

- F-028: the order card line reads "6.8 ק"ג (1 ארגז)" but the card totals ₪59.16 instead of ₪84.76, because the crate counts only when it is linked to the supplier behind a small button ("ספקים וברקוד") in the pack row; nothing says it is not linked. The eggs line reads "363 יח' (19965 גרם)" at ₪363.00 instead of 13 trays = ₪390.00.
- F-004: adding the unit "ארגז" opens a second dialog "הזן מפתח אנגלי" and the save button stays dim with no reason.
- F-011: the import row shows the pack "מארז 2 ק"ג" with the chip "יחידת רכש לא מוכרת – לא תישמר", and the saved product has no purchase unit.
- F-029: the wholesaler order says "שמן זית 0.44 ליטר (30 כף)" and the saved line stores purchase unit tbsp: a recipe measure is the order unit. Same for eggs ("701 גרם").
- F-083: the shared shopping list of two events rounds cartons per event: cream 41.25 + 16.5 L = 57.75 L shows 6 cartons (4 + 2) when 5 are needed (₪1,080.00, not ₪1,296.00); eggs show no tray count.
- F-080: the event Excel's shopping sheet carries English pack words ("1 carton", "2 crate", "1 sack") and spoons or grams as pack units ("96 כף" of olive oil, "1.65 גרם" for 30 eggs).

Code, verified on main:
- `packOf` in `src/app/core/utils/supplier-orders.util.ts` accepts a purchase option only when it lists the line's supplier (`supplierIds.includes`) and its `uom` equals the product's base unit; an option with no supplier, and the product's first option when it is a spoon, are not handled as a pack.
- `computeEventPlan` in `src/app/core/engine/event-plan.engine.ts` (line ~402) sets `line.purchase` to the FIRST purchase option that is not the base unit, so a spoon or a starter "gram" option wins.
- `mergePurchases` in `src/app/core/engine/merged-plan.ts` adds the per-event pack counts (`existing.pack.count + line.pack.count`) instead of rounding up the merged quantity once.
- `buildShoppingListTable` and `buildShoppingTrip` in `src/app/core/utils/shopping-list-table.util.ts` write units with `heUnit` (a fixed word list), so a key the chef created ('crate', 'carton') stays English.
- `KeyResolutionService.ensureKeyForContext(name, 'unit')` (`src/app/core/services/key-resolution.service.ts`) opens the translation-key modal for a Hebrew name with no dictionary entry; the same service sits behind `UnitRegistryService.registerUnit` and `UnitCreatorComponent.onNameLeave`.
- `POST /product-import/apply` in `server/routes/product-import.js` (line ~250) saves a new product's pack only when `knownUnits.has(purchaseUnit)`.

## Goals & Success Criteria

Goal: a purchase unit is added with a Hebrew name only, an import keeps the pack it shows, and supplier orders, the merged shopping list and the event Excel read in whole real packs ("1 ארגז", "5 קרטון", "13 מגש") with the right price, never in spoons, grams or English keys (findings [F-028](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-028.md), [F-004](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-004.md), [F-011](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-011.md), [F-029](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-029.md), [F-083](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-083.md), [F-080](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-080.md)).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/supplier-unit.util.spec.ts` → passes with new cases for `isRecipeMeasureUnit`: `tablespoon`, `tbsp`, `teaspoon`, `tsp`, `cup`, `pinch`, `gram`, `kg`, `ml`, `liter` and the Hebrew `כף`, `כפית`, `כוס`, `קורט`, `גרם` are measures; `crate`, `carton`, `tray`, `ארגז`, `מגש`, `unit` are not.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/supplier-orders.util.spec.ts` → passes with new cases from the findings: tomatoes at ₪8 a kg from supplier S1 with a crate of 10 kg that lists no supplier: the line for 6.8 kg reads 1 crate at ₪80.00 and the card with the onion line (₪4.76) totals ₪84.76 (not ₪59.16); eggs (base unit `unit`, ₪1 each) with a starter option `gram` listed for the supplier and a tray of 30: 363 eggs → 13 trays at ₪390.00 (not ₪363.00) and 132 eggs → 5 trays at ₪150.00; olive oil at ₪30 a liter whose first option is a tablespoon of 0.015 liter: 0.442 liter → no pack, line text `שמן זית – 0.44 ליטר` with ₪13.26 and no spoon word, also in the "copy all" message; an option that lists another supplier is not used for this supplier.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/engine/event-plan.engine.spec.ts` → passes with new cases: for olive oil whose first purchase option is a tablespoon and second a 16-liter tin, the raw line's `purchase` is the tin; with only the tablespoon option there is no `purchase`; eggs with a starter `gram` option and a tray of 30 get the tray.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/engine/merged-plan.spec.ts` → passes with new cases: cream of two events 41.25 L and 16.5 L with a carton of 12 L at ₪216 → one merged line 57.75 L = 5 cartons at ₪1,080.00 (not 6 and ₪1,296.00), and `perEvent` still lists 41.25 and 16.5; eggs 363 + 132 = 495 units with a tray of 30 → 17 trays; a merged line with no pack is unchanged; the stock offset after the merge still rounds up once.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/shopping-list-table.util.spec.ts` → passes with new cases: the purchase column of the shopping sheet and of the shopping trip uses the translated Hebrew name of the pack (a key `crate` that the dictionary maps to `ארגז` reads `ארגז`), falls back to the fixed word list, and never shows a spoon or gram option as the pack.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/unit-key.util.spec.ts` → passes (new file): `deriveUnitKey` gives a key that matches `^[a-z][a-z0-9_]*$` for `ארגז`, `קרטון`, `מגש`, `שק`, `פח`; the same name always gives the same key; a second different name that would give a key already taken gets the suffix `_2`; a Latin name (`crate`) keeps its letters; an empty name gives null.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/key-resolution.service.spec.ts` → passes (new file): a Hebrew unit name with no dictionary entry returns a derived key, adds the Hebrew label to the dictionary and never opens the translation-key modal; a Hebrew name already in the dictionary resolves as before; the other contexts (category, allergen, supplier, course, preparation and section categories) still open the modal.
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/product-import-route.test.js`) → all tests pass on the in-memory database, with new cases: a new product row with pack `מארז` and quantity 2 on a kg product imported for a supplier is saved with `purchaseOptions: [{ unitSymbol: 'מארז', conversionRate: 2, uom: 'kg', supplierIds: [<supplier>] }]` (the finding's chocolate: price ₪60 a kg from "מארז 2 ק"ג - 120"); the same with no supplier keeps the pack without `supplierIds`; a pack with no quantity is still not saved; a pack whose unit is a known unit behaves as before.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/product-import/product-import.component.spec.ts` → passes with new cases: a new row with an unknown pack name and a quantity shows the chip `import-flag-new-pack` with the hint key `import_flag_new_pack_hint` (not "לא תישמר"); an unknown pack name with no quantity keeps the chip `import-flag-unknown-unit`.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Event page of an event moved to "הזמנות", window "הזמנות לספקים", the vegetable supplier's card (tomatoes with an own crate of 10 ק"ג that was never linked to the supplier) · read the tomatoes line · it reads "6.8 ק"ג (1 ארגז)" and the card total reads ₪84.76.
- [human] Inventory, a product, "הוסף יחידת רכש", type `ארגז`, pick `הוסף "ארגז"`, type 10 and press "אשר ושמור יחידה" · the dialog closes and the pack row appears with no second dialog asking for an English key.
- [human] Inventory, "ייבוא מוצרים", supplier `סיטונאות אלון` · paste `שוקולד מריר - מארז 2 ק"ג - 120 ש"ח`, make the row a new product, press "שמור הכל", open the saved product · the pack `מארז` of 2 ק"ג is listed in its purchase units and the import row showed a note that it will be saved as a new pack.
- [human] Production units, the merged unit of two events that both order cream · tab "רשימת קנייה", cream line of the wholesaler · reads 57.75 ליטר (5 קרטון).
- [human] Event page, "צ׳קליסט והדפסות", row "הכל", "ייצוא", sheet "רשימת קניות" · the pack column reads Hebrew pack names ("1 קרטון", "2 ארגז", "1 שק"), no spoon and no grams for the eggs.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (here: the new chip on an import row, its explanation is a tooltip)
- [human] any screen with a unit dropdown · open the dropdown · an add-unit option is there and opens the add-unit popup; the new unit is selected after saving
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it

Proved later by (Phase 3, run by the loop, not the builder): kept script pc-d01 (F-004, the script types the English key today: it must stop typing it), kept script pc-d02 (PC-D02-02 the 2 ק"ג chocolate pack kept as a purchase unit at ₪60.00 a ק"ג, CT-D02-04 the 5 ק"ג pack at 55 a ק"ג), kept script ct-d11 (CT-D11-59 cream 57.75 ליטר = 5 קרטון, ₪1,080.00; the eggs 17 מגש line of the merged list; CT-D11-18, -22, -26, -45, -48, -51 egg cards at 13 and 5 trays), kept script pc-d14 (PC-D14-26 the shopping sheet's pack column in Hebrew). New check row F-028: product `עגבניות` ₪8 a ק"ג with its own pack `ארגז` = 10 ק"ג linked to no supplier, an event needing 5.44 kg net moved to "הזמנות", open "הזמנות לספקים" → the vegetable supplier's card reads "6.8 ק"ג (1 ארגז)" on the tomatoes line and the card total reads ₪84.76 (crate ₪80.00 + onion ₪4.76). New check row F-029: olive oil whose first purchase unit is the tablespoon (0.015 ליטר), an event using 0.442 ליטר, open "הזמנות לספקים" → the line reads "שמן זית – 0.44 ליטר" with ₪13.26, no "כף" anywhere, and the text from "העתק הכל" matches.

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/supplier-unit.util.ts
src/app/core/utils/supplier-unit.util.spec.ts
src/app/core/utils/supplier-orders.util.ts
src/app/core/utils/supplier-orders.util.spec.ts
src/app/core/engine/event-plan.engine.ts
src/app/core/engine/event-plan.engine.spec.ts
src/app/core/engine/merged-plan.ts
src/app/core/engine/merged-plan.spec.ts
src/app/core/utils/shopping-list-table.util.ts
src/app/core/utils/shopping-list-table.util.spec.ts
src/app/core/utils/unit-key.util.ts
src/app/core/utils/unit-key.util.spec.ts
src/app/core/services/key-resolution.service.ts
src/app/core/services/key-resolution.service.spec.ts
src/app/core/breadcrumbs.md
src/app/core/services/breadcrumbs.md
server/routes/product-import.js
server/test/product-import-route.test.js
src/app/pages/inventory/components/product-import/product-import.component.ts
src/app/pages/inventory/components/product-import/product-import.component.html
src/app/pages/inventory/components/product-import/product-import.component.spec.ts
docs/agent/standards-domain.md
docs/brain/inventory.md
docs/brain/component-families.md
src/app/core/engine/event-plan.service.spec.ts
src/app/core/engine/plan-snapshot.spec.ts
src/app/core/engine/portions-plan.spec.ts
src/app/core/services/export.service.spec.ts
src/app/core/services/menu-export.service.spec.ts
src/app/core/services/menu-intelligence.service.spec.ts
src/app/core/services/metadata-registry.service.spec.ts
src/app/core/services/plan-snapshot.service.spec.ts
src/app/core/services/preparation-registry.service.spec.ts
src/app/core/services/recipe-cost.service.spec.ts
src/app/core/services/unit-registry.service.spec.ts
src/app/core/utils/prep-sheet-groups.util.spec.ts
src/app/core/utils/purchase-orders.util.spec.ts
src/app/core/utils/stock-offset.util.spec.ts
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the import route keeps its per-business scoping and permission check; the new pack is written onto the product the import already creates.
- INV-2: preserves — no cross-business read or write is added.
- INV-4: preserves — the pack uses the existing `purchaseOptions` shape, still validated by the server's product schema (`unitSymbol` 1 to 40 characters).
- INV-none: preserves — nothing else is touched; the translation-key flow is changed for the unit context only and the dictionary stays the one place a key's Hebrew name lives.

## Reuse Check

- `unit-key.util.ts` (`deriveUnitKey`) — family: taxonomy — rung: 3 — why: it replaces the English-key question for units inside the existing key-resolution flow (`KeyResolutionService`, `sanitize-key.util.ts`); no other util derives a unit key.
- none else — the recipe-measure test joins `supplier-unit.util.ts` (the one purchase-unit lookup), the merge fix and the pack choice extend their existing files.

## Adopt Check
- `deriveUnitKey` — verdict: skip — why: a short domain rule (Hebrew letters to a key), no package fits; the shared tool must not change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan changes no form
- confirm-destructive-action — exception — why: nothing is deleted
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — applies — how: the new import chip explains itself with the shared tooltip [appTooltip] and the text key `import_flag_new_pack_hint`, as the other import chips do
- unit-dropdown-add — applies — how: the add-unit popup stays the way a unit is created (`UnitRegistryService.openUnitCreator`); only its key step is no longer asked
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: the dimmed save button of the English-key dialog disappears with that dialog; no other control changes
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — applies — how: the same shared tooltip box for the new chip, so it opens on hover, focus and tap
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: the shared tooltip already hides on a tap elsewhere
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: no AI call is changed
- show-source-file — exception — why: no uploaded file is added or changed

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a private chef, I want my order to say "1 crate" and cost a crate so that I pay what the supplier will charge.
- As a chef with a Hebrew keyboard only, I want to add a pack by its Hebrew name so that I am never asked for an English word.
- As a caterer who plans two events together, I want the shared list to round up once so that I do not buy a carton too many.

## Functional Requirements

### Must Have (P0)
- [ ] A purchase unit that lists no supplier counts as sold by every supplier of the product when an order line is priced and shown in packs; one that lists the line's supplier wins over one that lists none; one that lists only other suppliers is not used.
- [ ] A recipe measure (spoon, teaspoon, cup, pinch, gram, kg, ml, liter) is never an order pack and never the line's purchase unit; the first real pack wins.
- [ ] The merged shopping list adds the quantities of the events first and rounds up to whole packs once; cost follows the final count.
- [ ] The shopping sheet's and shopping trip's unit words come from the dictionary first.
- [ ] A new purchase unit with a Hebrew name gets its key derived automatically; the translation-key modal is not opened for units.
- [ ] A new product imported with a pack and its quantity keeps the pack as a purchase unit linked to the import's supplier.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame change; one chip text on the import row and fewer dialogs.
- New dictionary keys: `import_flag_new_pack` = "יחידת רכש חדשה – תישמר על המוצר"; `import_flag_new_pack_hint` = "שם היחידה לא ברשימת היחידות, לכן היא תישמר כיחידת רכש של המוצר הזה בלבד.".
- The existing keys `import_flag_unknown_unit` and `import_flag_unknown_unit_hint` stay for a pack typed without a quantity.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Tell a recipe measure from a real pack — `isRecipeMeasureUnit(symbol)` in the purchase-unit lookup: the keys of spoon, teaspoon, cup, pinch, gram, kg, ml and liter (with `tbsp`, `tsp` and their Hebrew words); spec with the lists of the first Done-when item — src/app/core/utils/supplier-unit.util.ts, src/app/core/utils/supplier-unit.util.spec.ts
- [x] A2: Order in the real pack even when it was never linked to the supplier — `packOf` takes the first non-measure option measured in the base unit that lists the supplier, else the first that lists none; spec with the tomato, egg and oil numbers of the finding — src/app/core/utils/supplier-orders.util.ts, src/app/core/utils/supplier-orders.util.spec.ts
- [x] A3: Stop a spoon or a gram from becoming the line's purchase unit — the engine's `purchase` choice skips recipe measures; spec — src/app/core/engine/event-plan.engine.ts, src/app/core/engine/event-plan.engine.spec.ts
- [x] A4: Round the shared shopping list's packs once — after the events' lines are summed, every merged line with a pack gets `count = ceil(merged quantity / pack size)`, its purchase count follows and its cost is the cost of one pack times that count (the same formula the stock offset already uses); spec with the cream and egg numbers — src/app/core/engine/merged-plan.ts, src/app/core/engine/merged-plan.spec.ts
- [x] A5: Write Hebrew pack words in the shopping sheet and the shopping trip — a small unit-word function that asks the translation first and the fixed word list second; spec — src/app/core/utils/shopping-list-table.util.ts, src/app/core/utils/shopping-list-table.util.spec.ts
- [x] A6: Derive a unit's key from its Hebrew name — `deriveUnitKey(name, takenKeys)` turns Hebrew letters into a lower-case Latin key, keeps Latin names, adds `_2`, `_3` on a clash and gives null for an empty name; spec; the util is listed in the folder map and in the reuse registries — src/app/core/utils/unit-key.util.ts, src/app/core/utils/unit-key.util.spec.ts, src/app/core/breadcrumbs.md, docs/brain/inventory.md, docs/brain/component-families.md
- [x] A7: Stop asking for an English key when a unit is added — in `ensureKeyForContext`, the `unit` context with a Hebrew name that has no dictionary entry derives the key, writes the Hebrew label to the dictionary and returns the key without opening the modal; the other contexts are unchanged; the written rule in the domain standards says so; new service spec — src/app/core/services/key-resolution.service.ts, src/app/core/services/key-resolution.service.spec.ts, src/app/core/services/breadcrumbs.md, docs/agent/standards-domain.md
- [x] A8: Keep the pack an import row shows — a new product row with a pack name and a quantity is saved with that pack as a purchase unit (symbol as typed, `uom` the base unit, `supplierIds` the import's supplier when there is one) whether or not the unit name is already in the registry; test with the chocolate numbers — server/routes/product-import.js, server/test/product-import-route.test.js
- [x] A9: Say on the import row that the pack will be kept — the chip for an unknown pack name with a quantity reads "יחידת רכש חדשה – תישמר על המוצר" with its tooltip; a pack with no quantity keeps the old chip; spec — src/app/pages/inventory/components/product-import/product-import.component.ts, src/app/pages/inventory/components/product-import/product-import.component.html, src/app/pages/inventory/components/product-import/product-import.component.spec.ts

## Technical Considerations
- Chosen over linking at creation: the order side now treats a pack with no supplier as sold by every supplier, exactly how `RecipeCostService.productLineCost_` already prices such a pack, so a product the chef never linked still orders right, and the import links the pack at creation.
- A pack that lists only other suppliers is never used for a supplier that does not list it.
- The planned-cost snapshot stored when an event enters "הזמנות" keeps its old totals until the event is saved again (rule R-44, by design).
- `deriveUnitKey` keys are stored in the unit's `key` and in the dictionary next to the Hebrew name; a later rename of the Hebrew name changes only the label.
- Server tests use the in-memory test database; nothing seeds, migrates or writes the shared local database.

## Out of Scope
- The event Excel's "מחיר מכירה 0" on every dish and the missing costs in exported files (readiness cause C-34); this plan fixes only the shopping sheet's pack words and units.
- The "ספקים וברקוד" toggle layout in the pack row, a price per line on the order cards (F-039), and the English-key dialog for categories, allergens, suppliers and menu-section terms (their dialogs stay; F-004 notes them, the cause names only the purchase unit dialog).
- The kept readiness script `pc-d01.readiness.ts` that types the English key: updating it belongs to the loop's Phase 3 (named in scope only because the tests gate reads the "Proved later by" line).
- The recipe row that picks a pack by itself (readiness cause C-15).

## Critical Questions
- Q: Link a new pack to its supplier at creation, or warn on the order? A: decided by Planner (recommended): neither: a pack that lists no supplier counts for every supplier of the product, in orders as in recipe costs; the import links its pack to the import's supplier at creation. No hidden button remains between the chef and a right order.
- Q: Keep asking for an English key? A: decided by Planner (recommended): not for units. The key is derived and the Hebrew name is stored in the dictionary; the rule line in `docs/agent/standards-domain.md` is updated for units only. Categories, allergens, suppliers and the other contexts keep the modal (not in this cause).
- Q: What if two different Hebrew names derive the same key? A: decided by Planner (recommended): the second gets `_2` (then `_3`), so no unit is ever merged by accident.

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-07.
- behaviour: a purchase option with no `supplierIds` is sold by every supplier of the product.
- behaviour: when several non-measure options qualify, the one that lists the supplier wins, else the first one in the product's order.
- behaviour: a pack typed on import with a name the registry does not know is kept on that product only (the registry gains no new unit).
- behaviour: the merged list's pack count is `ceil(merged quantity / pack size)` before the stock offset, and the stock offset rounds again on what is left to buy.
- behaviour: unit words in the Excel come from the dictionary first, then the fixed list, then the key itself.
- size: about 13 source files plus their specs and two new files (`unit-key.util.ts`, `key-resolution.service.spec.ts`) across orders, merge, the Excel, key resolution and the import; one cause, one plan, no spare number was given to split it. A1 to A5 (orders and lists) and A6 to A9 (key and import) are independent halves if a run needs smaller steps.
- scope extended: none needed; the old totals of the fixture (157.75) moved to 164 in `supplier-orders.util.spec.ts`, `plan-snapshot.spec.ts`, `plan-snapshot.service.spec.ts` (the unlinked tomato crate now counts: 2 whole crates).
- evidence: ng test (21 spec files incl. all of the plan's) -> 433 SUCCESS; vitest test/product-import-route.test.js -> 26 passed; pnpm run build -> exit 0; pnpm run lint -> 0 errors.
- behaviour: the import chip for an unknown pack with a quantity is `import-flag-new-pack`; with no quantity the old chip stays.
- [ui] items: none are written as e2e specs; the [human] items stay for the Human.
