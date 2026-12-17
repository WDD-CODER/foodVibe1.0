# Plan 927 — A recipe row starts in the product's own unit, offers grams, and keeps the number you typed

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-15 (findings F-003, F-025, F-058)

## Problem Statement

When a chef picks a product in a recipe row, the row chooses a unit by itself, and the choice can be a pack.

- A product with a pack unit (tomatoes in kg, a crate of 10 kg) starts the row in the crate; "2,400" typed for the tomatoes becomes 2,400
  crates and the sauce costs ₪240,000. The list of units for a kg product has no "גרם", so the grams of a recipe cannot be typed.
  ([F-003](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-003.md))
- Relinking a row that an AI draft made ("200 גרם" of chicken) to the chef's own chicken keeps 200 but silently switches the unit to
  kilograms: ₪8,003.91 for a schnitzel; eggs come back as a tray (1 tray ₪36.00 for one egg) and breadcrumbs as 50 kg.
  ([F-025](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-025.md))
- The starter products carry English test names as pack units: "סוכר חום" starts in "jarjar". ([F-058](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-058.md))

Code today (`src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.ts`): `onItemSelected` sets the unit to
`purchaseOptions[0].unitSymbol` whenever the product has a pack unit (and the amount to 1), and keeps a typed unit only for a row that has no link yet
(plan 490); `getAvailableUnits` lists the base unit, the pack units and a sub-recipe's yield units, nothing else.

## Goals & Success Criteria

Goal: a recipe row starts in the product's own unit, grams are offered for a product counted in kilograms (and millilitres for liters),
a relinked row keeps what the chef or the AI typed, and a pack unit with no Hebrew name is not offered by itself.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/recipe-row-units.util.spec.ts --include=src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts` passes. It reproduces the findings' numbers: tomatoes in ק"ג at ₪10.00 with a crate of 10 ק"ג: picking them starts the row in "ק"ג" with an empty amount (not "ארגז"), the unit list holds "ק"ג", "גרם", "ארגז" and "הוסף יחידה חדשה", and 2,400 גרם cost ₪24.00 (PC-D01-07); a row of 200 גרם relinked to the own chicken (ק"ג, ₪40.00) stays 200 גרם and costs ₪8.00, not ₪8,000 (RS-D03-19); picking `ביצים L` (base unit "יחידה", tray of 30 at ₪36.00) starts in "יחידה" and one egg costs ₪1.20; a row whose unit the new product cannot read (200 גרם relinked to a product counted only in "יחידה") returns to the product's unit with an empty amount and shows a message; "סוכר חום" (ק"ג, pack "jarjar" of 750 גרם at ₪10.47) starts in "ק"ג", its list holds "ק"ג", "גרם" and "הוסף יחידה חדשה" and no "jarjar", while a saved row already in "jarjar" still shows it and still costs ₪10.47.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/recipe-builder` · in the first ingredient row search a product that has a pack unit and pick it · the unit box shows the product's own unit (ק"ג), the amount is empty, and the list holds "גרם", the pack unit and "הוסף יחידה חדשה".
- [human] `/recipe-builder` · open an AI draft, click the name chip of a line that reads "200 גרם", pick the own product · the line still reads 200 גרם and its cost is the cost of 200 גרם.
- [human] any screen with a unit dropdown · open the dropdown · an add-unit option is there and opens the add-unit popup; the new unit is selected after saving (check it on an ingredient row of `/recipe-builder`).

Proved later by (Phase 3, run by the loop, not the builder): the kept scripts pc-d01 (F-003; truth rows PC-D01-07, PC-D01-10), ct-d01 (F-003 caterer) and rs-d03 (F-025; RS-D03-19) of the readiness folder. New check row F-058: Recipe builder > first ingredient row > search "סוכר חום" and pick the first result > read the "יחידה" box and open its list → expected the box reads "ק"ג" with no "jarjar" and the list holds "ק"ג", "גרם" and "הוסף יחידה חדשה".

