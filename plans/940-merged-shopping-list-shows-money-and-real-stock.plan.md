# Plan 940 — The merged shopping list shows each line's price, each supplier's total, the stock that covers it, and the real stock on covered lines

Status: draft
Track: fix
Depends-on: 930
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-24 (findings F-074, F-075)

## Problem Statement

When a chef buys for two events together, the merged list shows quantities only, and a covered line on the supplier order card shows the wrong stock.

- The shared shopping list of a production unit (`/production-units/:id`, tab "רשימת קנייה") has no price on any line, no total per supplier and no grand total; a line fully covered by stock reads "שמן זית 0 ליטר (0 פח)" with two shares "0 · 0" and not "מכוסה מהמלאי" as the single-event card does.
  ([F-074](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-074.md)) Rule R-40 and R-D03: merging adds the quantities, spends the stock once and adds the line costs.
- On the supplier order card of one event a covered line says "במלאי 3.2 ק"ג" when the stock is 5, and "1.44 ליטר" when it is 2: the stock is cut down to the need, so the chef cannot tell he has plenty left. A line that is not covered (onion 0.5, potatoes 4) reads right.
  ([F-075](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-075.md))

Code today: `mergePurchases` (`src/app/core/engine/merged-plan.ts`) calls `applyStockOffset` and keeps only the new totals and quantities, dropping each line's stock result, so the page cannot say "covered"; `production-units.page.html` prints name, quantity and split only;
`applyStockOffset` (`src/app/core/utils/stock-offset.util.ts`) sets `inStock` to `used` (the part of the stock the line consumed, at most the need) instead of the stock that was there.

## Goals & Success Criteria

Goal: the merged shopping list shows a price per line, a total per supplier card, a grand total and "מכוסה מהמלאי" on lines the stock covers (money only for a money role), and every supplier order card shows the real stock on a covered line.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/stock-offset.util.spec.ts --include=src/app/core/engine/merged-plan.spec.ts` passes. It reproduces F-075 and the merged numbers: rice need 3.2 ק"ג with 5 on hand gives `inStock` 5, `toOrder` 0, covered; olive oil need 1.44 ליטר with 2 on hand gives `inStock` 2; onion need 2.8 with 0.5 gives `inStock` 0.5 and `toOrder` 2.3; potatoes need 10 with 4 gives 4 and 6 (PC-D12-05, -06, -17, -18); a product on two lines spends its stock once and the second line's `inStock` is what was left; merging two events' tomatoes (44 + 22 = 66 ק"ג, crates of 11 ק"ג at ₪72.00) gives 6 ארגז at ₪432.00 and potatoes 24 ק"ג at ₪120.00 with the supplier card total equal to the sum of its lines; olive oil covered by stock keeps its line with `stock.covered` true and cost ₪0.00; a card's total moves with the stock offset (CT-D08-52 to -62).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/production-units/production-units.page.spec.ts --include=src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts` passes. For an owner each line of the merged list shows its price ("₪432.00"), each supplier card its total, the page a grand total equal to the sum of the cards, a covered line the words "מכוסה מהמלאי" with "₪0.00", and a line the price is unknown for shows no price and the card total is marked partial; staff see no ₪ anywhere on the page; the supplier order card line reads "צריך 3.2 ק"ג · במלאי 5 ק"ג · להזמין 0 ק"ג" for the rice (CT-D08-52 to -62, -64; PC-D12-05, -06).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/production-units/<id>` of a unit with two events at the same day · open "רשימת קנייה" as the owner · each line shows its price, each supplier block its total, the page a grand total, and the covered olive-oil line says "מכוסה מהמלאי".
- [human] `/production-units/<id>` as a staff user · the same list shows quantities and "מכוסה מהמלאי" but no ₪ sign.
- [human] an event on stage "הזמנות" · "הזמנות לספקים" · the covered rice line reads "במלאי 5 ק"ג" (the real stock), not 3.2.

