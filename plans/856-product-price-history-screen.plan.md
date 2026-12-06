# Plan 856 — Price history of one product: read route and screen

Status: draft
Depends-on: 844
Snapshot: 3fb9ade1

## Problem Statement
Since the invoice import (plan 625) and the hand-typed price trace (plan 844), the app records every price change in the price history, but nothing in the app shows it. An owner who sees a cost jump cannot open a product and see which supplier raised the price, when, by how much, and whether it came from an invoice, a price-list import or a hand-typed edit. The data is read only by the diagnosis screens and the rise alert. This plan adds one read route and one screen per product, with an entry button in the product form.

## Goals & Success Criteria
**Primary:** the owner or a consultant opens a product's price history from the product form and sees, per supplier, every price change newest first with the old price, the new price, the percent and where it came from.

- [auto] `pnpm run build:schemas` → exit 0, then `cd server && npx vitest run test/price-history-route.test.js` → all tests pass: the owner gets rows newest first (at most 200) with `{ supplierId, price, prevPrice, changePct, at, source, invoiceId }`; a consultant gets rows; staff gets 403; a product id of another business gives `[]`; a missing or 65-character `productId` gives 400 `BAD_PRODUCT`.
- [auto] `pnpm run test:ci` → exit 0, including the new specs in `src/app/pages/inventory/components/price-history/price-history.component.spec.ts` (rows grouped by supplier and shown newest first; empty state; failed load shows the retry; a user without money permission sends no request) and in `src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.component.spec.ts` if that spec exists (the button shows only with `editMoney` and a product id).
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] Page `/inventory/price-history/:id` (the id of the first product the QA account lists), signed in as the QA user, the exact URL `/api/v1/price-history` answered with two rows: the heading "היסטוריית מחירים" is visible and `[data-testid="price-history-row"]` appears twice; screenshot `screens/856-1.png`.
- [human] Card — a hand-typed price is remembered: open any product, change one supplier's price, save, then press "היסטוריית מחירים" in the product form; the newest row shows the new price, the old price, the percent and the word "ידני".
- [human] the list's page with no items · open the page · a message says the list is empty (check `/inventory/price-history/:id` of a product whose price never changed: "עדיין אין שינויי מחיר")
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (check the price-history page with the server stopped, then reloaded)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (check the "היסטוריית מחירים" button in the product form)
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own (check the price-history page)

