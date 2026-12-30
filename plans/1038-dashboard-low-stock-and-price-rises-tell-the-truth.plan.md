# Plan 1038 — The dashboard's low stock number is real, and price rises show to every business

Status: done
Track: fix
Depends-on: 1033
Caused-by: unknown
Snapshot: 30175289f819776b96cd6bb62586c56d751ab735

## Problem Statement

Two things on the dashboard (`/dashboard`) mislead the owner.

1. **"מלאי נמוך" is not low stock.** The tile counts every product that has a minimum quantity
   (`KitchenStateService.lowStockProducts_`: `minStockLevel > 0`), whatever is on the shelf. A kitchen with 40 products
   that have a minimum and full shelves reads "40". Its small note admits it ("מוצרים שהוגדרה להם כמות מינימום"), and its
   button opens the product list filtered the same wrong way. The real list exists: the stock count screen's
   "מתחת למינימום" view compares each product's minimum with the stock on hand (`belowMinimum` in
   `src/app/core/utils/stock-count.util.ts`).
2. **"מחירים שעלו ב-60 הימים האחרונים" hides from most businesses.** The card sits inside the block that shows only
   with the customers-and-bookings module (`modules.has('frontdesk')`), although it has nothing to do with it: it reads
   the business's own invoices and already hides itself from anyone who may not see money. A restaurant or caterer
   without that module never sees a price rise on the dashboard.

Found by the capability audit of 2026-12-30.

## Goals & Success Criteria

**Primary:** the low stock tile shows how many products are under their minimum by the stock on hand and opens that
list; the price rises card shows to every business whose user may see money.