## Execution Mode
- Parallel: no — no other plan of this set touches the recipe row.
- Concurrent plans: none.
- Isolated DB: no
- No stored-data change (not a hold): the starter products keep their pack units as they are; the row only stops offering a unit that has no Hebrew name. Deleting or renaming those starter units in the shared catalog (`__master__` products and unit terms) would be a data change and is left out; if it is wanted, it is its own plan with `Hold: big check — changes stored data (starter catalog pack units)`.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/recipe-row-units.util.ts
src/app/core/utils/recipe-row-units.util.spec.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts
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

- INV-5: preserves — units stay `taxonomyTerms` of kind `unit`; the row only reads the unit registry and the dictionary and writes no term.
- INV-none: preserves — no server, schema, route or data-service file is in scope.

## Reuse Check

- `src/app/core/utils/recipe-row-units.util.ts` (`rowUnitsFor`, `defaultRowUnit`) — family: helpers — rung: 3 — why: one pure unit rule for a recipe row, in the util folder beside `supplier-unit.util.ts` and `recipe-units.util.ts`; it reuses `unitFamily` and `SYSTEM_UNITS` from `@schemas/units/to-base`; keeps the large table component from growing.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unit-dropdown-add — applies — how: the row's unit dropdown keeps its `__add_unit__` option and `onUnitChange` still opens `UnitRegistryService.openUnitCreator` (unchanged); the new list is built before that option is appended in `getUnitOptions`.
- confirm-destructive-action — exception — why: this plan adds no delete or discard
- ai-knows-now — exception — why: this plan makes no AI request; the AI draft is only an existing source of rows
- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: this plan does not change that behaviour
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want a picked product to start in its own unit, so that the number I type is the number I mean.
- As a chef, I want to type grams for a product counted in kilograms, so that I can write my recipe the way I cook it.
- As a chef fixing an AI draft, I want the amount and unit I typed to stay when I change the product, so that nothing turns into 200 kilos.

## Functional Requirements

