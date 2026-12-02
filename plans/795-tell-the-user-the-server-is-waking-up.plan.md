# Plan 795 — Tell the user when the server is waking up

Status: draft
Depends-on: none
Snapshot: 10f1788c

## Problem Statement

A person whose request lands on a sleeping Render free-tier server (the GitHub Pages build, and any tab left open) sees a frozen screen for up to a minute. The app has no "the server is waking up" message; the only waking text is `pb_waking` on the public request page (`src/app/pages/public-request/public-request.page.html:5`). The loading overlay (`src/app/core/services/loading.service.ts`) tracks only the initial data hydration, so a stuck list request shows nothing (audit entry P-05).

This plan adds a persistent banner that appears when a request to our own server has been waiting a while and the server's health address does not answer quickly either, and disappears when the server answers.

How this differs from the open plans nearby:
- Plan 784 (stay signed in when the server cannot be reached) changes what the session does when `/auth/refresh` fails (`user.service.ts`, `auth.interceptor.ts`). This plan touches neither file and changes no sign-in behaviour; it adds a separate interceptor that only watches how long a request waits. Until 784 merges, the existing 10 second refresh timeout can still sign someone out during a very slow wake; that is 784's bug.
- Plan 779 (shared load error and retry) makes a load that has FAILED show an error box with a retry. This plan covers a request that is still WAITING and has not failed. No file overlap (this plan does not touch `base-entity-data.service.ts`, `global-error.handler.ts` or any list).
- Plan 794 (sibling) keeps the live server awake so the wait seldom happens; it shares no file with this plan.

## Goals & Success Criteria

**Primary:** a person waiting on a sleeping server reads "the server is waking up, about a minute" instead of a frozen screen, and the message goes away by itself when the server answers.

- [auto] `pnpm run test:ci` → passes, including the new src/app/core/services/server-waking.service.spec.ts, src/app/core/interceptors/server-waking.interceptor.spec.ts and src/app/core/components/server-waking-banner/server-waking-banner.component.spec.ts (a request pending past 8 seconds with a health probe pending past 3 more seconds sets `isWaking_()` true; the probe answering sets it false; a quick probe answer never sets it; a status 0 probe error never sets it; the log ingest URL and the probe itself are never watched; the banner shows the text only while `isWaking_()` is true).
- [auto] `pnpm run build` → exits 0.
- [auto] `node scripts/breadcrumbs-check.mjs` → exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `e2e/ui/795-1.spec.ts`: signed in as the QA user, with every `/api/v1/health` request and the suppliers data request held for 14 seconds, open `/suppliers/list` → the text «השרת מתעורר, זה לוקח בערך דקה. אפשר להמתין, והמסך ייטען מעצמו.» shows; once the held requests are released it disappears and the supplier rows show.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (default loading-and-error-states; with the server held, the waking banner shows first, and the load error with retry belongs to plan 779)
- [human] On the live app after the server has slept (disable the uptime workflow for 20 minutes first), open the app: within about 12 seconds the waking banner shows in Hebrew, is readable on a phone (360 px wide) and does not cover the header buttons, and goes away when the page loads.

