# Plan 985 — The recipe counts never read NaN, the opening-details banner is one flat card, and the menu design editor findings are explained

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 5546796c
Source: Style QA on main 2026-12-23, FINAL/styleqa-main-2026-12-23-all.md (V2-090c8fa4, V2-584aa0c1, V2-9309df2b, V2-2fead650, V2-b69e23b9, V7-452c10a5)

## Problem Statement

Style QA on main (2026-12-23) reported six findings on the page `menu-design-edit` (routes `/menu-design/new` and `/menu-design/:id`, `src/app/pages/menu-design/menu-design-edit.page.*`). **None of the six is a defect of the editor.** Every screenshot (`menu-design-edit-default-1440-1.png`, `menu-design-edit-empty-360-1..3.png`, `menu-design-edit-empty-1440-1.png`) shows the dashboard with a red notice, "הדף הזה לא פתוח בעסק שלך. לפתיחה פנו לצוות FoodVibe.". The editor itself was never looked at.

**The redirect is the module guard working, not a bug, and not a fake `:id`.** Both routes are `canActivate: [authGuard, moduleGuard(['menu_design'])]` (`src/app/app.routes.ts`, plan 765). `menu_design` is off by default (`DEFAULT_MODULES` in `shared/schemas/modules-pure.ts` holds only `events`, `event_logistics`, `frontdesk`, `ai_create`), the Style QA sign-in business does not have it, and `moduleGuard` (`src/app/core/guards/module.guard.ts`) sends a business without the module to `/dashboard` and shows `module_closed_page` once (plan 932). The `/menu-design/new` route has no `:id` at all, so the sweep's id lookup is not involved; the list page `menu-design` hits the same guard (its own findings `V4-5ea0397e`, `V6-3a3025ee` are about the notice, and belong to plan 971's notice work). `docs/agent/house-style.md` already lists this gap ("a page behind a role the QA user lacks is measured as the page it redirects to, with no warning").

So the six findings are readings of the dashboard. Three of them are explained below; two are real defects of dashboard parts (and are fixed here because the finding names them), one is a stub artifact.

**1. NaN on two KPI cards (V2-090c8fa4 at 1440, V2-584aa0c1 and V2-9309df2b at 360, high) — a real, small data bug.** The cards "סה"כ מתכונים/מנות" and "מתכונים/מנות לא מאושרים" show `NaN` while the other two show `0`. Their values are `recipes + dishes` from `RecipeDataService.getCount()` and `DishDataService.getCount()` (`dashboard-overview.component.ts`, constructor), and both go to `HttpStorageAdapter.count()` (`src/app/core/services/http-storage.adapter.ts`), which does `const { count } = await firstValueFrom(this.http.get<{ count: number }>(…/count))` and returns `count` without looking at it. The server always answers `{ count: n }` (`server/routes/generic.js`, `GET /:type/count`), so a real business never sees this; the "empty" state of the sweep answers every list-like GET with `[]` (`guardDecision` in `scripts/styleqa/sweep.mjs` — the last path segment `count` is not an id), the destructuring gives `count === undefined`, and `undefined + undefined` is `NaN`. The tiles for products and low stock are computed from loaded lists, so they read 0. The adapter should not hand a non-number to a caller that adds it: a reply without a number becomes an error like any failed request (the tiles keep the 0 they start with), never a `NaN` on screen.

**2. A white framed box inside a white card (V2-2fead650, medium) — real, in the opening-details banner.** `app-opening-details-banner` (`src/app/pages/dashboard/components/opening-details-banner/`) is a `.c-glass-panel`, and its message row is a `<button class="c-btn-ghost opening-banner__main">`. The shared ghost button draws a border (`--border-default`), a fill (`--bg-glass-dense`) and a shadow, so the message looks like a second card inside the card (`menu-design-edit-empty-360-1.png`). The same finding exists on the dashboard page as `V2-c3e827a1`; fixing the component fixes both.

**3. Two empty white bars under the "ביצועים" heading (V2-b69e23b9, medium) — not a defect in the app; a stub artifact.** In the sweep's "empty" state `BusinessStats` is answered with `[]` too. `BusinessPerformanceComponent` then has `stats_() === []` (not `null`, so the section renders), `stats.funnel` is `undefined`, and `isEmpty()` throws on `stats.funnel.every(…)` while the view is being built, which leaves the two list panels drawn without their content. The real server always sends the full object. No code change here; the right fix is the sweep's stub (see Out of Scope and Critical Questions).

