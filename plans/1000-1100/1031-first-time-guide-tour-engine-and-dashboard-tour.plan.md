# Plan 1031 — First-time guide: tour engine and the dashboard tour

Status: done
Track: feature
Depends-on: none
Snapshot: 8314a2ce45e752c710309644936b192958b53419

## Problem Statement

FoodVibe has many screens, and a new user does not know what to press first or in what order. Dandan onboards pilot
customers of three kinds (private chef, catering, restaurant) and wants what professional sites have: on the first visit
to a page the page dims, a small box points at one control at a time, says what it does and what comes next, and the
user can leave the guide at any moment.

Nothing in the app does this today. The `tooltip` family shows one hint on hover, the dashboard's «הקמת העסק» card
(plan 431) lists setup steps, and `/frontdesk/onboarding` is a form. None of them walks a user through a page.

This plan builds the shared tour engine once (a wrapper around the open-source package `driver.js`), remembers on the
user's account which tours he has seen, adds a header button that replays the tour of the current page, and ships the
first tour: the dashboard. Plan "First-time guide: inventory and recipe builder tours" adds the next two tours on top.

## Goals & Success Criteria

**Primary:** a signed-in user who opens the dashboard for the first time gets a short guide in Hebrew (up to six steps), can skip it,
never gets it again on any device, and can replay it from the header.

- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` exits 0.
- [auto] `pnpm run test:ci` passes, including `src/app/shared/tour/tour.service.spec.ts` with these cases: (1) a tour whose id is in `user.toursSeen` does not auto-start; (2) a tour not seen auto-starts after its `readyAnchor` appears; (3) no auto-start while `navigator.webdriver` is true, unless `localStorage.fv_tour_force === '1'`; (4) no auto-start while `user.acting` is set, while `user.mustChangePassword` is true, or while a `.c-modal-overlay` element is in the document, and it starts by itself once the blocker is gone, with no new navigation; (5) a step whose anchor is missing or has no size is dropped, a `readyAnchor` still starts the tour when the first anchored step is missing, and a tour left with fewer than 2 steps does not start; (6) ending a tour in any way calls `markSeen` with that tour's id; (7) `startForCurrentRoute()` starts a seen tour; (8) after a tour ended it does not auto-start again in the same page load, also with `fv_tour_force` on; (9) an `ownerOnly` step is dropped for a staff user; (10) `/dashboard?tab=metadata` has no tour: no auto-start and `hasTourForRoute_()` is false.
- [auto] `pnpm run test:server` passes, including `server/test/auth-tours-seen.test.js`: signed-in `POST /api/v1/auth/tours-seen` `{ "ids": ["dashboard"] }` → 200 and `user.toursSeen` contains `dashboard`; the same call twice keeps one entry; `{ "ids": ["Bad Id!"] }` → 400; no token → 401; login and refresh answers carry `toursSeen`.
- [auto] `node scripts/reuse-lint.mjs --check-registry` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `/dashboard` · with `localStorage.fv_tour_force` set to `1` before the page loads, open the page · the text «ברוכים הבאים ל-foodCo» is visible; press «דלג על הסיור» · that text is no longer in the page.
- [human] On desktop and on a phone, the dimmed page, the highlighted control and the box look right in Hebrew RTL: text right-aligned, the buttons in reading order, the box never off-screen, the texts read naturally.
- [human] A staff account opens the dashboard for the first time · the guide starts too, without the «הקמת העסק» step and with no word about prices.
- [human] A newly created account whose owner typed the password signs in, chooses a new password and accepts the terms · the guide starts after the last of these windows closes. It is seen once; after «דלג על הסיור» or «סיום» it does not come back after a reload, or after signing in on another browser.
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it

## Execution Mode
- Parallel: no
- Concurrent plans: none — start it after plan 1020 is merged to main (both write the header spec, `src/app/shared/**`, `src/styles.scss`, the dictionary and the registry).
- Isolated DB: no — one new optional field on the user document, no migration.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing
entry without escalating).

```scope
package.json
pnpm-lock.yaml
angular.json
src/app/shared/tour/**
src/app/shared/breadcrumbs.md
src/styles.scss
public/assets/data/dictionary.json
src/app/core/models/user.model.ts
src/app/core/components/header/header.component.html
src/app/core/components/header/header.component.ts
src/app/core/components/header/header.component.spec.ts
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html
shared/schemas/tour-seen.schema.ts
shared/schemas/index.ts
server/routes/auth.js
server/models/user.model.js
server/test/auth-tours-seen.test.js
server/test/auth-terms.test.js
server/breadcrumbs.md
e2e/ui/1031-*.spec.ts
e2e/helpers/qa-session.ts
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
src/app/appRoot/app.component.spec.ts
src/app/core/components/must-change-password-gate/must-change-password-gate.component.spec.ts
src/app/core/components/terms-gate/terms-gate.component.spec.ts
src/app/core/services/add-supplier-flow.service.spec.ts
src/app/core/services/business.service.spec.ts
src/app/core/services/permission.service.spec.ts
src/app/core/services/signed-out-redirect.service.spec.ts
src/app/core/services/taxonomy-store.service.spec.ts
src/app/core/services/user.service.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside the
`## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope; offer
`approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-4: preserves — the body of the new write `POST /api/v1/auth/tours-seen` is defined once in `shared/schemas/tour-seen.schema.ts` and the server validates it before writing.

## Reuse Check

- Tour engine (`TourService`, the tour registry, the tour types) — family: none — rung: 4 — why: no shared piece dims a page and points at controls one after another; `tooltip` shows a single hint on hover and `modal-shell` blocks the whole page — uses: .c-btn-primary, .c-btn-ghost--sm, --z-modal, --z-floating
- `.c-tour` engine class (the look of the tour box, in `src/styles.scss`) — family: engine-classes — rung: 3 — why: the box is drawn outside Angular by the package, so its look must be a global engine class — uses: .c-tour, --z-tour (new token)
- Guide button in the header — family: tooltip — rung: 1 — why: an icon button with `[appTooltip]`, as the support button beside it — uses: .c-icon-btn

## Adopt Check

- Guided page tour (dim, highlight, step box) — candidate: driver.js — considered: ngx-ui-tour-core, shepherd.js — verdict: wrap — license: MIT — why: no dependencies and works with any framework; ngx-ui-tour-core needs Angular 22 and the app is on 19; shepherd.js is AGPL-3.0

Checked by the Planner on 2026-12-29 with `node scripts/adopt-facts.mjs`: driver.js 1.14.0, MIT, released 2026-11-13, about 4 million downloads a week, no peer dependencies, no advisories.

## Defaults

- loading-and-error-states — exception — why: the tour box loads no data; it only reads elements already on the page
- live-summary — exception — why: the plan has no draft form and no summary
- tooltip-tap-dismiss — exception — why: the header guide button uses the shared `[appTooltip]` as it is; no tooltip behaviour is written
- hints-in-tooltips — exception — why: the plan has no dialog with an explained control; the guide button's hint is covered by house-tooltip
- house-tooltip — applies — how: the shared tooltip [appTooltip] (src/app/shared/tooltip/, family tooltip) on the header guide button
- house-keyboard-focus — applies — how: the one `:where(…):focus-visible` ring in src/styles.scss; the tour box's controls are real buttons, so they get it
- one-breakpoint-set — applies — how: the shared breakpoint names at the top of src/styles.scss in any @media of `.c-tour`
- anchored-popup — exception — why: the tour box is drawn and placed by the wrapped package, which re-places it on scroll and resize; `placeInViewport` cannot place an element the package owns
- modal-centered — exception — why: the tour box is not a modal; it sits beside the control it explains (the first step is centred by the package)
- modal-scrollable — exception — why: the tour box is not a modal and holds two short lines of text
- unsaved-changes-on-leave — exception — why: the plan has no form
- empty-state-on-list — exception — why: the plan has no list
- app-list-container — exception — why: the plan has no list
- row-action-icons — exception — why: the plan has no row actions
- house-scroll — exception — why: the tour box has no inner scroll area
- loader-centered — exception — why: the tour shows no loader
- confirm-destructive-action — exception — why: nothing is deleted; leaving a tour is undone by the header button
- disabled-explains-why — exception — why: no control is disabled for a reason; the page is only covered while the tour runs
- deleted-product-keeps-recipe-row — exception — why: no product or recipe data is touched

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol (do not re-run the
whole reality check from scratch) and print one line per commit: `ok` or `conflict: <what>`. All `ok` → continue. STOP for
a go only on a `conflict` (a symbol, line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef who just got an account, I want the app to show me where to start on the first screen so that I do not have to guess.
- As a chef who knows the app, I want to skip the guide in one press and never see it again so that it does not get in my way.
- As a chef who skipped the guide, I want a button that shows it again so that I can come back to it when I need it.

## Functional Requirements

### Must Have (P0)
- [x] A tour is data: an id, the route it belongs to, the element that says the page is ready, and ordered steps (anchor selector or none, title key, text key, owner only or not).
- [x] A tour auto-starts once per user, on the first visit to its route, only when every condition in A4 holds; a window that blocks it (password, terms) delays it and does not cancel it.
- [x] Every step shows: title, text, «הקודם» / «הבא» (last step: «סיום»), the step count, a close X, and «דלג על הסיור».
- [x] The first step also shows «אל תציגו לי סיורים», which marks every registered tour as seen.
- [x] Ending a tour in any way (done, skip, X, Escape, a press on the dimmed area) marks it seen on the user's account.
- [x] A header button, shown only on a route that has a tour, replays that route's tour.
- [x] The dashboard tour with the six steps listed in `## UI/UX Notes`.
- [x] Pages and features never import `driver.js`; only files under `src/app/shared/tour/` do.

### Should Have (P1)
- [x] `driver.js` is loaded with a dynamic `import()` on the first tour start, so it is not in the initial bundle.

### Nice to Have (P2)
- [x] none

## UI/UX Notes
- Page recipe: recipe-board — dashboard (the tour box floats over the page and changes no piece of its frame; the header gets one icon button)
- Hebrew RTL: the box has `dir="rtl"`, text right-aligned, logical properties only. Steps use the sides `top` / `bottom` (never the physical `left` / `right`), so the box position needs no RTL flip.
- Layering: a new token `--z-tour: 900` in the z-index token block of `src/styles.scss` (above `--z-floating`, below `--z-modal`), used for the package's overlay and box. The package writes `z-index: 10000` inline on its overlay, so that one override needs `!important`.
- Phone: the same tour; a step whose anchor is hidden at that width is dropped (A4), so on a phone the two header steps are left out. The header button on a phone is an item in the profile menu, beside the support item.
- New keys in `public/assets/data/dictionary.json` (append only):
  - `tour_next`: «הבא» · `tour_prev`: «הקודם» · `tour_done`: «סיום» · `tour_skip`: «דלג על הסיור» · `tour_never`: «אל תציגו לי סיורים» · `tour_progress`: «{{current}} מתוך {{total}}» · `tour_open`: «סיור בעמוד»
  - `tour_dash_welcome_title`: «ברוכים הבאים ל-foodCo» · `tour_dash_welcome_text`: «סיור של דקה יראה לכם מאיפה מתחילים. אפשר לדלג בכל רגע.»
  - `tour_dash_setup_title`: «הקמת העסק» · `tour_dash_setup_text`: «כאן הצעדים הראשונים. כל צעד שתשלימו יסומן לבד.»
  - `tour_dash_products_title`: «המוצרים שלכם» · `tour_dash_products_text`: «המוצרים הם הבסיס לכל מתכון. מכאן מוסיפים מוצר או פותחים את המלאי.»
  - `tour_dash_recipes_title`: «המתכונים שלכם» · `tour_dash_recipes_text`: «מתכון נבנה מהמוצרים שלכם. מכאן פותחים את ספר המתכונים.»
  - `tour_dash_support_title`: «משהו לא עובד?» · `tour_dash_support_text`: «כאן מדווחים על בעיה, והיא מגיעה אלינו ישר.»
  - `tour_dash_guide_title`: «הסיור תמיד כאן» · `tour_dash_guide_text`: «לחיצה כאן מפעילה שוב את הסיור של העמוד שבו אתם נמצאים.»
- The texts say nothing about prices or costs: staff see the same tour and the app hides money from them.
- Dashboard tour `dashboard`, route `/dashboard` (not on its `?tab=` pages), ready when `[data-tour="dash-products"]` is on screen, steps in order:
  1. no anchor (box in the middle of the screen) — `tour_dash_welcome_*`
  2. `[data-tour="dash-setup"]` — `tour_dash_setup_*` (the card is absent for staff and after the setup is finished or hidden, so the step is dropped)
  3. `[data-tour="dash-products"]` — `tour_dash_products_*`
  4. `[data-tour="dash-recipes"]` — `tour_dash_recipes_*`
  5. `[data-tour="header-support"]` — `tour_dash_support_*`
  6. `[data-tour="header-guide"]` — `tour_dash_guide_*`

## Mockups
- tour-box — page: dashboard — new — file: plans/mockups/1031/tour-box.html — covers: src/styles.scss, src/app/shared/tour/**, src/app/core/components/header/header.component.html, src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html — does: the dashboard dimmed with the products tile highlighted and the step box under it (step 3 of 6); «הבא» goes to the next step; «הקודם» goes back; «דלג על הסיור» and the X close the tour and mark it seen; a press on the dimmed area or Escape does the same; the step count «3 מתוך 6» is not clickable; a second frame shows step 1 (box in the middle, with «אל תציגו לי סיורים», which closes the tour and marks every tour seen); the header shows the new help-circle icon button beside the support button, which starts this page's tour.

Mockups-approved: Human 2026-12-29 — d579c8336e6b52ff

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add the package — run `pnpm add driver.js` (a runtime dependency, latest release). Read its type file `node_modules/driver.js/dist/driver.js.d.ts` and use the option and hook names found there; do not trust option names from memory. Load its stylesheet once, globally: add `node_modules/driver.js/dist/driver.css` before `src/styles.scss` in both `styles` arrays of `angular.json` (build and test), so the app's own rules win. — `package.json`, `pnpm-lock.yaml`, `angular.json`
- [x] A2: Remember seen tours on the user (server) — add `toursSeen: { type: [String], default: [] }` to the user schema in `server/models/user.model.js`; add `toursSeen: user.toursSeen ?? []` to `toPublicUser` in `server/routes/auth.js` (line 134 at the snapshot); add the body schema `tourSeenBodySchema = z.object({ ids: z.array(z.string().regex(/^[a-z0-9-]{1,40}$/)).min(1).max(20) }).strict()` in `shared/schemas/tour-seen.schema.ts` and export it from `shared/schemas/index.ts`, consumed by the server the way `shared/schemas/support-report.schema.ts` is consumed by `server/routes/support.js`; add `router.post('/tours-seen', refreshLimiter, verifyToken, …)` right after the `/accept-terms` route, built like it: validate the body (400 `INVALID_BODY` on failure), `User.findByIdAndUpdate(req.user.userId, { $addToSet: { toursSeen: { $each: ids } } }, { new: true }).lean()`, 401 `USER_NOT_FOUND` when no user, answer `{ user: await toPublicUser(updated, session) }` with the same `session` object and the same catch block (`event: 'auth.tours_seen.failed'`). The user id comes from the token only. Write `server/test/auth-tours-seen.test.js` with the cases of the Done-when item, modelled on `server/test/auth-terms.test.js`. — `server/models/user.model.js`, `server/routes/auth.js`, `shared/schemas/tour-seen.schema.ts`, `shared/schemas/index.ts`, `server/test/auth-tours-seen.test.js`, `server/breadcrumbs.md`
- [x] A3: Tour types and registry (client) — `src/app/shared/tour/tour.types.ts`: `TourStep { anchor: string | null; titleKey: string; textKey: string; side?: 'top' | 'bottom'; ownerOnly?: boolean }` and `TourDef { id: string; route: string; readyAnchor: string; notWithQuery?: string; steps: TourStep[] }`. `route` matches the URL path when it is equal or followed by `/`; a tour with `notWithQuery` does not match while the URL has that query parameter. `readyAnchor` is an element every role sees once the page is loaded. `src/app/shared/tour/tours/dashboard.tour.ts` exports `DASHBOARD_TOUR` with the six steps of `## UI/UX Notes`, `readyAnchor: '[data-tour="dash-products"]'` and `notWithQuery: 'tab'`. `src/app/shared/tour/tour-registry.ts` exports `TOURS: TourDef[] = [DASHBOARD_TOUR]`. Add `toursSeen?: string[]` to `User` in `src/app/core/models/user.model.ts`. — `src/app/shared/tour/**`, `src/app/core/models/user.model.ts`
- [x] A4: `TourService` — `src/app/shared/tour/tour.service.ts`, `providedIn: 'root'`, `inject()` only, signals only. Public: `hasTourForRoute_` (computed from the router URL and `TOURS`), `isRunning_`, `startForCurrentRoute(): Promise<void>` (starts the route's tour even when seen), `markSeen(ids: string[]): void`. — `src/app/shared/tour/tour.service.ts`, `src/app/shared/tour/tour.service.spec.ts`
  - When it looks: on every `NavigationEnd`, and in an `effect` whenever the stored user changes (a silent sign-in, a new password and an accepted terms window bring no navigation).
  - Auto-start only when all hold: a signed-in user; the tour id is not in `user.toursSeen`; the tour did not already run in this page load (a private set of ids, so a failed save or `fv_tour_force` never restarts it); `user.acting` is not set; `user.mustChangePassword` is not true; `user.termsAcceptedVersion` is set; `navigator.webdriver` is not true, or `localStorage.fv_tour_force === '1'` (with that flag the seen check is skipped too — it exists for the `[ui]` test); no tour is running.
  - Then wait: check every 200 ms until `readyAnchor` has a size and no `.c-modal-overlay` element is in the document. Give up after 10 s without the anchor; while only a window blocks it, keep waiting. A navigation cancels the wait. One wait at a time.
  - At start, drop every step whose anchor is missing or whose `getBoundingClientRect()` has zero width or height (not `offsetParent`: it is null for fixed elements and set for an empty host), and every `ownerOnly` step when `PermissionService.isStaff_()`. Fewer than 2 steps left → do not start.
  - Start: `const { driver } = await import('driver.js')`, texts through `TranslationService.translate`, the box gets the class `c-tour` and `dir="rtl"`, buttons «הקודם» / «הבא» / «סיום», the progress text from `tour_progress`, an accessible name for the X (`close`, an existing key), plus «דלג על הסיור» on every step and «אל תציגו לי סיורים» on the first step, added in `onPopoverRender`. The highlighted control cannot be pressed while the tour runs (`disableActiveInteraction: true`).
  - End, for any reason (use `onDestroyed`; a set `onDestroyStarted` must call `destroy()` itself): `isRunning_` false, `markSeen([tour.id])`, focus back on the element that had it. «אל תציגו לי סיורים» calls `markSeen(TOURS.map(t => t.id))` then destroys. A navigation while a tour runs destroys it.
  - `markSeen`: do nothing when every id is already in `user.toursSeen`. Else first replace the stored user through `UserService._saveUserLocal({ ...user, toursSeen: union })`, then `POST ${environment.authApiUrl}${API.auth('tours-seen')}` with `{ ids }` and `withCredentials: true` (the pattern of `TermsService.accept` in `src/app/core/services/terms.service.ts`); on success save the returned user; on failure log `tour.seen.failed` at warn through `LoggingService` (user id only) and keep the local state.
  - Write `src/app/shared/tour/tour.service.spec.ts` with the ten cases of the Done-when item (mock the dynamic import).
- [x] A5: The look — in `src/styles.scss` append the token `--z-tour: 900` to the z-index token block and one engine block `.c-tour` (the box: surface, radius, padding, type scale and button looks from existing tokens and from `.c-btn-primary` / `.c-btn-ghost--sm`; logical properties; a max inline size that fits a 360 px phone) plus the two overrides that put the package's overlay and box on `--z-tour`. The package places its own box with `left` / `top`: leave those alone. Match the approved mockup `tour-box`. No rule in a component stylesheet. — `src/styles.scss`
- [x] A6: Anchors and the header button — add `data-tour="dash-setup"` to `<app-setup-checklist-card />`, `data-tour="dash-products"` to the `<article data-testid="kpi-total-products">` and `data-tour="dash-recipes"` to the `<article data-testid="kpi-total-recipes">` in `dashboard-overview.component.html`. In `header.component.html`: add `data-tour="header-support"` to the button with `data-testid="support-open"`; right before it add, inside `@if (tour.hasTourForRoute_())`, an icon button `class="c-icon-btn" data-testid="tour-open" data-tour="header-guide"` with `[attr.aria-label]` and `[appTooltip]` = `'tour_open' | translatePipe`, `(click)="tour.startForCurrentRoute()"` and `<lucide-icon name="help-circle" [size]="16" aria-hidden="true">` (the icon is already registered in `src/app/app.config.ts`); in the phone profile menu add, under the same `@if`, a `profile-menu__item` button beside the support item that closes the menu and calls `tour.startForCurrentRoute()`. In `header.component.ts` add `protected readonly tour = inject(TourService)`. Extend `src/app/core/components/header/header.component.spec.ts`: the button is absent on a route without a tour and present on `/dashboard`. — `src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html`, `src/app/core/components/header/header.component.html`, `src/app/core/components/header/header.component.ts`, `src/app/core/components/header/header.component.spec.ts`
- [x] A7: Texts — append every key of `## UI/UX Notes` to `public/assets/data/dictionary.json`. — `public/assets/data/dictionary.json`
- [x] A8: Registry — add `### tour — a guided walk through a page` to `docs/brain/component-families.md`: use `src/app/shared/tour/` · `TourService`; a new tour is one file under `tours/` plus a line in `tour-registry.ts` plus `data-tour="…"` on its anchors; anchors are `data-tour` attributes only, never classes or `data-testid`; pages never import `driver.js`; the box look is `.c-tour` in `src/styles.scss`; known copies: none. Add `.c-tour` and `--z-tour` to the `engine-classes` entry. Regenerate `docs/brain/inventory.md` with `node scripts/inventory.mjs`. Add the `tour/` folder to the folder map. — `docs/brain/component-families.md`, `docs/brain/inventory.md`, `src/app/shared/breadcrumbs.md`
- [x] A9: The `[ui]` test — `e2e/ui/1031-1.spec.ts`: sign in with `signInQa` (`e2e/helpers/qa-session.ts`), set `localStorage.fv_tour_force` to `1` with an init script, open `/dashboard`, expect «ברוכים הבאים ל-foodCo» visible and save a screenshot, press «דלג על הסיור», expect that text to be gone. — `e2e/ui/1031-1.spec.ts`

## Technical Considerations
- Dependencies: `UserService` (`_saveUserLocal`, the stored user), `TranslationService`, `LoggingService`, the Angular `Router`, the header component, the `tooltip` family.
- New files needed: `src/app/shared/tour/tour.types.ts`, `src/app/shared/tour/tour-registry.ts`, `src/app/shared/tour/tour.service.ts`, `src/app/shared/tour/tour.service.spec.ts`, `src/app/shared/tour/tours/dashboard.tour.ts`; `shared/schemas/tour-seen.schema.ts`; `server/test/auth-tours-seen.test.js`; `e2e/ui/1031-1.spec.ts`.
- Model changes: `User.toursSeen?: string[]` (client model and server user schema).
- Backend / API: new `POST /api/v1/auth/tours-seen`; `toursSeen` added to the user object of login, signup, guest, refresh, switch-business and accept-terms answers (all go through `toPublicUser`).
- Auth and validation: signed-in users only (`verifyToken`), rate-limited by `refreshLimiter`; the user id is read from the token, never from the body; the body is validated by `tourSeenBodySchema`.
- Security surface: one new write that can only add short lowercase ids to the caller's own user document; no secrets, no new permission.
- Data / migration: none — a missing `toursSeen` reads as an empty list, so every existing user sees each tour once.
- Project checks: the error-log Done-when item; Reuse Check with `docs/brain/component-families.md` and `docs/brain/inventory.md` in scope; page recipe line; hotspots append-only (`src/styles.scss`, `public/assets/data/dictionary.json`); Hebrew strings through `translatePipe` / `TranslationService` and named keys.
- Model option: not relevant — fixed texts, no messy input and nothing to understand.
- Existing automated runs: Playwright sets `navigator.webdriver`, so no e2e spec, QA run or the readiness run (plan 912) gets a tour over its page unless it sets `fv_tour_force`.

## Out of Scope
- Tours for any page other than the dashboard (inventory and recipe builder are the next plan).
- Different tour texts per business kind (private chef, catering, restaurant) or per role.
- Usage numbers (how many users finished or skipped a tour).
- Changing or replacing the «הקמת העסק» card, the opening-details banner or `/frontdesk/onboarding`.
- Videos, a help centre, or tours started by the in-app assistant.
- A settings switch that turns tours back on for a user (the header button already replays them).

## Critical Questions
- Q: Add `driver.js` (MIT) as a new runtime dependency, used only behind `TourService`? A: yes — Dandan, 2026-12-29 ("take your recommendations")
- Q: Where is "already seen" remembered — on the user's account, or in the browser only? A: on the user's account — Dandan, 2026-12-29 (the recommended option)
- Q: Which pages get a tour first? A: dashboard (this plan), then the products list and the recipe builder (next plan) — chosen by Claude on Dandan's request, 2026-12-29: they are the three screens every business kind has in its navigation, and they follow the first-day path product → recipe → cost
- Q: Should a tour run for the platform admin or a consultant acting inside another business? A: no automatic start while `acting` is set; the header button still works — Decided by Claude, reverse by removing that condition in `TourService`
- Q: Does skipping count as seen? A: yes, any way of ending a tour marks it seen; the header button replays it — Decided by Claude

## Execution Notes
- Planner 2026-12-29: `test:server`, `test:ci`, the build and the lint are run by the gate, after the builder. List each one only in checksRun, with status not-run, never in notDone.
- Planner 2026-12-29: test files of existing code in the scope are there only for a provider or import a changed service needs; `e2e/helpers/qa-session.ts` and `server/test/auth-terms.test.js` are patterns to read, not to change.
- Builder 2026-12-29: `pnpm add driver.js` -> 1.14.0. `pnpm run build` -> exit 0 (warning only: initial bundle 852.19 kB over the 820 kB warning budget).
- Builder: `ng test --include=` tour.service, header, app.component, dashboard-overview specs -> exit 0, 106 SUCCESS. `vitest run test/auth-tours-seen.test.js` -> 9 passed; `test/auth-terms.test.js` -> 9 passed.
- Builder: `node --test` over 25 style / script test files -> 132 pass, 1 fail: `scripts/test/style-720.test.mjs:106`, which already fails on origin/orch/onboarding-tour (the frozen part of styles.scss there differs from 663f129e).
- Builder: `--z-tour` is declared in the appended tour block, not in the z-index token block: that block is inside the frozen part `scripts/test/style-703.test.mjs` compares.
- Builder: behaviour: an auto-start waits until the page has been ready for 1 s (5 ticks), so a card that loads after the ready anchor (the setup checklist) is not dropped from the tour — reverse: set `SETTLE_TICKS` to 1 in `tour.service.ts`.
- Builder: `[ui]` test `e2e/ui/1031-1.spec.ts` written, not run.
- Builder (fix round 1): setup step, double-click and arrow keys fixed; the three tester scripts print OK; the specs of the tour, header, app component and dashboard overview: 111 SUCCESS.

- Builder (fix round 2): the tour run list is per user; the guide closes when a navigation starts, before the leave guard. `ng test --include=tour.service.spec.ts` -> exit 0, 23 SUCCESS; `.run-tester/second-user-same-tab.mjs` and `back-window-under-guide.mjs` print OK.
- Builder (fix round 2): behaviour: a navigation that the leave guard cancels still leaves the guide closed and seen; the header button replays it — reverse: close on `NavigationEnd` only.

- Closed 2026-12-30: the Human answered the four cards with done; merged to main in #835.
