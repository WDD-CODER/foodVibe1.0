# Plan 986 — A "this page is not open" notice is a calm notice, not a red error, and a failed load no longer says "saving failed"

Status: draft
Track: fix
Depends-on: none
Caused-by: 932
Snapshot: 5546796c
Source: Style QA on main 2026-12-23, FINAL/styleqa-main-2026-12-23-all.md (V2-abe863e7, V6-017428a2, V6-4a8d6b78, V6-3a3025ee, V4-5ea0397e, V2-0cb5daa3, V2-6b418b76)

## Problem Statement

Seven Style QA findings on five pages (dish-sales, floor-plan, menu-design, platform; the same finding as restaurant-menu in run 4) say one thing: a heavy solid red box sits at the top of the page, over the header, for a message that is not an error. The screenshots are `.claude/styleqa/screens/{dish-sales,floor-plan,menu-design,platform}-default-{360,1440}-1.png`.

**Which component draws the red box.** On every page it is the same one: `app-user-msg` (`src/app/core/components/user-msg/`), the app's one message box, fed by `UserMsgService` (`src/app/core/services/user-msg.service.ts`). `.user-msg.error` is drawn solid `var(--color-danger)` with white text, 16rem wide, `position: fixed` at the top inline-end corner. The service has three kinds: `success`, `warning` (both solid colour too) and `error`; there is no kind for a plain piece of information.

**What raises it, per page.**
- dish-sales (`/restaurant-menu/sales`, module `dish_analysis`), floor-plan (`/frontdesk/floor-plan`, module `tables`), menu-design (`/menu-design`, module `menu_design`): the QA business does not have that module, so `moduleGuard` (`src/app/core/guards/module.guard.ts`, `app.routes.ts` lines 279, 387, 473) redirects to `/dashboard` and calls `userMsg.onSetErrorMsg(translate('module_closed_page'))`: "הדף הזה לא פתוח בעסק שלך. לפתיחה פנו לצוות FoodVibe." That is information, not a failure, and it is drawn in the error colour (findings V2-abe863e7 "heavy solid red block for an informational message", V6-017428a2, V6-4a8d6b78, V6-3a3025ee). Plan 932 added this message and chose the error kind (`Caused-by: 932`).
- platform (`/platform`): `platformAdminGuard` sends a non-admin to `/dashboard` and raises **no** message. The red pill in the two screenshots reads "השמירה נכשלה" (`save_failed`, "saving failed"). On `/dashboard` the card `app-business-performance` loads its numbers and, when that read fails, calls `userMsg.onSetErrorMsg(this.t('save_failed'))` (`src/app/pages/dashboard/components/business-performance/business-performance.component.ts`, line 177). So a failed **read** says "saving failed": wrong word, and the Human asked for neither (findings V2-0cb5daa3, V2-6b418b76). Plan 447 added it. The read failing for the QA business is the load result of the sweep and is not this plan's business; the wrong text is.

**What this plan does not change — the place.** Plan 971 moved the box under the top bar (and to the bottom on a phone); the Human rejected that on 2026-12-20 ("I don't want it, this is a misunderstanding, take back to where the toast was before") and plan 975 put it back (`acdbaab8`); 975's Out of Scope says the phone finding "stays open in the report as a known look". So the box keeps its top corner on every width, and V6-017428a2, V6-4a8d6b78, V6-3a3025ee are answered only by making the box lighter and by showing it for the short moment the Human already accepted; the box can still lie over the top-right of the page at 360 px. That is the Human's call (see Critical Questions).

**False reading, no code change.** V4-5ea0397e ("full stop sits on the wrong side of the Hebrew text", menu-design 1440): in a right-to-left sentence that ends in a Latin word, the full stop belongs at the left end, after "FoodVibe". The screenshot shows exactly that (".FoodVibe" at the left end of line two, "." at the left end of line one). The reviewer read it as an English line. Nothing to change; a card below lets the Human confirm it once.

## Goals & Success Criteria