### Must Have (P0)
- [ ] Picking a product sets the row's unit to the product's base unit and leaves the amount empty (0); a pack unit is never chosen by the row.
- [ ] A product counted in a mass unit (`gram` or `kg`) offers both "גרם" and "ק"ג"; a product counted in a volume unit (`ml` or `liter`) offers both "מ"ל" and "ליטר"; other products offer what they offered before.
- [ ] Relinking a row that already has an amount and a unit (the name chip) keeps both when the new product's unit list holds that unit; when it does not, the row takes the product's base unit with an empty amount and shows an error toast naming the old unit. A row with no link yet keeps its typed amount and unit as in plan 490.
- [ ] A pack unit whose key is only English letters, digits or underscore and has no Hebrew name in the dictionary (`TranslationService.translate(key) === key`) is not listed for a product row, unless it is a system unit, the product's base unit or the row's current unit.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — the recipe builder's ingredient row keeps its layout; only the default unit, the unit list and one toast change.
- New key in `public/assets/data/dictionary.json` (append): `ingredient_unit_reset`: "היחידה {unit} לא מתאימה למוצר הזה. הוזנה היחידה של המוצר, הקלידו את הכמות מחדש."
- The unit list keeps its order: base unit first, then the converted unit (גרם before ק"ג only when the base is grams), then the pack units, then "הוסף יחידה חדשה".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Write the one pure rule for a recipe row's units — `defaultRowUnit(product)` returns the base unit (`'gram'` when empty); `rowUnitsFor(product, hasName)` returns the base unit, then its mass or volume partner (`unitFamily` from `@schemas/units/to-base`), then the pack units except those that are English-only with no Hebrew name (system units, the base unit and a unit passed as `keep` always stay); spec with tomatoes + crate, brown sugar + jarjar, eggs in "unit", and a volume product — `src/app/core/utils/recipe-row-units.util.ts`, `src/app/core/utils/recipe-row-units.util.spec.ts`
- [x] A2: Start a picked product in its own unit with an empty amount — in `onItemSelected` replace the pack-unit default and the `hasPurchaseOptions ? 1 : 0` amount with `defaultRowUnit(product)` and 0 for a product; a sub-recipe keeps its yield unit — `src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.ts`
- [x] A3: Offer grams (or millilitres) on products counted in kilograms (or liters) and hide unnamed English pack units — `getAvailableUnits` for a product uses `rowUnitsFor(product, (key) => this.translation_.translate(key) !== key)`; `getUnitOptions` still appends the row's current unit and the add-unit option — same component
- [x] A4: Keep a typed amount and unit when a linked row is relinked — in `onItemSelected` with `isEditingName` and an amount above 0, keep `keptUnit` when it is in the new product's `rowUnitsFor` list, else set the base unit, amount 0 and show `ingredient_unit_reset` through `userMsg_.onSetErrorMsg`; the unlinked-row rule of plan 490 stays as it is — same component
- [x] A5: Cover the rows with the findings' numbers and the new key — specs for tomatoes (₪10.00/kg, crate of 10 kg: start in ק"ג, 2,400 גרם = ₪24.00), own chicken (200 גרם = ₪8.00 at ₪40.00/kg), eggs (1 יחידה = ₪1.20), a unit the product cannot read (reset and message), brown sugar (no jarjar; a saved jarjar row still costs ₪10.47); add the key — `src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A6: Record the new util — one line each in `docs/brain/inventory.md` and the `helpers` family of `docs/brain/component-families.md` — those two files

## Technical Considerations
- Dependencies: `unitFamily`, `SYSTEM_UNITS` from `@schemas/units/to-base`, `TranslationService`, `UnitRegistryService`, `RecipeCostService` (the cost already converts gram and kg through the registry).
- New files needed: `src/app/core/utils/recipe-row-units.util.ts` and its spec.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none (see Execution Mode).
- Project checks: reuse (helpers family, docs lines), dictionary key named, log-query item.

## Out of Scope
- Changing or deleting the starter catalog's pack units and unit terms (a data change, its own plan with a hold).
- The cook view showing "8 ק"ג" instead of 8,000 גרם (PC-D13) and the English key a new unit asks for (F-003 repeat note).
- Other screens' unit lists (the product form, stock count, import).
- Making a pack unit the default when the chef usually buys by the pack (no such preference exists).

## Critical Questions
- Q: Should the amount of a freshly picked product start at 1 or empty? A: decided by Planner (recommended): empty (0) — the chef types what the recipe needs; 1 of a base unit is rarely right.
- Q: When a relinked row's unit does not fit the new product, keep the number? A: decided by Planner (recommended): no — reset to the product's own unit with an empty amount and say so, because the old number meant another unit.
- Q: How is an "unnamed English pack unit" recognised? A: decided by Planner (recommended): an English-only key with no Hebrew name in the dictionary; a unit the chef named in Hebrew through the translation window passes.

## Execution Notes
- behaviour: a pack unit is never picked for a row; it stays in the list (when it has a Hebrew name) and in any saved row that already uses it.
- behaviour: a freshly picked product's amount starts empty instead of 1.
- behaviour: the English-only pack units are hidden in the recipe row only; the product form and the starter data are unchanged.
- behaviour: a relink that cannot keep the unit shows an error toast (`ingredient_unit_reset`) rather than guessing a conversion.
- size: 2 source files, 1 new util, 2 specs.
- open plans sharing files: draft plan 928 (spoons, cups, pinches) also changes the ingredient table component; run the two in one order.
- evidence: ng test (util spec + table spec) -> exit 0, 54 SUCCESS; pnpm run build -> 0; pnpm run lint -> 0 (0 errors); override, ledger, breadcrumbs, log-query, lint:icons, lint:no-native-select -> 0.
- plan 889 spec updated: the kg product's unit list now also holds gram (expected by this plan).
- cost figures (₪24.00, ₪8.00, ₪1.20) rest on the unchanged RecipeCostService; the component spec asserts unit, amount, list and toast.
- [ui] items are [human]; none written as e2e.