**4. "Page shows the dashboard, not the editor" (V7-452c10a5, medium) — a false reading**, explained above. Nothing to change in code; a card below checks the real editor.

## Goals & Success Criteria

Goal: the dashboard's recipe/dish counts can never show `NaN`; the opening-details banner reads as one card with its message directly in it; and a person has looked at the menu design editor itself.
Source findings: see Source ([styleqa-main-2026-12-23-all.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\styleqa-main-2026-12-23-all.md)).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/http-storage.adapter.spec.ts` passes. New cases (module on, `HttpTestingController`): `count('recipes')` flushed with `{ count: 7 }` resolves `7`; flushed with `[]` rejects; flushed with `{}` rejects; flushed with `{ count: 'x' }` rejects; flushed with `{ count: null }` rejects; `count('recipes', 'unapproved')` flushed with `{ count: 0 }` resolves `0` and the request URL ends with `/count?filter=unapproved`; and the sum the dashboard makes, `(await count('recipes')) + (await count('dishes'))` with both flushed `{ count: 2 }`, is `4` (a `NaN` check: `Number.isNaN` is false for every resolved value).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/dashboard/components/opening-details-banner/opening-details-banner.component.spec.ts` passes. New case (real styles of `src/styles.scss`): the `.opening-banner__main` button has computed `background-color` `rgba(0, 0, 0, 0)`, `border-top-width` `0px`, `box-shadow` `none`, and the banner's own `.c-glass-panel` section keeps its border and shadow.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Dashboard (`/dashboard`), 360 px and 1440 px · as the business owner with the opening details not yet answered, look at the card "חסרים פרטי פתיחה של העסק" · the icon, the title, the line "מלאו כמה מספרים על העסק לפני foodCo כדי שנשווה אותם לביצועים שלכם." sit directly on the card with no second white box around them; the buttons "מלא פרטי פתיחה" and "דלג" are unchanged; click the title line · Settings opens on the opening details as before.
- [human] Dashboard (`/dashboard`), 360 px · look at the four number cards "סה"כ מוצרים", "סה"כ מתכונים/מנות", "מלאי נמוך", "מתכונים/מנות לא מאושרים" · each shows a number (0 or more), never the letters NaN.
- [human] Menu design editor (`/menu-design/new`), 360 px and 1440 px · SETUP: the business must have the "עיצוב תפריט" module on (platform admin → the business's modules); without it the page sends you to the dashboard with the red notice "הדף הזה לא פתוח בעסק שלך. לפתיחה פנו לצוות FoodVibe.", which is correct · the page title is "עיצוב חדש", the field "שם העיצוב" is there with the menu designer below it, and the buttons "ביטול" and "שמירה" are at the bottom; look at it once for anything that looks broken and report it as a new finding.

Re-checked by (Phase 3, run by the loop, not the builder): the loop's Style QA visual review on `dashboard` for V2-c3e827a1 and on `menu-design-edit` for V2-090c8fa4, V2-584aa0c1, V2-9309df2b, V2-2fead650; V2-b69e23b9 and V7-452c10a5 stay open until the sweep's module and empty-state stubs are fixed (see Critical Questions), and are answered by the cards above.

## Execution Mode
- Parallel: yes — shares no file with plan 984 (`src/app/pages/report/`). Plan 972's dashboard-overview files are not touched; its tiles are merged on main.
- Concurrent plans: 984.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/services/http-storage.adapter.ts
src/app/core/services/http-storage.adapter.spec.ts
src/app/pages/dashboard/components/opening-details-banner/opening-details-banner.component.scss
src/app/pages/dashboard/components/opening-details-banner/opening-details-banner.component.spec.ts
src/app/core/services/async-storage.service.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — a client service rejects a reply that breaks the count contract (the server route is not touched and keeps answering `{ count }`), and one component stylesheet loses a border; no route, schema, permission or tenancy rule changes, and the module gate stays exactly as it is.
- INV-6: preserves — the glob `src/app/**/*ai*` matches only the letters "ai" inside the folder name `opening-details-banner`; no model call is added or changed and the browser makes none.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the count check is a few lines inside the existing `HttpStorageAdapter.count`, and the banner rule extends the existing override `.opening-banner__main.c-btn-ghost`. uses: `.c-glass-panel`, `.c-btn-ghost`, `--space-3`, `--color-text-main`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — exception — why: no `@media` width is added or changed
- hints-in-tooltips — exception — why: no hint or tooltip is added or changed
- dropdown-opens-down — exception — why: no dropdown is touched
- unsaved-changes-on-leave — exception — why: no form logic, route or guard changes
- empty-state-on-list — exception — why: no list or empty state is touched
- unit-dropdown-add — exception — why: no unit dropdown is touched
- app-list-container — exception — why: no list page is touched
- row-action-icons — exception — why: no list row action is touched
- house-keyboard-focus — exception — why: the banner's message button stays a button with the global focus ring; only its fill, border and shadow are removed
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-tooltip — exception — why: no hint or tooltip is touched
- house-scroll — exception — why: no scroll area is touched
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: no screen loads differently; a count reply without a number fails like a 401 or 500 does today, and the tile keeps the 0 it starts with
- leave-and-return — exception — why: no page sends the user to another page to act; the banner's open button already navigates and is not changed
- house-column-carousel — exception — why: no list drawn as a table is touched

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef opening the dashboard, I want every number card to show a number so that I never wonder whether the page is broken.
- As an owner who has not filled in the opening details, I want the reminder to be one clean card so that it looks like the other cards.

## Functional Requirements

### Must Have (P0)
- [ ] `HttpStorageAdapter.count()` keeps its module gate (`moduleOff_` → `0`) and its URL, but reads the reply as `unknown`: it returns the number only when `typeof body.count === 'number' && Number.isFinite(body.count)`, and otherwise throws `new Error('count reply has no number')` (the same way a failed request rejects). The signature and the callers (`AsyncStorageService.count`, `RecipeDataService.getCount`, `DishDataService.getCount`) are unchanged.
- [ ] The opening-details banner's message button loses its second box: in the unlayered rule `.opening-banner__main.c-btn-ghost` add `background: transparent`, `border: 0`, `box-shadow: none`, `backdrop-filter: none`, `padding-inline: 0`, `padding-block: 0`, and `&:hover { background: transparent; transform: none }`, so the icon and the text sit directly on the card; the card (`.c-glass-panel`), the two action buttons, the click target and the data-testids are unchanged.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-board — dashboard (the opening-details banner is a card of the overview page; its message sits directly in the card)
- Page recipe: recipe-form — menu-design-edit (no frame change; the page is only looked at, a card checks it with the module on)
- RTL: logical properties only; the banner keeps its RTL order (icon at the start).
- No dictionary key is added or changed.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Write the adapter cases first and watch the `[]`, `{}`, `{ count: 'x' }` and `{ count: null }` ones fail on today's code (`count('recipes')` resolves `undefined`) — add a `describe('HttpStorageAdapter count (plan 985)')` beside the existing module-gate `describe`, reusing its `TestBed` setup with the `events` module on (`recipes` is not gated; use `HttpTestingController.expectOne((r) => r.url.endsWith('/recipes/count'))`) — `src/app/core/services/http-storage.adapter.spec.ts`
- [x] A2: Check the reply in `count()` — type the `http.get` as `unknown`, read `count` from it, return it only when it is a finite number, otherwise throw as described above; keep the doc comment and add one line: "A reply without a number rejects, so a caller that adds two counts can never show NaN (plan 985)" — `src/app/core/services/http-storage.adapter.ts`
- [x] A3: Add the banner spec case — flat message button (computed background transparent, border width 0, no shadow) with the panel keeping its own border and shadow — written first and seen failing — `src/app/pages/dashboard/components/opening-details-banner/opening-details-banner.component.spec.ts`
- [x] A4: Flatten the banner's message button — extend the existing unlayered `.opening-banner__main.c-btn-ghost` rule and add its `:hover` rule as in P0; keep the comment about why it sits outside the layer — `src/app/pages/dashboard/components/opening-details-banner/opening-details-banner.component.scss`
- [x] A5: Run the two specs, `pnpm run build`, and the log query; note in Execution Notes that no other caller of `count()` exists besides `AsyncStorageService.count` (checked with `grep -rn "\.count(" src/app --include=*.ts`) — no file

## Technical Considerations
- Dependencies: `HttpStorageAdapter.count` is reached only through `AsyncStorageService.count`, used by `RecipeDataService.getCount` and `DishDataService.getCount` (the dashboard's two sums). The dashboard's constructor starts these with `void Promise.all(…).then(…)` and no catch, so a rejected count already ends as an unhandled rejection for a 401 or 500 today; this plan adds one more way to get there and leaves the tile at its starting 0.
- New files needed: none.
- Model changes: none.
- Backend / API: none (the route keeps answering `{ count }`).
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query Done-when item present; no `.c-*` class defined in a component stylesheet; logical properties and tokens only; no dictionary key.

## Out of Scope
- The Style QA sweep's own gaps, which produced the false readings: it signs in as a business without the `menu_design` module (pages behind a closed module are measured as the dashboard), and its "empty" state answers every non-id GET, including `/count` and the dashboard stats, with `[]`. Fixing them touches `scripts/styleqa/sweep.mjs`, `scripts/styleqa/probe.mjs` and the sign-in seeding, which another plan owns (`PHONE_MAX`). See Critical Questions.
- The tap-target findings of the dashboard's cards (`P1-836440f2` skip button 37×27, `P1-4f2c435a` and `P1-860e0319` setup checklist) — they sit in the "shared components — fix once" table and are the dashboard tap-target plan's.
- The notice that covers the top bar (`V6-3a3025ee`, `V4-5ea0397e`) — plan 971.
- Hardening `BusinessPerformanceComponent` against a malformed stats reply — the real server never sends one.
- The menu design editor's own look: no real finding exists until the Human has looked at it with the module on.

## Critical Questions
- Q: Is the "page shows the dashboard" a redirect bug? A: no — decided by Planner: it is `moduleGuard(['menu_design'])` and the module is off for the Style QA business; the red notice on the screenshots is the guard's message.
- Q: Should the sweep's QA business get the `menu_design` module (and the other off-by-default modules `dish_analysis`, `monthly_plan`, `tables`) and its empty state stub only real list requests, so these pages are measured as themselves? A: for the Human (recommended: yes, in one separate Style QA tooling plan that also compares the final URL with the route and reports a redirect; do not do it inside plan 985 so the scopes stay apart).
- Q: When a count reply is malformed, reject or return 0? A: decided by Planner (recommended): reject — a silent 0 would hide a server fault; the tile keeps its starting 0 either way.

## Execution Notes
- Human 2026-12-23 (Planner review, "go with recommendations"): a count reply without a number is rejected (the tile keeps 0); the opening-details banner flattening lives in this plan only (moved out of 989).
- Human 2026-12-23 (Planner review, "go with recommendations"): Style QA seeding of off-by-default modules and redirect reporting goes to plan 996.
- behaviour: a count reply without a finite number rejects (like a failed request) instead of returning `undefined`.
- behaviour: the banner's message button has no box of its own; its click target and hover lift are removed, the cursor and focus ring stay.
- behaviour: the two white bars under "ביצועים" (V2-b69e23b9) and the "dashboard not the editor" reading (V7-452c10a5) get no code change: stub artifact and a working module guard.
- size: 4 files.
- Overlap: plan 972 (merged) touched `dashboard-overview` html, scss and spec only; no file here. Plan 984 touches `src/app/pages/report/`. Plan 971 (notice) touches the user-message notice, not these files.
- cause note: Caused-by unknown — found by Style QA, not by a card.
- evidence: ng test (adapter spec + banner spec) → exit 0, 18 SUCCESS; pnpm run build → exit 0; log-query → SKIP no database.
- A5: grep of non-spec `.count(` callers: only async-storage.service.ts:117 → http adapter; dish-data.service.ts:29 and recipe-data.service.ts:29 call AsyncStorageService.count. No other caller.
- whole-suite checks (override-check, lint:icons, breadcrumbs-check, plan-ledger-check, lint, test:ci) left to the gate.
