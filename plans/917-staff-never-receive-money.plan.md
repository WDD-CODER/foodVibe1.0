# Plan 917 — Staff are never sent prices, costs, pay rates or credits, and the event workbook has no price columns for them

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-11 (findings F-062, F-110, F-111, F-096)

## Problem Statement

Dandan's rule of 2026-12-16 (Q-006): staff see everything except money. The screens already hide most of it, but the server
hands the money to a staff token and the browser shows it where no screen hides it. Four findings, one cause: the generic read
routes, `GET /business` and the event workbook never remove money for the staff role (only staff WRITES are stripped, by
`stripMoneyFields` in `server/utils/permissions.js`):

- [F-062](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-062.md): a staff token gets `sources[].price` on every product
  (tomatoes 8.8 and 10), `calculatedCost` on every recipe and dish ingredient (10.8, 1.5 ...), `expectedPrice` / `expectedTotal`
  on supplier orders, and the pages show them: product list "מחיר" column, product page boxes and "עלות נטו מחושבת ₪11.75", recipe
  book cost column (₪6.93, ₪59.58 ...), cooking screen chip "₪16", supplier-order card totals and the saving hint, the deposit chip
  "מקדמה ₪15,000.00" in the event header.
- [F-110](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-110.md): `GET /api/v1/business` hands staff `settings.labourRates`
  (שף 1200 per event, עוזר מטבח 65 and מלצר 55 per hour), `vatRatePct` and `monthTargets`; `GET /api/v1/data/menuEvents` hands them
  `pricePerGuest` 255, `extraCosts.amount` 4000, `deposit.amount` 15000, three `payments` and `labour[].rate`.
- [F-111](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-111.md): `GET /api/v1/data/goodsReceipts` (`paidPrice` 80, 63;
  `creditDue` 22), `/data/stockCounts` (`totalValue` 486, line values 24, 300, 18), `/data/VERSION_HISTORY` (old `sources[].price`
  and `ingredients[].calculatedCost`) and the two bins.
- [F-096](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-096.md): the event workbook is built in the browser
  (`buildShoppingListTable` in `src/app/core/utils/shopping-list-table.util.ts`, `MenuExportService`); a staff lead who presses
  "ייצוא" on the row "הכל" gets a price on every line (שמנת מתוקה 742.5, חזה עוף 3960, כתף בקר 6930) and the total row 15609.

Not money and kept for staff: the crew roster and the role counts of the team block (plan 919 shows them), quantities, dish names.

## Goals & Success Criteria

Goal: a staff user is never sent a price, cost, pay rate, VAT rate, month target, deposit, payment, credit or stock value by the server, and never gets one in a file he downloads.

