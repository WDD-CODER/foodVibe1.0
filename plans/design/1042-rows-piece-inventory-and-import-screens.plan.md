# Plan 1042 — Values beside the name on the inventory, receiving, import and platform screens

Status: draft
Track: design
Depends-on: 1041
Snapshot: da9d0d24

## Problem Statement

Plan 1041 adds the shared rows piece (`.c-rows*`) for "a name and its values" and moves two dashboard cards onto it.
The order-by-stock screen, the receiving screen, the stock count panels, the sales import and the platform AI examples
still push a name to one edge of a wide card and its numbers, fields or buttons to the other, so on a big screen the
eye has to travel across the screen to connect them. The Human finds these screens hard to read (2026-12-30).

Three of these places are a name with a few values and move onto the piece: the order-by-stock lines, the "already
counted" lines of a voice or text count, and the lines of a finished count. The others are forms, a drag list or a
card with long text, where the piece would break the controls. They get a small change in their own styles that keeps
the controls beside the name.

## Goals & Success Criteria

**Primary:** on the screens below, a row's values, fields and buttons sit right beside its name on a wide screen, and
every field, button and behaviour works as before, on a computer and on a phone.

- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/reorder/reorder.component.spec.ts` passes. New and kept cases: a supplier card holds `ul.c-rows.c-rows--wide` with one `.c-rows__head`; an order line is a `li.c-rows__row` that holds the name, the three stock values, the quantity input with its `label`, for a money role the price and the supplier picker; for staff the head has five titles and no price title.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/receiving/receiving.page.spec.ts` passes. New and kept cases: `.rc-line-head` has `justify-content: flex-start` and `.rc-line` has a `max-inline-size` other than `none`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/stock-count/stock-ai-draft/stock-ai-draft.component.spec.ts` passes. New and kept cases: a conflict is a `li.c-rows__row` under one `.c-rows__head`, holding both amounts and both buttons; the name of a not-recognised line has `flex-grow` 0.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts` passes. New and kept cases: a finished count's lines are `li.c-rows__row` under one `.c-rows__head`; an owner has three titles, staff two.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/stock-count/stock-area-editor/stock-area-editor.component.spec.ts` passes. New and kept cases: `.sae` has a `max-inline-size` other than `none`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.spec.ts` passes. New and kept cases: `.sales-import__name` and `.sales-import__dish` have `flex-grow` 0.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/platform-dashboard/components/platform-ai-shots/platform-ai-shots.component.spec.ts` passes. New and kept cases: `.ai-shot` has `justify-content: flex-start` and `.ai-shot__body` has `flex-grow` 0.
- [auto] `node --test scripts/test/style-710.test.mjs scripts/test/style-711.test.mjs` → exit 0.
- [auto] `node scripts/reuse-lint.mjs --check-registry` → exit 0.
- [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/inventory/reorder` on a big screen, as an owner · look at a supplier card, then open "מכוסה" · the card is only as wide as its content, each product's numbers, quantity box, price and supplier button sit beside its name under column titles, and typing a quantity and saving a draft work as before. On a tablet and a phone each line stacks and the quantity box still works.
- [human] `/inventory/count` · open a finished count under "ספירות קודמות", open an area's product editor, and run a voice or text count that names an already counted product · the numbers, the remove buttons and the replace and keep buttons sit close to their product names.
- [human] `/receiving/<order id>` (from "הזמנות בדרך" on `/inventory/reorder`) on a big screen · look at a line · the status chip sits beside the product name, the fields are not stretched across the screen, and saving works as before.
- [human] `/restaurant-menu/sales/import` · choose a sales file with an unknown item · the dish list, factor box and buttons sit beside the item name, and confirm and skip work.
- [human] `/platform` as the platform admin · look at "דוגמאות AI למתכונים" · each example's button sits right after its text, not at the far edge.

## Execution Mode
- Parallel: yes
- Concurrent plans: 1040 (not 1038 and not 1039: both edit `src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts`, so this plan runs before or after them, never beside them)
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/styles.scss
src/app/pages/inventory/components/reorder/reorder.component.html
src/app/pages/inventory/components/reorder/reorder.component.scss
src/app/pages/inventory/components/reorder/reorder.component.spec.ts
src/app/pages/receiving/receiving.page.scss
src/app/pages/receiving/receiving.page.spec.ts
src/app/pages/inventory/components/stock-count/stock-ai-draft/stock-ai-draft.component.html
src/app/pages/inventory/components/stock-count/stock-ai-draft/stock-ai-draft.component.scss
src/app/pages/inventory/components/stock-count/stock-ai-draft/stock-ai-draft.component.spec.ts
src/app/pages/inventory/components/stock-count/stock-count.component.html
src/app/pages/inventory/components/stock-count/stock-count.component.scss
src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts
src/app/pages/inventory/components/stock-count/stock-area-editor/stock-area-editor.component.scss
src/app/pages/inventory/components/stock-count/stock-area-editor/stock-area-editor.component.spec.ts
src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.scss
src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.spec.ts
src/app/pages/platform-dashboard/components/platform-ai-shots/platform-ai-shots.component.scss
src/app/pages/platform-dashboard/components/platform-ai-shots/platform-ai-shots.component.spec.ts
public/assets/data/dictionary.json
docs/brain/component-families.md
docs/brain/inventory.md
scripts/test/style-710.test.mjs
scripts/test/style-711.test.mjs
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — style rules and templates only; no data, service, route or server file changes.
- INV-6: preserves — only the look of rows in `stock-ai-draft` and `platform-ai-shots` changes; no AI call, key or server route changes.

## Reuse Check

- `.c-rows--wide` and `.c-rows-card--wide` (modifiers of the plan 1041 rows piece) — family: engine-classes — rung: 3 — why: a row with five values, or with fields and buttons, does not fit a tablet; the modifiers stack it up to the tablet width the same way the piece already stacks on a phone — uses: .c-rows, .c-rows-card, $break-tablet-max, --space-1, --space-2, --space-3, --color-text-muted, --fs-xs

## Adopt Check

- none — why: a rung-3 extension of the project's own engine classes; no package and no new capability

## Defaults

- one-breakpoint-set — applies — how: the shared breakpoint names ($break-phone-max, $break-tablet-max) in every @media
- empty-state-on-list — exception — why: no list is added; every existing empty state stays
- app-list-container — exception — why: rows inside a card or panel, not a list on a page
- house-column-carousel — exception — why: not list pages; the groups stack under the name on narrow screens
- row-action-icons — exception — why: no edit, remove or delete action is added or changed
- loading-and-error-states — exception — why: no data request is added or changed
- confirm-destructive-action — exception — why: nothing is deleted or discarded; only unused style rules leave the code
- deleted-product-keeps-recipe-row — exception — why: no product is deleted and no recipe row changes
- unit-dropdown-add — exception — why: no unit dropdown is added or changed
- house-scroll — exception — why: no scrolling block is added; the area editor keeps its app-scroll-area
- unsaved-changes-on-leave — exception — why: no form, field or route guard is added or changed; the existing guards stay
- hints-in-tooltips — exception — why: no hint is added or changed; the existing [appTooltip] hints keep their elements and texts
- anchored-popup — exception — why: no popup is added; app-supplier-picker is unchanged
- house-tooltip — exception — why: no new hint is added; the existing shared tooltips stay
- live-summary — exception — why: no summary or total calculation changes
- tooltip-tap-dismiss — exception — why: the tooltip directive is not changed
- dropdown-opens-down — exception — why: no dropdown is added or changed
- ai-knows-now — exception — why: no AI call changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).
Plan 1041 lands first; its `.c-rows*` block in `src/styles.scss` is expected and is not a conflict.

## User Stories
- As a chef, I want a product's numbers and boxes right beside its name so that I never type a quantity against the wrong product.
- As a chef, I want the rows to work on my tablet and phone as they do on a computer.

## Functional Requirements

### Must Have (P0)
- [ ] Order-by-stock lines, count conflicts and finished-count lines use the `.c-rows*` piece.
- [ ] Order-by-stock lines and count conflicts stack up to the tablet width; nothing overflows its card.
- [ ] Receiving lines, the area editor, sales import links, not-recognised count lines and AI examples keep their controls beside the name.
- [ ] Every `data-testid`, input, button, accessible label, tooltip and behaviour stays.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-board — הזמנה לפי המלאי (`/inventory/reorder`): header, cards and footer buttons stay; rows and card width change.
- Page recipe: recipe-list — ספירת מלאי (`/inventory/count`): the panels keep their frame; rows and the editor's width change.
- Page recipe: recipe-detail — קבלת סחורה (`/receiving/:orderId`): line boxes get a maximum width.
- Page recipe: recipe-form — ייבוא מכירות (`/restaurant-menu/sales/import`): link rows only.
- Page recipe: recipe-board — הפלטפורמה (`/platform`): AI example cards only.
- Behaviour: none new (the area editor keeps its existing drag).
- Hebrew RTL; logical properties only; no typed widths in `@media`.
- New keys in `public/assets/data/dictionary.json` (appended):
  - `reorder_col_price`: "מחיר"
  - `stk_ai_col_choice`: "מה לעשות"
  - `stk_col_value`: "שווי"
- Existing keys used as they are: `product` ("מוצר"), `reorder_par`, `reorder_on_hand`, `reorder_on_order`, `reorder_to_order`, `stk_ai_on_sheet`, `stk_ai_suggested`, `stk_col_amount`, `shopping_total`.

## Mockups
- none — same rows piece as plan 1041; no approved mockup file, so the run shows each changed page as a design card.

## Atomic Sub-tasks

- [x] A1: Let a rows group stack on a tablet too — append at the end of `src/styles.scss` (after the plan 1041 block), headed by a comment naming plan 1042, one `@media (max-width: $break-tablet-max)` block: `.c-rows-card--wide { align-self: stretch; justify-self: stretch; inline-size: auto; }`, `.c-rows--wide, .c-rows--wide .c-rows__row { display: block; }`, `.c-rows--wide .c-rows__head { display: none; }`, `.c-rows--wide .c-rows__name { display: block; }`, `.c-rows--wide .c-rows__values { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3); margin-block-start: var(--space-2); }`, and `.c-rows--wide .c-rows__label` with exactly the declarations plan 1041 gives `.c-rows__label` inside its `@media (max-width: $break-phone-max)` block (the label becomes visible inline). Change no existing rule — `src/styles.scss`
- [x] A2: Move the order-by-stock lines onto the rows piece — `src/app/pages/inventory/components/reorder/reorder.component.html`, `reorder.component.scss`, `src/app/pages/inventory/components/reorder/reorder.component.spec.ts`, `public/assets/data/dictionary.json`
  - Card: the `article` with `data-testid="reorder-card"` gets `class="c-glass-card c-rows-card c-rows-card--wide reorder__card"` (drop `c-stack`). The "on the way" article is not touched.
  - Order lines: replace `<div class="c-stack reorder__list" role="list">` inside that card with `<ul class="c-rows c-rows--wide" [style.--rows-values]="canMoney_() ? 5 : 4">`. First child `<li class="c-rows__head" aria-hidden="true">` with `<span>`s for `product`, `reorder_par`, `reorder_on_hand`, `reorder_on_order`, `reorder_to_order` and, inside `@if (canMoney_())`, `reorder_col_price` (all through `translatePipe`).
  - Each line: `<li class="c-rows__row" data-testid="reorder-line" [attr.data-product-id]="item.line.productId">` with `<bdi class="c-rows__name">{{ item.name }}</bdi>` and `<span class="c-rows__values">`. Each value is a `<span class="c-rows__value">` that starts with `<span class="c-rows__label">` + its title key, except the order value, whose label is the existing `<label>`.
  - Value 1 (`data-testid="reorder-par"` on the value span): `qtyText(item.line.par, item.line.unit)`.
  - Value 2: the existing `@if (item.line.onHand === null)` block with the `reorder-not-counted` span (keep `tabindex`, tooltip, class `reorder__mark`); else `<span data-testid="reorder-on-hand">` with the quantity, followed by the existing `reorder-stale` mark when `staleDays !== null`.
  - Value 3 (`data-testid="reorder-on-order"` on the value span): `qtyText(item.line.onOrder, item.line.unit)`.
  - Value 4 (`class="c-rows__value reorder__order"`): `<label class="c-rows__label" [for]="'reorder-qty-' + item.line.productId">` with `reorder_to_order`, then the unchanged `.reorder__qty` span (input and mark button), the unit note and the pack note.
  - Value 5, only inside `@if (canMoney_())`: label `reorder_col_price`, then the unchanged `reorder-line-price` span (same condition) and the unchanged `app-supplier-picker` block with its comment. The value span is always drawn for a money role, even when both are empty.
  - Covered lines inside `details[data-testid="reorder-covered"]`: `<ul class="c-rows c-rows--wide" [style.--rows-values]="3">` with a head of `product`, `reorder_par`, `reorder_on_hand`, `reorder_on_order`; rows `<li class="c-rows__row" data-testid="reorder-covered-line">` with the name and three values built the same way (`data-testid="reorder-covered-on-order"` on the third value span).
  - `.scss`: delete `.reorder__line`, `.reorder__line-name`, `.reorder__values`, `.reorder__num`; keep every other rule; add inside the layer `.reorder__order { display: inline-flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }`.
  - Dictionary: append `reorder_col_price`.
  - Spec: in the two cases that expect the string `reorder_on_order: 3` and `reorder_on_order: 6`, expect instead that the element's `.c-rows__label` text is `reorder_on_order` and that the element's text contains `3` (or `6`). Add the cases named in the Done-when line. All other assertions stay.
- [x] A3: Keep the receiving chip beside the name and stop the fields stretching — `src/app/pages/receiving/receiving.page.scss`, `src/app/pages/receiving/receiving.page.spec.ts`: in `.rc-line-head` replace `justify-content: space-between` with `justify-content: flex-start`; add `max-inline-size: 40rem` to the `.rc-line` rule that holds `gap`, `padding` and `border` (not to the shared `.rc-page, .rc-panel, .rc-line` rule). The template is not changed. Spec: one new `it` that calls `create()` and reads `getComputedStyle` of the first `.rc-line-head` and `.rc-line`.
- [x] A4: Move the count conflicts onto the rows piece and keep a not-recognised line's controls beside its words — `src/app/pages/inventory/components/stock-count/stock-ai-draft/stock-ai-draft.component.html`, `stock-ai-draft.component.scss`, `src/app/pages/inventory/components/stock-count/stock-ai-draft/stock-ai-draft.component.spec.ts`, `public/assets/data/dictionary.json`
  - In the `stk-ai-conflicts` section keep the `h4` and replace the `@for` rows with `<ul class="c-rows c-rows--wide" [style.--rows-values]="3">`: head `<li class="c-rows__head" aria-hidden="true">` with `product`, `stk_ai_on_sheet`, `stk_ai_suggested`, `stk_ai_col_choice`; each conflict `<li class="c-rows__row">` with `<span class="c-rows__name">{{ c.name }}</span>` and `c-rows__values`: (1) `c-rows__value c-rows__value--muted` with label `stk_ai_on_sheet` and `<bdi>{{ c.onSheet }}</bdi>`; (2) the same for `stk_ai_suggested` / `c.suggested`; (3) `c-rows__value stock-ai__choice` with label `stk_ai_col_choice` and the two unchanged buttons, replace first, keep second.
  - The unmatched section's template is not changed.
  - `.scss`: change `.stock-ai__name` from `flex: 1 1 8rem` to `flex: 0 1 auto`; add `.stock-ai__choice { display: inline-flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }`. `.stock-ai__row` and `.stock-ai__muted` stay (the unmatched lines use them).
  - Dictionary: append `stk_ai_col_choice`. Spec: the cases named in the Done-when line.
- [x] A5: Move the finished-count lines onto the rows piece — `src/app/pages/inventory/components/stock-count/stock-count.component.html`, `stock-count.component.scss`, `src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts`, `public/assets/data/dictionary.json`
  - The `ul.stock-count__past-lines` becomes a `<div class="stock-count__past-lines" data-testid="stk-past-lines" (click)="$event.stopPropagation()">` (drop `role="list"`) holding `<ul class="c-rows" [style.--rows-values]="isOwner_() ? 2 : 1">`. The wrapper is needed because `.c-rows` sets its own margin and padding.
  - Head `<li class="c-rows__head" aria-hidden="true">`: `product`, `stk_col_amount` and, inside `@if (isOwner_())`, `stk_col_value`.
  - Each line `<li class="c-rows__row" data-testid="stk-past-line">`: `<bdi class="c-rows__name">{{ line.name }}</bdi>`, then `c-rows__values` with (1) `c-rows__value` holding label `stk_col_amount` and `<span dir="ltr">{{ line.qtyText }}</span>`; (2) inside `@if (isOwner_())` a `c-rows__value` that is always drawn and holds, inside `@if (line.value !== null)`, label `stk_col_value` and `<span dir="ltr" data-testid="stk-past-line-value">`.
  - Total line (same `@if` as now): `<li class="c-rows__row stock-count__past-line--total" data-testid="stk-past-total">` with name span `shopping_total`, an empty `c-rows__value`, and a `c-rows__value` with label `stk_col_value` and the `dir="ltr"` total.
  - `.scss`: in `.stock-count__past-lines` keep only `grid-column: 1 / -1`, `margin-block: var(--space-2)`, `padding-inline: var(--space-4)`; delete the `.stock-count__past-line` rule; keep `.stock-count__past-line--total`.
  - Dictionary: append `stk_col_value`. No `.ts` change. Spec: the cases named in the Done-when line.
- [x] A6: Keep the area editor's remove buttons close to the names — `src/app/pages/inventory/components/stock-count/stock-area-editor/stock-area-editor.component.scss`, `src/app/pages/inventory/components/stock-count/stock-area-editor/stock-area-editor.component.spec.ts`: add `max-inline-size: 28rem` to `.sae`. The template and the drag rules stay. Spec: one new `it` that calls `setup()` and checks the computed `maxInlineSize` of `.sae` is not `none`.
- [x] A7: Keep a sales import link's controls beside the item name — `src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.scss`, `src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.spec.ts`: in `.sales-import__name` change `flex: 1 1 12rem` to `flex: 0 1 18rem`; in `.sales-import__dish` change `flex: 2 1 14rem` to `flex: 0 1 20rem`; inside the existing `@media (max-width: $break-phone-max)` block add `.sales-import__name, .sales-import__dish { flex: 1 1 100%; }`. The template is not changed. Spec: in a new `it`, `setup()`, `choose()` the file text of the existing "guesses the columns" case, then check the computed `flexGrow` of both elements is `'0'`.
- [x] A8: Keep an AI example's button right after its text — `src/app/pages/platform-dashboard/components/platform-ai-shots/platform-ai-shots.component.scss`, `src/app/pages/platform-dashboard/components/platform-ai-shots/platform-ai-shots.component.spec.ts`: in `.ai-shot` change `justify-content: space-between` to `justify-content: flex-start` and add `max-inline-size: 48rem`; in `.ai-shot__body` change `flex: 1 1 14rem` to `flex: 0 1 32rem`. The template and class names stay (e2e specs use them). Spec: one new `it` with one shared row that checks the computed `justifyContent` of `.ai-shot` and `flexGrow` of `.ai-shot__body`.
- [x] A9: Register the two modifiers — in `docs/brain/component-families.md`, under `### engine-classes`, right after the plan 1041 rows piece line, add: "Rows piece, tablet (plan 1042): `.c-rows--wide` and `.c-rows-card--wide` stack the rows up to the tablet width, for a group with many values or with fields and buttons." Run `node scripts/inventory.mjs`, then `node scripts/reuse-lint.mjs --check-registry` — `docs/brain/component-families.md`, `docs/brain/inventory.md`

