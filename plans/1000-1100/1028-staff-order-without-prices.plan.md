# Plan 1028 — Staff order from suppliers again without seeing prices

Status: done
Track: fix
Depends-on: none
Caused-by: 917
Snapshot: 843205debe8e3455ba79f373e57233715f00ea99

## Problem Statement
Since plan 917 (merged 2026-12-17, ADR 0038) the server removes every price from what staff read. Orders pick a supplier by price, so for a staff member no supplier is ever found.

Seen on main on 2026-12-27 with `demo-staff` on `/inventory/reorder`: one card "ללא ספק" with every product and only the button "העתק"; no "שמירה כטיוטה" and no "שליחה ב-WhatsApp". The owner sees three supplier cards at the same moment. This is why plan 860 is still open (its staff check fails).

Found by reading the code, not tried on screen: the event orders use the same rule, so they fail the same way.
- `chooseReorderSupplier` and `reorderSourcesOf` (`src/app/core/utils/reorder-suggestions.util.ts`), `cheapestSupplier` and `chooseSupplier` (`src/app/core/engine/supplier-choice.ts`) and the moves in `src/app/core/engine/event-plan.engine.ts` skip a source with no price.
- `priceAtSupplier` (`src/app/core/utils/supplier-orders.util.ts`) returns no pack without a price, so staff would also lose the rounding to whole sacks and crates.

On the same page the quantity box has no class of the app's fields, so it shows the browser's own black border.

## Goals & Success Criteria
**Primary:** a staff member gets the same supplier cards, quantities and packs as the owner, can save and send them, and no price reaches their browser.

- [auto] `server/test/staff-reads-no-money.test.js` "staff get a product's suppliers cheapest first, with no price": a product stored with sources A (5), B (3) and C (no price) is read by staff as B, A, C with no `price`, `packPrice` or `priceOverride` key; the owner reads A, B, C with prices.
- [auto] same file "a staff save keeps the stored order and the prices": staff saves that product back with another name → the stored sources are A (5), B (3), C in that order.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/engine/supplier-choice.spec.ts` passes. New cases: with every price hidden, `cheapestSupplier` gives the first named supplier with a null price; a chosen supplier is kept with a null price; a source whose price is 0 (visible, not hidden) is still skipped.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/reorder-suggestions.util.spec.ts` passes. New case "staff get the owner's cards": the same products once with prices and once as staff read them give the same supplier, quantity and pack for every line, and a null cost for staff.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/supplier-orders.util.spec.ts` passes. New case: a line with hidden prices keeps its supplier card and its pack, with a null cost.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/engine/event-plan.engine.spec.ts` passes. New case: an event planned from hidden prices sends each line to the same supplier as the plan with prices, moves included.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/reorder/reorder.component.spec.ts` passes. New cases: a staff member sees the save and send buttons on a supplier card and no "₪" on the page; the quantity box has the class `c-input`.
- [auto] `pnpm run test:server` → exit 0; `pnpm run test:ci` → exit 0.
- [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/inventory/reorder` signed in as demo-staff · open the page · the supplier cards have names, quantities and the buttons "שמירה כטיוטה" and "שליחה ב-WhatsApp", and there is no ₪ on the page.
- [human] The same page signed in as demo-owner · look at a quantity box, change the number · the box looks like the other fields of the app, and "קבעתם" is still readable inside it.
- [human] The supplier orders of an event signed in as demo-staff · open them · each product is under its supplier, not under "ללא ספק", with no ₪.