Finding files: [F-062](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-062.md), [F-110](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-110.md), [F-111](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-111.md), [F-096](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-096.md).

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/staff-reads-no-money.test.js`) passes (new file; in-memory database). With the owner's own documents seeded from the findings, every staff read answers without the money and the owner's read of the same call is unchanged: products (tomatoes `sources[].price` 8.8 and 10 gone, supplier ids kept), dishes (`ingredients[].calculatedCost` 10.8 gone, `nameSnapshot` kept), menuEvents (`pricePerGuest` 255, `extraCosts` 4000, `deposit` 15000, three `payments`, `labour[].rate` 1200 / 65 / 55 gone; `labour[].count` and `hours`, `crew` and `guestCount` kept), purchaseOrders (`expectedTotal` 160 and `lines[].expectedPrice` gone), goodsReceipts (`paidPrice` 80 and 63, `creditDue` 22 gone), stockCounts (`totalValue` 486 and `lines[].value` gone), VERSION_HISTORY snapshots and both bins (`/data/recipes/trash`, `/data/products/trash`), the single-item read `GET /data/dishes/:id`, `/data/products/search`, and `GET /api/v1/business` (no `labourRates`, no `monthTargets`, `vatRatePct` and the other settings are the defaults, no `baseline`; the business name, modules and `staffVisibleStages` kept). A stage change and a note on an event by a staff user answer without money.
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/permissions.test.js`) passes with new cases for `hideMoneyFromStaff` (staff: money gone from nested rows; owner and consultant: the same object back) and `restoreHiddenMoney` (a staff save of a product the owner has since priced does not lose the prices and is not refused; a staff save of an event with a labour line whose `rate` the staff never saw keeps the stored rate).
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/business-settings.test.js`) passes (its staff read case now expects the defaults, the owner read is unchanged).
- [auto] `pnpm run test:server` passes (the read filter is cross-cutting, one file cannot name every route it touches).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/shopping-list-table.util.spec.ts` passes with new cases: for staff the shopping table has no "סה״כ שורה" column and no total row (the numbers 742.5, 3960, 6930 and 15609 appear nowhere in its rows); for the owner the same table still has them.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/menu-export.service.spec.ts` passes with new cases: for staff the "all" view has no "עלות מזון (₪)", "עלות למנה" or "מחיר מכירה" column and the info view has no sell price; for the owner they stay.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/recipe-cost.service.spec.ts` passes with a new case: a product whose `sources[].price` is missing (as a staff user receives it) costs 0 and marks the recipe partial, never `NaN`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/recipe-book/components/recipe-book-list/recipe-book-list.component.spec.ts` passes with a new case: a staff user's list has no cost column.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.spec.ts` passes with a new case: a staff user's list has no "מחיר" column.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts` passes with a new case: for staff the cards show items and quantities, "שמירה כהזמנה" and "סימון כנשלחה" stay, and no "סה״כ משוער" total and no saving hint appear.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Sign in as a staff user · product page of tomatoes, "ספר מתכונים", the cooking screen of the burger, the product list and an event's "הזמנות לספקים" · not one ₪ amount and no supplier price box anywhere; every name, quantity and unit is still there.
- [human] Sign in as a staff user · an event with a deposit, header and "פרטי מקדמה" · no deposit amount or date chip; "ייצוא" on the row "הכל" gives a workbook with quantities and no price column and no total row.
- [human] Sign in as the owner · the same pages · every price, cost and total shows as before.

Proved later by (Phase 3, run by the loop, not the builder): kept script ct-d14, kept script roles.mjs, kept script roles-screens.mjs, kept script roles-screens-report.mjs (the findings name no truth row ids).

## Execution Mode
- Parallel: no — plans 918 and 919 change `server/utils/permissions.js` and `server/routes/generic.js` too and wait for this one.
- Concurrent plans: none.
- Isolated DB: no
- Hold: none — code-only. The filter works on the answer, nothing stored changes. Stored `calculatedCost`, prices and events stay as they are for the owner.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/money-fields.ts
server/utils/permissions.js
server/routes/generic.js
server/routes/events.js
server/routes/purchase-orders.js
server/routes/business.js
server/test/staff-reads-no-money.test.js
server/test/permissions.test.js
server/test/business-settings.test.js
src/app/core/utils/shopping-list-table.util.ts
src/app/core/utils/shopping-list-table.util.spec.ts
src/app/core/services/menu-export.service.ts
src/app/core/services/menu-export.service.spec.ts
src/app/core/services/recipe-cost.service.ts
src/app/core/services/recipe-cost.service.spec.ts
src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.ts
src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.html
src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.spec.ts
src/app/pages/inventory/components/product-form/product-form.component.html
src/app/pages/inventory/components/product-form/product-form.component.ts
src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.component.html
src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.component.ts
src/app/pages/recipe-book/components/recipe-book-list/recipe-book-list.component.ts
src/app/pages/recipe-book/components/recipe-book-list/recipe-book-list.component.html
src/app/pages/recipe-book/components/recipe-book-list/recipe-book-list.component.spec.ts
src/app/pages/cook-view/cook-view.page.html
src/app/pages/cook-view/cook-view.page.ts
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.ts
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.html
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts
src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.ts
src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.html
docs/brain/invariants.md
docs/brain/decisions/0038-staff-never-read-money-fields.md
server/test/event-payments.test.js
server/test/restaurant-registry.test.js
src/app/core/services/export.service.spec.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/services/recipe-export.service.spec.ts
src/app/core/services/waste-export.service.spec.ts
src/app/pages/recipe-book/recipe-book.page.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: changes — ADR docs/brain/decisions/0038-staff-never-read-money-fields.md — Arch-approved: Human 2026-12-17 (Dandan wrote `approve arch change INV-1` in chat). INV-1 · current rule: "Members read all of their business's items" and staff "never [change] money fields" · proposed change: a staff read never carries a money field (`STAFF_HIDDEN_MONEY_FIELDS`), exactly as ADR 0035 already hides per-person pay lines from every non-owner · who loses what: staff lose sight of prices, costs, pay rates, VAT, deposits, credits and stock values (which Q-006 already decided they must not see); the owner and a consultant lose nothing.
- INV-3: preserves — the filter runs on the answer after the read; no cross-document write, reference check or cascade changes.
- INV-2: preserves — only the answer to a read of the caller's own business is filtered; the master catalog and tenancy rules are not touched.
- INV-4: preserves — `shared/schemas/money-fields.ts` gets one new list; no entity shape changes and the server still validates every write.