Goal: the "page not open" redirect shows a light notice (glass surface, info-blue edge, normal text colour), not a red box; a failed dashboard read says "לא הצלחנו לטעון את הנתונים…" instead of "השמירה נכשלה"; errors keep the red box, and the box keeps its place.
Source findings: see Source ([styleqa-main-2026-12-23-all.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\styleqa-main-2026-12-23-all.md)).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/user-msg.service.spec.ts` passes. New cases: `onSetInfoMsg('x')` shows `{ txt: 'x', type: 'info' }` and clears after 4 000 ms (not 2 000); a second info while one shows replaces it and restarts the timer; an error arriving while an info shows replaces it; an info arriving while an error shows is queued and shown after the error.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/components/user-msg/user-msg.component.spec.ts` passes. New cases (real browser styles; a wrapper sets `--color-danger: rgb(220, 38, 38)`, `--color-info: rgb(14, 165, 233)`, `--bg-glass-strong: rgb(255, 255, 255)`, `--color-text-main: rgb(11, 31, 29)`): a message of type `info` gets the class `info`, its `background-color` is `rgb(255, 255, 255)`, its `color` is `rgb(11, 31, 29)` and its `border-top-color` is `rgb(14, 165, 233)`; a message of type `error` still has `background-color` `rgb(220, 38, 38)`; the box's computed `position` is `fixed` and `inset-block-start` is unchanged for both (the place is not touched).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/guards/module.guard.spec.ts` passes. Changed cases: the guard calls `onSetInfoMsg` once with `module_closed_page` and never `onSetErrorMsg`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/dashboard/components/business-performance/business-performance.component.spec.ts` passes. Changed case: a failed load logs an error entry and shows the message `load_failed` (not `save_failed`).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Dish sales (`/restaurant-menu/sales`), 360 px and 1440 px, a business where the dish-analysis module is closed · open the address · you land on the dashboard "לוח בקרה" and a light notice with the text "הדף הזה לא פתוח בעסק שלך. לפתיחה פנו לצוות FoodVibe." shows at the top corner for about four seconds, white with a thin blue edge and dark text — not a red block; tapping it closes it.
- [human] Same check on `/frontdesk/floor-plan` (tables module closed) and `/menu-design` (menu design closed) · the same light notice on each.
- [human] Menu design (`/menu-design`), 1440 px, module closed · read the two lines of the notice · the closing full stop of each line sits at the left end of the line (".FoodVibe" at the left end of line two); answer `done` if so, which closes V4-5ea0397e as a false reading.
- [human] Product form add (`/inventory/add`), 360 px · press save with the name empty · the error notice is still red with white text, at the same top place as before this plan.

Re-checked by (Phase 3, run by the loop, not the builder): the loop's Style QA visual review on dish-sales, floor-plan, menu-design, platform at 360 and 1440 for V2-abe863e7, V6-017428a2, V6-4a8d6b78, V6-3a3025ee, V2-0cb5daa3, V2-6b418b76; V4-5ea0397e is expected to stay as a reviewer reading and is answered by the full-stop card.

## Execution Mode
- Parallel: yes — no file in the scope is shared with plan 987 (lists and empty states); the dashboard card file `business-performance.component.ts` is touched here for one message key only.
- Concurrent plans: 987.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/services/user-msg.service.ts
src/app/core/services/user-msg.service.spec.ts
src/app/core/components/user-msg/user-msg.component.scss
src/app/core/components/user-msg/user-msg.component.spec.ts
src/app/core/guards/module.guard.ts
src/app/core/guards/module.guard.spec.ts
src/app/pages/dashboard/components/business-performance/business-performance.component.ts
src/app/pages/dashboard/components/business-performance/business-performance.component.spec.ts
src/app/core/components/terms-gate/terms-gate.component.spec.ts
src/app/core/services/access.service.spec.ts
src/app/core/services/add-supplier-flow.service.spec.ts
src/app/core/services/client-data.service.spec.ts
src/app/core/services/event-pipeline.service.spec.ts
src/app/core/services/global-error.handler.spec.ts
src/app/core/services/kitchen-state.service.spec.ts
src/app/core/services/master-push.service.spec.ts
src/app/core/services/metadata-registry.service.spec.ts
src/app/core/services/preparation-registry.service.spec.ts
src/app/core/services/source-file.service.spec.ts
src/app/core/services/trash.service.spec.ts
src/app/core/services/unit-registry.service.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is the client message service, its box stylesheet, one route guard and one dashboard card; no server route, schema, permission or tenancy rule is touched, and the guard still redirects exactly as before (the server stays the real gate).

