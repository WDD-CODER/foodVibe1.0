# Plan 925 — The event's planned supplier cost matches the order cards, follows supplier moves, and the report reads the frozen plan

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-09 (findings F-059, F-060, F-073, F-079, F-066)

## Problem Statement

One event has several "planned" numbers that disagree, and the report mixes live and frozen ones.

- A supplier move on the order card (tomatoes to the wholesale market) changes the card but not the event's food cost, the
  dish rows, the profit or the minimum price, and one "שמור תפריט" later the saved plan forgets the move.
  ([F-059](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-059.md))
- The plan snapshot made at the stage change prices every supplier at the full amount, while the order card takes the counted
  stock off: farm ₪59.40 against the card ₪35.40 (14.85 kg onions needed, 6 kg in stock, ₪4.00 a kg).
  ([F-060](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-060.md))
- The closing dialog shows that snapshot as "מתוכנן": מוטי ₪31.90 against the card ₪2.90, so a chef who pays the card total
  sees a false saving ("-90.6% (₪-28.90)"). ([F-073](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-073.md))
- The full report averages profit % and profit per guest from each event's live `pricing` (E2: 38.699%, ₪1,574.20) while the
  closing dialog shows the frozen plan (38.5638%, ₪1,568.70), and the supplier overrun compares payments with the
  snapshot's wrong amounts ("-1.1%" where the truth is +4.4%). ([F-079](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-079.md))
- A payment a little over the plan shows no difference at all, and no line shows what the event really cost.
  ([F-066](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-066.md))

Causes found in the code:
1. `menu-intelligence.page.ts` `liveEvent_` is `buildEventFromForm()`, whose `_id` is `''`; `EventPlanService.planFor`
   reads the stored event's `supplierMoves` only when `_id` is set, so the page's plan (price bar, `pricing` cache, and the
   snapshot a save builds from `menuPlan_()`) has no moves. `EventPlanService.costFor` (dish rows) never reads moves.
2. `PlanSnapshotService.buildFor` builds the cards but never calls `applyStockOffset`, which only
   `supplier-orders.component.ts` calls.
3. `server/services/business-report.js` `computeMetrics` reads `e.pricing.profitPct` / `e.pricing.profit` (the live cache,
   rewritten by every save) for profit % and profit per guest.
4. `remarkOf` in `event-closing-dialog.component.ts` returns `''` for a payment inside the threshold, and the dialog has no
   line for `result.actualCosts`.

## Goals & Success Criteria