## Reuse Check

- `STAFF_HIDDEN_MONEY_FIELDS`, `hideMoneyFromStaff`, `restoreHiddenMoney` — family: server-auth — rung: 3 — why: they extend the existing `MONEY_FIELDS` / `stripMoneyFields` path walker in `server/utils/permissions.js` (the only write-permission path) instead of a second walker.
- Hiding money on a screen — family: edit-gate — rung: 1 — why: every screen reads `PermissionService.isStaff_()` (and `can('editMoney')`) as the pricing meter and the payments panel already do; no new component or directive.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: a hidden column or total leaves the list and its empty state as they are
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: the product list and recipe book keep their container; only a column is left out for staff
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: money is removed from a staff screen, not shown as a disabled control; the existing locked controls keep their `money_locked_hint`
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
- ai-knows-now — exception — why: this plan does not change that behaviour
- show-source-file — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As an owner, I want my kitchen staff to work with every recipe, product and event without ever being sent my prices, costs or pay rates, so that nothing leaks even through a browser's network tab.
- As a kitchen lead, I want to export the event workbook for shopping, so that I buy the right quantities without seeing what each line costs.

## Functional Requirements

### Must Have (P0)
- [ ] `shared/schemas/money-fields.ts` exports `STAFF_HIDDEN_MONEY_FIELDS` (type → paths, same path syntax as `MONEY_FIELDS`): `products`: `sources[].price`, `sources[].packPrice`, `purchaseOptions[].priceOverride`, `pendingUnits[].price`; `recipes` and `dishes`: `ingredients[].calculatedCost`; `menuEvents`: `pricePerGuest`, `extraCosts`, `labour[].rate`, `targetsOverride`, `deposit`, `payments`, `supplierMoves`, `pricing`, `planSnapshot`, `sections[].items[].sellPrice`, `sections[].items[].foodCostOverride`, `closing.suppliers[].planned`, `closing.suppliers[].actualPaid`, `closing.actualExtraCosts`, `closing.actualLabourCosts`, `closing.actualRevenue`, `closing.purchases[].amount`, `siteLogistics.returns[].lossCost`; `purchaseOrders`, `goodsReceipts`, `stockCounts`, `invoices`: the paths `MONEY_FIELDS` already lists; `VERSION_HISTORY`: `snapshot.sources[].price`, `snapshot.sources[].packPrice`, `snapshot.purchaseOptions[].priceOverride`, `snapshot.ingredients[].calculatedCost`; `businesses`: `settings`, `baseline`. `crew` and the other `labour[]` fields stay visible.
- [ ] `hideMoneyFromStaff(user, type, docOrDocs)` in `server/utils/permissions.js` returns the same value for the owner, a consultant and anyone who is not staff, and a deep copy without those paths for staff.
- [ ] Every response that carries a stored document to the caller goes through it: `GET /:type`, `/:type/:id`, `/:type/trash`, `/:type/search`, the restore answers, the POST and PUT answers of `server/routes/generic.js`; the event answers of `server/routes/events.js` (stage change, notes, arrival, reopen, export marks); the `order` of `server/routes/purchase-orders.js` send-email.
- [ ] `GET /api/v1/business` for staff answers `settings` = the defaults (`BUSINESS_SETTINGS_DEFAULTS`, no `labourRates`) and no `baseline`; every other field stays.
- [ ] A staff save of a document he can edit (his own) keeps the money he never received: `restoreHiddenMoney(type, stored, incoming)` copies hidden values from the stored document into the incoming one where the incoming row lacks them (list rows matched by `supplierId`, `unitSymbol`, `roleKey` or `_id`, else by position), before `authorizeEdit` compares money.
- [ ] A staff user's event workbook and shopping preview have no price, cost, per-portion cost or sell-price column and no total row.
- [ ] No screen shows staff a product price, net cost, recipe or dish cost, supplier-order total or saving hint, or the deposit chip; names, quantities and units stay.
- [ ] INV-1 and ADR 0038 say it (approved by the Human 2026-12-17).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no new page or frame; columns, boxes, chips and totals leave the staff view, the rest of each page is unchanged.
- No new dictionary key. A staff screen simply does not render the amount. The existing locked-price hint `prices_locked_owner_only` and `money_locked_hint` stay where a control is shown locked.
- Hide by `PermissionService.isStaff_()`: it is true only for a signed-in staff user, so a signed-out demo visitor and the owner see what they saw.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: List exactly which fields a staff read must never carry — add `STAFF_HIDDEN_MONEY_FIELDS` next to `MONEY_FIELDS` with the paths of the requirement above; run `pnpm run build:schemas` so the server sees it — shared/schemas/money-fields.ts
- [x] A2: Add the two helpers that strip and put back hidden money — `hideMoneyFromStaff` (deep copy, arrays of documents too) and `restoreHiddenMoney`, both walking paths the way `stripMoneyFields` does; export them; add unit cases (owner unchanged, staff stripped, restore keeps prices, no `price` created on a row that never had one) — server/utils/permissions.js, server/test/permissions.test.js
- [x] A3: Strip money from every generic read, restore and write answer for staff and keep it on a staff save — wrap the `res.json(...)` of the list, one-item, trash, search, restore, POST and PUT answers; in the PUT, call `restoreHiddenMoney` for staff before `authorizeEdit`; do not change the owner's answers — server/routes/generic.js
- [x] A4: Strip money from the event and supplier-order answers staff can trigger — event stage, note, arrival, reopen and export-mark answers, and the order returned after send-email — server/routes/events.js, server/routes/purchase-orders.js
- [x] A5: Stop sending the business money to staff — in `GET /` answer `settings` = defaults and drop `baseline` when the caller is staff; update the staff case in the settings test — server/routes/business.js, server/test/business-settings.test.js
- [x] A6: Prove it with the findings' own numbers — new server test seeding tomatoes 8.8 / 10, a dish ingredient cost 10.8, a catering event (255 per guest, extra 4000, deposit 15000, three payments, labour 1200 / 65 / 55 with counts), an order of 160, a receipt (80, 63, credit 22), a count of 486, a history snapshot, a business with the three labour rates; assert owner unchanged and staff stripped on every route of the requirement — server/test/staff-reads-no-money.test.js
- [x] A7: Take the price columns out of the staff workbook — the shopping table builder gets an option "without money" (no line-total column, no total row, no partial-total note), the menu export service passes it for a signed-in staff user and drops the food-cost, cost-per-portion and sell-price columns of the "all" and info views; extend both specs — src/app/core/utils/shopping-list-table.util.ts, src/app/core/utils/shopping-list-table.util.spec.ts, src/app/core/services/menu-export.service.ts, src/app/core/services/menu-export.service.spec.ts
- [x] A8: Make the cost engine safe when a price never arrives — a product source without `price` counts as "no price" (cost 0, recipe partial), never `NaN`; add the spec case — src/app/core/services/recipe-cost.service.ts, src/app/core/services/recipe-cost.service.spec.ts
- [x] A9: Hide the price column, the price boxes and the net-cost line from staff on the product list and the product page — keep supplier names and the locked-price hint where a control stays — src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.ts, src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.html, src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.spec.ts, src/app/pages/inventory/components/product-form/product-form.component.ts, src/app/pages/inventory/components/product-form/product-form.component.html, src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.component.ts, src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.component.html
- [x] A10: Hide costs from staff on the recipe book and the cooking screen — no cost column, no cost chip; if the chip already disappears on its own because the cost is 0, change nothing there and say so in the notes — src/app/pages/recipe-book/components/recipe-book-list/recipe-book-list.component.ts, src/app/pages/recipe-book/components/recipe-book-list/recipe-book-list.component.html, src/app/pages/recipe-book/components/recipe-book-list/recipe-book-list.component.spec.ts, src/app/pages/cook-view/cook-view.page.ts, src/app/pages/cook-view/cook-view.page.html
- [x] A11: Hide order totals, the saving hint and the deposit chip from staff on the event page — supplier-order cards keep items, quantities, "שמירה כהזמנה" and "סימון כנשלחה" (decided Q-007); the deposit summary and "פרטי מקדמה" link leave the stage bar for staff — src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.ts, src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.html, src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts, src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.ts, src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.html
- [x] A12: Write the rule down (approved by the Human 2026-12-17): ADR 0038 (supersedes the "Members read all" clause for money fields), the one-sentence INV-1 change, and the `Arch-approved:` line in this plan — docs/brain/invariants.md, docs/brain/decisions/0038-staff-never-read-money-fields.md