## Reuse Check

- `.info` — family: feedback — rung: 2 — why: no new component, util, pipe, service or `.c-*` class: the message box (family `feedback`, `docs/brain/component-families.md`) gets one more kind, `info`, beside `success`, `warning` and `error`, and one more public method on the existing `UserMsgService` — uses: `--bg-glass-strong`, `--color-info`, `--color-text-main`, `--color-danger`, `--border-glass`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — exception — why: no media query is added or changed; the box keeps its one rule for every width (plan 975)
- hints-in-tooltips — exception — why: no hint or tooltip is touched
- dropdown-opens-down — exception — why: no dropdown is touched
- unsaved-changes-on-leave — exception — why: no form logic, route or guard that holds a form changes
- empty-state-on-list — exception — why: no list or empty state is touched
- unit-dropdown-add — exception — why: no unit dropdown is touched
- app-list-container — exception — why: no list page is touched
- row-action-icons — exception — why: no list row action is touched
- house-keyboard-focus — exception — why: the box keeps its markup and its click-to-close; no control gains or loses focus behaviour
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-tooltip — exception — why: no hint or tooltip is touched
- house-scroll — exception — why: the box does not scroll
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: no loader is added or changed
- loading-and-error-states — exception — why: no screen starts or stops loading and no retry is added; the plan changes the wording of one existing failure notice (`save_failed` → `load_failed`) and the kind of the closed-page notice

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef whose business does not have the front-desk tools, I want the "not open for your business" message to be a calm note so that I do not think something broke.
- As a chef who sees the dashboard numbers fail to load, I want the message to say the numbers did not load so that I do not think I lost something I saved.

## Functional Requirements

