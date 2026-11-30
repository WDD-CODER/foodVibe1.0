# Plan 779 — A failed load says so and offers a retry, on every list

Status: draft
Depends-on: none
Snapshot: 3cbd51f5

## Problem Statement

When the server does not answer, most lists in FoodVibe look empty instead of saying that loading failed. The shared
data base class `src/app/core/services/base-entity-data.service.ts` catches every load failure, writes it to the log
and leaves an empty list (`.catch(() => {})` at line 61, log-only `catch` at lines 101–108). Every list built on it —
products, suppliers, venues, clients, equipment, invoices, knowledge, requests, bookings, menus, recipes — then shows its
"nothing here yet" message, so a chef thinks the data is gone. Three services already solved this on their own, each in
its own way (`menu-design-data.service.ts` plan 765, `menu-dish-data.service.ts`, `dish-sales-month-data.service.ts`).
The app-wide `GlobalErrorHandler` (`src/app/core/services/global-error.handler.ts`) only logs, so any other unexpected
error is invisible to the user. Two loads in the stock count also swallow failures silently
(`stock-count.component.ts:807`, `:846`).

App-wide audit of 2026-11-30 (wave 1 of the cleanup, "shared fixes first"): 313 `try` blocks exist; the gap is not
missing `try`/`catch` but catches that hide the failure. Of the 30 silent catches found, 3 are on a data-loading path
and are fixed here; the other 27 are correct as they are (see Execution Notes).

## Goals & Success Criteria

**Primary:** every list built on the shared data base class shows a readable "couldn't load" message with a retry
button when its load fails, never its empty-list message; the empty-list message shows only after a load that worked.

- [auto] `pnpm run test:ci` passes, including the new `src/app/core/services/base-entity-data.service.spec.ts` (a failed
  load sets `loadState_()` to `'failed'` and keeps the list empty; `retryLoad()` after a fixed server sets `'ready'` and
  fills the list; a 401 never sets `'failed'`) and `src/app/core/services/global-error.handler.spec.ts` (one error
  shows one toast; a second error within 10 seconds shows none; an `HttpErrorResponse` with status 401 shows none).
- [auto] `pnpm exec ng build` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [auto] `node scripts/kit-checks.mjs` exits 0 (no debt kind rises).
- [ui] `e2e/ui/779-1.spec.ts` — `/suppliers/list` with every `/api/v1/data/suppliers` request answered 500: the page
  shows «לא הצלחנו לטעון את הנתונים. בדקו את החיבור ונסו שוב.» and a «נסה שוב» button, and not the empty-suppliers
  message; after the route answers normally again, pressing «נסה שוב» shows the supplier rows.
- [ui] `e2e/ui/779-2.spec.ts` — `/inventory/list` with every `/api/v1/data/products` request answered 500: the same
  message and «נסה שוב» button show, and not the empty-inventory message.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page
  (default `loading-and-error-states`: the suppliers list, with the server stopped or the network off; it must not say
  "no suppliers yet")
- [human] Card: any list page with the server running normally · open it · the list loads as before; no error message
  and no extra pop-up message appears.