Proved later by (Phase 3, run by the loop, not the builder): the kept scripts ct-d08 (F-074; truth rows CT-D08-52 to CT-D08-62, CT-D08-64) and pc-d12 (F-075; PC-D12-05, PC-D12-06, PC-D12-17, PC-D12-18).

## Execution Mode
- Parallel: no — plan 930 changes `merged-plan.ts` (pack rounding on merge) and the same list; this plan builds on its result.
- Concurrent plans: none.
- Isolated DB: no
- No stored-data change (not a hold): the merged list is computed in the browser from events, products and the counted stock; no record, schema or migration is touched.
- No server file changes, so there is no server test item.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/stock-offset.util.ts
src/app/core/utils/stock-offset.util.spec.ts
src/app/core/engine/merged-plan.ts
src/app/core/engine/merged-plan.spec.ts
src/app/pages/production-units/production-units.page.ts
src/app/pages/production-units/production-units.page.html
src/app/pages/production-units/production-units.page.scss
src/app/pages/production-units/production-units.page.spec.ts
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — no server, schema, route, data-service or taxonomy file is in scope; the money is shown only to the role the page already knows as a money role.

## Reuse Check

- New classes (page-local, one-line layout rules on the existing page): .pu-card-total, .pu-line-price, .pu-line-covered, .pu-grand-total — no existing family fits a per-card total, a line price, or a covered-chip placement inside this page.
- The money formatting reuses `formatMoney`, the covered chip reuses the existing `stock_offset_covered` key and chip look of the supplier orders window, and the money role check reuses `PermissionService.can('editMoney', …)` as the order-by-stock page does.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- disabled-explains-why — exception — why: this plan adds no disabled control
- empty-state-on-list — exception — why: the empty merged list keeps its existing empty state
- loading-and-error-states — exception — why: the page already keeps the full list when the stock read fails; this plan does not change loading or errors
- hints-in-tooltips — exception — why: this plan adds no explanatory text beside a control
- confirm-destructive-action — exception — why: this plan adds no delete or discard
- unit-dropdown-add — exception — why: this plan adds no unit dropdown
- ai-knows-now — exception — why: this plan makes no AI request
- unsaved-changes-on-leave — exception — why: this plan adds no form
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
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
- As a caterer buying for two events at once, I want a price per line and a total per supplier on the shared list, so that I know what the shop will cost before I go.
- As a caterer, I want a covered line to say it is covered from stock, so that I do not think it was forgotten.
- As a private chef, I want a covered line to show the stock I really have, so that I can tell I have plenty of rice left.

## Functional Requirements

### Must Have (P0)
- [ ] `applyStockOffset` reports `inStock` as the stock that was there before the line (the whole count for the first line of a product, what is left for a later line), not the part the line consumed; `toOrder`, `covered` and the scaling are unchanged.
- [ ] `mergePurchases` keeps each merged line's stock result (`stock: StockOffsetResult | null`) beside its shares.
- [ ] For a money role the merged list shows, per line, the line cost (`lineCost`, ₪0.00 for a covered line, nothing for a line with no price), per supplier card its `total` (marked partial when any line has no price), and a grand total of the cards; staff see none of it.
- [ ] A merged line whose stock result is covered shows the chip "מכוסה מהמלאי" (same key and look as the supplier orders window) and its quantity is not hidden.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — the production unit's purchase tab keeps its frame; a price, a chip and a total are added inside its existing cards.
- No new dictionary key: reuse `stock_offset_covered` and `supplier_orders_est_total` ("סה״כ משוער"); the grand total uses the same key.
- Logical CSS only (`margin-inline-start`, `padding-inline`) for the new price cell and the grand-total line.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Show the real stock on a line the stock covers — `inStock` becomes the stock available before the line instead of the part the line used; spec with rice 5 / need 3.2, oil 2 / need 1.44, onion 0.5 / need 2.8, potatoes 4 / need 10 and a product on two lines — `src/app/core/utils/stock-offset.util.ts`, `src/app/core/utils/stock-offset.util.spec.ts`
- [x] A2: Keep what the stock did to each merged line — after the offset, attach each line's result to the merged line so the page can say "covered"; spec with tomatoes 44 + 22, potatoes, and olive oil covered at ₪0.00 — `src/app/core/engine/merged-plan.ts`, `src/app/core/engine/merged-plan.spec.ts`
- [x] A3: Put the price and the covered note on each merged line — a money-role-only line price and the chip "מכוסה מהמלאי", none of the money for staff — `src/app/pages/production-units/production-units.page.ts`, `src/app/pages/production-units/production-units.page.html`, `src/app/pages/production-units/production-units.page.scss`
- [x] A4: Add each supplier's total and a grand total to the merged list — card total in the card header (partial marked), grand total under the cards, money roles only; replace the spec "shows no price anywhere" by "shows no price to staff" and add the owner case — `src/app/pages/production-units/production-units.page.ts`, `src/app/pages/production-units/production-units.page.html`, `src/app/pages/production-units/production-units.page.spec.ts`
- [x] A5: Cover the order card's covered rice line — one spec line in the supplier orders window reading need 3.2, stock 5, order 0 — `src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts`