## Execution Mode
- Parallel: yes
- Concurrent plans: 1029 (no shared file). Plan 1019 lists `server/utils/**`, but its change does not touch `server/utils/permissions.js`.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/utils/permissions.js
server/test/staff-reads-no-money.test.js
server/test/permissions.test.js
src/app/core/models/product.model.ts
src/app/core/engine/supplier-choice.ts
src/app/core/engine/supplier-choice.spec.ts
src/app/core/engine/event-plan.engine.ts
src/app/core/engine/event-plan.engine.spec.ts
src/app/core/utils/reorder-suggestions.util.ts
src/app/core/utils/reorder-suggestions.util.spec.ts
src/app/core/utils/supplier-orders.util.ts
src/app/core/utils/supplier-orders.util.spec.ts
src/app/pages/inventory/components/reorder/reorder.component.html
src/app/pages/inventory/components/reorder/reorder.component.scss
src/app/pages/inventory/components/reorder/reorder.component.ts
src/app/pages/inventory/components/reorder/reorder.component.spec.ts
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.html
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.ts
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts
docs/brain/gotchas.md
docs/brain/component-families.md
server/test/event-payments.test.js
server/test/restaurant-registry.test.js
src/app/core/engine/event-plan.service.spec.ts
src/app/core/engine/plan-snapshot.spec.ts
src/app/core/engine/portions-plan.spec.ts
src/app/core/resolvers/product.resolver.spec.ts
src/app/core/services/export.service.spec.ts
src/app/core/services/kitchen-state.service.spec.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/services/menu-export.service.spec.ts
src/app/core/services/menu-intelligence.service.spec.ts
src/app/core/services/metadata-registry.service.spec.ts
src/app/core/services/plan-snapshot.service.spec.ts
src/app/core/services/product-data.service.spec.ts
src/app/core/services/recipe-cost.service.spec.ts
src/app/core/services/recipe-export.service.spec.ts
src/app/core/services/scaling.service.spec.ts
src/app/core/utils/data-quality.util.spec.ts
src/app/core/utils/prep-sheet-groups.util.spec.ts
src/app/core/utils/purchase-orders.util.spec.ts
src/app/core/utils/shopping-list-table.util.spec.ts
src/app/core/utils/stock-offset.util.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — staff still receive no amount (ADR 0038); the only thing they can now tell is which supplier an order goes to, which every order shows them anyway. Staff writes of money stay refused.
- INV-2: preserves — no query changes; the order of the rows is set on the copy that is sent.
- INV-3: preserves — no cross-document write is added.
- INV-4: preserves — no schema or stored shape changes; a staff save puts the rows back in their stored order.

## Reuse Check
- none — two existing functions of `permissions.js` and the existing supplier rules are extended; the quantity box uses the app's `.c-input`

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- loading-and-error-states — exception — why: no new data request; the page keeps its loader and its errors
- empty-state-on-list — exception — why: the page keeps its empty states
- app-list-container — exception — why: no list is added
- one-breakpoint-set — exception — why: no media query is added
- row-action-icons — exception — why: no row action is added
- unsaved-changes-on-leave — exception — why: no form is added
- live-summary — exception — why: the card total keeps updating as today
- unit-dropdown-add — exception — why: no dropdown is added

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol and print one line per commit: `ok` or `conflict: <what>`. All `ok` → continue.
STOP for a go only on a `conflict`.

## User Stories
- As a cook, I want to order what is missing from the right supplier, so that I do not need the owner for every order.
- As an owner, I want staff to order without seeing what I pay, so that my prices stay mine.

## Functional Requirements

### Must Have (P0)
- [ ] Staff and owner get the same supplier, quantity and pack for every line.
- [ ] No price, pack price or total reaches a staff browser.
- [ ] For the owner nothing changes: a supplier with no price is still skipped.

### Should Have (P1)
- [ ] The quantity box looks like the app's other fields.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen: no page, route or frame changes; one field of an existing page gets the shared field class.
- No new dictionary keys.

## Atomic Sub-tasks

