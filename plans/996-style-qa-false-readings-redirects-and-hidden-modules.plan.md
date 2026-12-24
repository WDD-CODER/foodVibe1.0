# Plan 996 — Style QA stops three false readings, reports a redirect, answers the empty state with real replies, and sees the pages that start switched off

Status: draft
Track: fix
Depends-on: 993
Caused-by: unknown
Snapshot: 5546796c
Source: Planner review of plans 984–994, 2026-12-23 (Human: go with recommendations)

## Problem Statement

Style QA of 2026-12-23 (52 pages) produced readings that are the checker's own gaps, not defects of the app. Four of them are fixed here, all on the Style QA side (no app code, no server code).

**1. Pages behind a switched-off module are photographed as the dashboard.** `moduleGuard` (`src/app/core/guards/module.guard.ts`) sends a business without the module to `/dashboard` and shows the red notice `module_closed_page`. The modules that are off by default are exactly `MODULE_KEYS` minus `DEFAULT_MODULES` (`shared/schemas/modules-pure.ts`): `consultant_diag`, `dish_analysis`, `monthly_plan`, `menu_design`, `tables`. Routes behind them in `src/app/app.routes.ts`: `menu_design` → `/menu-design`, `/menu-design/new`, `/menu-design/:id`; `tables` → `/frontdesk/floor-plan`; `dish_analysis` → `/restaurant-menu`, `/restaurant-menu/sales`, `/restaurant-menu/sales/import`, `/daily-prep`; `consultant_diag` → `/diagnosis` (`diagnosisGuard`). The Style QA sign-in (`styleqa.signIn` = `scripts/qa/lib/styleqa-sign-in.mjs`) logs the QA user in through `loginQa` (`scripts/qa/lib/qa-login.mjs`, `QA_USER` / `QA_PASS` from `server/.env`) and does not touch the business. The QA business is filled by `npm run seed:qa` (`server/scripts/seed-qa-business.js`), whose `writeBusinessFields` (`server/scripts/lib/demo-pilot-data.js`, constant `PILOT_MODULES = ['monthly_plan', 'dish_analysis']`) switches on only those two, and only on a database where the seed was run. So `menu_design`, `tables` and `consultant_diag` are never on, and on a database that was not seeded `dish_analysis` is off as well. Nothing in the sweep says so (`docs/agent/house-style.md` line 226: "measured as the page it redirects to, with no warning"): findings of `menu-design-edit`, `menu-design`, `floor-plan`, `diagnosis` and `restaurant-menu*` in the 2026-12-23 report are readings of the dashboard (plan 985 explains `menu-design-edit`).

Where the switch can go. The cleanest fix is one line in `server/scripts/lib/demo-pilot-data.js` (`PILOT_MODULES`), but that constant also feeds the pilot demo business (`seed-pilot-demo.js`, `server/test/seed-pilot-demo.test.js`), and it is server code; this plan does not touch it (see Out of Scope and Critical Questions). Instead a small Style QA-side script, `scripts/qa/styleqa-seed-modules.mjs`, adds the five off-by-default modules to the QA user's own business in the **local** database only (dry run by default, `--write` to apply, the same local-only rules as `seed-qa-business.js`: Atlas and `--confirm-host` refused, the database named by `--db`). The server keeps its real gates, so every page then loads its real data.

**`/platform` is left out.** It needs `isPlatformAdmin` (`platformAdminGuard`). The sweep signs in once, as one account, for every page, and the same QA account is used by Code QA, the `[ui]` specs and the orchestrator's checks; making it a platform admin would change what every one of them sees (admin-only controls, the platform entry in the nav, the right to switch any business's modules) and a local-only flag is still a standing admin account in the Human's database. A second account only for this page would need a per-page sign-in, which is a change to the kit-installed sweep. So `/platform` stays unmeasured; part 2 makes that visible instead of silent (a note "opened /platform, landed on /dashboard" in every report).

**2. A redirect is not reported.** `sweep()` opens a route, waits for load, and measures whatever page is there (`scripts/styleqa/sweep.mjs`, after `waitLoaded`). A guard redirect, a lost session (`/welcome`), or an unknown route (`**` → `dashboard`) is measured and screenshotted as if it were the route, and the report attributes its findings to the wrong page. The sweep must compare the final URL with the route it opened (path only, ignoring query and hash), write one note "opened X, landed on Y", and skip measuring and screenshotting that route in that state and width, so the review never sees the wrong page as the route. The page map has no route that the app itself redirects (`redirectTo` sources in `app.routes.ts`: `equipment`, `equipment/list`, `equipment/add`, `equipment/edit/:id`, `command-center`, `''`, `**` — none is in `docs/qa/styleqa-pages.json`), so nothing legitimate is lost.