## Execution Mode
- Parallel: yes — wave 1 (779–783) runs together, before the style drafts 703–718 and 747.
- Concurrent plans: 780, 781, 782, 783 — shared files only the append-only `public/assets/data/dictionary.json`.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/services/base-entity-data.service.ts
src/app/core/services/base-entity-data.service.spec.ts
src/app/core/services/menu-design-data.service.ts
src/app/core/services/menu-dish-data.service.ts
src/app/core/services/dish-sales-month-data.service.ts
src/app/core/services/global-error.handler.ts
src/app/core/services/global-error.handler.spec.ts
src/app/core/services/breadcrumbs.md
src/app/pages/inventory/components/inventory-product-list/**
src/app/pages/inventory/components/invoices-list/**
src/app/pages/inventory/components/stock-count/stock-count.component.ts
src/app/pages/suppliers/components/supplier-list/**
src/app/pages/venues/components/venue-list/**
src/app/pages/clients/components/client-list/**
src/app/pages/equipment/components/equipment-list/**
src/app/pages/frontdesk/knowledge/**
src/app/pages/requests/requests.page.*
src/app/pages/bookings/bookings.page.*
src/app/pages/menu-library/components/menu-library-list/**
src/app/pages/recipe-book/components/recipe-book-list/recipe-book-list.component.*
public/assets/data/dictionary.json
docs/agent/house-style.md
e2e/ui/779-1.spec.ts
e2e/ui/779-2.spec.ts
src/app/core/services/trash.service.spec.ts
src/app/pages/dashboard/dashboard.page.spec.ts
src/app/pages/recipe-book/recipe-book.page.spec.ts
docs/workflow-kit/manifest.json
docs/brain/inventory.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the data services change only how a failed read is remembered and shown; every read still goes
  through `StorageService` to the same scoped endpoints, and no write path changes.
- INV-2: preserves — no tenancy, master or scoped-query change; the client only reports a failed read.
- INV-3: preserves — no cross-document write is added; nothing under `src/app/pages/metadata-manager/**` is touched.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. The load state is added to the existing
  `BaseEntityDataService` (family `feedback`, rung 3: one shared state instead of the three private copies in
  `menu-design-data.service.ts`, `menu-dish-data.service.ts`, `dish-sales-month-data.service.ts`); the error box is
  `app-empty-state` as is (family `empty-state`, rung 1: `messageKey`, `icon="alert-triangle"`, `ctaLabelKey="retry"`,
  `(ctaClick)` — the pattern `src/app/pages/menu-design/menu-design-list.page.html:41-48` already uses); the loader is the
  existing full-page loader that `LoadingService.track` already drives; the toast is `UserMsgService.onSetErrorMsg`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- loading-and-error-states — applies — how: the shared loading and error pieces (the full-page loader via
  `LoadingService`, and `app-empty-state` with the retry button driven by `BaseEntityDataService.loadState_`)
- empty-state-on-list — exception — why: this plan only stops the empty message from showing after a failed load; swapping the plain-text "nothing matches" lines is the open drafts 707, 711, 715 (and 704, 705, 706)
- confirm-destructive-action — exception — why: no delete or discard action is added or changed (the words come from the audit notes)
- one-breakpoint-set — exception — why: no style or `@media` rule is added; the error box uses the empty-state styles as they are
- app-list-container — exception — why: this plan adds only the load states; moving bookings, requests and the menu
  library into `app-list-shell` is a later wave (list-container wave), and the other lists already use it
- row-action-icons — exception — why: no row action is added or changed; the text row buttons the audit found are a
  later wave
- house-column-carousel — exception — why: no list columns are added or changed; `[columns]` adoption is a later wave

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want a list that failed to load to tell me so and let me try again, so that I never think my products or
  suppliers were deleted.
- As a chef, I want an unexpected error to show a short message, so that I know to retry or refresh instead of waiting.

## Functional Requirements

### Must Have (P0)
- [ ] `BaseEntityDataService` exposes `loadState_: Signal<'idle' | 'loading' | 'ready' | 'failed'>`, `loadFailed_`
  (a `computed` of `loadState_() === 'failed'`) and `retryLoad(): Promise<void>`.
- [ ] A failed load (any error except an `HttpErrorResponse` with status 401) sets `'failed'`, keeps the current rows,
  and still writes the same log line as today. A 401 sets `'idle'` (the sign-in flow takes over, as today).
- [ ] `hasLoaded()` keeps today's meaning (true after an attempt, failed or not), so no caller starts retrying in a loop;
  only `retryLoad()` (and today's `reloadFromStorage()`) loads again.
- [ ] The 11 lists in scope show, in this order: the error `app-empty-state` with retry while `'failed'`; nothing in
  the rows area while `'idle'` or `'loading'` (the full-page loader shows); today's empty / no-match / rows only while
  `'ready'`.
- [ ] `GlobalErrorHandler` keeps logging and also shows `error_unexpected` through `UserMsgService.onSetErrorMsg`, at
  most once per 10 seconds, never for an `HttpErrorResponse` with status 401.
- [ ] The stock count's two silent loads (`stock-count.component.ts:807`, `:846`) show `load_failed` as an error toast
  and keep today's fallback (previous on-hand list / empty sheet).

### Should Have (P1)
- [ ] The three services with a private failed flag use the base state instead, with no change to the pages that read
  their `loadFailed_`.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-list — `/inventory/list`, `/suppliers/list`, `/venues/list`, `/clients`, `/inventory/equipment`,
  `/inventory/invoices`, `/frontdesk/knowledge`, `/requests`, `/bookings`, `/menu-library`, `/recipe-book`. Only the
  load states change, per the recipe (loading → full-page loader); the recipe gains the load-failed line below.
- `docs/agent/house-style.md` `### recipe-list` `states`: add "load failed — `app-empty-state` with the
  `alert-triangle` icon, the `load_failed` message and a `retry` button in the rows area; the empty message never shows
  after a failed load".
- The error box sits where the rows sit; the page header, search and add button stay.
- New `dictionary.json` keys (append at the end):
  - `load_failed`: «לא הצלחנו לטעון את הנתונים. בדקו את החיבור ונסו שוב.»
  - `error_unexpected`: «משהו השתבש. אם זה חוזר, רעננו את הדף.»
  - The retry button uses the existing `retry` («נסה שוב»).
- Hebrew RTL; no new styles (the empty-state box already has them).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Give the shared data base a load state — add a private `state_ = signal<'idle' | 'loading' | 'ready' |
  'failed'>('idle')`, public `loadState_ = state_.asReadonly()`, `loadFailed_ = computed(() => state_() === 'failed')`,
  a protected `setLoadState_(s)` for subclasses with their own load, and `retryLoad()` (= `reloadFromStorage()`).
  `loadInitialData()` sets `'loading'` first, `'ready'` after the rows are set, `'failed'` in the catch (after the
  existing `logging.error`), `'idle'` on a 401. Remove the empty `.catch(() => {})` at line 61 (the inner catch already
  handles every error; keep the `.finally`). Write `src/app/core/services/base-entity-data.service.spec.ts` with the three cases in the
  Done-when. — `src/app/core/services/base-entity-data.service.ts`, `src/app/core/services/base-entity-data.service.spec.ts`
- [x] A2: Move the three private copies onto the base state — `menu-design-data.service.ts`: drop `failed_` and the
  `loadFailed_` field, call `setLoadState_` where it set `failed_`; keep its `ensureLoaded()` override (it retries until
  one load works, plan 765). `menu-dish-data.service.ts` and `dish-sales-month-data.service.ts`: drop
  `loadFailedState_` / `loadFailed_`, call `setLoadState_('loading' | 'ready' | 'failed')` in their `load()`. Their specs
  beside them keep passing unchanged (they read `loadFailed_`). — the three service files
- [x] A3: Lists show the states — in each list below, add `protected readonly loadState = computed(() => …)` from its
  service (`recipe-book-list`: `'failed'` if either `RecipeDataService` or `DishDataService` failed, `'loading'` if
  either is loading; `inventory-product-list`: `ProductDataService`), an `onRetry()` that calls `retryLoad()` on that
  service (both for the recipe book), and in the template wrap the rows area as: `@if (loadState() === 'failed')` →
  `<app-empty-state messageKey="load_failed" icon="alert-triangle" ctaLabelKey="retry" (ctaClick)="onRetry()" />`;
  `@else if (loadState() !== 'ready')` → nothing (the full-page loader shows); else today's empty / no-match / rows
  chain, left as it is (its plain-text no-match lines belong to drafts 704–715; touch only the outer `@if`).
  Lists: `inventory-product-list`, `invoices-list` (replace its own `try/finally` load with the service state),
  `supplier-list`, `venue-list`, `client-list`, `equipment-list`, `knowledge.page`, `requests.page`, `bookings.page`,
  `menu-library-list`, `recipe-book-list`. Update each list's spec beside it only where it asserted the empty message
  after a failed load. — the folders in scope
- [x] A4: Unexpected errors reach the user — `GlobalErrorHandler.handleError` keeps the log and `console.error`, then
  (browser only, not for an `HttpErrorResponse` 401, and at most once per 10 seconds) calls
  `UserMsgService.onSetErrorMsg(translation.translate('error_unexpected'))`. Get `UserMsgService` and
  `TranslationService` through `inject(Injector).get(...)` inside `handleError`, so creating the handler early does not
  create a dependency cycle. Write `src/app/core/services/global-error.handler.spec.ts` with the three cases in the Done-when.
  — `src/app/core/services/global-error.handler.ts`, `src/app/core/services/global-error.handler.spec.ts`
- [x] A5: Stock count stops hiding two failed loads — at `stock-count.component.ts:807` and `:846`, keep the fallback
  and add `this.userMsg_.onSetErrorMsg(this.translation_.translate('load_failed'))` plus a `logging.error` line
  (`event: 'stock_count.reload_error'`) in the catch (inject `UserMsgService` / `TranslationService` /
  `LoggingService` if the component lacks them). — `src/app/pages/inventory/components/stock-count/stock-count.component.ts`
- [x] A6: Words and the recipe — append `load_failed` and `error_unexpected` to `public/assets/data/dictionary.json`; add
  the load-failed state line to `### recipe-list` in `docs/agent/house-style.md`; add the two new spec files to
  `src/app/core/services/breadcrumbs.md` if it lists specs (else no change). — those files
- [x] A7: The two [ui] specs — `e2e/ui/779-1.spec.ts` and `e2e/ui/779-2.spec.ts`, signed in with `signInQa`
  (the shared e2e sign-in helper, read only), failing the data route with `page.route('**/api/v1/data/<type>**', r => r.fulfill({
  status: 500 }))`, asserting the quoted text and button, then `page.unroute` and pressing retry (779-1). Each saves a
  screenshot. — `e2e/ui/779-1.spec.ts`, `e2e/ui/779-2.spec.ts`

## Technical Considerations
- Dependencies: every subclass of `BaseEntityDataService` (16 services) gains the state; only the three in A2 change
  code. `KitchenStateService` reads `RecipeDataService` / `DishDataService` / `ProductDataService` unchanged.
- New files needed: `src/app/core/services/base-entity-data.service.spec.ts`, `src/app/core/services/global-error.handler.spec.ts`, `e2e/ui/779-1.spec.ts`,
  `e2e/ui/779-2.spec.ts`.
- Model changes: none (a new public signal and method on the base class).
- Backend / API: none.
- Auth and validation: none — a 401 keeps today's path (no error box, the sign-in flow runs).
- Security surface: none — the toast shows a fixed dictionary text, never the error's own message.
- Data / migration: none.
- Project checks: log-query Done-when (present); Reuse Check (present); Page recipe lines (present); hotspots
  (`dictionary.json` append-only); Hebrew keys named; folder map `src/app/core/services/breadcrumbs.md` in scope.

## Out of Scope
- The other ~24 screens the audit found without a loader or an error with retry (dashboard cards, metadata managers,
  settings team/access tabs, platform dashboard panels, report page, diagnosis, menu intelligence event load, front-desk
  settings / onboarding, public request, terms modal, version history, client profile). They do not load through
  `BaseEntityDataService`; each gets the same error box in the per-screen behaviour wave.
- Swapping hand-made empty and no-match blocks for `app-empty-state` (≈40, including the lists in this plan) — the open
  style drafts 704, 705, 706, 707, 711, 715 (all `Depends-on: 703`) already cover the lists here; the rest is the
  empty-state wave.
- Silent catches on write paths (`saveProduct(...).catch(() => {})` in cook-view, inventory list, stock count, recipe
  ingredients table; `recipe-row-actions.service.ts:67`, `:126`) — `KitchenStateService.saveProduct` and the row
  actions already show their own error toast; reviewing that is a later wave.
- Load-failure states for the two `server-heartbeat` / auth paths and chunk-load ("new version") errors.
- Moving bookings, requests and the menu library into `app-list-shell`.

## Critical Questions
- Q: Show the app-wide «משהו השתבש…» message to everyone, or only log? A: show it to everyone, at most once per 10 seconds (Human 2026-11-30)
- Q: Run 779 before or after the overlapping drafts 703–718 and 747? A: before; those rebase after (Human 2026-11-30)

## Execution Notes

- order: wave 1 (779–783) runs before the overlapping drafts 703–718 and 747, which rebase after (Human 2026-11-30)
- decision: the app-wide catcher shows `error_unexpected` to everyone, at most once per 10 seconds (Human 2026-11-30)

- Silent-catch review (2026-11-30, 30 found by the audit script): fixed here — `base-entity-data.service.ts:61`,
  `stock-count.component.ts:807`, `:846`. Kept, correct as they are — storage that may be off
  (`activity-log.service.ts:87`, `cook-view-state.service.ts:19`, `:29`, `returning-visitor.util.ts:7`, `:15`,
  `setup-checklist-card.component.ts:150`), browser features that may refuse (`select-on-focus.directive.ts:33`,
  `date-field.component.ts:94`, `time-field.component.ts:91`, `scroll-rail.component.ts:196`,
  `tooltip.directive.ts:276`), a record that may not exist yet (`dish-data.service.ts:95`, `product-data.service.ts:144`,
  `recipe-data.service.ts:105`), dictionary overrides before sign-in (`translation.service.ts:69`, `:75`), errors already
  shown by the called service (`inventory-product-list.component.ts:647`, `:699`, `recipe-header.component.ts:473`,
  `partial-cost-badge.component.ts:301`). Write-path catches: see Out of Scope.

### Build evidence (orch-builder, 2026-11-30)
- `node scripts/scope-check.mjs --drift --plan=<this plan>` → exit 0, `REALITY: clean` (Step 0 not needed).
- `pnpm run build` → exit 0. `pnpm run lint` → exit 0, 0 errors (71 `no-explicit-any` warnings).
- `pnpm run test:ci` → exit 0, `TOTAL: 3323 SUCCESS` (includes `base-entity-data.service.spec.ts`,
  `global-error.handler.spec.ts` and the new failed-state cases in the invoices and recipe-book list specs).
- `playwright test e2e/ui/779-1.spec.ts e2e/ui/779-2.spec.ts --list` → 2 tests listed; written, not run.
- A6: `src/app/core/services/breadcrumbs.md` does not list spec files, so it is unchanged.
- A3: the recipe book reads `'failed'`, then `'loading'`, then `'idle'`, else `'ready'` across recipes and dishes.
  Bookings and requests keep their own `isLoading_` chain inside the new `'ready'` branch.
- Existing list specs got `loadState_` on their data-service mocks (a mock without it cannot render the list).
- A3: where a list already has a `no-results` block, the error box sits inside that block (one wrapper for failed,
  empty and no-match). A second wrapper raised `reuse-copy.empty-state` 33 → 40; with one it is back to 0 kinds raised.
- Open: `kit-checks.mjs` reports `inventory-stale docs/brain/inventory.md` (exit 1). The line missing is the
  `dropdown-opens-down` default, added on the run branch by `3fca49c1` without regenerating the file; this branch
  changes no source of the inventory, and the file is outside this scope.
- behaviour: a reload of a list that is already shown also hides its rows until the answer arrives (`'loading'`
  first, per A1 / A3). Reverse: set `'loading'` in `loadInitialData()` only while the state is not `'ready'`.
- behaviour: a signed-out answer (401) on the menu-designs load now leaves `'idle'`, not failed, like every other
  list. Reverse: set `'failed'` for every error in `MenuDesignDataService.fetchDesigns_`.
- behaviour: the error toast is raised inside `untracked()`, so an error thrown while a computed is read can still
  show it. Reverse: remove the wrapper in `global-error.handler.ts`.