- [x] [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts` passes. New cases: with three products that have a minimum, of which one is on hand under its minimum, one is on hand above it and one has no on-hand row, the tile value is "1" and the note is `kpi_low_stock_below_uncounted` with `{n}` = 1; with every such product counted the note is `kpi_low_stock_below`; before the on-hand answer arrives and when the request fails the value is "—", and on failure the note is `kpi_low_stock_unknown`; the tile's button goes to `/inventory/count` with the query `view=below`; with the modules set holding no `frontdesk` the page holds `app-price-rises-card` and no `app-frontdesk-week-card`.
- [x] [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts` passes. New cases: opened with `?view=below` the screen shows the below-minimum view once loaded; opened with no `view`, or with any other value, it shows the sheet as today.
- [x] [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/kitchen-state.service.spec.ts` passes, and the service no longer has `lowStockProducts_`.
- [x] [auto] `node scripts/app-guide.mjs --check` → exit 0.
- [x] [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [x] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [x] [human] `/dashboard` signed in as an owner whose last closed count left exactly two products under their minimum · look at the tile "מלאי נמוך" · it reads 2, with the note "מוצרים מתחת לכמות המינימום".
- [x] [human] The same tile · press "לרשימת החוסרים" · the stock count screen opens on "מתחת למינימום" and lists the same two products.
- [x] [human] `/dashboard` signed in as the owner of a business without "לקוחות והזמנות", after an invoice raised a product's price · look at the cards · "מחירים שעלו ב-60 הימים האחרונים" is there with that product.

## Execution Mode
- Parallel: no — it changes the dashboard template that plan 1033 gives tour anchors, so it runs after it
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.ts
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts
src/app/pages/inventory/components/stock-count/stock-count.component.ts
src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts
src/app/core/services/kitchen-state.service.ts
src/app/core/services/kitchen-state.service.spec.ts
src/app/core/services/async-storage.service.ts
public/assets/data/dictionary.json
docs/app-guide/dashboard.md
public/assets/data/tours.he.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-3: preserves — `kitchen-state.service.ts` only loses one unused computed list (`lowStockProducts_`); no write, rename or cascade is added or moved to the client.

## Reuse Check

- none — the count comes from the existing `belowMinimum` util and `StockCountService.loadOnHand`, the tile keeps `.c-stat-tile`, and the price card is the existing component; uses: .c-stat-tile, .c-stat-tile__note, .c-btn-ghost--sm

## Adopt Check

- none — why: no new capability and no package change

## Defaults

- loading-and-error-states — exception — why: the dashboard keeps its states; the one new request fails softly into "—" and a one-line note on its own tile, so the rest of the dashboard stays usable
- one-breakpoint-set — exception — why: no @media rule is added
- empty-state-on-list — exception — why: no list is added
- app-list-container — exception — why: no list is added
- confirm-destructive-action — exception — why: nothing a user can delete or discard is added; one unused computed list is removed from the code
- deleted-product-keeps-recipe-row — exception — why: no product is deleted and no recipe row changes
- leave-and-return — exception — why: the tile's button leaves a screen where nothing was typed, so there is no work to keep or restore
- row-action-icons — exception — why: no row and no edit, remove or delete action is added
- loader-centered — exception — why: no loader is added; the tile shows "—" until its number is known

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want the dashboard to tell me how many products are really running low so that I know whether to order today.
- As a chef, I want to see which prices rose even when I do not use the bookings desk so that I can react to a supplier.

## Functional Requirements

### Must Have (P0)
- [x] The tile value is the number of products whose stock on hand is under their minimum (`belowMinimum(...).rows.length`).
- [x] Products with a minimum that no closed count lists yet are named in the note, never counted as low.
- [x] Until the stock on hand is known, and when it cannot be read, the value is "—", never a number.
- [x] The tile's button opens the stock count screen on its below-minimum view.
- [x] The price rises card renders outside the front desk block; its own money check stays.
- [x] The dashboard guide page says the truth, and the tours file is rewritten from it.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-board — לוח בקרה (`/dashboard`): the same tile and the same card; only the number, the note text, the button's text and target, and where the price card is rendered change.
- Hebrew RTL; no style change.
- New keys in `public/assets/data/dictionary.json` (appended; `kpi_low_stock_what` stays in the file, unused):
  - `kpi_low_stock_below`: "מוצרים מתחת לכמות המינימום"
  - `kpi_low_stock_below_uncounted`: "מתחת למינימום · {n} עוד לא נספרו"
  - `kpi_low_stock_unknown`: "לא הצלחנו לקרוא את המלאי"
  - `kpi_low_stock_open`: "לרשימת החוסרים"

## Mockups
- none — the low stock tile and the price rises card keep their look and place; the tile's number, its one-line note and its button text change, and the price card now also shows without the bookings module

## Atomic Sub-tasks

- [x] A1: Count on the low stock tile only the products that are under their minimum on the shelf — in `dashboard-overview.component.ts` inject `StockCountService` (`src/app/pages/inventory/services/stock-count.service.ts`, as `supplier-orders.component.ts` already does from another page) and add `private readonly onHand_ = signal<OnHandRow[] | null>(null)` and `private readonly onHandFailed_ = signal(false)`; when the component starts, `loadOnHand()` fills `onHand_`, and a rejection sets `onHandFailed_` to true and logs one warning through the component's `LoggingService` (inject it when missing). `protected readonly below_ = computed(() => { const rows = this.onHand_(); return rows ? belowMinimum(this.kitchenState.products_(), rows) : null })` with `belowMinimum` from `src/app/core/utils/stock-count.util.ts`. Replace `lowStockCount_` by `protected readonly lowStockText_ = computed(() => this.below_() ? String(this.below_()!.rows.length) : '—')` and add `protected readonly lowStockNote_ = computed(...)`: `kpi_low_stock_unknown` when failed; `kpi_low_stock_below_uncounted` with `{n}` replaced by `uncounted` when `uncounted > 0`; else `kpi_low_stock_below` (also while loading). In the template the tile `[data-testid="kpi-low-stock"]` shows `lowStockText_()` and `lowStockNote_()` (already translated in the component, so the `{n}` can be filled), and the button `btn-view-low-stock` shows `kpi_low_stock_open`. Rename `goToInventoryLowStock` to `goToBelowMinimum`: `this.router.navigate(['/inventory/count'], { queryParams: { view: 'below' } })`, with no `queryParamsHandling`. Append the four keys. Update the existing spec cases of the tile and add the new ones — `src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.ts`, `dashboard-overview.component.html`, `dashboard-overview.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A2: Let a link open the stock count screen straight on the products under their minimum — in `stock-count.component.ts` `ngOnInit`, after `await this.load()` and the `area` handling, add: `if (this.route_.snapshot?.queryParamMap?.get('view') === 'below') this.view_.set('below')`. Nothing else about the views changes. Add the spec cases — `src/app/pages/inventory/components/stock-count/stock-count.component.ts`, `src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts`
- [x] A3: Remove the list that called every product with a minimum low stock — delete `lowStockProducts_` from `kitchen-state.service.ts` and any spec case that reads it; in `async-storage.service.ts` reword the comment above `count(entityType, filter)` so it no longer names `lowStockProducts_` (the `'lowStock'` filter itself stays, with its meaning "products with a minimum"). The product list's `lowStock=1` filter is not touched — `src/app/core/services/kitchen-state.service.ts`, `src/app/core/services/kitchen-state.service.spec.ts`, `src/app/core/services/async-storage.service.ts`
- [x] A4: Show the price rises card to every business, not only to those with the bookings desk — in `dashboard-overview.component.html` move `<app-price-rises-card />` out of the `@if (modules.has('frontdesk'))` block to the line right after that block; `<app-frontdesk-week-card />` stays inside. The card's own check (`permission.can('editMoney', { type: 'products' })`) is unchanged, so staff still do not get it. Add the spec case — `src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html`, `dashboard-overview.component.spec.ts`
- [x] A5: Make the dashboard's guide page say what the tile and the card now do — in `docs/app-guide/dashboard.md`: the "מחירים שעלו ב-60 הימים האחרונים" row's "Who sees it" becomes "who may edit money"; the "מלאי נמוך" row becomes "Products whose stock on hand is under their minimum, by the last closed counts; "לרשימת החוסרים" opens the stock count screen on "מתחת למינימום" | everyone | only after data exists"; the "Good to know" line about "מלאי נמוך" becomes "מלאי נמוך counts only products that a closed count found under their minimum; products with a minimum that were never counted are named in the note, not counted."; correct the `on` line numbers of the tour steps `dash-setup` and `dash-products` when the template lines moved. Then run `node scripts/app-guide.mjs --write` and `node scripts/app-guide.mjs --check` — `docs/app-guide/dashboard.md`, `public/assets/data/tours.he.json`

## Technical Considerations
- Dependencies: `StockCountService.loadOnHand` (`GET /api/v1/stock/on-hand`, already used by the count, par and reorder screens), `belowMinimum`, `KitchenStateService.products_`, `PriceRisesCardComponent`.
- New files needed: none.
- Model changes: none.
- Backend / API: none. One more read request when the dashboard opens.
- Auth and validation: none new; the on-hand read is open to every member and carries no money field.
- Security surface: none.
- Data / migration: none.
- Project checks: the log-query Done-when item; the Page recipe line; new dictionary keys named; hotspots appended only (`kpi_low_stock_what` is left in place). `docs/app-guide/dashboard.md` and `scripts/app-guide.mjs` reach `main` with plan 1033, which is why this plan depends on it.

## Out of Scope
- The business report link ("לדוח המלא"): it shows only with the events module because the report covers events only. A report for a restaurant belongs to the owner's daily view, a later plan.
- The product list's `lowStock=1` filter and the server's `filter=lowStock` count: they keep meaning "products with a minimum".
- Food cost, waiting decisions or today's bookings on the dashboard.
- A low stock alert in the bell or by email.

## Critical Questions
- none

## Execution Notes
- 2026-12-30, by hand in wt-3. The new cases failed on the old code; all 166 tests of the three files pass now; build ok, lint 0 errors, guide ok, kit-checks and scope ok.
- seen: `docs/qa/qa-plan.md` DASH-02 and DASH-04 still describe the old low stock tile (`/inventory?lowStock=1`, never "—"); outside this scope.