Goal: for one event the price bar, the dish rows, the saved plan, the order cards, the closing dialog and the report tell the same
story: moves count, the planned supplier rows are what the order cards said at the stage change, and the report reads the frozen plan.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/engine/event-plan.service.spec.ts --include=src/app/core/services/plan-snapshot.service.spec.ts --include=src/app/pages/menu-intelligence/services/event-snapshot.service.spec.ts --include=src/app/pages/menu-intelligence/services/menu-event-save.service.spec.ts` passes. It reproduces the findings' numbers: tomatoes 5.5 kg at an average of ₪11.00 moved to סופר דיל at ₪12.00 take the salad row from ₪71.50 to ₪77.00 and the event food cost up by ₪5.50 (₪633.60 to ₪639.10 in the finding); a draft event carrying no moves of its own but saved with them is costed with them; 14.85 kg of onions at ₪4.00 with 6 kg counted gives a snapshot row of ₪35.40, not ₪59.40, and a role that cannot read the counts (403) gets the full ₪59.40.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.spec.ts --include=src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.spec.ts --include=src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.spec.ts --include=src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts` passes. It covers: סופר דיל planned ₪66.00 paid ₪70.00 reads "+₪4.00 (6.1%) בטווח"; מוטי planned ₪84.76 paid ₪90.00 reads "+₪5.24 (6.2%) בטווח"; בן-דוד planned ₪170.00 paid ₪195.00 stays the red "חריגה של 14.7% (₪25.00)"; for the E2 figures (743 + 25 + 200 + 1,760) the dialog shows "עלות בפועל" ₪2,728.00; the stage change, the refresh button and the save all build the snapshot through the new stock-aware service; the dish row and the price bar use the saved moves.
- [auto] `pnpm run build:schemas` then `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/business-report.test.js`) passes: three closed events each with live `pricing` 38.699% / ₪1,574.20 and a frozen plan 38.5638% / ₪1,568.70 and 20 guests give profit % 38.56 and profit per guest ₪78.44 (not 38.70 and ₪78.71); an event with no plan snapshot still reads `pricing`; food cost % and the supplier overrun formula are unchanged.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/menu-intelligence/<id>` of an event with tomatoes · open "הזמנות לספקים", press the truck icon on the tomatoes line and pick the other supplier, close the window, press "שמור תפריט" and reload the page · the price bar "עלות כוללת" and the dish rows show the dearer tomato price (₪639.10 and ₪77.00 in the E2 example) and stay so after the reload.
- [human] `/menu-intelligence/<id>` of an event in "ביצוע" with stock counted · "סגירת אירוע" · each supplier row's "מתוכנן" equals its order card total (card ₪35.40 → planned ₪35.40), a payment of ₪40.00 reads "+₪4.60 (13.0%) חריגה...", a payment inside 10% reads "+₪… (…%) בטווח", and a line "עלות בפועל" shows the total real cost.
- [human] `/report` after three closed events · "רווח (%)" and "רווח לסועד" equal the average of the planned figures the closing dialogs show.

Proved later by (Phase 3, run by the loop, not the builder): the kept scripts ct-d07 (F-059, F-060; truth rows CT-D07-03, CT-D07-04, CT-D07-07, CT-D07-12, CT-D07-13, CT-D07-14, CT-D07-15, CT-D07-17, CT-D07-29, CT-D07-32, CT-D07-33), pc-d10 (F-059; PC-D10-20, PC-D10-21, PC-D10-22, PC-D10-37), pc-d11 (F-073, F-066; PC-D11-01, PC-D11-02, PC-D11-03, PC-D11-04, PC-D11-05), pc-d14 (F-079, F-073; PC-D14-01, PC-D14-02, PC-D14-16, PC-D14-17, PC-D14-18) and pc-d08 (F-066; PC-D08-24, PC-D08-25, PC-D08-26, PC-D08-28, PC-D08-32) of the readiness folder, plus CT-D08-12, CT-D08-13, CT-D08-14, CT-D08-17, CT-D09-35 and CT-D14-06 to CT-D14-09 where the finding files name them.

## Execution Mode
- Parallel: no — the menu screens are touched by no other open plan of this set; `server/services/business-report.js` is touched by no plan of this set.
- Concurrent plans: none.
- Isolated DB: no
- No stored-data change (not a hold): nothing is migrated. Events already saved keep the plan snapshot they have (a chef can press "רענן תכנון" to rebuild it with the new rule); the report's new rule applies to all events at read time.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/engine/event-plan.service.ts
src/app/core/engine/event-plan.service.spec.ts
src/app/core/services/plan-snapshot.service.ts
src/app/core/services/plan-snapshot.service.spec.ts
src/app/pages/menu-intelligence/services/event-snapshot.service.ts
src/app/pages/menu-intelligence/services/event-snapshot.service.spec.ts
src/app/pages/menu-intelligence/services/menu-event-save.service.ts
src/app/pages/menu-intelligence/services/menu-event-save.service.spec.ts
src/app/pages/menu-intelligence/menu-intelligence.page.ts
src/app/pages/menu-intelligence/menu-intelligence.page.html
src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts
src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.ts
src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.spec.ts
src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.ts
src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.spec.ts
src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.ts
src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.html
src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.spec.ts
server/services/business-report.js
server/test/business-report.test.js
docs/brain/inventory.md
docs/brain/component-families.md
server/test/event-labour.test.js
server/test/events-closing-purchases.test.js
src/app/core/services/export.service.spec.ts
src/app/core/services/menu-export.service.spec.ts
src/app/core/services/menu-intelligence.service.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the stock counts are read through the existing `GET /api/v1/stock/on-hand` of the caller's business; a role that may not read them (403) gets the full amounts, as the order card already does; the report stays scoped to the business by `buildReport`.
- INV-2: preserves — no cross-business read or write.
- INV-3: preserves — no cascade or re-key is added.
- INV-4: preserves — no stored shape changes (`planSnapshot` and `pricing` keep their fields).

## Reuse Check

- `src/app/pages/menu-intelligence/services/event-snapshot.service.ts` (`EventSnapshotService.build(event, plan?)`) — family: event-plan — rung: 3 — why: the one async place that reads the counted stock and calls `PlanSnapshotService.buildFor`, so the stage bar, the closing dialog and the save build the snapshot alike; `applyStockOffset` (`stock-offset.util.ts`) is reused as is.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- confirm-destructive-action — exception — why: this plan adds no delete or discard
- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour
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
- As a caterer, I want a supplier move to change my event cost and minimum price, so that I price on what I will really pay.
- As a chef closing an event, I want the planned supplier rows to be the order cards I was given, so that a payment equal to the card reads as on plan.
- As an owner, I want the report to read the plan I closed the events with, so that its profit and overrun are true.

## Functional Requirements

### Must Have (P0)
- [ ] The menu page's live event is costed with the stored event's `supplierMoves`; the price bar, the `pricing` cache and the snapshot built on save include them.
- [ ] A dish row's cost (`costFor`) uses the open event's saved moves.
- [ ] The plan snapshot's supplier rows equal the order cards with the counted stock taken off (default sheet: stock on, nothing put back to full), whether the snapshot is built on a stage change, on "רענן תכנון" or on a save; a failed or refused count read gives the full amounts and no error toast.
- [ ] The report's profit % and profit per guest use the frozen plan (`planSnapshot.plannedProfitPct`, `planSnapshot.plannedProfit`) of an event that has one, the live `pricing` otherwise; food cost % and the overrun formula do not change.
- [ ] The closing dialog shows a difference and the word "בטווח" for a payment inside the threshold and a "עלות בפועל" line with `result.actualCosts`.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no page is added or reframed; one remark text and one total line are added inside the existing closing dialog.
- New keys in `public/assets/data/dictionary.json` (append): `closing_within`: "בטווח"; `closing_actual_costs`: "עלות בפועל".
- A payment inside the threshold reads `+₪4.00 (6.1%) בטווח` (sign, amount, percent, then the word); no colour is added; over (red) and under (grey) stay as they are. The negative-number sign format is rule RM-05 and is not changed here.
- The "עלות בפועל" line sits with the profit lines of the footer, reading `result.actualCosts` (suppliers' paid or planned, extra purchases, extra costs, labour).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Cost the menu page's event with its saved supplier moves — in `liveEvent_` return `{ ...buildEventFromForm(), _id: editingId_() ?? '' }` so `planFor` finds the stored moves; spec that a saved move changes `menuPlan_` and the `pricing` cache — `src/app/pages/menu-intelligence/menu-intelligence.page.ts`, `src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts`
- [x] A2: Make a dish row's cost follow the event's supplier moves — `EventPlanService.costFor(recipeId, portions, eventId = '')` reads the stored event's `supplierMoves` as `planFor` does; the dish row gets `eventId = input<string | null>(null)` and the page binds `[eventId]="editingId_()"`, the page's two `costFor` calls pass `editingId_()`; spec with tomatoes 5.5 kg: salad ₪71.50 → ₪77.00 — `src/app/core/engine/event-plan.service.ts` (+ spec), `src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.ts` (+ spec), `src/app/pages/menu-intelligence/menu-intelligence.page.html`, `src/app/pages/menu-intelligence/menu-intelligence.page.ts`
- [x] A3: Let the snapshot take the counted stock off the supplier rows — `PlanSnapshotService.buildFor(event, plan?, onHand: readonly OnHandRow[] = [])` runs `applyStockOffset(orders.cards, onHand, new Set(), Date.now())` before `buildPlanSnapshot`; spec with the onion numbers (14.85 kg, 6 kg counted, ₪4.00: ₪35.40; no counts: ₪59.40) — `src/app/core/services/plan-snapshot.service.ts`, `src/app/core/services/plan-snapshot.service.spec.ts`
- [x] A4: Add one async place that reads the counts and builds the snapshot — `EventSnapshotService.build(event, plan?)` loads `StockCountService.loadOnHand()`, answers `[]` on a 403 or any failure (one warn log, no toast), then calls `PlanSnapshotService.buildFor`; spec for the three outcomes — `src/app/pages/menu-intelligence/services/event-snapshot.service.ts`, `src/app/pages/menu-intelligence/services/event-snapshot.service.spec.ts`
- [x] A5: Build the snapshot through it on a stage change, on "רענן תכנון" and on a save — `event-stage-bar` (`move`, `finishFromBar`) and the closing dialog's `refreshPlan` await `EventSnapshotService.build`; `MenuEventSaveService.prepareForSave` becomes async, fetching counts only when `shouldRefreshOnSave` is true, and `persist_` awaits it; specs updated — `src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.ts` (+ spec), `src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.ts` (+ spec), `src/app/pages/menu-intelligence/services/menu-event-save.service.ts` (+ spec), `src/app/pages/menu-intelligence/menu-intelligence.page.ts`
- [x] A6: Show the difference and the real cost in the closing dialog — `remarkOf` returns `+<amount> (<pct>%) בטווח` for `within`; a new line "עלות בפועל" reads `result_().actualCosts`; the two new keys; spec with the ₪66.00 / ₪70.00, ₪84.76 / ₪90.00, ₪170.00 / ₪195.00 rows and ₪2,728.00 — `src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.ts`, `src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.html`, `src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A7: Make the report read the frozen plan for profit — in `computeMetrics` use `planSnapshot.plannedProfitPct` and `planSnapshot.plannedProfit` per event when present, else `pricing`; add `planSnapshot.plannedProfit` to `PROJECTION`; test with three events at 38.699% / ₪1,574.20 live and 38.5638% / ₪1,568.70 planned, 20 guests each — `server/services/business-report.js`, `server/test/business-report.test.js`
- [x] A8: Record the new service — one line each in `docs/brain/inventory.md` and the `event-plan` family of `docs/brain/component-families.md` — those two files

