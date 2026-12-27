# Plan 971 — A red notice no longer covers the page header and title on a phone

Status: done
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 3cd25d87
Source: Style QA run 4 (2026-12-19), FINAL/styleqa-run4.md (V6-f47292db)

## Problem Statement

Style QA run 4 found one `high` finding on restaurant-menu at 360 px (screenshot
`.claude/styleqa/screens/restaurant-menu-default-360-1.png`): "Solid red notice covers the page header at phone width — expected: a notice
that leaves the title and header controls readable; actual: a large red block hides the top bar and the dashboard title, leaving only a
partly clipped location chip".

The screenshot shows the cause. The page redirected to the dashboard and raised the error notice "הדף הזה לא פתוח בעסק שלך. לפתיחה פנו לצוות
FoodVibe." (`module_closed_page`). That notice is the app's one message box `app-user-msg` (`src/app/core/components/user-msg/`), drawn as
`.user-msg` with `position: fixed; inset-block-start: calc(env(safe-area-inset-top, 0px) + var(--space-4))`, 16rem wide, in solid
`var(--color-danger)` for an error. At the top of a phone there is no top bar, only the page header (title + business chip), so the box sits
on exactly that. On a tablet and a desktop the same top position lies over the top bar (3.875rem high) at its inline-end corner. Every page
raises its messages through this one box (`UserMsgService`), so the fix is made once in its stylesheet.

## Goals & Success Criteria

Goal: a notice (error, warning, success, with or without an undo button) never sits over the page header or the top bar, on any page; on a phone it
appears at the bottom of the screen above the tab bar, on a tablet and a desktop it appears just under the top bar.
Source finding: V6-f47292db ([styleqa-run4.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\styleqa-run4.md), restaurant-menu, default, 360).