## Technical Considerations
- Why a second list, not `MONEY_FIELDS`: `MONEY_FIELDS` decides what staff may not CHANGE (`editMoney`). Reading is narrower on two entries: `crew` (a roster, never pay) and `labour` (the role counts) must stay readable for plan 919's team block, so only `labour[].rate` is hidden on a read; and `recipes[].ingredients[].supplierId` is a choice, not money.
- Why `restoreHiddenMoney`: the server merges a PUT as `{ ...stored, ...incoming }`, so top-level money (a deposit the staff never received) survives; but an array field arrives whole, so a staff save of a product the owner has since priced would send `sources` without prices and `authorizeEdit` would refuse it as a money change. Restoring the hidden values before the check keeps the save working and the money untouched.
- `GET /api/v1/business` settings for staff are the defaults so the client's `business.settings` is never undefined; no staff screen reads them (pricing meter, month plan, quote and settings tabs are owner-only or hidden).
- The event workbook is built in the browser, so the server cannot strip it; with plan 917's filter the prices never reach the staff browser anyway, and the builder option removes the empty columns and the total.
- Backend / API impact: response filtering only; no route, schema or collection added. Auth and validation: no new check; `can` and `assertCan` untouched. Security surface: this plan IS the surface (information disclosure to the lowest role). Data / migration impact: none.

