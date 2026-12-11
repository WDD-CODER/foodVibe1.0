# Plan 896 — App-wide: drop the clear × from dropdowns, page loads look the same on reload

Status: draft
Depends-on: none
Caused-by: 363, 364
Snapshot: a74780bab40ed8afb42cff740ba41ab39560e295
Source: Human card feedback 2026-12-09 (K1, E5)

## Problem Statement

The Human's feedback:

> K1 — `app-input-clear` (the × in every search/dropdown box) hides text on narrow fields; explain why it exists and drop it where it has no use.
> E5 — page loader on a full reload: a white square with the loader in the screen centre, then the list. Wanted (as when moving between routes): the page's own container shows with the loader inside it. Find why reload and route change differ, fix it app-wide.

What the code does today (read on `orch/pilot-w3` @ 686dc4b6):

1. **K1 — why it exists and why it hurts.** `app-input-clear` (plans 363 and 364) is a one-tap clear × for a search field. It is always rendered so it can fade in and out: the host is `inline-size: 1.5rem` and sits after the input in a flex row with a gap, so it reserves about 2rem even when it is hidden (opacity 0). In a narrow dropdown that is 2rem of text taken away for a button that shows only while the user types. It is used in the page search boxes (the list pages) and inside four shared dropdown components: `custom-select` (not the chip variant), `custom-multi-select`, `chip-search-dropdown`, `search-combobox`. In a dropdown the user also has the options list and can press Backspace, so the × has little use there.
2. **E5 — why reload and route change differ.** The app shell (`appRoot/app.component.html`) shows `app-loader [overlay]="true"` over `.app-content` while `isRouteLoading()` (set between `NavigationStart` and `NavigationEnd`) or the data is reloading. Many routes in `app.routes.ts` have blocking resolvers (`kitchenDataEnsureLoadedResolver`, `menuEventsEnsureLoadedResolver`, …) that hold the navigation until the catalog is loaded. On a reload nothing is loaded, so the route is held for seconds and `.app-content` is empty — a loader sits alone in a white area, and then the list appears. When the user moves between routes in the app the data is already loaded, the resolvers answer at once, and the page's own container with its own in-body loader shows, so it looks different. The resolvers exist for a reason (`kitchenDataEnsureLoadedResolver`: a component reading `products_()` before the load can unlink ingredient rows, plan 300 finding 3) and must stay where a page edits such rows.

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm exec ng test --include src/app/shared/input-clear/input-clear.component.spec.ts --watch=false` passes, with a case: when `visible` is false the host has no inline size (`inline-size: 0`, `display: none` or `hidden`), when true it is 1.5rem.
- [ ] [auto] `pnpm exec ng test --include src/app/shared/custom-select/custom-select.component.spec.ts --watch=false` passes: the search variant of the select has no `app-input-clear`.
- [ ] [auto] `pnpm exec ng test --include src/app/shared/custom-multi-select/custom-multi-select.component.spec.ts --watch=false` passes: no `app-input-clear` in the component.
- [ ] [auto] `pnpm exec ng test --include src/app/shared/chip-search-dropdown/chip-search-dropdown.component.spec.ts --watch=false` passes: no `app-input-clear` (the old clear-button case is removed).
- [ ] [auto] `pnpm exec ng test --include src/app/shared/search-combobox/search-combobox.component.spec.ts --watch=false` passes: no `app-input-clear` (the case at line ~310 that clicks `.input-clear-btn` is replaced by one that clears with Backspace and Escape).
- [ ] [auto] `git grep -n "app-input-clear" -- "src/app/shared/*/*.html"` prints only `src/app/shared/input-clear/` (no dropdown template uses it) and `git grep -ln "app-input-clear" -- "src/app/pages/**/*.html"` lists only page search boxes (the 12 list and search pages named in UI/UX Notes).
- [ ] [auto] `pnpm exec ng test --include src/app/app.routes.spec.ts --watch=false` passes, with cases for the route table: every route in the «non-blocking list» of this plan has no `kitchenDataEnsureLoadedResolver`, `menuEventsEnsureLoadedResolver`, `clientsEnsureLoadedResolver`, `equipmentEnsureLoadedResolver`, `menuDesignsEnsureLoadedResolver` or `preparationsEnsureLoadedResolver` in `resolve`; the routes of the «keeps blocking» list still have theirs (recipe-builder, recipe-builder/:id, cook, cook/:id, inventory/edit/:id).
- [ ] [auto] a spec per changed list page (named in sub-task 896-6) passes with a case: opened with the catalog not yet loaded, the page shows its own `app-loader` inside its list container (not the app overlay) and no ingredient or product row is read as «missing» while loading.
- [ ] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ ] [ui] `e2e/ui/896-1.spec.ts` on a seeded slot (demo data): sign in with `signInQa`, open `/recipe-book`, reload the page with the network slowed (Playwright `route` delay of 1500 ms on `/api/v1/data/`), and assert that the page title «ספר מתכונים» shows within 500 ms with a loader inside the list area, and that the app overlay (`.app-content > app-loader[overlay]`) is not shown.
- [ ] [human] Any list page (the products list, the recipe book, the events calendar) · reload the page with F5 · the page frame shows at once and the loader sits inside the list area; no white screen with only a loader.
- [ ] [human] The recipe builder (open any recipe), then reload · the page still waits until the recipe and its ingredients are loaded, and no ingredient shows as missing.
- [ ] [human] Any dropdown (the unit select, a category multi-select, the event type picker) on a narrow phone and in a narrow table cell · the field shows no × and no gap at its end; the page search boxes (products, recipe book) still show the × when you type.

## Execution Mode
- Parallel: yes with plans that do not touch the shared dropdowns, `app.routes.ts` or the app shell. Plan 895 may also edit the list hover rule in `src/styles.scss` (hotspot, append only; H3 lives in 895, not here).
- Concurrent plans: 895 (the styles hotspot). none known otherwise.
- Isolated DB: no.

## Read-Write Scope

```scope
src/app/shared/input-clear/**
src/app/shared/custom-select/**
src/app/shared/custom-multi-select/**
src/app/shared/chip-search-dropdown/**
src/app/shared/search-combobox/**
src/app/app.routes.ts
src/app/app.routes.spec.ts
src/app/appRoot/app.component.html
src/app/appRoot/app.component.ts
src/app/appRoot/app.component.spec.ts
src/app/pages/inventory/components/data-quality/**
src/app/pages/inventory/components/par/**
src/app/pages/inventory/components/reorder/reorder.component.ts
src/app/pages/inventory/components/reorder/reorder.component.html
src/app/pages/inventory/components/waste/**
src/app/pages/inventory/components/variance/**
src/app/pages/recipe-book/**
src/app/pages/clients/components/client-list/**
src/app/pages/menu-library/**
src/app/pages/menu-design/menu-design-list.page.ts
src/app/pages/menu-design/menu-design-list.page.html
src/app/pages/menu-design/menu-design-list.page.spec.ts
src/app/pages/restaurant-menu/restaurant-menu.page.ts
src/app/pages/restaurant-menu/restaurant-menu.page.html
src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts
src/app/pages/restaurant-menu/dish-sales/**
src/app/pages/daily-prep/**
src/app/pages/day-schedule/**
src/app/pages/events-calendar/**
src/app/pages/diagnosis/**
src/app/pages/prep-sheets/**
src/app/pages/venues/components/venue-list/**
src/app/pages/equipment/components/equipment-list/**
src/app/pages/frontdesk/knowledge/**
public/assets/data/dictionary.json
e2e/ui/896-1.spec.ts
src/app/shared/breadcrumbs.md
src/app/pages/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/brain/gotchas.md
docs/brain/remarks/**
.claude/todo.md
plans/896-clear-button-reload-loader.plan.md
src/app/core/guards/pending-changes-routes.spec.ts
src/app/pages/dashboard/dashboard.page.spec.ts
src/app/pages/frontdesk/assistant/assistant-settings.data.spec.ts
src/app/shared/scrollable-dropdown/scrollable-dropdown.component.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope
- `src/app/core/resolvers/*.ts` (what each resolver waits for), `src/app/core/services/kitchen-state.service.ts`, `src/app/core/services/loading.service.ts` (the `isLoading_()` the shell reads), `src/app/shared/loader/**`, `src/app/shared/list-shell/**` (the in-body loader slot), `src/app/core/services/product-data.service.ts` / `recipe-data.service.ts` / `dish-data.service.ts` (`ensureLoaded`, `isLoaded_`), `docs/brain/decisions/` (plan 300 finding 3), `docs/brain/invariants.md`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-5: preserves — the shared dropdowns lose only their clear button; terms and options still come from the taxonomy store and registries.
- INV-1: preserves — no route guard changes: `authGuard` and the other `canActivate` entries stay on every route; only `resolve` entries change.
- INV-3: preserves — no write path is touched.

## Reuse Check
- none — why: this plan removes a button from four shared components and changes route configuration; it adds no component, util, pipe, service or `.c-*` class. The in-body loader each page shows is the existing `app-loader` through the page's existing loading flag.

## Adopt Check
- none — why: no package is added.

## Defaults
- loader-centered — applies — how: each list page's loader sits in the middle of the list area (the existing `app-loader` default variant), and the app overlay is not used for a list route on reload.
- loading-and-error-states — applies — how: a list page whose route no longer blocks shows its loading state, and a failed load shows the page's existing readable error with a retry; the sub-task 896-6 checks each page has both.
- app-list-container — applies — how: every changed list page keeps its `app-list-shell`; the loader goes inside the shell's body.
- empty-state-on-list — applies — how: while loading no empty state shows («עוד אין פריטים» must not flash before the data arrives); the spec for each page pins it.
- house-column-carousel — exception — why: no column logic is touched.
- one-breakpoint-set — exception — why: no `@media` rule is added.
- dropdown-opens-down — applies — how: the dropdown placement is untouched; the search field inside the list simply has more room.
- house-keyboard-focus — applies — how: with the × gone, Backspace clears text and Escape closes the list and keeps the field's text as it does today; the specs pin both.
- unit-dropdown-add — exception — why: no unit dropdown is added or changed beyond removing its clear button.
- hints-in-tooltips — exception — why: no hint is added.
- confirm-destructive-action — exception — why: no delete is added.
- row-action-icons — exception — why: no row action is added or changed.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories
- As a chef, I want a dropdown that uses its whole width for text, with no hidden button taking space.
- As a chef, I want a reloaded page to show its frame at once, with the loader inside the list, as it looks when I move between pages.

## Functional Requirements

### Must Have (P0)
1. **No × in dropdowns (K1).** Remove `app-input-clear` from `custom-select` (the search variant), `custom-multi-select`, `chip-search-dropdown` and `search-combobox`: template, import in the component, and the specs that clicked it. Clearing is by Backspace and by selecting another option; the selected-clear behaviour a component has through its own «clear selection» option (if any) is not touched.
2. **The × takes no width when hidden (K1).** In `app-input-clear` the host is `display: none` (or `inline-size: 0`, no margin) while `visible` is false, and 1.5rem while visible. The fade is kept for the show direction; the hidden state does not hold a slot. The page search boxes keep the component.
3. **Non-blocking list routes (E5).** In `app.routes.ts`, remove the blocking `resolve` entries from the routes listed under «Routes changed». The page loads its data through the same `ensureLoaded` call the resolver made (in the component's constructor or `ngOnInit`), shows its in-body `app-loader` through its loading flag, shows no empty state until the load answers, and shows its readable error with a retry when the load fails.
4. **Blocking stays where editing needs it (E5).** Routes that edit or link ingredient rows keep their resolvers: `recipe-builder`, `recipe-builder/:id`, `cook`, `cook/:id`, `inventory/edit/:id`, `inventory/price-history/:id`, `menu-intelligence`, `menu-intelligence/:id` (the event editor reads the catalog to cost the menu), `menu-design/new`, `menu-design/:id`, `clients/:id`, `venues/edit/:id`, `suppliers/edit/:id`, `inventory/equipment/edit/:id`, `inventory/equipment/add`.
5. **The shell's overlay stays for the cases that need it.** `app.component.html` keeps `app-loader [overlay]` for a route that is still blocking, for data reloads and for the global loading flag; it is not shown for the first navigation to a non-blocking list route, because the page shows its own loader there.

### Routes changed (E5) — the Worker confirms each against the page's own loading flag in 896-6 and moves any page that fails the check to «keeps blocking»

| Route | Resolver removed |
|---|---|
| `inventory/quality` | `kitchenDataLoaded` |
| `inventory/par` | `kitchenDataLoaded` |
| `inventory/reorder` | `kitchenDataLoaded` |
| `inventory/waste` | `kitchenDataLoaded` |
| `inventory/variance` | `kitchenDataLoaded` |
| `inventory/equipment` | `equipmentLoaded` |
| `recipe-book` | `kitchenDataLoaded` |
| `recipe-book/import` | `kitchenDataLoaded` |
| `clients` | `clientsLoaded` |
| `menu-library` | `menuEventsLoaded`, `kitchenDataLoaded`, `clientsLoaded` (whatever the route lists) |
| `events-calendar` | `menuEventsLoaded` |
| `daily-prep` | `kitchenDataLoaded` |
| `day-schedule` | `menuEventsLoaded` |
| `prep-sheets` | `menuEventsLoaded`, `kitchenDataLoaded` |
| `menu-design` (list) | `designsLoaded` |
| `restaurant-menu` | `kitchenLoaded` |
| `restaurant-menu/sales` | `kitchenLoaded` |
| `restaurant-menu/sales/import` | `kitchenLoaded` |
| `diagnosis/:id` | `kitchenLoaded` — kept blocking if the page reads costs on first paint (decided in 896-6) |
| `frontdesk/knowledge` | `knowledgeLoaded` |
| `venues` (list) | `venuesLoaded` |

### Should Have (P1)
- A short note in `docs/brain/gotchas.md`: why list routes do not block and edit routes do.

## UI/UX Notes
- Page recipe: none — no page frame is added; list pages keep their frame and only get their loader slot filled. The recipe `recipe-list` of `docs/agent/house-style.md` already names the loading state; the Worker checks each changed page against it.
- Page search boxes that keep `app-input-clear` (the × shows only with text): products list, suppliers, clients, venues, equipment, recipe book, menu library, menu design, restaurant menu, stock count, frontdesk knowledge, and the dev catalog page.
- No new Hebrew text; the existing `loader_please_wait` and `clear_search` keys are used.

## Atomic Sub-tasks

- [x] 896-1: Make the × take no width while hidden — host `display: none` when not visible, fade only on show — src/app/shared/input-clear/input-clear.component.scss, .html, .ts, .spec.ts
- [x] 896-2: Remove the × from the select and multi-select dropdowns — template, import, spec cases — src/app/shared/custom-select/**, src/app/shared/custom-multi-select/**
- [x] 896-3: Remove the × from the chip search dropdown and the search combobox — template, import, spec cases; Backspace and Escape cases replace the click case — src/app/shared/chip-search-dropdown/**, src/app/shared/search-combobox/**
- [x] 896-4: Reproduce the reload in a spec before changing routes — a route-table spec that lists which routes have which resolvers, and a shell spec that shows the overlay on first navigation — src/app/app.routes.spec.ts, src/app/appRoot/app.component.spec.ts
- [x] 896-5: Check every list page in the table for a loader and an error state — one line per page in Execution Notes: has `isLoading_`, shows `app-loader`, shows no empty state while loading, has a retry; a page that fails moves to «keeps blocking» or is fixed in 896-6 — plans/896-clear-button-reload-loader.plan.md
- [x] 896-6: Make the list routes non-blocking and let each page load its own data — remove the resolvers from the table, call `ensureLoaded` in the page, fill the loader slot, one spec per page — src/app/app.routes.ts and the page folders listed in the scope
- [x] 896-7: Keep the app overlay off the first navigation of a non-blocking route — the shell shows the overlay only for a blocking route, a data reload or the loading flag — src/app/appRoot/app.component.html, .ts, .spec.ts
- [x] 896-8: Add the card spec and the gotcha note — `e2e/ui/896-1.spec.ts`; one paragraph in gotchas — e2e/ui/896-1.spec.ts, docs/brain/gotchas.md
- [x] 896-9: Update the maps — `docs/brain/component-families.md` clear-button entry (page search boxes only), `docs/brain/inventory.md`, the two breadcrumbs — docs/brain/component-families.md, docs/brain/inventory.md, src/app/shared/breadcrumbs.md, src/app/pages/breadcrumbs.md

## Technical Considerations
- Dependencies: `ProductDataService`, `RecipeDataService`, `DishDataService` (`ensureLoaded()`), `LoadingService`, `KitchenStateService`.
- New files: `src/app/app.routes.spec.ts` (if none exists), `e2e/ui/896-1.spec.ts`.
- Why the resolvers were added: plan 300 finding 3 — a component reading `products_()` or `recipes_()` before the load finishes can permanently unlink ingredient rows. That risk is real for the recipe builder and the cook view only (they patch a form from the catalog). A list page only renders rows from the signals, so it re-renders when the signals fill; the Worker's check in 896-5 confirms no list page copies the catalog into its own state once.
- `app.routes.ts` is a hotspot (append-only): this plan removes `resolve` entries, which is a deletion of existing lines. That is the plan's purpose and is named here and in the scope line above; the Worker states in Execution Notes the exact lines removed. If a run treats it as a rewrite it stops with an `approved: src/app/app.routes.ts` ask.
- The in-body loader is the existing `app-loader` (default variant, fills and centres its container); the overlay variant stays only in the shell.
- Project checks: `docs/agent/plan-checks.md` — `log-query` item above; `[ui]` card is `e2e/ui/896-1.spec.ts` with `signInQa`; Reuse Check section filled; breadcrumbs of the touched folders in scope.

## Out of Scope
- H3 (the list hover rule) — it stays in plan 895.
- Recipe builder, cook view, event editor, product form and every `edit/:id` route: they keep their blocking resolvers.
- Server-side speed of the first load, caching, or a skeleton screen (a later plan if the in-body loader feels slow).
- Removing `app-input-clear` from the page search boxes, or deleting the component.
- Replacing the × in dropdowns with another clear affordance.

## Critical Questions
- none. Choices the Human did not state are listed as `decision:` lines in Execution Notes.

## Execution Notes
- 2026-12-09: drafted from the Human's card feedback (items K1, E5) and the findings file.
- H3 stays in plan 895 (the restaurant menu plan), not here; 895 and 896 both may append to `src/styles.scss`, so neither lists the other as `Depends-on`.
- decision: the × stays in page search boxes (it shows only with text, and a page search box is wide), and goes from the four shared dropdowns.
- decision: `app-input-clear` hidden takes no width; its fade-out is dropped (a hidden button needs no animation).
- decision: `menu-intelligence` and `menu-intelligence/:id` keep blocking (the event editor costs the menu from the catalog on first paint); the list of events is `events-calendar` and `menu-library`, which move to the page's own loader.
- decision: if a list page fails the 896-5 check, the plan keeps that route blocking and says so, rather than rewriting the page — reverse: fix the page in this plan.
- decision: the shell overlay stays for blocking routes and data reloads so those flows are unchanged.
- 2026-12-12 (builder) 896-5 check, one line per page (has load state / shows app-loader / no empty state while loading / retry):
  - clients, menu-library, equipment, frontdesk/knowledge, events-calendar, day-schedule, venues list: list-shell or `loadState_()` loader + retry already there; they only lacked the `ensureLoaded()` call, now added (venues list already had it). OK.
  - recipe-book: loader in `.rb-wait` + retry; state now also waits for products (was recipes + dishes). OK.
  - inventory/quality, reorder, waste: loader + retry; now also wait for products, recipes, dishes (a failed earlier catalog load is retried). OK.
  - daily-prep: `loading_`/`loadFailed_` now include the catalog; retry also retries failed catalog loads. OK.
  - menu-design list: had no loader; added `isLoading` → `app-loader` in the cards slot, `ensureLoaded()` in the constructor. OK.
  - restaurant-menu: `isLoading_` now covers the catalog too (the cost watch stores cost snapshots, so it must not run before it); `loadFailed_` includes catalog failures. OK.
  - restaurant-menu/sales, sales/import: read only menu dishes, no catalog → resolver dropped. OK.
- decision: kept blocking (not changed): `inventory/par` and `inventory/variance` (their pages `par-levels/` and `stock-variance/` are outside the scope block: it names `par/**` and `variance/**`, folders that do not exist), `prep-sheets` (page is `pages/prep-day/`, scope names `prep-sheets/**`), `recipe-book/import` (the import matches ingredient rows against the catalog), `diagnosis/:id` (costs on first paint). Per «if a list page fails the 896-5 check the plan keeps that route blocking» — reverse: add the real folders to the scope and move these routes to `ownLoader`.
- decision: routes changed carry `data: { ownLoader: true }`; the shell reads it from the open route on NavigationEnd and then keeps the overlay off for the global loading flag. A navigation itself (lazy chunk) and a data reload still show the overlay.
- decision: `venues` parent resolver removed; `venues/add`, `view/:id`, `edit/:id` now carry `venuesLoaded` themselves so they behave as before.
- app.routes.ts lines removed: `resolve: { venuesLoaded }` on `venues`; `equipmentLoaded` on `inventory/equipment`; `kitchenDataLoaded` on `inventory/quality`, `inventory/reorder`, `inventory/waste`, `recipe-book`, `daily-prep`; `clientsLoaded` on `clients`; `knowledgeLoaded` on `frontdesk/knowledge`; `menuEventsLoaded`+`kitchenDataLoaded`+`clientsLoaded` on `menu-library`; `menuEventsLoaded` on `events-calendar`, `day-schedule`; `designsLoaded` on `menu-design`; `kitchenLoaded` on `restaurant-menu`, `restaurant-menu/sales`, `restaurant-menu/sales/import`. Added `data: { ownLoader: true }` on each, and the now unused `inject` / `KnowledgeItemDataService` imports removed.
- scope: `docs/brain/inventory.md` not edited (it holds no clear-button entry). The `[ui]` spec `e2e/ui/896-1.spec.ts` is written, not run.
- A per-page «loader inside the list» spec exists for recipe-book, menu-design and daily-prep; the other changed pages are covered by their existing `loadState_` loader specs plus the route-table spec.