**3. Three false readings in `scripts/styleqa/probe.mjs`** (ids from plan 992's "not fixed" list):
- **P2 on tab rows** (P2-512146e0, P2-c2db42f6, P2-b8c1cb7f, P2-86d96540 frontdesk-assistant; P2-1d3f9c7b, P2-be310049 par; P2-59b4f29e, P2-d89e56b9 settings; P2-d0c7aeb2 stock-count, `app-list-shell`): `phoneLayout()` counts every `<button>` in a row as an action button. A row of `button.c-chip--tab` (inside `app-scroll-rail`) is one control, and a sideways row is the house answer to many tabs. Human decision 2026-12-23: a tab row is one control.
- **P1 on an absolute hit area** (the column-carousel arrows, P1-949f7a21, P1-d23d48bf, P1-e7f3f002, P1-2d3da7df, P1-4cbe7c17, P1-42c1966b, P1-ac11439e, P1-d63463a0, "24×26px"): plan 980 gave `.cc-arrow--float` a 44 px touch area with an absolute `::before`. `collectPage` records it as `hit` and G5 uses `Math.max(w(e.rect), e.hit?.w)`; `phoneLayout()` reads `w(e.rect)` only.
- **T1 mid-transition colours** (T1-6c4109ee, T1-a85fafee, T1-47c7ee2b on `a.c-chip.c-chip--tab`; T1-da13dafa, `border-color: rgba(15, 118, 110, 0.07)` on `.c-input-wrapper`): `collectPage` reads `getComputedStyle` while `.c-chip--tab` (`transition: color 0.18s, background 0.18s`) and `.c-input-wrapper` (`transition: border-color 0.2s`) are half-way between two token colours. The computed value of a running transition is neither token. The first `getComputedStyle` of a page also starts a transition that was only pending, so the wait must force a style flush first, then finish the running transitions, then read.

**4. The "empty" state answers with the wrong shapes.** `guardDecision` in `sweep.mjs` returns `'empty'` for every API GET whose last path segment is not an id, and `installGuard` answers all of them with `[]`. So `GET /data/recipes/count` gets `[]` (the adapter reads `count` → `undefined`, the dashboard's two sums show `NaN`, plan 985), `GET /stats/business` gets `[]` (`stats.funnel` is `undefined`, the "ביצועים" panels stay empty), and `GET /business` also gets `[]`, which makes `modulesOf` fall back to the default modules, so even with the module on the empty state of a module page redirects. Only the list routes are lists.

## Goals & Success Criteria

Goal: the QA business has every module that is off by default (local database), so module pages are measured as themselves; a route that lands somewhere else is reported and not reviewed as the route; the checker no longer reports tab rows (P2), carousel arrows with a bigger hit area (P1) and half-way transition colours (T1); the empty state answers each request with its real reply shape.
Source findings: see Source (Planner review; the ids are in the Problem Statement and in plans 985 and 992).

Done when:
- [auto] `node --test scripts/test/styleqa-modules.test.mjs` passes. Cases: (1) `STYLEQA_MODULES` equals `MODULE_KEYS` minus `DEFAULT_MODULES` read from `shared/schemas/modules-pure.ts` with a regex (so a new off-by-default module fails the test until it is added); (2) `modulesWith(stored, wanted)` returns the union in `MODULE_KEYS` order, drops `event_logistics` without `events` and `tables` without `frontdesk`, and returns `null` when nothing is missing; (3) `applyModules(db, { userName, write: false })` on an in-memory fake database (`users.findOne`, `businesses.findOne`, `businesses.updateOne`) writes nothing and reports the modules it would set; with `write: true` it sets them and a second call reports "already on"; it throws a plain message when the user, or the user's business, is missing; (4) `parseArgs` refuses `--target=atlas`, `--confirm-host=x`, a missing `--target=local` and a `--db` with a character outside letters, digits, `_` and `-`; (5) nothing it prints contains the user name or any credential value.
- [auto] `node --test scripts/test/styleqa-redirect-note.test.mjs` passes. Cases: `redirectNote('/menu-design/new', 'http://localhost:4200/dashboard', app)` returns `opened /menu-design/new, landed on /dashboard`; the same route with `http://localhost:4200/menu-design/new?tab=a#x` returns `''` (query and hash ignored); a trailing slash on either side returns `''`; a route with its own query (`/dashboard?tab=metadata`) landing on `/dashboard` returns `''`; an encoded id (`/menu-design/a%20b`) compares equal to its decoded landing path; landing on another origin returns a note naming the full landed URL; an unparseable URL returns `''`.
- [auto] `node --test scripts/test/styleqa-empty-replies.test.mjs` passes. Cases: `emptyReply` of `<api>/api/v1/data/recipes/count` and of `…/data/recipes/count?filter=unapproved` is `{ count: 0 }`; of `…/data/recipes`, `…/data/recipes/search?q=a` and `…/data/recipes/trash` is `[]`; of `…/stats/business?period=90` is an object with `period: '90'`, `periodDays: 90`, `hasBaseline: false`, `funnel: []`, `upcoming: []` and zeroed `cards` (the shape of `BusinessStats` in `src/app/core/models/business-stats.model.ts`) — and `period` falls back to `'month'` for a missing or unknown value; of `…/business`, `…/business/setup-status`, `…/stats/report`, `…/data/DICTIONARY_OVERRIDES/global`, `…/data/recipes/<id>` and any path the table does not name is `null`; `guardDecision` still returns `'abort'` for a non-GET, `'continue'` outside the empty state, for a non-API origin and for a page request, and `'empty'` exactly when `emptyReply` is not `null`; `installGuard` on a fake context answers a `count` request with status 200 and body `{"count":0}` and a list request with `[]`, and lets an unnamed route through.
- [auto] `node --test scripts/test/styleqa-false-readings.test.mjs` passes. Cases on `measure()` with recorded fixtures (the helpers of `scripts/test/styleqa-colour-token.test.mjs`): (1) three buttons in one row with `tab: true` give no P2; three plain buttons still give one P2; two tabs and two plain buttons in one row give one P2 counting the two plain ones; a record without a `tab` field behaves as before; (2) a 24×26 interactive record with `hit: { w: 44, h: 44 }` and `phone: true` gives no P1, the same record with `hit: null` gives one P1, and a 20×20 record with `hit: { w: 44, h: 44 }` gives no P1 and no G5 (the box counts as 44×44 everywhere, as G5 does today); (3) `settleTransitions()` run against a stand-in `document` (`body.getBoundingClientRect` called once before the animations are read, `getAnimations` returning two transition stand-ins — an object with a `transitionProperty` string — and one non-transition stand-in) calls `finish()` on both transitions, never on the other, runs at most three passes, and returns how many it finished; it returns 0 and does not throw when `getAnimations` is missing or `finish()` throws; (4) `TAB_ROW_SELECTOR` contains `[role=tablist]`, `[role=tab]` and `.c-chip--tab`; (5) a browser case (Playwright from the project's `node_modules`, `loadDeps(root)` of `sweep.mjs`; the case skips itself with a reason when Chromium is not installed): a page built with `page.setContent` that holds three `button.c-chip--tab` and one `button` with an absolute `::before` hit area, `collectPage({ tabRow: TAB_ROW_SELECTOR })` records `tab: true` on the three chips and `hit` on the button; and a chip whose `color` is changed with a `transition: color 2s` is read as the final colour after `settleTransitions` and as a mid colour without it.
- [auto] `node --test scripts/test/styleqa-phone-max.test.mjs scripts/test/styleqa-clip.test.mjs scripts/test/styleqa-sign-in.test.mjs scripts/test/styleqa-colour-token.test.mjs scripts/test/breakpoints-no-literals.test.mjs` passes (the neighbouring tests that import the same files stay green; `scripts/test/styleqa-phone-max.test.mjs` exists because plan 993 ran first).
- [auto] `node scripts/kit-manifest-check.mjs` → exit 0 (the four test files and the script are classified in `docs/workflow-kit/manifest.json`, tier `project`, action `stay`).
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] The Human's own computer, a PowerShell window in the main folder, with the local database running · type `node scripts/qa/styleqa-seed-modules.mjs --target=local` and press Enter · it ends with a line starting `would set modules:` and listing `menu_design`, `tables`, `dish_analysis`, `monthly_plan`, `consultant_diag` (fewer if some are already on), and says "dry run, nothing written" · type the same command with ` --write` added · it prints `set modules:` with the same list · type the dry-run command again · it prints `already on`. No password or user name is printed in any of the three.
- [human] Menu design editor (`/menu-design/new`), 1440 px, signed in as the QA user in the Human's local app after the `--write` above · the page opens on the title "עיצוב חדש" and the field "שם העיצוב", and does not send you to the dashboard with the red notice "הדף הזה לא פתוח בעסק שלך. לפתיחה פנו לצוות FoodVibe.".

Re-checked by (Phase 3, run by the loop, not the builder): after the loop runs the seed command once on the Style QA database (`node scripts/qa/styleqa-seed-modules.mjs --target=local --write`), the next Style QA run — `menu-design`, `menu-design-edit`, `floor-plan`, `restaurant-menu`, `diagnosis` and `daily-prep` have findings of their own pages (and no redirect note); the one redirect note left is `/platform`; the P2 ids on tab rows (P2-512146e0, P2-c2db42f6, P2-b8c1cb7f, P2-86d96540, P2-1d3f9c7b, P2-be310049, P2-59b4f29e, P2-d89e56b9, P2-d0c7aeb2), the carousel-arrow P1 ids (P1-949f7a21, P1-d23d48bf, P1-e7f3f002, P1-2d3da7df, P1-4cbe7c17, P1-42c1966b, P1-ac11439e, P1-d63463a0) and the T1 ids (T1-6c4109ee, T1-a85fafee, T1-47c7ee2b, T1-da13dafa) are gone; V2-b69e23b9 (two empty bars under "ביצועים") is gone.

## Execution Mode
- Parallel: no — runs after 993, which changes `PHONE_MAX` in `scripts/styleqa/probe.mjs`; this plan edits the same file after it. 993 itself runs after 989, so the three plans that append to `docs/workflow-kit/manifest.json` (989, 993, 996) are applied in that order; this plan appends its five entries after the `scripts/test/styleqa-phone-max.test.mjs` entry. No other plan of 984–994 touches `scripts/`.
- Concurrent plans: none of 984–992 and 994 share a file with this plan (they are app code); 993 must be merged first.
- Isolated DB: no
- No stored-data change in the product. The one new script writes the QA business's `modules` in the local database only, when the Human or the loop runs it with `--write`.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
scripts/styleqa/probe.mjs
scripts/styleqa/sweep.mjs
scripts/qa/styleqa-seed-modules.mjs
scripts/test/styleqa-modules.test.mjs
scripts/test/styleqa-redirect-note.test.mjs
scripts/test/styleqa-empty-replies.test.mjs
scripts/test/styleqa-false-readings.test.mjs
scripts/test/styleqa-phone-max.test.mjs
scripts/test/styleqa-clip.test.mjs
scripts/test/styleqa-sign-in.test.mjs
scripts/test/styleqa-colour-token.test.mjs
scripts/test/breakpoints-no-literals.test.mjs
docs/workflow-kit/manifest.json
src/app/pages/recipe-book/components/menu-import/menu-import.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is two FoodVibe override copies of the Style QA checker (`kit.config.json` `overrides`: `probe.mjs`, `sweep.mjs`, reasons "plans 817, 821"), one new local-only dev script beside the existing QA tools, four script tests and the kit manifest; no app code, route, schema, permission or tenancy rule is touched, the server's module gates stay as they are, and the script can write only the QA user's own business in the local database.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class (no `src/` file). The seed script reuses `qaCredential` from `scripts/qa/lib/qa-login.mjs`, and `loadServerEnv` / `mongoUri` of `server/utils/db-target.js` (the local-only guard `seed-qa-business.js` uses) and follows that script's argument rules. The tests follow `scripts/test/styleqa-colour-token.test.mjs` (fixtures for `measure`) and `scripts/test/styleqa-clip.test.mjs` (imports from `scripts/styleqa/sweep.mjs`). uses: `PHONE_TAP`, `MIN_TAP`, `hit` of the probe record; `MODULE_KEYS`, `DEFAULT_MODULES` (read, not imported, from `shared/schemas/modules-pure.ts`).

## Adopt Check
- none — why: no rung-4 row and no package.json change; Playwright is already the project's own dev dependency.

## Defaults

- one-breakpoint-set — exception — why: no `@media` width is added; the phone limit is plan 993's constant and is only read here
- hints-in-tooltips — exception — why: no screen, hint or control is changed
- dropdown-opens-down — exception — why: no dropdown is touched
- unsaved-changes-on-leave — exception — why: no form logic, route or guard changes
- empty-state-on-list — exception — why: no list or empty state of the app is touched; only the sweep's stand-in answers for its "empty" state change
- unit-dropdown-add — exception — why: no unit dropdown is touched
- app-list-container — exception — why: no list page is touched
- row-action-icons — exception — why: no list row action is touched
- house-keyboard-focus — exception — why: no control is touched
- disabled-explains-why — exception — why: no control is disabled or enabled
- house-tooltip — exception — why: no hint or tooltip is touched
- house-scroll — exception — why: no scroll area is touched
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: no screen loads data differently; only the sweep's stand-in replies change shape
- house-column-carousel — exception — why: no list, column or column carousel is touched; P1 only starts to count the carousel arrows' existing hit area
- house-sideways-row — exception — why: no sideways row is touched; P2 only stops counting its tabs as actions
- leave-and-return — exception — why: no app page or navigation changes; only the Style QA scripts note a redirect
- loader-centered — exception — why: no loader is touched; only the Style QA scripts

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As the Human reading a Style QA report, I want every page measured as itself, and told when it could not be, so that I am not sent to fix readings of another page.
- As the Human, I want tab rows, big hit areas and half-way colours not reported as defects so that the report holds real findings.

## Functional Requirements

### Must Have (P0)
- [ ] `scripts/qa/styleqa-seed-modules.mjs` (Node built-ins and the project's own server utilities only): exports `STYLEQA_MODULES = ['menu_design', 'tables', 'dish_analysis', 'monthly_plan', 'consultant_diag']` with a comment naming `MODULE_KEYS` minus `DEFAULT_MODULES` and the test that keeps them equal; `MODULE_ORDER` (the order of `MODULE_KEYS`); `modulesWith(stored, wanted)` (union in `MODULE_ORDER`, drops `event_logistics` without `events` and `tables` without `frontdesk` as `modulesOf` does, `stored` missing means the four defaults, returns `null` when the result equals what is stored); `parseArgs(argv)` (same rules as `seed-qa-business.js`: `--write`, `--target=local` required, `--target=atlas` and `--confirm-host…` refused, `--db=<letters, digits, _ -)`); `applyModules(db, { userName, write })` (finds the user by `name` or `email` with `removedAt: null`, reads `businessId`, sets only `modules`, prints `would set modules: …` / `set modules: …` / `already on`, never prints the user name or a credential); and a `main()` that runs only when the file is the entry point, loads the server's local env with `loadServerEnv('local')`, reads the user with `qaCredential('QA_USER')`, opens `mongoUri('local')` with mongoose's `MongoClient` resolved from `server/package.json` and closes it.
- [ ] `scripts/styleqa/sweep.mjs`: export `redirectNote(route, finalUrl, app)` (pure: path of the route and path of the final URL, query and hash dropped, one trailing slash dropped, percent-encoding decoded; `''` when equal, else `opened <route path>, landed on <final path>`; another origin → the full final URL). In `sweep()`, right after `waitLoaded` and before the declared steps, when `redirectNote` is not `''`: add `redirect: <slug> <note>` to `notes` once, close the page (the existing `finally`), and `continue` — no measuring, no axe, no screenshots, no findings for that route, state and width.
- [ ] `scripts/styleqa/sweep.mjs`: export `emptyReply(url, apiOrigin)` → the reply body or `null`, with exactly the table of the empty-replies test (`/data/<type>/count` → `{ count: 0 }`; `/data/<type>`, `/data/<type>/search`, `/data/<type>/trash` → `[]`; `/stats/business` → the zeroed `BusinessStats` echoing `period` (`month` 30 days, `90` 90 days, `all` 0, anything else `month`)). `guardDecision` returns `'empty'` only when `emptyReply` is not `null`; `installGuard` fulfils with `JSON.stringify(emptyReply(...))`. Every other request in the empty state goes to the real server.
- [ ] `scripts/styleqa/probe.mjs`: `phoneLayout()` — (a) P1 and the "already G5's" guard use `W = Math.max(w(e.rect), e.hit?.w ?? 0)` and `H = Math.max(h(e.rect), e.hit?.h ?? 0)` like `g5()`; (b) the P2 row grouping skips a record with `e.tab === true`.
- [ ] `scripts/styleqa/probe.mjs`: export `TAB_ROW_SELECTOR = '[role=tablist], [role=tab], .c-chip--tab'`; `collectPage(opts)` adds `tab: !!(opts.tabRow && e.closest(opts.tabRow))` to every element record (and the header comment of the record lists `tab`); export `async function settleTransitions()` (self-contained, runs inside the page): up to three passes of `document.body.getBoundingClientRect()` (forces the style flush that starts pending transitions), `document.getAnimations()` filtered to transitions (`typeof a.transitionProperty === 'string'`), `finish()` on each inside `try`, then `await new Promise(r => setTimeout(r, 0))`; stops when a pass finds none; returns the number finished; returns 0 when `getAnimations` is missing. Running CSS animations that are not transitions (spinners) are not touched.
- [ ] `scripts/styleqa/sweep.mjs`: before `collectPage`, `await pg.evaluate(settleTransitions)` (after the declared steps), and `pg.evaluate(collectPage, { tokenPrefixes, tabRow: TAB_ROW_SELECTOR })`; import both names from `./probe.mjs`.
- [ ] `docs/workflow-kit/manifest.json`: five entries after the `scripts/test/styleqa-phone-max.test.mjs` entry — `scripts/qa/styleqa-seed-modules.mjs` (notes: "FoodVibe Style QA: switches on the off-by-default modules of the QA business in the local database."), `scripts/test/styleqa-modules.test.mjs`, `scripts/test/styleqa-redirect-note.test.mjs`, `scripts/test/styleqa-empty-replies.test.mjs`, `scripts/test/styleqa-false-readings.test.mjs` — each `"tier": "project", "action": "stay", "params": []`, with `refs` naming the file(s) it tests (`scripts/qa/styleqa-seed-modules.mjs`; `scripts/styleqa/sweep.mjs`; `scripts/styleqa/sweep.mjs`; `scripts/styleqa/probe.mjs`).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or reframed; this plan changes the Style QA checker, one dev script and script tests.
- No dictionary key is added.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Read before changing — `grep -n "PHONE_MAX\|phoneLayout\|collectPage" scripts/styleqa/*.mjs` (plan 993 has already set `PHONE_MAX = 599`); confirm `docs/qa/styleqa-pages.json` has no route the app redirects (`grep -n "redirectTo" src/app/app.routes.ts` against the map; the Problem Statement lists the sources); `grep -n "route.fulfill\|guardDecision" scripts/styleqa/*.mjs` to confirm `shot.mjs` is the only other user of `installGuard` and passes `{ empty: false }`; write the findings in Execution Notes — no file
- [x] A2: Write the four tests first and watch them fail on today's code (`styleqa-false-readings` on P2/P1/`settleTransitions`, `styleqa-empty-replies` on `emptyReply`, `styleqa-redirect-note` on `redirectNote`, `styleqa-modules` on the missing script) — `scripts/test/styleqa-false-readings.test.mjs`, `scripts/test/styleqa-empty-replies.test.mjs`, `scripts/test/styleqa-redirect-note.test.mjs`, `scripts/test/styleqa-modules.test.mjs`
- [x] A3: P1 counts the hit area, P2 skips tab rows, `tab` in the element record, `TAB_ROW_SELECTOR`, `settleTransitions` — `scripts/styleqa/probe.mjs`
- [x] A4: `redirectNote` and the skip in `sweep()`; `emptyReply`, `guardDecision` and `installGuard`; call `settleTransitions` and pass `tabRow` to `collectPage`; update the `import` line in the header comment — `scripts/styleqa/sweep.mjs`
- [x] A5: The seed script — `scripts/qa/styleqa-seed-modules.mjs` as in the Must Have list; keep `main()` unreachable on import so the test can import the pure parts
- [x] A6: Classify the five new files — add the manifest entries, run `node scripts/kit-manifest-check.mjs` — `docs/workflow-kit/manifest.json`
- [x] A7: Run the four new tests, the five neighbouring tests and the log query; write in Execution Notes whether the browser case of `scripts/test/styleqa-false-readings.test.mjs` ran or skipped (and why) — no file

## Technical Considerations
- Dependencies: `probe.mjs` and `sweep.mjs` are FoodVibe override copies (`kit.config.json` `overrides`, "plans 817, 821"), so editing them here needs no kit release. The other files of `scripts/styleqa/` (`run.mjs`, `pages.mjs`, `report.mjs`, `merge.mjs`, `queue.mjs`, `config.mjs`, `findings.mjs`, `static-checks.mjs`, `breakpoints.mjs`, `shot.mjs`, `layout-draft.mjs`) are kit-installed and are not edited: `run.mjs` already prints every note as a `STYLEQA:` line and `report.mjs` lists notes, so the redirect note reaches the report with no change. `scripts/qa/lib/styleqa-sign-in.mjs` and `qa-login.mjs` are FoodVibe's own and stay unchanged (the sign-in does not need to know about modules; the module switch is a database step).
- Behaviour of a skipped route: the page's earlier findings for that state are not re-found, so the finding store marks them `gone`; the note says why. A page that redirects in every state and width has no findings in the report.
- The seed script writes `businesses.modules` only; the server reads the business on every request (no cache in `server/services/business.js`), and the app reads it on page load, so no restart is needed.
- `consultant_diag` on the QA business also shows the diagnosis entry and the client-switch area to that user in every other QA check (Code QA, `[ui]` specs); it changes no data.
- New files needed: `scripts/qa/styleqa-seed-modules.mjs`, `scripts/test/styleqa-modules.test.mjs`, `scripts/test/styleqa-redirect-note.test.mjs`, `scripts/test/styleqa-empty-replies.test.mjs`, `scripts/test/styleqa-false-readings.test.mjs`.
- Model changes: none.
- Backend / API: none (no server file changes).
- Auth and validation: none (the script reads the QA credential through `qaCredential` and never prints it).
- Security surface: a new local-only script that writes one field of one business; refuses Atlas and `--confirm-host`; dry run unless `--write`; touches no `server/` file and no path of `security.sensitivePaths`.
- Data / migration: none.
- Project checks: log-query Done-when item present; every new test file is in the manifest (tier project, action stay); no `src/` file changes, so no `.c-*`, dictionary or logical-property rule applies.

## Out of Scope
- `/platform`: stays unmeasured (needs a platform admin; see Problem Statement). Every report carries the note "opened /platform, landed on /dashboard".
- Changing the QA seed in `server/scripts/lib/demo-pilot-data.js` / `server/scripts/seed-qa-business.js` so `npm run seed:qa` switches the three missing modules on itself. Needed for that: `PILOT_MODULES` split into the pilot's list and the QA list, and the same in `server/test/seed-pilot-demo.test.js`. Server code and the pilot demo, so a Planner decision; until then the script of this plan is the one step.
- Kit requests (worded generically, for the kit repository; the Human decides, `kit-feedback`): (1) "The Style QA sweep should compare the final URL with the route it opened and report a redirect." (2) "The Style QA sweep's `empty` state should answer only requests whose reply shape it knows, with that shape (`{ count: 0 }`, `[]`, the zeroed stats object), instead of `[]` for every request." (3) "The probe's P1 should count an absolute `::before`/`::after` hit area as G5 does, P2 should skip a row of tab controls, and colour checks should settle running transitions before reading." The FoodVibe copies carry the change until the kit does.
- The row-level P1 readings inside a row that is itself the tap target (P1-7f79c017, P1-a3d8316b, P1-e5e147de, P1-69a81268) and T1-60e13889 (a data colour from the user's labels): not checker gaps this plan can close without a rule about "what is a row"; left as in plan 992.
- The star rating's P2 exception (decided 2026-12-23 and recorded in the plan that owns `app-rating-stars`).
- The page map `docs/qa/styleqa-pages.json` and the page docs (`docs/agent/house-style.md` line 226 says "no warning"; it becomes out of date when this plan lands — a Planner follow-up, not edited here).
- Any change to which widths Style QA visits, or to the phone limit (plan 993).

## Critical Questions
- Q: Switch the modules on in the database with a Style QA-side script, or stub the business reply in the sweep? A: decided by Planner (recommended): the database script — the server's real gates (`MODULE_OF_TYPE`, `requireModule`, `requireHomeModule`) stay in force, so a stubbed client-side module list would leave `/menu-design` etc. answering 403 and show error states, not the pages.
- Q: Put the same switch in the QA seed (`PILOT_MODULES`) instead? A: for the Human — recommended: not now; it is server code shared with the pilot demo; revisit when the next kit/seed round opens (see Out of Scope).
- Q: Make the QA account a platform admin so `/platform` is measured? A: decided by Planner (recommended): no — one shared account for Code QA, `[ui]` specs and Style QA; a standing admin flag is not worth one page. The page is reported as a redirect on every run.
- Q: The empty state — keep `[]` for routes whose shape is unknown? A: decided by Planner (recommended): no; unknown routes get the real server reply, because a wrong shape is what produced the NaN and the empty bars. The "empty" state therefore shows the QA business's own data on pages whose lists do not come from `/data/<type>` (team, notifications, conversations, waste, prep sheets); named shapes can be added to `emptyReply` one by one when a page needs them.
- Q: On a redirect, skip the page (no findings, no screenshots) or keep measuring and only add the note? A: decided by Planner (recommended): skip, so the review never sees the landing page as the route (Planner review 2026-12-23).

## Execution Notes
- behaviour (Planner, 2026-12-23, recommended answers; the Human grades them): in the empty state a route with no known reply shape goes to the real server; `consultant_diag` is switched on for the QA business; the Playwright-based probe test skips without Chromium and the builder writes in Execution Notes whether it ran.
- Human 2026-12-23 (Planner review, "go with recommendations"): Style QA seeding of off-by-default modules, redirect reporting, and the checker's false readings (tab-row P2, `::before` hit areas in P1, mid-transition colours in T1) are this plan; a tab row is one control.
- behaviour: a route that lands on another path is reported once as "opened X, landed on Y" and is neither measured nor screenshotted for that state and width.
- behaviour: the sweep's "empty" state answers only `/data/<type>`, `/data/<type>/search|trash` (`[]`), `/data/<type>/count` (`{ count: 0 }`) and `/stats/business` (zeroed stats); every other request reaches the real server.
- behaviour: P2 skips buttons that sit in `[role=tablist]`, are `[role=tab]` or carry `.c-chip--tab`; P1 reads a control's size as the larger of its box and its absolute `::before`/`::after` hit area; T1 reads colours after running transitions are finished.
- behaviour: the QA business gets all five off-by-default modules (local database, by the new script, run by the Human or the loop); the server's seeds are unchanged.
- size: 8 files (5 new).
- Overlap: 993 (same file `probe.mjs`, and the manifest) runs first; 989 (manifest) runs before 993. Plans 984–992 and 994 touch app files only.
- cause note: Caused-by unknown — the gaps date from the first Style QA sweep (plans 817, 821) and the module guard (plans 620, 765, 932); no plan is proven to have caused them.
- A1: `PHONE_MAX = 599` already set by 993; no route in `docs/qa/styleqa-pages.json` is one the app redirects (`/command-center` is only in its excluded list); `shot.mjs` is the only other user of `installGuard` and passes `{ empty: false }`.
- A2: the four new tests failed on the unchanged code (missing exports, missing script), then `node --test` over the four -> exit 0, pass 19, fail 0. The browser case of `styleqa-false-readings` ran (Chromium installed), it did not skip.
- A6: `node scripts/kit-manifest-check.mjs` -> exit 0, `534 classified, 0 unclassified`.
- A7 (open): `node --test` over the five neighbouring tests -> exit 1, pass 22, fail 1; `scripts/test/code-qa-findings.test.mjs` -> exit 0; `node scripts/log-query.mjs --since=plan-start --level=error` -> exit 0, `SKIP: no database configured`.
- blocker: `breakpoints-no-literals` fails on `src/app/pages/recipe-book/components/menu-import/menu-import.component.spec.ts:139` (`window.matchMedia('(min-width: 1024px)')`, added on the run branch by plan 1001, commit cb96ce50). The file is outside this scope. Fix: import `DESKTOP_QUERY` from `../../../../core/utils/breakpoints` and pass it to `matchMedia`.
- A7 (closed, after the answer to ask 996-1): line 139 of menu-import.component.spec.ts now uses DESKTOP_QUERY; the five neighbouring tests -> exit 0, pass 23, fail 0; the four new tests -> exit 0 (5, 3, 5, 6 passed); the browser case ran (skipped 0); ng test --include menu-import.component.spec.ts -> exit 0, 23 SUCCESS; log query -> SKIP: no database configured. The blocker above is settled.