## Technical Considerations
- Dependencies: the plan 1041 block in `src/styles.scss`; `app-supplier-picker`; no component class (`.ts`) changes.
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none; money stays behind `canMoney_()` and `isOwner_()` as now.
- Security surface: none.
- Data / migration: none.
- Project checks: the log-query Done-when item; Page recipe lines; new dictionary keys named; hotspots appended only.

## Out of Scope
- `.rc-line-head` does not move onto the rows piece: each receiving line is a form (several fields, a problem panel, price fields), not a name with values.
- `.sae-row` does not move: it is a drag list; a row lifted by drag leaves the shared grid and would lose its columns.
- `.sales-import__link` does not move: a dish dropdown, an input, buttons, a "skipped" state and an error line per row; content-sized columns would jump as dishes are picked.
- `.ai-shot` does not move: a card with a long free-text request, and browser specs depend on its markup.
- The "on the way" rows of the order-by-stock screen (`.reorder__way-row`, added by plan 1037) — not part of this group; a later plan.
- The `.c-list` default columns and the dashboard cards of plan 1041.

## Critical Questions
- none

## Execution Notes

### Build (orch-builder, 2026-12-31)
- Focused Angular specs of the 7 changed components: `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=…` → exit 0, TOTAL: 196 SUCCESS.
- The other Angular specs that builder-tests.mjs lists (29 files) → exit 0, TOTAL: 490 SUCCESS.
- Server tests it lists (`pnpm exec vitest run …` in `server/`) → 358 passed.
- `pnpm run build` → exit 0 (the initial-bundle budget warning remains).
- `node scripts/reuse-lint.mjs --check-registry` → exit 0 (after `orch-state.mjs prepare` built `server/generated/schemas`).
- `node --test` debt-981/982/983, style-709/710/711/720, breakpoints → 39 pass, 1 fail: style-720 "above the plan 720 marker", a part of `src/styles.scss` this branch does not change (the diff against `origin/orch/rows-shared` only appends at the end).
- This Chrome reports `flex-start` as `flow-start`, so the two `justify-content` specs compare with a probe element styled `flex-start`.
- A2 value 4 and A4 value 3 wrap their controls in a `.c-cluster` span instead of the new classes `.reorder__order` / `.stock-ai__choice`: kit-checks rejects both (not in Reuse Check, and equal to each other), and a layered rule loses to `.c-rows__value` anyway.
- The three new maximum widths are written `min(N, 100%)` (the form `table-sheet` and `waitlist-drawer` use): they bound one box, not a page, and the bare number counts as `page-local-width` debt.

### Retry (orch-builder, 2026-12-31, finding undone-1)
- `pnpm run build` → exit 0.
- `pnpm exec eslint` on the branch's 10 changed `.ts` / `.html` files under `src/app/` → exit 0.
- The whole `pnpm run lint` and `pnpm run test:ci` are gate suites: a builder does not run them; the gate does.