Done when:
- [auto] `node --test scripts/test/style-971.test.mjs` passes. The new test reads `src/app/core/components/user-msg/user-msg.component.scss` and asserts: the base `.user-msg` rule no longer uses `inset-block-start: calc(env(safe-area-inset-top, 0px) + var(--space-4))` and instead starts below the top bar (`var(--topnav-h)` plus a `--space-*` gap); inside the phone media block (`$break-phone-max`) the rule uses `inset-block-end` that includes `var(--tabbar-h)` and `env(safe-area-inset-bottom` and an `inset-inline` pair (so the box spans the phone width), and sets no `inset-block-start`; no physical `top`, `left`, `right` or `bottom` property appears in the file.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/components/user-msg/user-msg.component.spec.ts` passes (the existing cases stay green: error class, undo button, click closes; one new case: the box still renders its text and the undo button when `msg.type` is `error`).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Phone width (360), any business where the restaurant menu is not opened, open `/restaurant-menu` · look at the screen while the red notice shows · the page title "לוח בקרה" and the business chip stay readable at the top; the red notice sits at the bottom, above the tab bar, with the text "הדף הזה לא פתוח בעסק שלך. לפתיחה פנו לצוות FoodVibe."; tapping it closes it.
- [human] Phone width (360), product form (`/inventory/add`) · press save with the name empty · the red error notice sits at the bottom above the tab bar, not over the page header, and does not hide the floating flame button's menu or the tab bar.
- [human] Desktop width (1440), the same product form · press save with the name empty · the red notice shows just under the white top bar, at its corner, and the top bar (brand, user chip, tabs) stays fully visible.

Re-checked by: the loop's styleqa run on restaurant-menu, dashboard (finding V6-f47292db gone), and the Human's cards above.

## Execution Mode
- Parallel: yes — shares no file with plans 970, 972, 973 (970 edits the top bar, not `user-msg`).
- Concurrent plans: 970, 972, 973.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/components/user-msg/user-msg.component.scss
src/app/core/components/user-msg/user-msg.component.spec.ts
scripts/test/style-971.test.mjs
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is one component stylesheet, its spec and one source-reading test; no server route, schema, permission or tenancy rule is touched.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the fix moves the existing `.user-msg` box (family `feedback`, `docs/brain/component-families.md`). uses: `--topnav-h`, `--tabbar-h`, `--space-3`, `--space-4`, `$break-phone-max` (no new class, no new token).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: the phone rule uses the shared `$break-phone-max` from `src/app/core/styles/_breakpoints.scss` (`@use '../../styles/breakpoints' as *;`), no typed width.
- loading-and-error-states — exception — why: no screen loads data here; the error notice is the shared message box (`UserMsgService` → `app-user-msg`) and only its place on screen changes (the 360 and 1440 cards show it)
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-tooltip — exception — why: no hint or tooltip is touched
- house-keyboard-focus — exception — why: the box keeps its own markup; no focus behaviour changes
- house-scroll — exception — why: the box does not scroll
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef on my phone, I want an error message to appear where it does not hide the page title and the buttons at the top so that I can read the title and the message together.
- As a chef at the desk, I want the message under the white top bar so that the bar's tabs and my user chip stay visible.

## Functional Requirements

### Must Have (P0)
- [ ] On a phone (up to `$break-phone-max`) `.user-msg` is anchored to the bottom: `inset-block-end: calc(var(--tabbar-h) + env(safe-area-inset-bottom, 0px) + var(--space-3))`, `inset-inline: var(--space-4)`, full width of the phone minus the gutters (`inline-size: auto`, `max-inline-size` removed or kept at 100%), and has no `inset-block-start`.
- [ ] From a tablet up (`min-width: $break-tablet-min`) `.user-msg` keeps its 16rem box at the inline-end corner but starts under the top bar: `inset-block-start: calc(var(--topnav-h) + var(--space-3))` (the bar is 3.875rem; `--topnav-h` is 3.5rem, so the gap is never smaller than `--space-3` + 0.375rem).
- [ ] The box keeps its z-index (9999), colours, text, undo button and close-on-click.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or reframed: the one global message box changes place; it belongs to no page recipe (the recipes in `docs/agent/house-style.md` describe pages).
- RTL: only logical properties (`inset-block-start`, `inset-block-end`, `inset-inline`, `inset-inline-end`); the box stays at the inline-end corner on a tablet and a desktop (the left edge in Hebrew), centred between the gutters on a phone.
- On a phone the box can lie over the floating flame button for the few seconds it shows; it is a short-lived message, the button stays reachable afterwards (see Execution Notes).
- No dictionary key is added.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Move the notice off the page header on every width — in `user-msg.component.scss` replace the base `inset-block-start` with `calc(var(--topnav-h) + var(--space-3))`, keep `inset-inline-end: var(--space-4)`; add `@use '../../styles/breakpoints' as *;` at the top and, after the base rules, a `@media (max-width: $break-phone-max)` block that sets `inset-block-start: auto`, `inset-block-end: calc(var(--tabbar-h) + env(safe-area-inset-bottom, 0px) + var(--space-3))`, `inset-inline: var(--space-4)`, `inline-size: auto`, `max-inline-size: none` — `src/app/core/components/user-msg/user-msg.component.scss`
- [x] A2: Keep the safe-area at the top for devices with a notch on a tablet — the base rule keeps `env(safe-area-inset-top, 0px)` inside the calc: `calc(env(safe-area-inset-top, 0px) + var(--topnav-h) + var(--space-3))` — `src/app/core/components/user-msg/user-msg.component.scss`
- [x] A3: Prove the placement with a source test — `scripts/test/style-971.test.mjs` (the pattern of the existing source-reading style tests under `scripts/test/`: read the scss file, cut the rule bodies with a regex, assert the lines named in Done-when, assert no physical `top|left|right|bottom` property) — `scripts/test/style-971.test.mjs`
- [x] A4: Add the spec case for an error notice with an undo button — in `src/app/core/components/user-msg/user-msg.component.spec.ts` set `msgSignal` to `{ txt: 'x', type: 'error', undo: spy }`, check the text, the `.error` class and one `.undo-btn` — `src/app/core/components/user-msg/user-msg.component.spec.ts`
- [-] A5: Run the Style QA sweep on the two pages and read the result — `node scripts/styleqa/run.mjs --layers=static,sweep --pages=restaurant-menu,dashboard` (when the builder cannot run it because the app is not up, the line stays as the loop's Phase 3 re-check) — no file

## Technical Considerations
- Dependencies: `UserMsgService` (`src/app/core/services/user-msg.service.ts`) and `app-user-msg` in the app root; the bottom tab bar (`header.component.scss`, `.bottom-nav`, `z-index: 200`, height `--tabbar-h` 3.5rem) and the top bar (`.header-nav`, 3.875rem, `z-index: 160`); the box is above both (`z-index: 9999`).
- New files needed: `scripts/test/style-971.test.mjs` (a folder with no `breadcrumbs.md`).
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query Done-when item present; no dictionary key; CSS only with logical properties and tokens (no literal colour, no typed width in a media query).

## Out of Scope
- Why `/restaurant-menu` shows the dashboard with this notice, and the notice text itself (`module_closed_page`).
- The floating flame button (`app-hero-fab`) covering row content on a phone (recipe-book V6-43e0b180, trash V6-24f67df3, requests V6-17e459b2): left for a later plan.
- The tap-area, font-size and colour findings of the top bar (plan 970), the field look (plan 972), list pieces (plan 973).
- A stack of several notices or a longer display time (the service shows one at a time).

## Critical Questions
- Q: On a phone, top or bottom? A: decided by Planner (recommended): bottom, above the tab bar — the phone has no top bar and the page header at the top is what the Human wants readable; the bottom is the usual place for a toast on a phone.
- Q: On a tablet and a desktop, keep the top corner? A: decided by Planner (recommended): yes, under the top bar, so nothing moves far and the top bar stays visible.

## Execution Notes
- behaviour: phone notice at the bottom, spanning the screen width minus the 16px gutters; tablet and desktop keep the 16rem corner box, moved under the top bar.
- behaviour: the notice may lie over the floating flame button for its few seconds on screen; it is a short message and the button stays reachable afterwards.
- Overlap: no open plan edits `user-msg`. Plan 970 edits `header.component.scss` (the tab bar this notice sits above) but not its height.
- size: 3 files.
- cause note: Caused-by unknown — found by Style QA, not by a card.
- evidence: `node --test scripts/test/style-971.test.mjs` -> exit 0, pass 3, fail 0.
- evidence: `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/components/user-msg/user-msg.component.spec.ts` -> TOTAL: 12 SUCCESS; `pnpm run build` -> output written to dist/food-vibe1.0.
- evidence: `node scripts/styleqa/run.mjs --layers=static,sweep --pages=restaurant-menu,dashboard` -> not run to the end: http://localhost:4200 refused the connection (A5 stays for the Phase 3 re-check).
- note: the phone block writes `inset-block-start: auto` (A1) only to release the base rule's top anchor; no top offset applies on a phone.
- resume (question 971-1, answered by the Human): the four server tests in FOCUSED_TESTS were not run; they are left to the gate's test run.
- evidence (second resume, code at 4b406595): `pnpm run build` -> exit 0; `ng test` on user-msg + app specs -> TOTAL: 20 SUCCESS; `node --test scripts/test/style-971.test.mjs` -> pass 3, fail 0; scope-check (worktree copy), kit-manifest-check, kit-checks -> ok. No hand-off file was present; the plan and the branch diff were used.
- evidence (resume, code at 22738bc8): `pnpm run build` -> exit 0; `ng test` on user-msg.component.spec.ts + app.component.spec.ts -> TOTAL: 20 SUCCESS; `node --test scripts/test/style-971.test.mjs` -> pass 3, fail 0; styleqa sweep -> exit 1, http://localhost:4200 ECONNREFUSED (A5 stays for the Phase 3 re-check).

- Closed 2026-12-27 on the Human's word ("close the 9"): the last box was a style re-check; the 52-page Style QA of 2026-12-23 covered it and its findings became plans 984-997. Boxes marked `[-]` were closed without being done here.
