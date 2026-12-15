# Plan 884 — The restaurant menu marks a dish whose cost changed since the menu was last built

Status: draft
Depends-on: none
Snapshot: d52b2a5a

## Problem Statement

Human feedback ⑳ on plan 834 (2026-12-06): «after a price change, besides the target tag, an extra tag that the price changed since the menu was last built — the user must know the profit changed even if still above target.»

Today `/restaurant-menu` shows the amber «מעל היעד» chip only when the food cost passes the target (`MenuDishCostService.isOverTarget`). A dish whose ingredient got dearer but is still under target looks unchanged, so the owner never learns that the profit per portion fell. The dish stores no earlier cost, so the page has nothing to compare with. The price history that records each change (`priceHistory`, plans 844/856) is per product and per supplier, not per dish, and the dish cost is computed in the browser (`MenuDishCostService.costOf`), so the comparison has to live there.

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm exec ng test --include src/app/core/services/menu-dish-cost.service.spec.ts --watch=false` passes, with cases: snapshot cost 10, current cost 12 → changed with old and new cost and profit; equal cost → not changed; no snapshot → not changed; dish not fully costed → not changed.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts --watch=false` passes, with cases: a changed dish row carries the changed class and a tooltip with old → new cost and profit; an unchanged row carries neither; «אישור המחיר» stamps a new snapshot and clears the marker; a dish with no snapshot is stamped silently on load and not marked.
- [ ] [auto] `pnpm exec ng test --include src/app/core/components/notification-bell/notification-bell.component.spec.ts --watch=false` passes, with a case: a `menu_cost_changed` alert shows the dish name with old → new cost and opens `/restaurant-menu`.
- [ ] [auto] `pnpm run test:server` passes, including new cases in `server/test/notifications.test.js`: the menu-cost endpoint writes one alert per recipient, a repeat with the same dish and new cost writes none, staff and a dish of another business are refused; and `server/test/seed-pilot-demo.test.js` / `server/test/seed-qa-business.test.js` see the seeded changed dish.
- [ ] [ui] `e2e/ui/884-1.spec.ts` on a seeded slot (demo-owner): `/restaurant-menu` shows «פילה סלמון בגריל» with a light red row and the tooltip text «העלות השתנתה מ־…»; the bell lists one alert for that dish; pressing «אישור המחיר» removes the red row.
- [ ] [human] The light red row is visible but calm, the tooltip reads naturally in Hebrew, and the bell alert is clear.

## Execution Mode
- Parallel: no — touches the shared notification schema and the menu page.
- Concurrent plans: none known.
- Isolated DB: no.

## Read-Write Scope

```scope
src/app/pages/restaurant-menu/restaurant-menu.page.ts
src/app/pages/restaurant-menu/restaurant-menu.page.html
src/app/pages/restaurant-menu/restaurant-menu.page.scss
src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts
src/app/pages/restaurant-menu/components/menu-dish-dialog/menu-dish-dialog.component.ts
src/app/pages/restaurant-menu/components/menu-dish-dialog/menu-dish-dialog.component.spec.ts
src/app/core/services/menu-dish-cost.service.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/services/menu-dish-data.service.ts
src/app/core/services/notifications.service.ts
src/app/core/services/notifications.service.spec.ts
src/app/core/components/notification-bell/notification-bell.component.ts
src/app/core/components/notification-bell/notification-bell.component.spec.ts
shared/schemas/entities/menu-dish.schema.ts
shared/schemas/entities/notification.schema.ts
server/routes/notifications.js
server/services/notifications.js
server/test/notifications.test.js
server/scripts/lib/demo-pilot-data.js
server/test/seed-pilot-demo.test.js
server/test/seed-qa-business.test.js
src/styles.scss
public/assets/data/dictionary.json
e2e/ui/884-1.spec.ts
src/app/pages/breadcrumbs.md
server/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/brain/remarks/**
.claude/todo.md
plans/884-menu-cost-changed-marker.plan.md
docs/workflow-kit/manifest.json
```

## Read Scope
- `server/routes/sales-days.js` (the owner/module gate to copy), `server/services/price-history.js`, `src/app/core/services/recipe-cost.service.ts`, `docs/agent/house-style.md`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the new alert endpoint repeats the owner-only money gate of `sales-days.js`; staff are refused.
- INV-2: preserves — the alert and the snapshot carry the caller's `businessId`; a dish of another business is refused.
- INV-3: preserves — the dish cost snapshot is one field on the dish document; the alert is a separate write that may fail without failing the save.
- INV-4: preserves — `costSnapshot` and the new alert kind are added to the Zod schemas in `shared/schemas/entities/**`; the server keeps validating every write through them.
- INV-5: preserves — `public/assets/data/dictionary.json` and `src/app/core/services/**` reach the registry only by glob; no taxonomy change.
- INV-6: preserves — no AI call is added or moved.