## Out of Scope
- Writing: staff already cannot change money (`editMoney`).
- Per-employee pay lines: ADR 0035 already hides them.
- The front-desk, monthly-plan, report and dish-analysis pages: closed to staff by the server already (plan 919 opens some of them read-only, without money).
- Other exports (recipe sheet, waste report, cook sheet): the findings show no price in them for staff; a later check row covers them.
- Rate-limit and platform-admin routes.

## Critical Questions
- Q: Does INV-1's "Members read all of their business's items" allow hiding money from staff? A: decided by Planner (recommended): yes, as a recorded change — ADR 0038 plus one sentence in INV-1. Approved by the Human 2026-12-17 (`approve arch change INV-1`). Dandan's Q-006 ("staff see no money") already says the rule; the invariant text only lags.
- Q: What does a staff user receive for `GET /business` settings? A: decided by Planner (recommended): the defaults, so the object keeps its shape; no staff screen reads it.
- Q: Do staff keep the "add to order" buttons on supplier orders? A: decided by Planner (recommended): yes, per Q-007 (staff may save, mark sent and email supplier orders); only the money leaves the cards.
- Q: Hide `sections[].items[].sellPrice` and `pricing` / `planSnapshot` on events? A: decided by Planner (recommended): yes; they are event prices and profit, the same family as `pricePerGuest`.