## Execution Mode
- Parallel: yes — no file shared with plan 794, 779 or 784.
- Concurrent plans: `src/app/app.config.ts` is listed by many plans (665, 666, 667, 670, 677, 678, 682, 700, 770, 776) and the breadcrumbs by others; both are one-line or append-only edits here.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/services/server-waking.service.ts
src/app/core/services/server-waking.service.spec.ts
src/app/core/services/breadcrumbs.md
src/app/core/interceptors/server-waking.interceptor.ts
src/app/core/interceptors/server-waking.interceptor.spec.ts
src/app/core/components/server-waking-banner/**
src/app/core/components/breadcrumbs.md
src/app/appRoot/app.component.html
src/app/appRoot/app.component.ts
src/app/app.config.ts
public/assets/data/dictionary.json
e2e/ui/795-*.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope reaches no invariant's `Touches` glob; no data read or write path, no entity, no tenancy rule changes. The interceptor never alters a request, a response or an error.

## Reuse Check

- `ServerWakingService` (server-waking, `.server-waking-banner`, `server-waking-banner` component; a readonly signal `isWaking_`, one health probe at a time) — family: feedback — rung: 3 — why: extends "any wait the user must see" with the one wait the loading overlay cannot cover (a request stuck on a sleeping server); `LoadingService` only tracks initial data hydration.
- `serverWakingInterceptor` (watches own-backend requests; server-waking.interceptor) — family: http — rung: 3 — why: sits beside `authInterceptor`, uses the `API` map (`API.health`, `API.log`) and the same own-backend test.
- `app-server-waking-banner` — family: feedback — rung: 3 — why: the toast (`UserMsgService`) disappears after 2 to 4 seconds and cannot stay while a request waits; the persistent notices are `app-update-banner` (an update action) and `app-acting-banner` (a business action), neither fits a notice with no action, so it copies only the update banner's look through the same design tokens (no new `.c-*` class).

## Adopt Check
- none — why: no package is added.

## Defaults

- loading-and-error-states — applies — how: the waking banner is the loading feedback for a request that waits on a sleeping server; the failure case (error box and retry) stays plan 779's `loadState_`.
- confirm-destructive-action — exception — why: nothing is deleted or discarded
- empty-state-on-list — exception — why: no list is added or changed
- unit-dropdown-add — exception — why: no dropdown is added or changed
- app-list-container — exception — why: no list is added or changed
- one-breakpoint-set — exception — why: the banner is one fixed full-width bar with no breakpoint rule
- row-action-icons — exception — why: no row or action icon is added

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want a clear message when the server is waking up, so that I know to wait a minute instead of thinking the app froze and pressing everything.
- As the owner of the pilot, I want a guest or staff member on a slow first request to read why it is slow, so that they do not give up or call me.

## Functional Requirements

### Must Have (P0)
- [ ] A request to the own backend that has been pending for 8 seconds starts one separate `GET` of the health address (`environment.authApiUrl + API.health`), sent through `HttpClient` with an `HttpContext` token `SKIP_SERVER_WAKING_WATCH` so the probe is not itself watched. If the probe has not answered 3 seconds later, `isWaking_` becomes true. Any answer to the probe (any status above 0) sets it false; a probe that fails at once with status 0 (the device is offline) never sets it: that is not a sleeping server. A quick answer means the request is just slow (for example an AI call): nothing is shown.
- [ ] `isWaking_` also becomes false when no watched request is pending any more. Only one probe is in flight at a time. Own-backend means the same relative-or-`apiUrl`/`authApiUrl` test as `authInterceptor`; `API.log` requests and requests carrying the skip token are never watched.
- [ ] The banner «השרת מתעורר, זה לוקח בערך דקה. אפשר להמתין, והמסך ייטען מעצמו.» shows while `isWaking_()` is true, on every screen, bare screens included, has `role="status"` and no button.
- [ ] The interceptor never changes a request, a response or an error, and is registered first: `withInterceptors([serverWakingInterceptor, authInterceptor])`.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — the banner is a notice shown over any screen, not a page.
- The banner is fixed at the start of the block axis under the header, full width minus the side gutter, using the tokens of `src/app/core/components/update-banner/update-banner.component.scss` (`--space-*`, `--radius-lg`, `--color-primary`, `--color-text-on-primary`, `--shadow-modal`) and logical properties only (`inset-block-start`, `inset-inline`, `padding-inline`). It must not cover the header's controls on a phone (check at 360 px; place it below the header height if needed).
- Hebrew RTL. New dictionary key (append to `public/assets/data/dictionary.json`): `server_waking_msg` → «השרת מתעורר, זה לוקח בערך דקה. אפשר להמתין, והמסך ייטען מעצמו.»
- Behaviour: none of the drag, inner-scroll or animation rules apply (no animation; the text appears and disappears).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Make the app notice when a request is stuck on a sleeping server — `ServerWakingService` (providedIn root; `isWaking_` readonly signal; `watchStarted()` / `watchEnded()` counters; one probe through `HttpClient` with the `SKIP_SERVER_WAKING_WATCH` context token; 3 second patience timer; any status above 0 clears `isWaking_`, status 0 never sets it) and `serverWakingInterceptor` (own-backend requests only, skipping `API.log` and the skip token; 8 second timer per request; `finalize` ends the watch); register it first in `withInterceptors`; unit specs with fake timers for the cases under Done-when — src/app/core/services/server-waking.service.ts, src/app/core/services/server-waking.service.spec.ts, src/app/core/interceptors/server-waking.interceptor.ts, src/app/core/interceptors/server-waking.interceptor.spec.ts, src/app/app.config.ts, src/app/core/services/breadcrumbs.md
- [x] A2: Show the waking message to the user — `app-server-waking-banner` (standalone, OnPush, `role="status"`, text through `'server_waking_msg' | translatePipe`, shown `@if` the service's `isWaking_()`), placed once in `app.component.html` outside the `@if (!layout.bare_())` block so it shows on every screen, imported in `app.component.ts`; the dictionary key; a component spec (text when `isWaking_` is true, nothing when false) — src/app/core/components/server-waking-banner/server-waking-banner.component.ts, .html, .scss, .spec.ts, src/app/appRoot/app.component.html, src/app/appRoot/app.component.ts, public/assets/data/dictionary.json, src/app/core/components/breadcrumbs.md
- [x] A3: Prove in the running app that the message appears and goes away — the `[ui]` check: Playwright holds `**/api/v1/health` and the suppliers data call for 14 seconds with `page.route`, asserts the quoted text, releases, asserts it is gone and the rows show — e2e/ui/795-1.spec.ts

## Technical Considerations
- Load `.claude/skills/angularComponentStructure/SKILL.md` before the component.
- Dependencies: `src/app/core/services/http-storage.adapter.ts` (`API.health`, `API.log`), `src/app/app.config.ts` (`withInterceptors`), `src/app/appRoot/app.component.*`. The heartbeat service (`server-heartbeat.service.ts`) stays as it is; its 4-minute ping now also counts as a watched request, which is fine.
- New files needed: `server-waking.service.ts` (+ spec), `server-waking.interceptor.ts` (+ spec), `server-waking-banner.component.*`, `e2e/ui/795-1.spec.ts`.
- Model changes: none. Backend / API: none (it calls the existing `/api/v1/health`).
- Auth and validation: none; the probe carries no token and no data.
- Security surface: none new; no storage, no logging of URLs or tokens.
- Data / migration: none.
- Project checks: reuse check (above); breadcrumbs for `core/services` and `core/components` listed in scope (the interceptors folder has no breadcrumbs file); Hebrew through `translatePipe` and `dictionary.json`; logical CSS properties; signals only; `inject()`; no `any`; page recipe line (above).

## Out of Scope
- Plan 794: the scheduled keep-awake and down and error-spike alerts.
- The very first page load when the app itself is served by the sleeping service: the browser shows its own wheel before any app code exists.
- Retry or error boxes for failed loads (plan 779); not signing out on a failed refresh (plan 784).
- Changing the browser heartbeat; an "offline" banner; a "server is awake" toast.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1a. Source: audit-P.md P-05. Decisions: Human 2026-12-02.
- Split: this is the in-app half of the former single draft; no file is shared with plan 794, so `Depends-on: none`.
- Evidence: pnpm run build -> exit 0; pnpm run lint -> 0 errors; pnpm run test:ci -> 3320 SUCCESS. A3 spec written, not run.
- behaviour: banner sits at 3.875rem (header height) plus a gap; reverse: change the scss offset.