## Reuse Check
- The changed-row modifier `.c-list-row--changed` — family: list-page — rung: 3 — why: one modifier on the existing list row in `styles.scss` using `--bg-danger-subtle`, with the `overTarget` tooltip pattern (`[appTooltip]` + `tabindex`); no new component.
- The `menu_cost_changed` alert — family: user-alerts — rung: 2 — why: the `notifications` collection, `notificationSchema` and the bell of plan 646 used as they are with one new `kind`; no new collection or service.
- The changed-cost check — family: menu-dish-cost — rung: 3 — why: one new method on `MenuDishCostService` beside `leftPerDish`; no second cost rule.

## Adopt Check
- none — why: no package is added.

## Defaults
- `ai-knows-now`: no AI call here; the alert text states what the system knows now (old → new cost and profit).
- `show-source-file`: not triggered; no imported figure is shown.
- tooltip on hover and Tab, house colour token, row actions menu: existing house rules apply.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories

1. As the owner, after a price rise I open the menu and see which dishes got dearer to make, even when they are still under target.
2. As the owner, I get one bell alert per changed dish, so I notice without opening the menu.
3. As the owner, once I have looked at a dish and decided (kept the price or changed it), I press «אישור המחיר» and the red goes away until the next change.

## Functional Requirements

1. **decision: "last built" means the cost snapshot stored on the menu dish** (`costSnapshot: { cost, left, at }`: cost per portion, profit per portion — null when there is no price — and the time). It is written when the owner saves the dish in the dialog (new or edit) and when the owner presses «אישור המחיר» on the row. Nothing else moves it, so a later ingredient price change is always compared with the cost the owner last saw and accepted.
2. **decision: a dish with no snapshot is stamped silently** by the menu page on load (one save per such dish, owner only) and is never marked and never alerted that time; this baselines the existing menu the first time.
3. A dish is «changed» when a snapshot exists, the dish is fully costed (`state: 'costed'`) and the cost differs from `costSnapshot.cost` by at least 0.01. Cost going down counts too (the profit changed). A `partial`, `missing` or `units` dish is never marked.
4. The row of a changed dish gets `.c-list-row--changed` (light red from `--bg-danger-subtle`; text stays readable), `tabindex="0"` on the name cell, and a tooltip: «העלות השתנתה מ־{{costFrom}} ל־{{costTo}}, הרווח מ־{{profitFrom}} ל־{{profitTo}} — מאז שנבנה התפריט» (profit part dropped when the dish has no price). It sits beside the existing «מעל היעד» chip, never instead of it.
5. Row action «אישור המחיר» (icon button with label, beside edit) shown only on a changed row: stamps a fresh snapshot with the current cost and profit via `MenuDishDataService.updateDish`; the row returns to normal.
6. Alert: when the page finds a changed dish whose current cost has not been alerted yet, it calls new `POST /api/v1/notifications/menu-cost` with `{ dishId, dishName, costFrom, costTo, profitFrom, profitTo }`. The server (owner and module `dish_analysis` gate, same as `sales-days.js`) writes one `menu_cost_changed` alert per recipient (owner and live consultants, the rule of `createPriceChangeAlerts`) and skips it when an alert for the same `dishId` and `costTo` already exists, so reloading the page never repeats it. A failed call is logged and never blocks the page.
7. Bell: a `menu_cost_changed` alert reads «{dish}: העלות לפורציה {from} ← {to}, הרווח {profitFrom} ← {profitTo}» (new key `alert_menu_cost_changed`) and opens `/restaurant-menu`.
8. `notificationSchema` takes `kind` as `price_change` or `menu_cost_changed`; the new kind adds optional `dishId`, `dishName`, `costFrom`, `costTo`, `profitFrom`, `profitTo`; `productId`, `supplierName`, `from`, `to`, `changePct` become optional in the schema and the existing writer still always sets them for `price_change`.

## UI/UX Notes

- Light red row: `background: var(--bg-danger-subtle)` in one `.c-list-row--changed` rule in `src/styles.scss`; logical properties only; no literal colour.
- The tooltip opens on hover and on Tab (focusable name cell), like the existing VAT and profit tips.
- Hebrew strings through `translatePipe` and `dictionary.json`: `menu_dish_cost_changed_hint`, `menu_dish_confirm_price`, `alert_menu_cost_changed`.

## Atomic Sub-tasks