- [x] A1: Send staff a product's suppliers cheapest first, still without prices — in `hideMoneyFromStaff` for `products`, before the prices are removed: sources with a price above 0 by price (equal prices keep their order), then the others in their stored order; on the copy only — server/utils/permissions.js
- [x] A2: Keep the stored supplier order when staff save a product — `restoreHiddenMoney` for `products` puts the rows it finds in the stored document back in the stored order; new rows stay last — server/utils/permissions.js, server/test/staff-reads-no-money.test.js, server/test/permissions.test.js
- [x] A3: Let the supplier rules work when prices are hidden — one helper `isPriceHidden(source)` = the `price` key is absent (the stored schema always has a number, so an absent key means "hidden from this user"). `cheapestSupplier` answers the first named source with `price: null` when the named sources are hidden; `chooseSupplier` keeps a chosen supplier whose price is hidden with a null price. A visible price of 0 is skipped as today. Every caller that used the number handles null as "no cost" — src/app/core/engine/supplier-choice.ts, src/app/core/models/product.model.ts
- [x] A4: Give staff the same order cards, quantities and packs as the owner — `chooseReorderSupplier` and `reorderSourcesOf` accept hidden sources; `priceAtSupplier` finds the pack without a price and leaves the cost null; the event engine's moves and price choice accept a hidden target; `cheaperElsewhere` stays silent without prices — src/app/core/utils/reorder-suggestions.util.ts, src/app/core/utils/supplier-orders.util.ts, src/app/core/engine/event-plan.engine.ts
- [x] A5: Check both order screens as staff and make the quantity box look like the app's fields — page specs with a staff user on both screens; `.c-input` on the box (and on the manual copy text), the `.reorder__box` rules keep only width, alignment and the room for "קבעתם" — src/app/pages/inventory/components/reorder/**, src/app/pages/menu-intelligence/components/supplier-orders/**
- [x] A6: Write down the trap for the next builder — one line: code that skips `price > 0` breaks for staff, because the price is absent; use the helper — docs/brain/gotchas.md, docs/brain/component-families.md

## Technical Considerations
- Dependencies: plan 917 (money hidden from staff), 805 (the price rule), 843 and 881 (packs), 860 (the page).
- New files needed: none.
- Model changes: none stored.
- Backend / API: same routes; the order of `sources` changes in a staff read only.
- Auth and validation: unchanged.
- Security surface: `server/test/staff-reads-no-money.test.js` keeps guarding that no amount leaks.
- Data / migration: none.
- Project checks: model option — a fixed rule in code; no AI.

## Out of Scope
- Letting staff choose another supplier for a line: the picker lists prices.
- Other uses of a price for staff (unpriced flags, saving hints); ADR 0038 accepts that they are gone.
- Plan 860's other cards; after this merges only its staff check has to be repeated.

## Critical Questions
- Q: May staff know which supplier is the cheapest? A: approved by the Human 2026-12-27: yes, only through the order itself, as plan 860 already meant ("staff keep the automatic cheapest supplier"); no amount is shown or sent.
- Q: What happens to a product with suppliers but no price at all? A: approved by the Human 2026-12-27: staff see it at its first supplier, the owner under "ללא ספק" as today.

## Execution Notes
- origin: the Planner's check of plan 860's staff card, 2026-12-27; the Human: "write the fix plan".
- The number is 1028 by hand: `next-plan-number.mjs` answers 1000 (reported to the kit on 2026-12-27).
- Planner 2026-12-27, for the builder: the whole test suites and the build named in the Done-when are run by the gate, after you. List each one only in checksRun, with status not-run. Never put them in notDone: the runner reads that as unfinished work and sends the plan back before the gate runs.
- Builder 2026-12-27: `pnpm run build` -> exit 0.
- Builder 2026-12-27: `vitest run` (7 server files from builder-tests.mjs) -> 173 passed, 1 failed (fixture stored a source with no price, which the product schema refuses); fixture now stores price 0; `vitest run test/staff-reads-no-money.test.js` -> exit 0, 16 passed.
- Builder 2026-12-27: `ng test --include=...` (68 spec files from builder-tests.mjs, one invocation) -> exit 0, TOTAL: 1394 SUCCESS.
- Builder 2026-12-27: kit-manifest-check, kit-checks, override-check, lint:icons, lint:no-native-select, plan-ledger-check, breadcrumbs-check, ci-scope-check, log-query -> exit 0.

- Closed 2026-12-28: the Human answered the three cards with `done`; merged to main in #822. Still open elsewhere: `hasPricedSupplier` in recipe-form.service.ts needs a price above 0, so a staff save of a recipe may drop a line's chosen supplier (read in the code, not tried; no plan yet, next free number 1030).