### Must Have (P0)
- [ ] `UserMsgService` gets `onSetInfoMsg(txt)` (type `info`). `_setMsg` treats `info` like `success` and `warning` (a newer one replaces the showing one and restarts the timer; it is queued behind an error; an error replaces it); `_durationMs` gives `info` 4 000 ms (same as an error: a sentence the person has to read).
- [ ] `.user-msg.info` in `user-msg.component.scss`: `background: var(--bg-glass-strong)`, `color: var(--color-text-main)`, `border-color: var(--color-info)`; no other rule of the box changes (not the place, the width, the shadow, the undo button).
- [ ] `moduleGuard` calls `userMsg.onSetInfoMsg(translation.translate('module_closed_page'))` instead of `onSetErrorMsg`; nothing else in the guard changes.
- [ ] `BusinessPerformanceComponent.load` shows `this.t('load_failed')` on a failed read; the log entry stays.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-board — dashboard (the performance card's failed-read message wording only; no frame change)
- Page recipe: none — no screen: the global message box and a route guard; they belong to no page recipe
- RTL: logical properties only; the box stays at the inline-end corner (the left edge in Hebrew).
- No dictionary key is added: `module_closed_page` and `load_failed` already exist.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add the `info` kind to the service — in `user-msg.service.ts` add `onSetInfoMsg`, include `'info'` in the success/warning branch of `_setMsg` (both the `msg.type` test and the `current.type` test), and return `ERROR_DURATION_MS` from `_durationMs` for `info` — `src/app/core/services/user-msg.service.ts`
- [x] A2: Cover the service with four cases (4 s, replace, error interrupts info, info queued behind error) — `src/app/core/services/user-msg.service.spec.ts`
- [x] A3: Give the box its light look — add `&.info { background: var(--bg-glass-strong); color: var(--color-text-main); border-color: var(--color-info); }` after `&.warning` — `src/app/core/components/user-msg/user-msg.component.scss`
- [x] A4: Cover the look and the unchanged place with real-style cases (see Done-when) — `src/app/core/components/user-msg/user-msg.component.spec.ts`
- [x] A5: Use the info kind in the guard and update its spec (`jasmine.createSpyObj` gets `onSetInfoMsg`; the "says the page is not open, once" case expects it; the "shows no message when the module is open" case checks both spies) — `src/app/core/guards/module.guard.ts`, `src/app/core/guards/module.guard.spec.ts`
- [x] A6: Say "load failed" for a failed dashboard read — change `this.t('save_failed')` to `this.t('load_failed')` at the failed-read `catch`, and the spec's expectation — `src/app/pages/dashboard/components/business-performance/business-performance.component.ts`, `src/app/pages/dashboard/components/business-performance/business-performance.component.spec.ts`
- [x] A7: Read the other users of the box and leave them — `onSetErrorMsg` stays for real errors (e.g. `onSetWarningMsg` in `require-auth.util.ts`); one line in Execution Notes naming any other message the builder finds that is information in the error colour (not changed here) — no file

## Technical Considerations
- Dependencies: `UserMsgService` (`providedIn: 'root'`), `app-user-msg` in the app root, `moduleGuard` on 25 routes in `app.routes.ts`. `Msg.type` is a plain `string` (`src/app/core/models/msg.model.ts`), so no model change; the template binds `[ngClass]="msg.type"`.
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none — the guard keeps its redirect; only the kind of notice changes.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query Done-when item present; logical properties and tokens only (no literal colour); no new `.c-*` class; no dictionary key added.

## Out of Scope
- Moving the box (plan 971 → reverted by 975, the Human's decision); a phone-only bottom place; a shorter or narrower box.
- Why the QA business's dashboard numbers fail to load (`/api/…/stats` for the sweep's user) — if it is a real defect it needs its own plan; this plan only fixes the wording.
- The top bar and scroll-rail arrows (other plans), list and empty states (plan 987), the field look (plan 972).
- A stack of several notices.

## Critical Questions
- Q: The box still covers the top-right of a phone page at 360 px (V6-017428a2, V6-4a8d6b78, V6-3a3025ee). Accept that, as plan 975 says? A: decided by Planner (recommended): yes — the Human chose the top place on 2026-12-20; this plan only lightens the box. If the Human wants the phone placement revisited, that is a new decision that supersedes 975, not a style fix.
- Q: Is the closed-page notice an `info` or a `warning`? A: decided by Planner (recommended): `info` — nothing is wrong; the amber `warning` look is solid colour too and would still be loud.
- Q: Should the failed dashboard read raise a notice at all? A: decided by Planner (recommended): keep it (the card may be empty otherwise), with the right words.

## Execution Notes
- Human 2026-12-23 (Planner review, "go with recommendations"): the calm notice may still cover the top corner of a phone page, as decided in plan 975.
- behaviour: the closed-page redirect notice is `info`: light glass surface, `--color-info` edge, dark text, 4 seconds; the error box stays red and keeps its place.
- behaviour: V4-5ea0397e is not changed in code (a left-end full stop is correct in a right-to-left line).
- behaviour: `info` waits behind a showing error and an error replaces a showing info, as `success` and `warning` do.
- size: 8 files.
- Overlap: merged plans 971 and 975 touched `user-msg.component.scss`; 971 is reverted and nothing of it is in the file now (the file ends at `&.warning`). Plan 987 does not touch these files.
- cause note: Caused-by 932 for the red closed-page notice (plan 932, commit `967170d0`, chose `onSetErrorMsg`); the wrong "save failed" text of the failed read comes from plan 447 (`e2df3b09`), named here because `Caused-by` takes one number.
- Style QA note: platform's two findings are the dashboard's failed-read notice seen after `/platform` redirects a non-admin to `/dashboard`; `/platform` itself raises no message.
- A7: `inbox.page.ts:377` (`ibx_closed_meanwhile`, "closed meanwhile") is information shown in the error colour; not changed here.
- evidence: `ng test --include=…user-msg.service.spec.ts` → exit 0, 17 SUCCESS; `…user-msg.component.spec.ts` → exit 0, 16 SUCCESS; `…module.guard.spec.ts` → exit 0, 7 SUCCESS; `…business-performance.component.spec.ts` → exit 0, 24 SUCCESS.
- evidence: `pnpm run build` → exit 0; `node scripts/log-query.mjs --since=plan-start --level=error` → exit 0, "SKIP: no database configured" (no entries).
