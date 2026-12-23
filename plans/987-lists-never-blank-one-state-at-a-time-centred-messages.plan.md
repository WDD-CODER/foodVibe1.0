# Plan 987 — A list or page that has nothing to show says so: no blank areas, one state at a time, messages centred

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 5546796c
Source: Style QA on main 2026-12-23, FINAL/styleqa-main-2026-12-23-all.md (V8-90b9d1c1, V8-a6369764, V8-461f5c52, V8-9347c100, V8-d11db61a, V8-e922b8d5, V5-a14adcb0, V5-905760f8, V8-60ddbaac, V3-4a41e3c9, V3-e084dcc5)

## Problem Statement

Style QA on main (all 52 pages, 2026-12-23) found eleven "nothing useful on screen" findings on eight pages. Read in code they come from four different causes. House rules: `empty-state-on-list` ("a list with no items shows a short message that says what is missing, never a blank area") and `loading-and-error-states` ("shows that it is loading, and shows a readable error with a retry when loading fails"), `_shared/product-defaults.md`; the pieces are `app-empty-state` (`src/app/shared/empty-state/`, `.c-empty-state`, used as the error block too: `messageKey="load_failed" icon="alert-triangle" ctaLabelKey="retry"`, as the client list already does) and `app-loader` (`src/app/shared/loader/`). Screenshots: `.claude/styleqa/screens/<page>-default-<width>-1.png`.

**1. A load that is not finished draws nothing (6 findings).** The page body is an `@if` chain that only has branches for `failed` and `ready`; any other state renders an empty box.
- Clients (V8-90b9d1c1 at 360, V8-a6369764 at 1440: "column headers over a large blank white area, count 0, no message") and invoices (V8-461f5c52, V8-9347c100: "only the column headers over a huge blank white panel"): `client-list.component.html` and `invoices-list.component.html` pass `[loading]="loadState() === 'loading'"` to `app-list-shell` (which draws the loader only then) and have `failed` and `ready` branches. The screenshots show neither a loader nor an empty state, so the state is the one left: `idle`. `BaseEntityDataService.loadInitialData` sets `idle` when the list read is answered with 401 (`src/app/core/services/base-entity-data.service.ts` line 231, "a signed-out answer is never failed"), and the lists then stay blank for good.
- Venues (V8-d11db61a, 360 and 1440: "a single empty white pill and the rest blank"): `venue-list.component.html` uses `layout="cards"`; the cards layout of `app-list-shell` has no loader slot (`list-shell.component.html`, the `layout() === 'cards'` branch), and the template draws only `failed`, `ready`, so `idle` and `loading` leave the cards panel empty (padding only: the "white pill"). Its `ready`-but-empty branch is a bare text `no_venues_match` in a hand-made `.no-results` box, not the empty-state piece, and there is no message at all for "the business has no venues yet".
- Requests (V8-e922b8d5: "the whole area under the chips is blank"): `requests.page.html` has `failed` and `ready` only; `idle` and `loading` draw nothing under the tab chips.
Why the sweep's user was answered 401 on these four reads is not shown by the screenshots (the other lists load): the builder checks the log (see A0) and says what it found; the fix does not depend on it, because a list that is not ready must show the loader, never nothing.

**2. A lone message is not centred (3 findings).**
- Variance (V8-60ddbaac, 360: "a tall white card, its icon, message and button in the upper part, a large blank area below"): the failed / denied / need-two-counts / loading branches of `stock-variance.component.html` wrap the message in `div.stock-variance__block.stock-variance__state`. The shared list shell centres a lone message only when it is the body's only child and carries `data-list-message` (`list-shell.component.scss`, plan 825: `.table-body:has(> [data-list-message]:only-child) { place-content: center }`; `app-empty-state` and `app-loader` set that attribute on their host); the wrapper hides it, so the message hugs the top. Invoices has the same wrapper (`div.invoices-list__state`) for its empty and failed branches, so its empty state would hug the top too once it shows.
- Inbox (V3-4a41e3c9 empty, V3-e084dcc5 default, 1440: "the icon and message hug the top edge of the large panel"): the thread pane "בחרו שיחה מהרשימה" (`ibx_pick`) is an `app-empty-state` inside `.ibx-thread`, a flex column with `min-block-size: 24rem` (`inbox.page.scss`); the empty-state host only has `align-self: center` (the horizontal axis in a column), so nothing centres it vertically.