## Technical Considerations
- Dependencies: `EventPlanService`, `PlanSnapshotService`, `applyStockOffset` (`src/app/core/utils/stock-offset.util.ts`), `StockCountService.loadOnHand` (`src/app/pages/inventory/services/stock-count.service.ts`), `buildReport`.
- New files needed: `src/app/pages/menu-intelligence/services/event-snapshot.service.ts` and its spec.
- Model changes: none.
- Backend / API: no new route; `business-report.js` reads one more projected field.
- Auth and validation: stock counts are read with the caller's own rights; the report is unchanged in who may read it.
- Security surface: none.
- Data / migration: none (see Execution Mode).
- Project checks: reuse (event-plan family, docs lines), dictionary keys named, `menu-intelligence.page.ts` is growth-frozen (net lines at or below today's; A1 and A2 change lines in place), log-query item.

## Out of Scope
- The event's food cost and planned profit stay on the cost of the dishes without the stock offset (stock held is not a cost of this event; the truth file PC-D12-16 says so). Only the supplier rows follow the order cards.
- The order card of an order already received being recomputed against live stock (PC-D13), and the wholesale crate line shown for a supplier that does not sell crates (F-060 side note).
- Rebuilding old snapshots (the "רענן תכנון" button does it per event) and the report's overrun formula (it becomes right when the planned rows are right).
- Sign format of negatives (RM-05) and the "באיחור ₪0.00" line of the payments panel.
- The dashboard numbers of `business-stats.js` (a separate cause).

## Critical Questions
- Q: Should the planned supplier rows follow the order card or the event food cost? A: decided by Planner (recommended): the order card (rules R-44 and R-46); profit stays on the event food cost.
- Q: Should the closing dialog have a "within" colour? A: decided by Planner (recommended): no, the word and the numbers only.
- Q: Should the report's overrun compare payments with the saved purchase orders? A: decided by Planner (recommended): no, the snapshot rows now equal the cards at the stage change, so the existing formula is right and one source stays.

## Execution Notes
- size: 12 source files plus 8 specs and one new service, over the usual 8, because the cause spans the page, the engine, the snapshot, three screens and the report; no spare plan number was given to split it. A1-A3 and A7 are independent and can be reviewed first.
- behaviour: the snapshot uses the counts at the moment it is built, with the stock switch on and nothing put back to full (the sheet's default); a role that cannot read counts gets full amounts, as its cards do.
- behaviour: counts are fetched on a save only when the save refreshes the snapshot (stage "הזמנות" or later, not frozen), so a normal save costs no extra request.
- behaviour: the report reads the frozen plan for profit % and profit per guest only when the event has one; food cost % stays on `pricing` because the finding says it already matches.
- behaviour: a payment inside the threshold shows `+amount (pct%) בטווח` in the normal text colour.
- behaviour: "עלות בפועל" is shown to anyone who sees the dialog's money (same gate as the profit lines, `canMoney_`).
- open plans sharing files: draft plans 915 and 916 also change `menu-dish-row.component.ts` (and 916 the menu page's `.ts` / `.html`); run 925 after or before them in one order, not in parallel (A2 adds one input and one binding).
- evidence (builder): the 8 named ng specs pass (133 run; 3 reworked then 60/60); build, lint, lint:icons, lint:no-native-select, override-check, plan-ledger-check, breadcrumbs-check, kit-manifest-check, kit-checks -> exit 0; server `vitest run test/business-report.test.js` -> 11 passed.
- scope-check lists other plans' files only because the worktree is behind the run branch; none are mine.
- behaviour: a payment exactly on plan reads `+₪0.00 (0.0%) בטווח` (same within rule) — reverse: return '' when the difference is 0.
