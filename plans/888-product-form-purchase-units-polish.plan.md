# Plan 888 — Product form purchase units: equal heights, a calmer price question, a tidier price box, and field errors that do not push

Status: draft
Depends-on: none
Caused-by: 881, 805
Snapshot: a74780bab40ed8afb42cff740ba41ab39560e295
Source: Human card feedback 2026-12-09 (C1, C2, C3, C4, C6, C7)

## Problem Statement

Six small defects the Human found on the purchase-unit rows of the product form (`product-form.component`) and one app-wide rule:

1. **C1 — two boxes of one row differ in height.** In the extra-fields row of a purchase unit (`two-col-grid`, `data-testid="unit-extra-fields"`) the suppliers box (`app-custom-multi-select`, trigger `min-height: 2.25rem`, `padding-block: 0.5rem`) is taller than the barcode box (`.c-input`, `padding-block: 0.625rem`). They should be the same height.
2. **C2 — the «special price» question comes too early.** `onPriceOverrideBlur` runs on the blur of the special-price input and opens the confirm popup `save_price_confirm` every time the cursor leaves that one field, even to the next field in the same purchase-unit box. And pressing the product's Save button while the price is still being edited blurs the field first, so the question pops up on top of the save. The Human wants the question only when the person leaves the whole purchase-unit box, and none when they press Save (their last step).
3. **C3 — `.price-override-wrapper` has a right-hand divider** (`border-inline-end: 1px solid var(--border-default)`, with `margin-inline-end` and `padding-inline-end`). Drop the border.
4. **C4 — the `₪` sign sits outside the price input** as a sibling `<span class="math-text">₪</span>`. It should sit inside the input as a prefix.
5. **C6 — «ממוצע» shows for one price.** `chooseSupplier` (`core/engine/supplier-choice.ts`) returns `basis: 'average'` when exactly one supplier has a price (the line `if (priced.length) return … 'average'`), so the recipe ingredients table shows `.cost-average` («ממוצע») for a product with a single supplier price. One price is that price; «ממוצע» belongs only to two or more prices.
6. **C7 — a field error pushes other components.** `.c-field-error` (`src/styles.scss:650`) is `display: block` in the normal flow, so a message under a box moves the next box down (the Human's example: it pushes the quantity box). The class is used 64 times in 36 files (forms, dialogs, `app-form-field`'s own error line).

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm exec ng test --include src/app/core/engine/supplier-choice.spec.ts --watch=false` passes, with cases: one priced supplier → its price with basis `single` (not `average`), no matter whether it is chosen or not; two priced, none chosen → `average`; two chosen → `average`; a chosen unpriced supplier with one priced supplier left → `single`; the existing cases for one chosen, general price and no price are unchanged.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts --watch=false` passes, with cases: a product with one priced supplier shows no `.cost-average`; with two priced suppliers and no choice it shows it; choosing one of the two hides it.
- [ ] [auto] `pnpm exec ng test --include src/app/core/engine/event-plan.engine.spec.ts --watch=false` passes unchanged (the new basis value does not change which supplier a plan line merges by).
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/product-form/product-form.component.spec.ts --watch=false` passes, with cases: in an extra-fields row the suppliers box and the barcode box have the same rendered height (empty, and with one supplier chip); moving focus from the special-price input to another field of the same purchase-unit box opens no question; moving focus out of the box to another part of the page opens the question once; pressing the product Save button while the special-price input has focus and a different value saves, opens no question and keeps the typed price; answering «no» to the question puts the conventional price back as before; the special-price row has no `border-inline-end` and the `₪` sign is inside the price input's box (a child of the same `.c-input-wrapper`), before the input.
- [ ] [auto] `node --test scripts/test/style-888.test.mjs` passes: `src/styles.scss` ends with the plan 888 override block that gives `.c-field-error` `position: absolute`, and the original `.c-field-error` rule is still there unchanged; every file that uses `c-field-error` is listed in the test's table with the kind of parent it sits in (the proof that every use was looked at).
- [ ] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ ] [ui] `e2e/ui/888-1.spec.ts` (sign in with `signInQa`): open a product with a purchase unit, open «ספקים וברקוד», and assert the suppliers box and the barcode box have the same height; type an invalid barcode and assert the error line appears and the quantity box above it does not move (its top position is the same with and without the error).
- [ ] [human] A product form, a purchase unit with «ספקים וברקוד» open · look at the suppliers box next to the barcode box · both have the same height.
- [ ] [human] A product form, a purchase unit with «מחיר מיוחד» ticked · type a different price, press Tab to the next field in the same box, then click outside the box · no question appears on the Tab; one appears when you click outside the box; then type a price again and press the product's save button · it saves with no question.
- [ ] [human] The same price row · look at it · no vertical line on its edge, and the ₪ sign sits inside the price box in front of the number.
- [ ] [human] The recipe builder, a product with one supplier price · open its price cell · no «ממוצע»; a product with two supplier prices still shows «ממוצע».
- [ ] [human] Any form with a field error (product form with an empty name and a save, a purchase unit with a bad barcode, the auth window with a short password) · trigger the error · the message shows under its field and nothing else on the page moves.

## Execution Mode
- Parallel: yes with plans that do not touch `product-form`, `supplier-choice.ts` or `src/styles.scss`'s error block. Plan 889 also reads `supplier-choice.ts` (see Concurrent plans).
- Concurrent plans: 889 (same file `core/engine/supplier-choice.ts`: 888 changes only the one-supplier branch and the `PriceBasis` union; 889 reads it, and if it needs a change it follows 888's), 886, 887.
- Isolated DB: no — no stored data changes.

## Read-Write Scope

```scope
docs/brain/component-families.md
src/app/core/engine/event-plan.engine.spec.ts
src/app/core/engine/supplier-choice.ts
src/app/core/engine/supplier-choice.spec.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.html
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts
src/app/pages/inventory/components/product-form/product-form.component.ts
src/app/pages/inventory/components/product-form/product-form.component.html
src/app/pages/inventory/components/product-form/product-form.component.scss
src/app/pages/inventory/components/product-form/product-form.component.spec.ts
src/app/shared/custom-multi-select/custom-multi-select.component.scss
src/styles.scss
scripts/test/style-888.test.mjs
e2e/ui/888-1.spec.ts
docs/brain/remarks/**
.claude/todo.md
plans/888-product-form-purchase-units-polish.plan.md
docs/workflow-kit/manifest.json
```

## Read Scope
- `src/app/core/engine/event-plan.engine.ts` (reads `choice.basis`), `src/app/core/utils/product-source.util.ts`, `src/app/shared/supplier-picker/supplier-picker.component.ts`, `src/app/shared/form-field/form-field.component.html` and `.scss`, `src/app/shared/custom-multi-select/custom-multi-select.component.html`, the 36 files that use `c-field-error` (`grep -rl c-field-error src`), `docs/agent/conventions.md`, `.claude/skills/cssLayer/SKILL.md`, `docs/brain/inventory.md` (engine classes), `docs/brain/invariants.md`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- none of INV-1 to INV-7 is reached: the scope holds the client price rule file, one form, the engine stylesheet and tests; no server file, no write path, no shared schema, no taxonomy file and no AI route is in it.
- INV-5: preserves — no unit or term is added or renamed; the purchase-unit dropdowns are untouched.

## Reuse Check
- `.c-input-wrapper` for the ₪ prefix — family: engine-classes — rung: 1 — why: the existing engine class already draws a box with a leading sign and an input; no new class.
- The C7 override block — family: engine-classes — rung: 2 — why: an appended rule on the existing `.c-field-error` in `src/styles.scss` (append-only hotspot), not a new class; the original rule stays.
- `PriceBasis` gains the value `single` — family: supplier-picker — rung: 3 — why: the one price rule (plan 805) stays the only place that decides the price; the new value only names the case «one priced supplier».
- none — no new component, util, pipe or service
- `.override-box` — family: number-box — rung: 2 — why: a local width hook on the `.c-input-wrapper` of the special price; no look of its own.
- `.unit-extra-grid` — family: unit-rates — rung: 2 — why: a local hook on the extra-fields grid for the equal box heights (plan requirement 1).
- `.unit-barcode` — family: unit-rates — rung: 2 — why: a local hook that gives the barcode `.c-input` the same height as the suppliers box.

## Adopt Check
- none — why: no package is added.

## Defaults
- unsaved-changes-on-leave — applies — how: unchanged; the product form keeps its leave question. The C2 question is the special-price confirm, a different question, and is not asked when the person presses Save.
- confirm-destructive-action — exception — why: the special-price question does not delete or discard stored data; it confirms a typed price and is still asked when the person leaves the purchase-unit box.
- unit-dropdown-add — applies — how: the unit dropdowns of the purchase unit keep their add-unit option; this plan does not touch them.
- house-keyboard-focus — applies — how: Tab between the fields of a purchase-unit box asks nothing; leaving the box asks once; Escape and Enter keep their present behaviour.
- house-tooltip — exception — why: no tooltip is added or changed.
- one-breakpoint-set — applies — how: the C1 and C3 rules add no `@media` of their own; the existing phone block of the product form keeps its rules (the `.price-override-wrapper` phone block already has `border-inline-end: none`).
- loading-and-error-states — exception — why: no screen or load is added; the field error line keeps its text and its colour and only stops taking space.
- live-summary — exception — why: no summary box is added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories
- As a chef editing a product, I want the suppliers and barcode boxes to look like one row, so the form is calm.
- As a chef typing a special price, I want to be asked only when I leave the whole purchase-unit box, and never when I press Save, so my last step is not interrupted.
- As a chef, I want «ממוצע» to appear only when there really are two or more prices to average.
- As a chef filling any form, I want an error message that does not move the boxes around while I type.

## Functional Requirements

### Must Have (P0)
1. **C1 — equal heights.** The suppliers box (`app-custom-multi-select` trigger) and the barcode `.c-input` in `two-col-grid` render at the same block size when the suppliers box is empty or holds one chip line; more chips wrap onto more lines and the box grows (the barcode box keeps its height; the grid aligns to the top, `align-items: start`). The rule lives in `product-form.component.scss`, scoped to the extra-fields grid (`[data-testid]` is not a style hook: use a local class on that grid). Only if a product-form-local rule cannot reach the multi-select's trigger may a scoped modifier be added in `custom-multi-select.component.scss`, and then every other use of the multi-select is checked (the trigger's default look stays).
2. **C2 — the special-price question.** The question (`save_price_confirm`) is asked when focus leaves the whole purchase-unit box (`.scaling-box`): a `focusout` on the box whose `relatedTarget` is outside the box, with the same «different from the conventional price» test as today. Focus moving inside the box asks nothing. When the `relatedTarget` is the product's Save button (the form's submit button), nothing is asked and the typed price counts as confirmed (`overrideConfirmed = true`), so the save keeps it. The blur handler on the input is removed. A row in `isPending` state (a waiting unit, plan 881) keeps its confirmed price as today.
3. **C3 — no divider.** Remove `border-inline-end` from `.price-override-wrapper` (and the `padding-inline-end` and `margin-inline-end` that existed only to make room for it, if nothing else relies on them — the phone block already sets all three to none).
4. **C4 — ₪ as a prefix.** The price input and the ₪ sign sit in one `.c-input-wrapper`: the sign first (the `.math-text` span, as today), then the input, so the sign shows inside the box before the number. The input keeps `formControlName`, `step`, `min` and `appSelectOnFocus`; the `₪` sign is decorative (`aria-hidden`), the input keeps its placeholder `price` as its name.
5. **C6 — one price is not an average.** `PriceBasis` becomes `'supplier' | 'average' | 'single' | 'general' | 'none'`. In `chooseSupplier`, when exactly one supplier has a positive price and none of the chosen ones is priced (or none is chosen), the result is `{ supplierId: null, pricePerBaseUnit: price, basis: 'single' }`. `supplierId` stays null so the event-plan engine's `chosen` (`basis === 'supplier'`) and the supplier picker behave exactly as before; the recipe ingredients table keeps `basis === 'average'` for `.cost-average`, so «ממוצע» now shows only with two or more prices. Every other caller of `chooseSupplier` is read and listed in Execution Notes (`product-source.util.ts`, `product-import.component.ts`, `quick-edit-product-panel.component.ts`, `supplier-picker.component.ts`, `event-plan.engine.ts`): none switches on `average` except the recipe table.
6. **C7 — a field error that pushes nothing.** One override block appended at the end of `src/styles.scss` (before it, a comment «Plan 888»): `.c-field-error { position: absolute; font-size: 0.75rem; padding-block-start: 0.65rem; }` with no inset values, so the message keeps the place it would have had but takes no room (the Human's CSS, kept as the first option); plus `inline-size: max-content; max-inline-size: 100%` if the measured width needs it, and a `position: relative` rule on the usual parents (`app-form-field`, `.input-wrapper`, `.product-field`) so the message is placed against its field, not the page. The original `.c-field-error` rule stays untouched (append-only). Any other way that keeps a message from pushing is allowed if the spec and the table in `style-888.test.mjs` prove it; the builder writes the choice in Execution Notes.
7. **C7 — every use checked.** The builder walks the 36 files that use `c-field-error`, notes per file the parent it sits in and whether the message can now overlap a following element (a gap smaller than one line), and where it can, gives that parent a bottom margin of `1rem` through a selector in the same appended block of `src/styles.scss` (a component stylesheet is outside this plan's scope: ask `approved: <path>`). The list is the table in `scripts/test/style-888.test.mjs`.

### Should Have (P1)
- A `docs/brain/remarks/` entry: «field error takes no room; reserve a gap under a field that has one».

## UI/UX Notes
- Page recipe: none — a form's inner rows and an engine rule; no page frame changes.
- No new dictionary keys: the ₪ sign is a symbol, `price` and `save_price_confirm` exist.
- «ממוצע» is the existing key `price_average`.
- The error line keeps its text, colour (`var(--color-danger)`) and `role="alert"`; only its position changes. Logical CSS only.

## Atomic Sub-tasks

- [x] 888-1: Make the suppliers box and the barcode box the same height — scoped rule in the product form (a multi-select modifier only if needed) — src/app/pages/inventory/components/product-form/product-form.component.scss, src/app/pages/inventory/components/product-form/product-form.component.html, src/app/shared/custom-multi-select/custom-multi-select.component.scss
- [x] 888-2: Ask about a special price only when leaving the whole purchase-unit box, and never when pressing Save — focusout on the box, Save button recognised — src/app/pages/inventory/components/product-form/product-form.component.ts, src/app/pages/inventory/components/product-form/product-form.component.html, src/app/pages/inventory/components/product-form/product-form.component.spec.ts
- [x] 888-3: Drop the right-hand line of the special-price box and put ₪ inside the price input — src/app/pages/inventory/components/product-form/product-form.component.html, src/app/pages/inventory/components/product-form/product-form.component.scss
- [x] 888-4: Show «ממוצע» only when a product has two or more prices — new basis `single`, recipe table unchanged apart from its spec — src/app/core/engine/supplier-choice.ts, src/app/core/engine/supplier-choice.spec.ts, src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts
- [x] 888-5: Stop field error messages from pushing other components — appended override block on the engine class — src/styles.scss
- [x] 888-6: Check every use of the field error and fix the ones that would now overlap — the table of the 36 files; a gap where needed is added as a selector in the same appended block of src/styles.scss, and a use that needs its own component stylesheet stops the run with an approved: ask — scripts/test/style-888.test.mjs, src/styles.scss
- [x] 888-7: Add the sign-in card for the equal heights and the steady error line — e2e/ui/888-1.spec.ts

## Technical Considerations
- Dependencies: `ConfirmModalService`, `ConversionService` (`getSuggestedPurchasePrice`), `purchaseOptionState_` (the per-row `overrideConfirmed`/`isPending` state), `chooseSupplier`.
- New files: `scripts/test/style-888.test.mjs`, `e2e/ui/888-1.spec.ts`.
- Model changes: none (the `PriceBasis` union is a client engine type).
- Backend / API: none.
- Read the `cssLayer` skill (`.claude/skills/cssLayer/SKILL.md`) before any `.scss` edit; the five-group property order applies.
- C2 detail: the Save button is `type="submit"` in the same `<form>`; `focusout` gives `relatedTarget` = the button when it is clicked or reached by Tab. A click on the button with the mouse sets focus to it before `click` on all target browsers; Safari does not focus buttons on click, so there `relatedTarget` is null: the box's `pointerdown` on the form's submit button sets a one-tick flag as well (the spec covers the `relatedTarget` path; the flag path has its own case).
- `decision:` the new price basis is a new value `single` and not a supplier id on `basis: 'supplier'`, because the event-plan engine merges order lines by `chosen` (the supplier id of an explicit pick) and a sole supplier must keep merging as before.
- `decision:` C1 keeps the multi-select growing when it holds several chips; only the empty / one-line height is made equal (a fixed height would cut the chips).
- `decision:` the C7 override is appended in `src/styles.scss` (hotspot, append-only) using the Human's CSS first; the message may overlap what sits under it where the gap is smaller than one line, so the per-file check adds a gap where needed.
- Project checks: `docs/agent/plan-checks.md` — the `log-query` Done-when item is above; the `[ui]` card uses `signInQa`; Reuse Check filled; `src/styles.scss` is an append-only hotspot.

## Out of Scope
- Changing the purchase-unit price logic, the conventional price, or the save payload.
- The recipe builder's supplier choice per ingredient line (plan 889).
- A general redesign of form errors (a summary at the top, inline icons).
- The `unitSymbol`, `conversionRate` and `uom` boxes' own errors beyond the C7 rule.

## Critical Questions
- none. Choices the Human did not state are `decision:` lines in Technical Considerations and Execution Notes.

## Execution Notes
- 2026-12-09: drafted from the Human's card feedback of 2026-12-09 (C1, C2, C3, C4, C6, C7) with the Human's corrections: C1 is height (the suppliers box is TALLER), C2 also saves without asking on the product Save button, C7 any non-pushing way is fine.
- decision: ₪ is a prefix inside a `.c-input-wrapper`, not a placeholder (a placeholder disappears once a number is typed).
- decision: the C6 «single» value is added to `PriceBasis`; the spec for the event-plan engine is run unchanged to prove nothing else moved.
- 2026-12-11 (round 2, fresh builder from base a3685867): re-implemented from the base. Round 1 was sent back by the review for C7 (a message in a flex or grid parent with content after it stayed in the flow and pushed).
- scope: `docs/brain/component-families.md` was approved by the advisor (ask 888-1); the `PriceBasis` line is under `### supplier-picker`.
- C6 callers of `chooseSupplier` read: `product-source.util.ts` (price only), `product-import.component.ts` (price only), `quick-edit-product-panel.component.ts` (price only), `supplier-picker.component.ts` (price and `supplierId`, null for `single` as for `average`), `event-plan.engine.ts` (`chosen` only when `basis === 'supplier'`); only the recipe table reads `average`. An explicit pick of the only priced supplier stays `basis: 'supplier'` with its id (its price, never an average), so the event plan keeps merging explicit picks.
- C2: `focusout` on `.scaling-box` (made `tabindex="-1"` so a click on the box's own surface keeps focus in it); asks only after the special price had focus; a `relatedTarget` inside the box, focus still in the box (window lost focus) or a modal opened from the box asks nothing; the form's submit button as `relatedTarget`, or a `pointerdown` on it in the same tick (Safari), confirms the typed price with no question.
- C7 choice: the appended block keeps the Human's CSS for `.c-field-error` (absolute, no insets: in a block parent the message keeps its place). A last child goes under its parent (`inset-block-start: 100%`); `app-form-field` and the yield chip row put every message under the field; in a one-column flex or grid parent (19 listed, each with its own gap) the message stays in the flow at zero height and a negative margin of exactly that gap cancels the one gap it adds, so nothing before or after it moves, also when content follows it (round 1's finding); the dish rail moves its message to the strip end (`order: 1`); two lines keep their room on purpose (the booking offer line that replaces another line, the join page's signed-in status). Permanent room: `.scaling-row`, hours rows, client-form stacks, `.fda-body` fields with a hint (1rem), `.timeline-body` gap 0.75rem. The table is `scripts/test/style-888.test.mjs`.
- C1: a product-form rule that reaches into `app-custom-multi-select` is refused by kit-checks (`family-styled-from-outside`), so the multi-select got its scoped modifier: three custom properties (`--multi-select-min-block-size`, `--multi-select-padding-block`, `--multi-select-inner-padding-block`) whose defaults are the old values (2.25rem, 0.5rem, 0.5rem); only `.unit-extra-grid` sets them. Every other use keeps its look (no other file sets them; the compact and chip variants still set their own height and padding after it).
- Evidence (after the last code commit f8e976d8):
  - `pnpm ng test --include …/product-form.component.spec.ts --watch=false` → TOTAL: 43 SUCCESS
  - `pnpm ng test --include …/supplier-choice.spec.ts --watch=false` → TOTAL: 18 SUCCESS
  - `pnpm ng test --include …/recipe-ingredients-table.component.spec.ts --watch=false` → TOTAL: 36 SUCCESS (the NG0205 search_error lines are teardown logs, not failures)
  - `pnpm ng test --include …/event-plan.engine.spec.ts --watch=false` → TOTAL: 31 SUCCESS (spec unchanged)
  - `pnpm ng test --include …/custom-multi-select.component.spec.ts --watch=false` → TOTAL: 10 SUCCESS
  - `node --test scripts/test/style-888.test.mjs` → pass 10, fail 0
  - kit-checks → `KIT_CHECKS: ok (6 checks)`; kit-manifest-check → 0 unclassified; scope-check → `SCOPE: ok`
- `e2e/ui/888-1.spec.ts` written, not run (no running app or QA login in the builder's folder).