## Technical Considerations
- Dependencies: `applyStockOffset`, `StockOffsetResult`, `formatMoney`, `PermissionService` (`editMoney`), the keys `stock_offset_covered` and `supplier_orders_est_total`.
- New files needed: none.
- Model changes: `MergedLine` gains an optional `stock` field (a client type, not stored).
- Backend / API: none.
- Auth and validation: money is shown only when `permission.can('editMoney', { type: 'menuEvents' })`; the server already strips money for staff, so a staff browser has no price to show.
- Security surface: none.
- Data / migration: none (see Execution Mode).
- Project checks: reuse (none new), log-query item, no server test.

## Out of Scope
- Saving the merged list as an order ("שמירה כהזמנה") with a receiving link.
- Which candidate rule spends the stock first for products on several events (RM-08 stays as plan 854 built it: add first, spend stock once).
- Eggs in grams on the merged list (F-028) and the cream pack count (F-083).
- The "0 ק"ג (0 שק)" wording and the "בלי קיזוז מלאי" chip on a covered order-card line.
- The order-by-stock card's price per line (plan 935).

## Critical Questions
- Q: What does "stock" mean on a line when a product sits on two lines of the same list? A: decided by Planner (recommended): the stock that was there before this line (the first line sees the whole count, the second sees what is left), so the stock is still spent once.
- Q: Does staff see the merged list's quantities? A: decided by Planner (recommended): yes, quantities and "מכוסה מהמלאי" for everyone; money only for a money role.
- Q: Should a line the price is unknown for count as ₪0.00? A: decided by Planner (recommended): no; it shows no price and the card total is marked partial, as on the single-event cards.

## Execution Notes
- behaviour: the merged list's money is shown to a money role only; staff keep quantities and the covered chip.
- behaviour: `inStock` means the stock on hand before the line, so a covered line shows 5 and not 3.2.
- behaviour: the "shows no price anywhere" spec of the production unit page becomes "shows no price to staff".
- behaviour: the grand total is the sum of the card totals and is marked partial when any card is.
- size: 2 findings, 9 scope lines (3 source files, 1 stylesheet, 4 specs), no new file.
- open plans sharing files: draft plan 930 changes `src/app/core/engine/merged-plan.ts` and its spec (pack rounding), run it first; draft plan 925 reads the same stock offset for the event plan but its scope does not list `stock-offset.util.ts`; draft plan 917 changes `supplier-orders.component.spec.ts` (staff money) — a one-line spec each, merge in either order.
- evidence: ng test (stock-offset, merged-plan, production-units page, supplier-orders specs) -> exit 0, 98 SUCCESS
- evidence: pnpm run build -> 0; pnpm run lint -> 0 errors; lint:icons, lint:no-native-select, override-check, breadcrumbs-check -> 0; log-query -> no entries
- behaviour: a partial total is shown with a "≥ " prefix (no new dictionary key, no partial badge).