**3. An error and an empty state at once (2 findings).**
- Par (V5-a14adcb0 at 1440; its 360 twin V5-0cca1c7c is `gone` this run): `par-levels.component.html` draws `.par__error` ("לא ניתן לטעון את ספירת המלאי" as bare red text next to a ghost "נסו שוב" button) when the stock-count read failed, and then, because `totalRows_() === 0`, the empty state "אין מוצרים להצגה" under it.
- Reorder (V5-905760f8 at 1440; twin V5-0dc8abd3 `gone`): `reorder.component.html` draws `.reorder__error` ("המלאי לא נטען" and a ghost retry) when the stock read failed, then `!hasPar_()` → "עדיין לא הוגדרו רמות מלאי" with a primary button; with par levels set and the read failed it would say "הכול מכוסה — אין מה להזמין היום" (`cards_()` is empty because no on-hand numbers loaded): a statement the page cannot know. The plain red text is also not the house error piece.

**Not fixed here.** V8-406c6224 (dashboard upcoming-events card), V8-8cba69da (venues filter panel "very tall with four chips" — it is the list shell's filter aside, at 1440 only, severity low) and the `gone` ids of these pages need no code. Nothing in this plan changes the shell's card height: on a phone the variance error card stays as tall as the list area; the message is centred in it (plan 825's rule), which answers "icon, message and button hug the top"; the card itself being tall is the shell's design (see Critical Questions).

## Goals & Success Criteria

Goal: on clients, invoices, venues and requests a page that is not ready shows the loader and a ready-but-empty page shows an empty-state message (venues says "עדיין אין מיקומי אירוע" with an add button); a failed load on par and reorder shows one error block with its retry and nothing contradicting it; lone messages on variance, invoices and the inbox thread pane sit in the middle of their area.
Source findings: see Source ([styleqa-main-2026-12-23-all.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\styleqa-main-2026-12-23-all.md)).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/clients/components/client-list/client-list.component.spec.ts` passes. New case: with the data service's `loadState_` `idle`, the list shows one `app-loader` and no `app-empty-state`; with `ready` and no clients it shows the empty state `clients_empty`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/invoices-list/invoices-list.component.spec.ts` passes. New cases: `loadState_` `idle` → one `app-loader`, no `app-empty-state`; `ready` with no invoices → the element `[data-testid="invoices-empty"]` is the `app-empty-state` itself (no wrapper) and the list body's computed `align-content` is `center`; the existing `failed`, `loading` and `ready` cases stay green.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/venues/components/venue-list/venue-list.component.spec.ts` passes. New cases: `idle` and `loading` → one `app-loader`, no `app-empty-state`, no `.venue-card`; `ready` with no venues → an `app-empty-state` with the text `venues_empty` and an add button that calls the add-place action; `ready` with venues all filtered out → `no_venues_match` with no add button; the old `.no-results` box is gone.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/requests/requests.page.spec.ts` passes. New case: `loadState_` `idle` → one `app-loader`, no `app-request-card`, no `app-empty-state`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/par-levels/par-levels.component.spec.ts` passes. Changed and new cases: a failed count read with no rows shows `[data-testid="par-count-error"]` (an `app-empty-state` with text `par_count_error`) and **no** `[data-testid="par-empty"]`; its button (text `par_retry`) calls the count read again and the error disappears when it works; a failed count read **with** rows shows the compact error above the table and the table stays.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/reorder/reorder.component.spec.ts` passes. Changed and new cases: a failed stock read shows `[data-testid="reorder-stock-error"]` (an `app-empty-state`, text `reorder_stock_failed`, retry button runs the read again) and neither `[data-testid="reorder-empty"]` nor `[data-testid="reorder-covered-empty"]`, with and without par levels; a failed orders read shows `[data-testid="reorder-orders-error"]` as the same piece; with the stock read working the two empty states show as today.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/stock-variance/stock-variance.component.spec.ts` passes. New case: in the failed state `[data-testid="var-failed"]` is the `app-empty-state` itself and the list body's computed `align-content` is `center`; the existing failed / denied / need-two / retry cases stay green.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inbox/inbox.page.spec.ts` passes. New case (real browser styles, no conversation picked): the thread pane `.ibx-thread` has computed `justify-content: center` and the empty state's vertical centre is within 2 px of the pane's vertical centre.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Clients (`/clients`), 360 px and 1440 px (SETUP: a business with no clients) — the list's page with no items · open the page · a message says the list is empty: under the column headers the people icon and "עדיין אין לקוחות" show in the middle of the white area, with a button "הוסף לקוח חדש" for an owner; never a blank white area.
- [human] Invoices (`/inventory/invoices`), 360 px and 1440 px, no invoices · open the page · the file icon and "עדיין אין חשבוניות. חשבונית נשמרת כאן אחרי ייבוא מתמונה או מ-PDF" show in the middle of the area with a button "סרוק חשבונית" for an owner.
- [human] Venues (`/venues`), 360 px and 1440 px, no venues · open the page · a map-pin icon and "עדיין אין מיקומי אירוע" with a button "הוסף מיקום"; no empty white bar. Type something in the search box when there are venues and nothing matches · "אין מיקומים התואמים" shows with a search icon and no add button.
- [human] Requests (`/requests`), 360 px and 1440 px, no requests · open the page · under the tabs "ממתינות / אושרו / נדחו" the text "אין בקשות ממתינות" shows (not a blank area); while it loads the loader shows.
- [human] Par levels (`/inventory/par`), 1440 px (SETUP: sign in as a user whose role cannot read stock counts — a refused read counts as failed) — the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page: one block with a warning icon, "לא ניתן לטעון את ספירת המלאי" and a button "נסו שוב"; the text "אין מוצרים להצגה" is not shown beside it.
- [human] Reorder (`/inventory/reorder`), 1440 px (same setup) — the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page: "המלאי לא נטען" with "נסה שוב"; neither "עדיין לא הוגדרו רמות מלאי" nor "הכול מכוסה — אין מה להזמין היום" shows.
- [human] Variance (`/inventory/variance`), 360 px, the read failing (same setup) · open the page · the warning icon, "לא הצלחנו לטעון את הנתונים. בדקו את החיבור ונסו שוב." and "נסה שוב" sit in the middle of the white card, not at its top edge.
- [human] Venues (`/venues`), 1440 px, a venue-less business and a role that may not add (SETUP: a staff user) · the empty state "עדיין אין מיקומי אירוע" shows; hover or tap the disabled "הוסף מיקום" button · a tooltip says why it cannot be used (any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used).
- [human] Clients (`/clients`) and Requests (`/requests`), 360 px (SETUP: throttle the network in the browser, or reload fast) — any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own.
- [human] Inbox (`/inbox`), 1440 px, no conversation picked · look at the large white panel on the left · the speech icon and "בחרו שיחה מהרשימה" sit in the middle of the panel.

Re-checked by (Phase 3, run by the loop, not the builder): the loop's Style QA visual review on clients, invoices, venues, requests, par, reorder, variance, inbox for V8-90b9d1c1, V8-a6369764, V8-461f5c52, V8-9347c100, V8-d11db61a, V8-e922b8d5, V5-a14adcb0, V5-905760f8, V8-60ddbaac, V3-4a41e3c9, V3-e084dcc5; the `gone` twins V5-0cca1c7c, V5-0dc8abd3, V8-c5f093df are expected to stay gone.

## Execution Mode
- Parallel: yes — shares no file with plan 986 (message box, guard, dashboard card).
- Concurrent plans: 986.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/clients/components/client-list/client-list.component.html
src/app/pages/clients/components/client-list/client-list.component.spec.ts
src/app/pages/inventory/components/invoices-list/invoices-list.component.html
src/app/pages/inventory/components/invoices-list/invoices-list.component.scss
src/app/pages/inventory/components/invoices-list/invoices-list.component.spec.ts
src/app/pages/venues/components/venue-list/venue-list.component.html
src/app/pages/venues/components/venue-list/venue-list.component.scss
src/app/pages/venues/components/venue-list/venue-list.component.spec.ts
src/app/pages/requests/requests.page.html
src/app/pages/requests/requests.page.spec.ts
src/app/pages/inventory/components/par-levels/par-levels.component.html
src/app/pages/inventory/components/par-levels/par-levels.component.scss
src/app/pages/inventory/components/par-levels/par-levels.component.spec.ts
src/app/pages/inventory/components/reorder/reorder.component.html
src/app/pages/inventory/components/reorder/reorder.component.scss
src/app/pages/inventory/components/reorder/reorder.component.spec.ts
src/app/pages/inventory/components/stock-variance/stock-variance.component.html
src/app/pages/inventory/components/stock-variance/stock-variance.component.scss
src/app/pages/inventory/components/stock-variance/stock-variance.component.spec.ts
src/app/pages/inbox/inbox.page.scss
src/app/pages/inbox/inbox.page.spec.ts
public/assets/data/dictionary.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is templates, stylesheets and specs of client pages, plus one new dictionary key; no server route, schema, permission or tenancy rule is touched, and no data service changes (`BaseEntityDataService` is read, not edited).

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: every state is drawn with the existing `app-empty-state` (family `empty-state`) and `app-loader` (family `loader`), the lists keep `app-list-shell`, and the centring uses the shell's own `data-list-message` rule. uses: `app-empty-state`, `app-loader`, `app-list-shell`, `--space-*`, `--tap`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — exception — why: no media query is added or changed
- hints-in-tooltips — exception — why: no hint or tooltip is touched
- dropdown-opens-down — exception — why: no dropdown is touched
- unsaved-changes-on-leave — exception — why: no form logic, route or guard changes
- empty-state-on-list — applies — how: clients, invoices, venues (new `venues_empty`), requests and par/reorder show the shared `app-empty-state` for an empty list, centred; the venue and requests lists never draw a blank area while not ready
- unit-dropdown-add — exception — why: no unit dropdown is touched
- app-list-container — exception — why: no list is moved to or from `app-list-shell`; the venues list keeps its cards layout
- row-action-icons — exception — why: no list row action is touched
- house-keyboard-focus — exception — why: the empty-state buttons are the shared piece's own buttons; no new focus behaviour
- disabled-explains-why — applies — how: the venues empty-state add button is disabled with its reason through the existing `ctaDisabledWhy` input, fed by `writeWhy_()` as the header's add button is
- house-tooltip — exception — why: no hint or tooltip is touched
- house-scroll — exception — why: no scroll area is touched
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loader-centered — applies — how: every page that is not ready shows the shared `app-loader` in its default variant (clients, invoices through the shell's `[loading]`; venues and requests directly), never its own spinner or a blank box
- confirm-destructive-action — exception — why: no data is deleted or discarded by this plan
- house-column-carousel — exception — why: no list column or column carousel is changed; only the message shown in the list body
- house-sideways-row — exception — why: no sideways row or scroll rail is touched
- live-summary — exception — why: no summary or draft figure is touched
- deleted-product-keeps-recipe-row — exception — why: no product deletion or recipe row is touched
- loading-and-error-states — applies — how: par and reorder show their failed read as one `app-empty-state` error block (warning icon, message, retry) instead of bare red text; no empty or "all covered" message is shown while the read has failed

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef opening a list that has nothing in it yet, I want a short message and a button to add the first one so that I know the page is not broken.
- As a chef on a slow connection, I want to see that the page is loading so that I do not think it is empty.
- As a chef whose stock numbers did not load, I want one clear message with a retry so that I am not told "nothing to order" at the same time.

## Functional Requirements

### Must Have (P0)
- [ ] Clients and invoices: `app-list-shell` gets `[loading]="loadState() !== 'ready' && loadState() !== 'failed'"`, so `idle` shows the shell's loader like `loading` does.
- [ ] Invoices and variance: the message branches (empty, failed, denied, need-two, loading) are the body's direct children, with no wrapper div, so the shell's lone-message rule centres them; `data-testid` attributes move onto the `app-empty-state` / `app-loader` host; the `.invoices-list__state` and `.stock-variance__state` rules are removed.
- [ ] Venues: in `shell-cards` the chain becomes `failed` → error block; `ready` with venues → cards; `ready` with none → `app-empty-state` (`venues_empty`, icon `map-pin`, add button `add_venue` when `totalVenues_() === 0`, wired to `onAddPlace()`, disabled with the reason from `writeWhy_()`), or (`no_venues_match`, icon `search`, no button) when venues exist but the search/filter matches none; any other state → `<app-loader />`. The `.no-results` rule is removed. New dictionary key `venues_empty`: "עדיין אין מיקומי אירוע".
- [ ] Requests: the chain gets a final `@else { <app-loader size="medium" /> }` for `idle` and `loading`.
- [ ] Par: a failed count read shows `<app-empty-state data-testid="par-count-error" messageKey="par_count_error" icon="alert-triangle" ctaLabelKey="par_retry" [compact]="totalRows_() > 0" (ctaClick)="loadCount()" />`; the `par-empty` block shows only when the read did not fail; `.par__error` is removed.
- [ ] Reorder: a failed stock read shows `<app-empty-state data-testid="reorder-stock-error" messageKey="reorder_stock_failed" icon="alert-triangle" ctaLabelKey="retry" [compact]="cards_().length > 0" (ctaClick)="loadStock()" />`; the `reorder-empty` and `reorder-covered-empty` blocks show only when `stockState_() !== 'failed'`; the failed orders read (`reorder-orders-error`) uses the same piece with `load_failed`; `.reorder__error` is removed.
- [ ] Inbox: `.ibx-thread:has(> [data-list-message]:only-child) { justify-content: center }` in `inbox.page.scss` (the shared marker, the same idea as the list shell), so the lone pick/loading/failed message of the thread pane sits in the middle.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-list — clients, invoices, venues, requests (their not-ready, empty and failed states come from the recipe's `states`: loader, empty state, error block)
- Page recipe: recipe-list — par levels, reorder, stock variance (the failed and empty states)
- Page recipe: recipe-detail — inbox (the thread pane's empty message)
- RTL: logical properties only (`justify-content`, `margin-block`); the empty-state piece centres its own text.
- Dictionary: one key added, `venues_empty`; the other messages reuse `clients_empty`, `invoices_empty`, `rq_empty_*`, `par_count_error`, `par_retry`, `reorder_stock_failed`, `load_failed`, `retry`, `stock_variance_retry`, `ibx_pick`.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A0: Find which state the blank pages are in — read the page-start log lines of a run of `/clients` and `/inventory/invoices` as the sweep's user (`node scripts/log-query.mjs --since=2h --level=warn --summary`, and `.claude/styleqa` run output), and write in Execution Notes whether the list read was answered 401 (`idle`) or never finished (`loading`); the steps below cover both — no file
- [x] A1: Clients — change the shell's `[loading]` binding as in Functional Requirements and add the `idle` spec case — `src/app/pages/clients/components/client-list/client-list.component.html`, `src/app/pages/clients/components/client-list/client-list.component.spec.ts`
- [x] A2: Invoices — same `[loading]` change; unwrap the failed and empty branches (testids on the `app-empty-state`), delete `.invoices-list__state`; spec cases for `idle` and the centred empty state — `src/app/pages/inventory/components/invoices-list/invoices-list.component.html`, `src/app/pages/inventory/components/invoices-list/invoices-list.component.scss`, `src/app/pages/inventory/components/invoices-list/invoices-list.component.spec.ts`
- [x] A3: Venues — rebuild the `shell-cards` chain (loader, error, empty with `venues_empty` and the add button, no-match), delete `.no-results`, add the key, spec cases — `src/app/pages/venues/components/venue-list/venue-list.component.html`, `src/app/pages/venues/components/venue-list/venue-list.component.scss`, `src/app/pages/venues/components/venue-list/venue-list.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A4: Requests — add the final `@else` loader and the `idle` spec case — `src/app/pages/requests/requests.page.html`, `src/app/pages/requests/requests.page.spec.ts`
- [x] A5: Variance — unwrap the failed, denied, need-two and loading branches, delete `.stock-variance__state`, spec case for the centred failed state — `src/app/pages/inventory/components/stock-variance/stock-variance.component.html`, `src/app/pages/inventory/components/stock-variance/stock-variance.component.scss`, `src/app/pages/inventory/components/stock-variance/stock-variance.component.spec.ts`
- [x] A6: Par — replace `.par__error` with the error piece, guard `par-empty` by the read not having failed, update the three cases that click `par-retry` to click the button inside `[data-testid="par-count-error"]` — `src/app/pages/inventory/components/par-levels/par-levels.component.html`, `src/app/pages/inventory/components/par-levels/par-levels.component.scss`, `src/app/pages/inventory/components/par-levels/par-levels.component.spec.ts`
- [x] A7: Reorder — replace both `.reorder__error` blocks with the error piece, guard the two empty states by `stockState_() !== 'failed'`, update the spec cases that click `reorder-stock-retry` and `reorder-retry` — `src/app/pages/inventory/components/reorder/reorder.component.html`, `src/app/pages/inventory/components/reorder/reorder.component.scss`, `src/app/pages/inventory/components/reorder/reorder.component.spec.ts`
- [x] A8: Inbox — add the `:has(> [data-list-message]:only-child)` centring rule under `.ibx-thread` and the real-style spec case — `src/app/pages/inbox/inbox.page.scss`, `src/app/pages/inbox/inbox.page.spec.ts`

## Technical Considerations
- Dependencies: `app-list-shell` (`src/app/shared/list-shell/`, read only: its `loading` input, its lone-message rule and its cards layout stay as they are), `BaseEntityDataService.loadState_`, `app-empty-state`, `app-loader`. `EmptyStateComponent` and `LoaderComponent` are already imported by every page named here (venues imports both for its error block and its delete spinner; check each `imports` array when editing).
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none. A list answered with 401 now shows the loader while the sign-in interceptor works; the lists reload as they do today after a sign-in.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query Done-when item present; logical properties and tokens only; no `.c-*` class defined in a component stylesheet; one dictionary key added (append-only file); no breadcrumbs file touched (no file added or moved).

## Out of Scope
- The shell's card height on a phone (V8-60ddbaac keeps a tall white card, with the message now centred in it) and the venues filter panel height (V8-8cba69da).
- Why the sweep's user got a 401 on the four lists (A0 reports it; a real defect would be its own plan).
- The dashboard upcoming-events card (V8-406c6224), the bare "no results" text of other lists, and the text of the error messages.
- Message box, closed-page notice, dashboard wording (plan 986); the top bar and scroll-rail arrows; field looks (plan 972).

## Critical Questions
- Q: Is a list that is `idle` (signed-out answer) a loader or a message? A: decided by Planner (recommended): the loader — the sign-in interceptor takes over and the list reloads; a "load failed" message would be wrong because nothing failed.
- Q: The variance error card is still as tall as the window on a phone. Make it sized to its content? A: decided by Planner (recommended): no — that is the shared list shell's frame (plan 825 centres a lone message in it); changing the frame touches every list.
- Q: Venues, no venues yet: add button in the empty state? A: decided by Planner (recommended): yes, like clients and invoices, and disabled with its reason for a role that cannot add.

## Execution Notes
- Human 2026-12-23 (Planner review, "go with recommendations"): keep sub-task A0 (log check for why the lists came back blank); the variance error card stays as tall as the list area; the par / reorder / variance error boxes are proved by specs only, no card.
- behaviour: the not-ready state of clients, invoices, venues and requests is the shared loader (never a blank area); the empty state is only for `ready`.
- behaviour: while a stock or count read has failed, par and reorder show the error block only; no "empty" or "all covered" claim.
- behaviour: with rows on screen and a failed count read, par shows the compact error above the table (the rows stay).
- behaviour: the venues empty state has an add button; the no-match state has none.
- size: 22 files.
- Overlap: no other open plan edits these page folders; merged 896 (pages load their own data), 825 (lone message centred) and 779 (loadState) are the base this builds on.
- cause note: Caused-by unknown — found by Style QA, not by a card.
- A0: no log evidence was available: `node scripts/log-query.mjs --since=2h --level=warn --summary` -> `SKIP: no database configured`, and `.claude/styleqa` holds screenshots only. By reading the code: on clients and invoices `loading` draws the shell loader, so the blank screenshots point to `idle` (the state `base-entity-data.service.ts` sets on a 401). Not confirmed; the fix covers both.
- A1-A8 done. `ng test` per plan spec: clients 15, invoices 19, venues 7, requests 13, par 29, reorder 21, variance 11, inbox 22, all SUCCESS, exit 0.
- Other FOCUSED_TESTS: `node --test` style-706/707/888 -> 16 pass, 0 fail; `vitest run` (10 server files) -> 319 passed; `ng test` with the other 23 spec files in one run -> 348 SUCCESS.
- Variance: `var-nothing` keeps its `stock-variance__block` wrapper (it is not a lone message); only the removed `stock-variance__state` class left it.