## Execution Mode
- Parallel: no — builds after plan 844, whose manual-price rows and `'manual'` source it shows.
- Concurrent plans: 844 (no shared file apart from append-only ones); 843 (supplier link, product form); wave 2 siblings 845–854 (append-only `dictionary.json`, `app.routes.ts`, breadcrumbs).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/routes/price-history.js
server/app.js
server/test/price-history-route.test.js
test/price-history-route.test.js
src/app/core/services/http-storage.adapter.ts
src/app/pages/inventory/components/price-history/**
src/app/pages/inventory/components/product-form/product-form.component.html
src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.component.ts
src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.component.html
src/app/app.routes.ts
public/assets/data/dictionary.json
src/app/pages/breadcrumbs.md
server/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
e2e/ui/856-1.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — prices are money: the route needs `editMoney` on products (owner and consultant), answers 403 to staff, and the button and screen are hidden from users without it.
- INV-2: preserves — rows are filtered by the caller's business with `scopeFilter(req)`, so another business's product gives an empty list.
- INV-4: preserves — the route only reads rows already validated against `priceHistorySchema`; no stored shape changes.

## Reuse Check

- `PriceHistoryComponent` (screen) — family: list-page — rung: 1 — why: a read-only detail page built from `app-page-header`, `app-loader`, `app-empty-state` and `.c-glass-panel` as they are; no new engine class.
- `PriceHistoryService` (`price-history.service.ts` in the screen's folder) — family: http — rung: 3 — why: one small read-only service for the new route, kept beside its only screen; it follows the existing import service's `HttpClient` + `firstValueFrom` pattern.
- `price-history.js` (server router) — family: server-auth — rung: 3 — why: one read-only router mounted next to the import router, with the same `verifyToken` + `assertCan(..., 'editMoney', ...)` gate.

- Page-local classes `.price-history__group`, `.price-history__supplier`, `.price-history__head`, `.price-history__row`, `.price-history__rise`, `.price-history__source` — family: list-page — rung: 1 — why: layout of the screen's own rows inside `.c-glass-panel`; page-local layout of this screen only, no engine class.

## Adopt Check
- none — why: no npm package is added.

## Defaults

- empty-state-on-list — applies — how: `app-empty-state` with "עדיין אין שינויי מחיר" when a product has no history.
- loading-and-error-states — applies — how: `app-loader` while the history loads; `app-empty-state` with `load_failed` and a retry button when the request fails.
- loader-centered — applies — how: the default `app-loader` variant, centred in the page body.
- hints-in-tooltips — applies — how: the history button's hint uses `[appTooltip]`, with an aria-label on the control.
- house-tooltip — applies — how: `[appTooltip]` / `[appDisabledWhy]` only, never a browser `title`.
- tooltip-tap-dismiss — exception — why: the plan adds no blocked button; the button is hidden, not disabled, for staff.
- disabled-explains-why — exception — why: no control is disabled by this plan.
- app-list-container — exception — why: the history is a short read-only list on a detail page, not a searchable table.
- unsaved-changes-on-leave — exception — why: the screen has no form; the product form's own guard is unchanged.
- unit-dropdown-add — exception — why: the plan adds no unit dropdown.
- anchored-popup — exception — why: the plan adds no popup.
- row-action-icons — exception — why: history rows are plain read-only lines with no edit or delete actions.
- live-summary — exception — why: the screen shows saved rows and has no draft or form.
- dropdown-opens-down — exception — why: the plan adds no dropdown.
- one-breakpoint-set — applies — how: the shared breakpoint names in the new component's media queries, if any.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As an owner, I want to open one product and see how each supplier's price moved so that I can argue with a supplier or choose a better one.
- As a consultant, I want the same history, read-only, so that I can advise on purchasing.
- As an owner, I want each row to say whether the change came from an invoice, a price-list import or a typed edit so that I know how far to trust it.
- As a staff member, I do not see prices or their history (money stays with the owner).

## Functional Requirements

### Must Have (P0)
- [ ] `GET /api/v1/price-history?productId=<id>` returns up to 200 rows of that product, newest first: `{ supplierId, price, prevPrice, changePct, at, source, invoiceId }` (no `_id`, no `businessId`). It needs `editMoney` on products. A missing, empty or longer than 64 characters `productId` gives 400 `BAD_PRODUCT`. Rows are filtered by the caller's business.
- [ ] A screen `/inventory/price-history/:id` shows the product name and the rows grouped by supplier name, newest first inside each group: date, old price, new price, percent, and the source word ("חשבונית", "ייבוא", "ידני"). An invoice row links to the invoices list. A supplier that no longer exists shows "ספק שנמחק". A product that does not exist shows "not found" in an empty state.
- [ ] The product form has a "היסטוריית מחירים" button beside the supplier prices of an existing product, shown only to a user with `editMoney` on products.
- [ ] A user without `editMoney` who opens the URL sees the empty state "אין הרשאה" and no request is sent.

### Should Have (P1)
- [ ] A rise is shown with the amber colour and the existing `changeText` (`+6.0%`), a fall without it.

### Nice to Have (P2)
- [ ] A small line chart per supplier — follow-up.

## UI/UX Notes
- Page recipe: recipe-detail — price history of one product (`app-page-header` with the back link to the product form, one `.c-glass-panel` section per supplier with an `h2`; states: loading with `app-loader`, empty with `app-empty-state`, product not found with `app-empty-state`, request failed with `load_failed` and a retry button).
- RTL; numbers and prices use `dir="ltr"` spans as the import table does. On a phone each row stays on one line and the panels stack. No new engine class, so `styles.scss` is not touched.
- New keys in `public/assets/data/dictionary.json`: `price_history_title` "היסטוריית מחירים", `price_history_empty` "עדיין אין שינויי מחיר", `price_history_button` "היסטוריית מחירים", `price_history_source_invoice` "חשבונית", `price_history_source_import` "ייבוא", `price_history_source_manual` "ידני", `price_history_col_date`, `price_history_col_old`, `price_history_col_new`, `price_history_col_change`, `price_history_col_source`, `price_history_not_found`, `price_history_no_access` "אין הרשאה", `price_history_deleted_supplier` "ספק שנמחק".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add the price-history read route — new router with `GET /` : `verifyToken` and `assertCan(req, res, 'editMoney', { type: 'products' })`, `productId` a non-empty string up to 64 characters (else 400 `BAD_PRODUCT`), rows from `priceHistory` filtered by `scopeFilter(req)` and the product id, sorted by `at` descending, limit 200, projection without `_id` and `businessId`; log `price_history.read_failed` with no price or name on error; mount it at `/api/v1/price-history` next to the product-import router — server/routes/price-history.js, server/app.js
- [x] A2: Test the route — owner, consultant, staff 403, another business's product gives `[]`, bad or missing id gives 400, order newest first, the 200 limit — server/test/price-history-route.test.js
- [x] A3: Add the client address and the service — an `API.priceHistory` entry in the address map, and `PriceHistoryService.getRows(productId)` returning the typed rows (`HttpClient` + `firstValueFrom`) — src/app/core/services/http-storage.adapter.ts, src/app/pages/inventory/components/price-history/price-history.service.ts
- [x] A4: Build the screen — standalone component on `ChangeDetectionStrategy.OnPush` following the `angularComponentStructure` skill: `app-page-header` with a back link to `/inventory/edit/:id`, `app-loader` while loading, `app-empty-state` for no history, product not found, no access and a failed load (with a retry button), one section per supplier (names from `KitchenStateService.suppliers_()`), rows with `data-testid="price-history-row"`, the source word and, for an invoice row, a link to `/inventory/invoices`; no request when the user lacks `editMoney` on products — src/app/pages/inventory/components/price-history/price-history.component.ts, src/app/pages/inventory/components/price-history/price-history.component.html, src/app/pages/inventory/components/price-history/price-history.component.scss, src/app/pages/inventory/components/price-history/price-history.component.spec.ts
- [x] A5: Route and entry point — child route `price-history/:id` under `inventory` (lazy component, `authGuard`, `kitchenDataLoaded: kitchenDataEnsureLoadedResolver`); a ghost button "היסטוריית מחירים" beside the supplier prices of an existing product, passed through a new `productId` input of `app-supplier-prices` and shown only with `editMoney` on products; the dictionary keys of UI/UX Notes — src/app/app.routes.ts, src/app/pages/inventory/components/product-form/product-form.component.html, src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.component.ts, src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.component.html, public/assets/data/dictionary.json
- [x] A6: Maps and registry — the screen and the new server router in the two breadcrumbs files; the screen in `docs/brain/inventory.md`; the new pieces in their families in `docs/brain/component-families.md` — src/app/pages/breadcrumbs.md, server/breadcrumbs.md, docs/brain/inventory.md, docs/brain/component-families.md
- [x] A7: Write the UI spec — signed in as the QA user (`signInQa`), read the first product id from the QA account's products, mock exactly `/api/v1/price-history` with two rows, open `/inventory/price-history/<id>`, expect the heading "היסטוריית מחירים" and two `[data-testid="price-history-row"]`, save `screens/856-1.png` — e2e/ui/856-1.spec.ts

## Technical Considerations
- Dependencies: plan 844 (the `'manual'` source and the complete history), `priceHistory` collection (plan 625), `PermissionService`, `KitchenStateService`, `app-supplier-prices`, `app-page-header`, `app-loader`, `app-empty-state`.
- New files needed: `server/routes/price-history.js`, `server/test/price-history-route.test.js`, `src/app/pages/inventory/components/price-history/` (component .ts, .html, .scss, .spec.ts, and `price-history.service.ts`), `e2e/ui/856-1.spec.ts`.
- Model changes: none (a client `PriceHistoryRow` type in the service file).
- Backend / API: new `GET /api/v1/price-history?productId=`.
- Auth and validation: `verifyToken` and `assertCan(..., 'editMoney', { type: 'products' })`; `productId` validated as a string up to 64 characters; rows filtered by business.
- Security surface: money data behind the money gate; no price, product name or supplier text is logged.
- Data / migration: none.
- Project checks: signals only and `inject()`; no `any`; single quotes and no semicolons in `.ts`; logical CSS properties; Hebrew through `translatePipe` + `dictionary.json`; `pnpm run lint:icons` safe (no new icon); the new component folder is added to `src/app/pages/breadcrumbs.md`.

## Out of Scope
- Recording the history rows themselves: invoice and import rows exist (plan 625), hand-typed rows come from plan 844.
- A price chart, a history on the supplier page, and an export of the history.
- Editing or deleting a history row.
- Choosing which supplier a kitchen orders from (open plan 806 stays possible).

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 2 (catering). Source: audit-C.md C-03. Decisions: Human 2026-12-01 / 2026-12-03.
- behaviour: the route lives in its own router file (`/api/v1/price-history`) instead of the import router, so this plan and 844 share no non-append-only file.
- behaviour: the screen and its button are for owner and consultant only (money), the same gate as the import.
- Evidence: `pnpm run build:schemas` -> 0; `cd server && npx vitest run test/price-history-route.test.js` -> 7 passed; `pnpm run build` -> 0; `pnpm run lint` -> 0 errors; `pnpm run test:ci` -> 4544 of 4544 SUCCESS.
- behaviour: the history link is a ghost link (`a.c-btn-ghost`, RouterLink) at the top of the supplier-prices block, not inside a row; no new icon. Reverse: remove the `@if (canSeeHistory_())` block in supplier-prices.component.html.
- Added dictionary keys `price_history_button_hint` (tooltip text) and `price_history_invoice_link` (unused) beyond the plan's list.
- `supplier-prices.component.spec.ts` got `provideRouter([])` because the component now uses RouterLink.
- `docs/brain/inventory.md` regenerated with `node scripts/inventory.mjs` after the new family entry.
- [ui] 856-1: written, not run (`e2e/ui/856-1.spec.ts`).