- [x] 884-1: Let a menu dish remember the cost and profit it had when last saved — add the stored snapshot field; the dish dialog stamps it on save and keeps it on edit — shared/schemas/entities/menu-dish.schema.ts, src/app/pages/restaurant-menu/components/menu-dish-dialog/menu-dish-dialog.component.ts (+ spec)
- [x] 884-2: Tell whether a dish's cost changed since its snapshot — a pure method on the cost service returning old and new cost and profit, or null — src/app/core/services/menu-dish-cost.service.ts (+ spec)
- [x] 884-3: Mark a changed dish's row light red with a tooltip showing what changed — row class, tooltip, silent baseline for dishes without a snapshot — src/app/pages/restaurant-menu/restaurant-menu.page.{ts,html,scss,spec.ts}, src/styles.scss, public/assets/data/dictionary.json
- [x] 884-4: Let the owner confirm the new price from the row — «אישור המחיר» stamps a fresh snapshot — restaurant-menu.page.{ts,html,spec.ts}, src/app/core/services/menu-dish-data.service.ts
- [x] 884-5: Send the owner one bell alert per changed dish — the new alert kind, the server endpoint with dedupe, the menu page call — shared/schemas/entities/notification.schema.ts, server/routes/notifications.js, server/services/notifications.js, server/test/notifications.test.js, src/app/core/services/notifications.service.ts (+ spec)
- [x] 884-6: Show the new alert in the bell and open the menu from it — text and link per kind — src/app/core/components/notification-bell/notification-bell.component.{ts,spec.ts}, public/assets/data/dictionary.json
- [x] 884-7: Add one menu dish with a raised ingredient price to the demo data — the salmon dish gets a snapshot below its current cost — server/scripts/lib/demo-pilot-data.js, server/test/seed-pilot-demo.test.js, server/test/seed-qa-business.test.js
- [x] 884-8: Add the UI check and update the maps — e2e/ui/884-1.spec.ts, src/app/pages/breadcrumbs.md, server/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md

## Technical Considerations
- Cost is computed in the browser, so the compare and the alert trigger live in the menu page; the server only dedupes and writes. The alert fires when the owner opens the menu, not at the moment the price is saved — the price-change alert (plan 646) already covers that moment; this one says «this dish's profit moved».
- Mirror `createPriceChangeAlerts` (recipients, `KEEP_PER_USER` trim, schema check) in a sibling `createMenuCostAlert` in `server/services/notifications.js`; gate the new route like `server/routes/sales-days.js` (`requireModule('dish_analysis')` + `assertCan(req, res, 'editMoney', ...)`).
- `menuDishSchema` is a strict object: `costSnapshot` must be added there or saves are refused. The dialog's `toDoc_` must carry an existing snapshot through an edit unless it stamps a new one.
- Demo (884-7): in `demo-pilot-data.js` the salmon dish `menu_4` (product `salmon`, 0.22 kg) gets `costSnapshot.cost` about 15% below its current cost so it shows as changed. The pre-check then opens the menu, which sends the alert itself; no seeded notification is needed.

## Out of Scope
- A per-ingredient breakdown of what moved the cost (the price-change alert and the price history already show that).
- Alerting at the moment a price is saved (would need the cost rules on the server).
- Changes to the amber «מעל היעד» chip.

## Critical Questions
- none.

## Execution Notes
- 2026-12-07: drafted from card feedback ⑳ (plan 834). Decisions the Human did not state: snapshot stored on the dish and stamped on dialog save and on «אישור המחיר»; existing dishes baselined silently on first load; cost going down also marks; alert fires when the owner opens the menu, once per dish and new cost.
- 2026-12-08 build evidence: `pnpm run build` → exit 0 · `ng test --include` menu-dish-cost.service.spec.ts → 29 SUCCESS, restaurant-menu.page.spec.ts → 32 SUCCESS, notification-bell.component.spec.ts → 9 SUCCESS, notifications.service.spec.ts → 6 SUCCESS, menu-dish-dialog.component.spec.ts → 7 SUCCESS · `pnpm run test:server` → exit 0, 63 passed (focused 6 files) · vitest on the 16 server files of builder-tests.mjs → 400 passed.
- 2026-12-08: 884-4 needed no change in menu-dish-data.service.ts (`updateDish` already stores the snapshot). `e2e/ui/884-1.spec.ts` written, not run (no app in the builder folder).
- 2026-12-08: three script tests fail on files this plan does not touch: breakpoints-no-literals (join.page.scss:54), style-715 (menu-import, recipe-builder.page.scss:135), style-717 (loading-list.component.scss:43,74).
- 2026-12-08 fix round 1: finding `undone-1` named the bell `[auto]` item because the earlier `[ui]` not-run note held `/restaurant-menu`, which that item also quotes. No code change; the checks were rerun. `e2e/ui/884-1.spec.ts` stays written, not run (the run's [ui] step / the Human).
