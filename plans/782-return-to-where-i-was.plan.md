# Plan 782 — Come back to where I was (leave-and-return everywhere)

Status: draft
Depends-on: none
Snapshot: 3cbd51f5

## Problem Statement
The `leave-and-return` default is on (Human, 2026-11-20), but only one flow follows it: the stock count's «הוספת מוצר
חדש» (plan 651, `ReturnToService` + the product form's `returnUrl`). Everywhere else a page that sends the chef to
another page to add or edit something drops them on that page's list afterwards, and two of them throw away typed work
on the way (the recipe builder when the chef opens a product's full edit, the front-desk intake form when the chef
follows the venues link). The app-wide audit of 2026-11-30 found 13 such places. This plan grows plan 651's helper
into the one shared way to leave and come back, and uses it on every one of them.

## Goals & Success Criteria
**Primary:** every page that sends the chef away to add or edit something brings them back to the exact page they
left after save or cancel, with typed work still there; no page builds its own return.

- [auto] `pnpm run build` exits 0.
- [auto] `pnpm run test:ci` ends with `0 FAILED`; it includes the new cases in `src/app/core/services/return-to.service.spec.ts`
  (safe URL, back URL with fallback, URL with a query string, draft kept once, leave flag cleared after navigation)
  and `src/app/core/guards/pending-changes.guard.spec.ts` (a navigation started through `leaveFor` does not ask;
  the next navigation asks again).
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [auto] `git grep -nE "safeUrl\(|queryParamMap.get\('returnUrl'\)" -- 'src/app/**/*.ts' ':!*.spec.ts'` lists only
  `src/app/core/services/return-to.service.ts` (every page reads the return through the helper).
- [human] the stock count · from a no-match line press add new product · the product form opens with the name filled in, no confirm popup; save or back returns to the count with its numbers kept
- [human] Recipe builder round trip: open a recipe with an incomplete product, change an amount, open the product's
  quick edit and press full edit · no "leave without saving?" popup; the product form opens; save it · you are back on
  the same recipe and the changed amount is still there.
- [human] Dashboard round trips: on the dashboard press add product, then save · you are back on the dashboard. Do the
  same from the setup checklist's supplier step and from «צור פנייה ראשונה» (save the inquiry) · each one returns to the dashboard.
- [human] Menu → designer: on a saved menu press the designer button, then save the design · you are back on the same menu, not the designs list.
- [human] Venue edit from its page: open a venue's page, press edit, then cancel · you are back on that venue's page, not the venues list.
- [human] Invoices → import: on the invoices list press scan new, then the back arrow · you are back on the invoices list.

## Execution Mode
- Parallel: yes
- Concurrent plans: the other wave 1 plans (779–783); the overlapping drafts (703–718, 747, 770, 772, 776) run after and rebase
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/services/return-to.service.ts
src/app/core/services/return-to.service.spec.ts
src/app/core/services/quick-edit-product-modal.service.ts
src/app/core/guards/pending-changes.guard.ts
src/app/core/guards/pending-changes.guard.spec.ts
src/app/core/guards/pending-changes-routes.spec.ts
src/app/pages/dashboard/dashboard.page.spec.ts
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
src/app/pages/frontdesk/frontdesk-onboarding/front-desk-onboarding.component.spec.ts
src/app/shared/quick-edit-product-modal/quick-edit-product-modal.component.ts
src/app/pages/inventory/components/product-form/product-form.component.ts
src/app/pages/inventory/components/product-import/product-import.component.ts
src/app/pages/inventory/components/product-import/product-import.component.html
src/app/pages/inventory/components/invoices-list/invoices-list.component.ts
src/app/pages/suppliers/components/supplier-form/supplier-form.component.ts
src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.ts
src/app/pages/menu-design/menu-design-edit.page.ts
src/app/pages/menu-design/menu-design-edit.page.html
src/app/pages/menu-intelligence/menu-intelligence.page.ts
src/app/pages/venues/components/venue-form/venue-form.component.ts
src/app/pages/venues/components/venue-detail/venue-detail.component.ts
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.ts
src/app/pages/dashboard/components/business-performance/business-performance.component.ts
src/app/pages/dashboard/components/setup-checklist-card/setup-checklist-card.component.ts
src/app/pages/recipe-builder/recipe-builder.page.ts
src/app/pages/recipe-builder/recipe-builder.page.html
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.ts
src/app/pages/frontdesk/frontdesk-onboarding/frontdesk-onboarding.page.ts
src/app/pages/frontdesk/frontdesk-onboarding/frontdesk-onboarding.page.html
public/assets/data/dictionary.json
src/app/pages/welcome/welcome.page.ts
src/app/pages/menu-design/menu-design-list.page.ts
```

(23 code files + the dictionary. Every spec beside a scoped file is covered without a line.)

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-6: preserves — the scope reaches the `*ai*` glob only by name (`venue-detail.component.ts`); no AI call is added or moved, and none leaves `server/routes/ai.js`.

## Reuse Check

- ReturnToService gains `backUrl`, `here`, `leaveFor`, `keepDraft` / `takeDraft` — family: page-entry-loading — rung: 3 — why: extends the plan-651 helper the default names instead of a second helper; no new file.
- none other — every page adopts the existing service; no component, pipe or `.c-*` class is added.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- leave-and-return — applies — how: `ReturnToService` (src/app/core/services/return-to.service.ts), returnUrl in the query string plus the page's own draft kept before leaving
- unsaved-changes-on-leave — applies — how: src/app/core/guards/pending-changes.guard.ts keeps asking on every navigation except the one a page starts through `leaveFor` (its work is kept, so there is nothing to lose)
- anchored-popup — exception — why: no floating box is added or moved; only where save, cancel and back lead.
- house-keyboard-focus — exception — why: no popup, dialog or control is added; the quick-edit modal keeps its shell and only its full-edit action changes.
- row-action-icons — exception — why: no list row or row action is added or changed.
- confirm-destructive-action — exception — why: nothing is deleted or discarded; a kept draft is restored, never dropped.
- empty-state-on-list — exception — why: no list is added or changed.
- loading-and-error-states — exception — why: no screen's data loading changes (plan 779 owns error states).
- app-list-container — exception — why: no list page or row is added or changed.
- one-breakpoint-set — exception — why: no stylesheet or @media rule is touched.
- live-summary — exception — why: no summary or totals box is touched; the restored recipe draft feeds the existing computed summary as typed values do.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want to come back to the recipe I was building after fixing one of its products, with my changes still there, so that I don't redo them.
- As a chef, I want save and back on any add or edit page to take me back to where I pressed the button, so that I never hunt for my place again.

## Functional Requirements

### Must Have (P0)
- [ ] One helper decides where "back" goes: the `returnUrl` query value when it is an in-app path, else the page's own fallback.
- [ ] A URL with a query string returns intact (today the product form passes it inside a route array, which would encode the `?`).
- [ ] A page with typed work keeps it before leaving and gets it back once on return, with no leave popup on the way out.
- [ ] Every other navigation away from a guarded page still asks as it does today.
- [ ] The 13 places in A3–A6 use it.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- No page is added and no page frame changes: only where save, cancel and back lead. Page recipe: not triggered.
- One dictionary key (A6): `onboarding_venues_add_link` — «הוספת מקום עבודה — אחרי השמירה חוזרים לכאן» (see Critical Questions Q1).

## Atomic Sub-tasks

- [x] A1: Grow the shared helper — `src/app/core/services/return-to.service.ts` (+ its spec). Keep `safeUrl`, `setPending`,
  `takePending` exactly as they are (the stock count uses them). Add, injecting `Router`:
  - `here(): string` — `this.router.url`.
  - `backUrl(route: ActivatedRoute, fallback: string): string` — `safeUrl(route.snapshot.queryParamMap.get('returnUrl')) ?? fallback`.
  - `goBack(route: ActivatedRoute, fallback: string, extras?: NavigationBehaviorOptions & { queryParams?: Params }): Promise<boolean>` —
    `navigateByUrl` on `backUrl(...)`; when `extras.queryParams` is given, merge them into the parsed URL tree
    (`router.parseUrl`, then set its `queryParams`) so a back URL that already has a query keeps it.
  - `keepDraft(key: string, value: unknown): void` / `takeDraft<T>(key: string): T | null` — an in-memory map; `takeDraft`
    returns the value once and forgets it.
  - `leaveFor(commands: string | unknown[], opts: { queryParams?: Params; draft?: { key: string; value: unknown } }): Promise<boolean>` —
    keeps the draft when given, sets a private one-shot `skipLeaveQuestion_ = true`, navigates (string → `navigateByUrl`
    with the returnUrl added through `parseUrl`; array → `navigate` with `queryParams: { ...opts.queryParams, returnUrl: here() }`),
    and resets `skipLeaveQuestion_ = false` in `finally`, so the flag never outlives that one navigation.
  - `consumeSkipLeaveQuestion(): boolean` — returns the flag and clears it.
  Spec cases: `backUrl` with `/x`, `//evil.com`, `https://x`, missing → fallback; `goBack` with `/inventory/count?tab=a`
  keeps `?tab=a`; `takeDraft` twice → value then null; `leaveFor` adds `returnUrl` and the flag is false after the
  navigation promise settles (resolved and rejected).
- [x] A2: The leave question skips only a kept-work leave — `src/app/core/guards/pending-changes.guard.ts` (+ spec): first
  line of the guard body `if (inject(ReturnToService).consumeSkipLeaveQuestion()) return true`. Spec: a component with
  real changes, flag set → `true` with no modal; the next call with the same component → the modal opens.
- [x] A3: The pages people are sent to honour `returnUrl` (save and cancel/back both go back; fallback = today's target):
  - `product-form.component.ts` — `onSubmit` → `this.returnTo_.goBack(this.route, '/inventory/list', this.savedId_ ? { queryParams: { addedProduct: this.savedId_ } } : undefined)`;
    `onCancel` → `goBack(this.route, '/inventory/list')`; delete the private `returnUrl_()` (now the helper's job).
  - `supplier-form.component.ts` — `onSubmit` edit mode and add mode: when `backUrl` differs from the fallback,
    `goBack(route, '/suppliers/list')` (the add-mode success toast stays); else today's navigation (add mode keeps `?q=`). `onCancel` → `goBack(route, '/suppliers/list')`.
  - `menu-library-list.component.ts` — `closeInquiry()` (bound to the dialog's saved and cancelled): when the URL has a
    safe `returnUrl`, `goBack(route, '/menu-library')`; else today's `new: null` merge.
  - `product-import.component.ts/.html` — `protected readonly backUrl_ = computed(...)`/a field from
    `returnTo.backUrl(route, '/inventory/list')`; bind `[backLink]="backUrl_"` on `app-page-header` (html:3) and
    `[routerLink]="backUrl_"` on the summary's back link (html:13). If `backUrl_` can carry a query string, use
    `(click)="goBack()"` on the summary link instead of `routerLink`.
  - `menu-design-edit.page.ts/.html` — save success (ts:120) and `onCancel` (ts:138) → `goBack(route, '/menu-design')`;
    `app-page-header` `backLink` (html:2) bound to `backUrl(route, '/menu-design')`.
  - `venue-form.component.ts` — `onSubmit` (ts:419) and `onCancel` (ts:516), non-embedded branch → `goBack(route, '/venues/list')`.
- [x] A4: Pages with nothing typed pass where they are — use `leaveFor` (no draft):
  - `dashboard-overview.component.ts:170` → `leaveFor(['/inventory', 'add'], {})`.
  - `business-performance.component.ts:154` → `leaveFor(['/menu-library'], { queryParams: { new: 'inquiry' } })`.
  - `setup-checklist-card.component.ts` — the `products` and `supplier` steps get `queryParams: { returnUrl: this.returnTo.here() }`
    (the template already binds `[queryParams]`). The recipe, event and staff steps stay as they are (see Out of Scope).
  - `invoices-list.component.ts:79` → `leaveFor('/inventory/import', {})`.
  - `menu-intelligence.page.ts:962` — keep the save-first block; the final navigation becomes
    `leaveFor(design ? ['/menu-design', design._id] : ['/menu-design'], {})` (after the `replaceState`, so `here()` is `/menu-intelligence/<id>`).
  - `venue-detail.component.ts:139` → `leaveFor(['/venues/edit', id], {})`.
- [x] A5: The recipe builder keeps its work while the chef fixes a product:
  - `quick-edit-product-modal.service.ts` — `QuickEditProductConfig` gains optional `openFullEdit?: () => void`.
  - `quick-edit-product-modal.component.ts` `onOpenFullEdit` — cancel the modal, then call `config.openFullEdit` when
    given, else today's `navigate(['/inventory/edit', id])`.
  - `recipe-ingredients-table.component.ts` — new `readonly editProduct = output<string>()`; `navigateToEditProduct(group)`
    emits the product id instead of navigating; the quick-edit `open({ product, tier })` call (ts:253) passes
    `openFullEdit: () => this.editProduct.emit(product._id)`.
  - `recipe-builder.page.html` — bind `(editProduct)="onEditProduct($event)"` on the ingredients table.
  - `recipe-builder.page.ts` — `onEditProduct(id)` → `this.returnTo_.leaveFor(['/inventory/edit', id], { draft: { key: 'recipe-builder:' + this.returnTo_.here(), value: this.buildRecipeFromForm() } })`.
    In the load path, after the recipe is patched and the "nothing changed" snapshot is taken (next to the
    `applyPendingDraft` branch, ts:460), `const kept = this.returnTo_.takeDraft<Recipe>('recipe-builder:' + this.returnTo_.here())`;
    when kept, `patchFormFromRecipe(kept)` and leave the snapshot as it was, so `hasRealChanges()` is true and the
    leave question still protects the restored work.
- [x] A6: The front-desk intake form keeps its work while the chef adds a venue (Q1 = A):
  - `frontdesk-onboarding.page.html:244` — the link becomes a button `(click)="addVenue()"` with the new key
    `onboarding_venues_add_link`; keep `class="ob-link ob-no-print"`.
  - `frontdesk-onboarding.page.ts` — `addVenue()` → `leaveFor(['/venues/add'], { draft: { key: 'frontdesk-onboarding', value: this.form.getRawValue() } })`;
    after the form is filled from the stored profile (ts:222 block), `takeDraft('frontdesk-onboarding')` and, when kept,
    `this.form.patchValue(kept)` without resetting the "nothing changed" snapshot.
  - `public/assets/data/dictionary.json` — add `onboarding_venues_add_link` (append; keep `onboarding_venues_link`, a
    techdebt pass can drop it once nothing uses it).

## Technical Considerations
- Dependencies: `ReturnToService` (plan 651), `pendingChangesGuard`, the stock count's `setPending/takePending` (unchanged).
- New files needed: none.
- Model changes: `QuickEditProductConfig.openFullEdit?` (optional, old callers unchanged).
- Backend / API: none.
- Auth and validation: none — but `returnUrl` is user-controllable: it is only ever read through `safeUrl` (one leading
  slash, no `//`, no `\`, no `://`), so it can never send the chef off the app. `src/app/pages/welcome/home-redirect.ts`
  keeps its own `safeReturnUrl` (it runs before sign-in with a different fallback); merging the two is out of scope.
- Security surface: the open-redirect check above; drafts live in memory only (never storage), so nothing typed is persisted.
- Data / migration: none.
- Project checks: log-query Done-when (added); no new file, so no breadcrumbs line; one dictionary key named; no model-option step.

## Out of Scope
- Merging `home-redirect.ts`'s `safeReturnUrl` into the service.
- `opening-details-banner.component.ts:35` — exception: its `first=1` flow already returns the owner to the dashboard (baseline-tab.ts:171, 182).
- Plain "go look" links whose target has no save or back of its own: dish sales' empty-state link to the restaurant menu
  (dish-sales.page.html:95), the new-request dialog's link to front-desk settings (new-request-dialog.html:13), and the
  setup checklist's recipe, event and staff steps (the recipe builder, the menu and the team tab are workspaces the chef stays in).
- Moving the stock count from `setPending` to `keepDraft`.
- Surviving a page reload mid-trip (drafts are in memory).

## Critical Questions
- Q1: Does the front-desk intake's venues link open add-venue and return with the typed answers kept, or stay a plain link? A: it goes to add-venue and comes back with the answers kept (Human 2026-11-30)
- Q2: The plain "go look" links listed under Out of Scope stay out, and opening-details-banner is an exception. A: agreed (Human 2026-11-30)

## Execution Notes
- order: wave 1 (779–783) runs before the overlapping drafts 703–718, 747, 770, 772, 776; those rebase onto it afterwards (Human 2026-11-30)
- decision: Q1 = A — the front-desk intake's venues link opens add-venue and returns with the typed answers kept (Human 2026-11-30)

### Build 2026-12-01 (orch-builder)
- evidence: `pnpm run build` → exit 0
- evidence: `pnpm run test:ci` → exit 0, `TOTAL: 3368 SUCCESS` (new cases in `return-to.service.spec.ts` and `pending-changes.guard.spec.ts`)
- evidence: `pnpm run lint` → exit 0, 0 errors
- open: the `git grep … safeUrl\(|queryParamMap.get\('returnUrl'\)` Done-when is NOT met. It lists
  `return-to.service.ts` (2 lines) and `src/app/pages/welcome/welcome.page.ts:37`, which is outside the scope and
  unchanged by this plan: it reads `returnUrl` for `safeReturnUrl` (the sign-in flow Out of Scope keeps separate).
- difference: `recipe-builder.page.ts` keys the kept work on `here()` without `?addedProduct=`: the product form adds it
  on the way back, so the key written as in A5 would never be found after a save.
- difference: the recipe builder also keeps the header's "yield typed by hand" flag (a second draft key), else the
  returned preparation yield is recalculated; and it keeps the stored record's master id, type and saved portions.
- difference: the front-desk draft holds the form plus the hours rows, closed dates, FAQ rows and the open state of the
  baseline group (all typed outside the form), not only `form.getRawValue()`.
- difference: `product-import` and `menu-design-edit` bind `backLink` as planned, and switch to the header's
  `showBack` button only when the back URL carries a query string (a router link would encode the `?`).
- behaviour: on import, the back arrow's label and the summary link read «חזרה» instead of «חזרה למלאי» when they lead
  somewhere else than the inventory list — reverse: bind `import_back_to_inventory` again.
- behaviour: the front-desk venues button also wears `c-btn-ghost`, so it still looks pressable without link styling —
  reverse: drop that class.
- note: `return-to.service.ts` resolves the router through a tolerant `inject`, because
  `stock-count.component.spec.ts` (outside the scope) builds the service with `new`.
- difference: `router.url` does not change on `Location.replaceState`, so A4's "after the replaceState, `here()` is
  `/menu-intelligence/<id>`" does not hold. A menu saved for the first time passes its own `queryParams.returnUrl`, and
  `leaveFor` lets a passed `returnUrl` win over `here()`.
- note: `docs/brain/component-families.md` (always allowed by the scope check) got the plan-782 line under
  `page-entry-loading`, which `kit-checks` asks for.

### Resume 2026-12-01 (orch-builder, question 782-1)
- scope extended: `src/app/pages/welcome/welcome.page.ts` — approved by the advisor (782-1) so the grep Done-when passes
- the page now reads `safeReturnUrl(this.returnTo.backUrl(this.route, ''))`; new cases in `welcome.page.spec.ts`. This
  closes the `open:` line above.
- evidence: `git grep -nE "safeUrl\(|queryParamMap.get\('returnUrl'\)" -- 'src/app/**/*.ts' ':!*.spec.ts'` → exit 0,
  2 lines, both in `src/app/core/services/return-to.service.ts` (32, 45)
- evidence: `pnpm run build` → exit 0 (bundle budget and CommonJS warnings only)
- evidence: `pnpm run lint` → exit 0, 0 errors, 71 warnings
- evidence: `pnpm run test:ci` → exit 0, `TOTAL: 3372 SUCCESS`
- evidence: `node scripts/log-query.mjs --since=plan-start --level=error` → exit 0, `SKIP: no database configured` (no entries)
- behaviour: a `returnUrl` on the welcome page that holds `://` or a backslash anywhere now lands on the dashboard (as
  the 782-1 question stated) — reverse: pass the raw query value to `safeReturnUrl` again.

### Fix round 1 (orch-builder, finding rev-1)
- open: rev-1 holds. A menu on the plain look sends the chef to `/menu-design?returnUrl=/menu-intelligence/<id>`, and
  `menu-design-list.page.ts` `onNew()` / `onEdit()` navigate on without the query, so save and cancel on the edit page
  fall back to the designs list.
- stopped: the fix is in `src/app/pages/menu-design/menu-design-list.page.ts`, outside the scope: both methods pass on
  a safe `returnUrl` (read through `ReturnToService`), with the cases in its spec. No code changed in this round.

### Resume 2026-12-01 (orch-builder, question 782-2)
- scope extended: `src/app/pages/menu-design/menu-design-list.page.ts` — approved by the advisor (782-2) for finding rev-1
- `onNew()` / `onEdit()` pass a safe `returnUrl` (`returnTo.backUrl(route, '')`) on to the edit page; without one they
  navigate as before. Three cases in `menu-design-list.page.spec.ts`. This closes the rev-1 `open:` line above.
- evidence: `pnpm run build` → exit 0 (bundle budget and CommonJS warnings only)
- evidence: `pnpm run lint` → exit 0, 0 errors, 71 warnings
- evidence: `pnpm run test:ci` → exit 0, `TOTAL: 3374 SUCCESS`
- evidence: `git grep -nE "safeUrl\(|queryParamMap.get\('returnUrl'\)" -- 'src/app/**/*.ts' ':!*.spec.ts'` → exit 0,
  2 lines, both in `src/app/core/services/return-to.service.ts` (32, 45)
- evidence: `node scripts/log-query.mjs --since=plan-start --level=error` → exit 0, `SKIP: no database configured` (no entries)