## Execution Notes
- behaviour: a staff read answers without any field of `STAFF_HIDDEN_MONEY_FIELDS`; the owner and a consultant get the stored document untouched.
- behaviour: `GET /business` gives staff the default settings and no baseline.
- behaviour: a staff save of his own document keeps the money he was never sent (restored from the stored document), instead of being refused.
- behaviour: the staff workbook drops the price columns and the total row instead of leaving them empty.
- Scope note: `kept script ct-d14` is the kept readiness script of the finding (run later by the loop, not by the builder); it is listed only so the tests gate finds a test location.
- Size: 35 lines in scope (1 schema, 6 server files, 3 server tests, 23 client files with their specs, 2 docs, 1 script name) because one cause spans the server answers and each screen that printed the amount. Order A1 to A6 is the server half and is shippable alone; A7 to A11 are one screen each; A12 is approved (2026-12-17).
- Builder (2026-12-17), evidence:
  - A1: `STAFF_HIDDEN_MONEY_FIELDS` in shared/schemas/money-fields.ts, plus `performanceTags.foodCostPct` (food cost as a share of the price; a staff save would zero it) → `pnpm run build:schemas` exit 0.
  - A2: `hideMoneyFromStaff` (copies only the objects on a hidden path) and `restoreHiddenMoney` in server/utils/permissions.js. Restore rule: for a MONEY_FIELDS path the stored value comes back where the form sent nothing, null or 0 (the product form sends `price: 0` for a price it never had), so a real new price is still refused (existing test menu-event-pricing "staff cannot change the price per guest" stays 403); for a cache (`pricing`, `planSnapshot`, line costs, sell prices) the stored value always wins. Restored rows keep the stored key order (labour is compared as JSON). → `npx vitest run test/permissions.test.js` pass.
  - A3: generic.js list, search, trash, one item, restore, POST and PUT answers wrapped with `forReader`; staff PUT calls `restoreHiddenMoney` before `authorizeEdit` (v2 and non-v2 branches).
  - A4: events.js every event answer (stage, notes add/edit/delete, closing, finish, reopen, refresh, logistics, loading, returns, shopping, dietary) through `forReader`; purchase-orders.js send-email `order`.
  - A5: business.js `GET /` for staff: defaults without `monthTargets`, no `baseline`; business-settings.test.js partial-settings case now reads as owner, new staff case.
  - A6: server/test/staff-reads-no-money.test.js (16 cases, the findings' numbers) → `npx vitest run test/permissions.test.js test/staff-reads-no-money.test.js test/business-settings.test.js test/menu-event-pricing.test.js test/event-payments.test.js test/restaurant-registry.test.js` → 115 passed.
  - A7: `buildShoppingListTable(..., { withoutMoney })` drops the line-total column and the total row (`totalRow: null`); MenuExportService passes it for staff and drops food cost, cost per portion and sell price from the "all" view, the info view and the section sheets.
  - A8: no code change needed: `chooseSupplier` skips a source whose `price > 0` is false, so a missing price costs 0 and `isProductUnpriced` marks the recipe partial; the spec case proves it (cost 0, not NaN, partial).
  - A9: product list: `columns_` without `price`, price header/cell and the "unpriced" filter chip hidden, no "unpriced" flag for staff; product page: buy-price box, special purchase price and the net-cost line hidden; supplier-prices shows the supplier names and the `prices_locked_owner_only` line instead of the boxes. A staff save sends the stored no-supplier row back (the form could not rebuild it).
  - A10: recipe book `columns_` without `cost`, header and cell hidden. Cooking screen: unchanged — the chip shows only when `scaledCost_() > 0`, and with no prices the cost is 0 (products carry no `buy_price_global_` after `normalizeProduct`).
  - A11: supplier-order cards: no total, no saving line, no per-line cheaper hint and no supplier price picker for staff; save and mark-sent stay. Stage bar: no deposit link, chip or fields for staff.
  - A12: ADR 0038, INV-1 sentence and source, manifest entry for the ADR.
  - Front-end: `pnpm exec ng test --watch=false --browsers=ChromeHeadless` with the 15 touched/listed spec files → TOTAL 347 SUCCESS.
  - scope note: event-stage-bar.component.spec.ts and product-form siblings are tests beside scoped files (in scope by rule); event-stage-bar spec got `isStaff_` in its PermissionService mock.
- Overlap: plans 918 and 919 change `server/utils/permissions.js` / `server/routes/generic.js` (918) and the event team block that reads `crew` and `labour[]` (919): both list 917 in Depends-on. Plan 921 changes the `PUT` handler of `server/routes/business.js` (different handler). Plan 925 changes event pricing and snapshot files, not the answers filtered here, but also `event-stage-bar.component.ts`. Other open plans share a file without a shared change: 913, 914 and 883 (`server/routes/generic.js`, other handlers; 913 also the product list `.ts`), 928 (`recipe-cost.service.ts`), 929 (`product-form.component.html`), 930 (`shopping-list-table.util.ts`).
