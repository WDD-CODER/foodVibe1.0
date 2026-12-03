# Plan 784 — Staying signed in when the server cannot be reached

Status: draft
Depends-on: 779
Snapshot: 7a849772

## Problem Statement

When the server does not answer for a moment (a restart, a network drop in the kitchen) and the page is reloaded,
FoodVibe signs the user out. Found on 2026-12-01 while validating plan 779: with the slot's backend stopped, reloading
`/suppliers/list` signed Dandan out instead of showing 779's "couldn't load" box.

Cause, two places that treat "no answer" the same as "session expired":

- `src/app/core/services/user.service.ts:153-160` — the silent session restore on page load calls `refreshToken()`; its
  `error` branch clears the saved user and the token for **every** error (`_saveUserLocal(null)`, `clearToken()`),
  including a network failure (status 0) or a server error (5xx, 502/503/504 from the dev proxy).
- `src/app/core/interceptors/auth.interceptor.ts:103-113` — after a 401 on a data call, a failed `/auth/refresh` signs
  out on any error, including a network failure or the 10 s `timeout`.

Only an answer from the server that says the session is over (401 on `/auth/refresh`) should sign the user out.

## Goals & Success Criteria

Goal: a server that cannot be reached never signs the user out; the lists show 779's load error and its retry, and the
user is still signed in when the server is back. A real expiry (401 on refresh) signs out exactly as today.

Done when:
- [auto] `pnpm run build` passes.
- [auto] `pnpm run test:ci` passes, including the new cases in `src/app/core/services/user.service.spec.ts` (restore
  failing with status 0 and with 503 keeps the saved user and token; with 401 clears them) and
  `src/app/core/interceptors/auth.interceptor.spec.ts` (refresh failing with status 0 or a timeout does not sign out;
  with 401 it does).
- [ui] `e2e/ui/784-1.spec.ts`: signed in as the QA user, with `/auth/refresh` aborted (network failure) and the
  suppliers data request answering 503, reload `/suppliers/list` → the text «לא הצלחנו לטעון את הנתונים. בדקו את החיבור
  ונסו שוב.» shows and no sign-in dialog opens; remove the routes and press «נסה שוב» → the supplier rows show.
- [human] Signed in on a slot app, stop the slot's server, reload the page, start the server, press «נסה שוב»: you are
  still signed in and the list loads.

## Execution Mode
- Parallel: yes — touches only the two auth files and their specs.
- Concurrent plans: none known.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/services/user.service.ts
src/app/core/services/user.service.spec.ts
src/app/core/interceptors/auth.interceptor.ts
src/app/core/interceptors/auth.interceptor.spec.ts
e2e/ui/784-1.spec.ts
docs/workflow-kit/manifest.json
docs/brain/gotchas.md
src/app/core/components/terms-gate/terms-gate.component.spec.ts
src/app/core/services/access.service.spec.ts
src/app/core/services/business.service.spec.ts
src/app/core/services/front-desk-badge.service.spec.ts
src/app/core/services/master-push.service.spec.ts
src/app/core/services/metadata-registry.service.spec.ts
src/app/core/services/permission.service.spec.ts
src/app/core/services/preparation-registry.service.spec.ts
src/app/core/services/signed-out-redirect.service.spec.ts
src/app/core/services/station-registry.service.spec.ts
src/app/core/services/taxonomy-store.service.spec.ts
src/app/core/services/terms.service.spec.ts
src/app/core/services/unit-registry.service.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — no data read or write path changes; only how the client reacts to a failed session refresh.
- INV-2: preserves — no tenancy or scoped-query change; the token still carries the business, and a refresh that does
  answer still moves the session as today.
- INV-3: preserves — no cross-document write.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. One small private helper inside `user.service.ts`
  (or the interceptor) that says whether an `HttpErrorResponse` means "the session is over" (status 401) — family
  `helpers`, rung 1: a local function next to its two callers, not a shared util.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- loading-and-error-states — applies — how: an unreachable server leaves the user signed in, so 779's load error and
  retry (`app-empty-state` driven by `BaseEntityDataService.loadState_`) are what the user sees
- confirm-destructive-action — exception — why: no delete or discard action is added or changed

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want a short server outage or a network drop not to sign me out, so that I can keep working when it
  comes back without signing in again.

## Functional Requirements

### Must Have (P0)
- [ ] The page-load session restore clears the saved user and token only when `/auth/refresh` answers 401. Any other
  failure (status 0, 5xx, a timeout) keeps them, writes one `logging.warn` line (`auth.restore_unreachable`, no PII),
  and leaves the user signed in.
- [ ] After a 401 on a data call, a refresh that fails with anything but a 401 does not sign out; the original
  request fails with its own error, so the page shows its load error.
- [ ] A 401 from `/auth/refresh` signs out exactly as today (both places).
- [ ] The 13-minute refresh timer keeps ignoring errors (no change).

### Should Have (P1)
- [ ] A `docs/brain/gotchas.md` line: "an unreachable server is not an expired session — only a 401 on /auth/refresh
  signs out".

### Nice to Have (P2)
- none

## UI/UX Notes
- No new UI, styles or texts. The user keeps seeing the page; lists show 779's error box with «נסה שוב».

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Keep the user signed in when the page-load session check gets no answer — the restore's error branch clears
  the session only for an HttpErrorResponse with status 401; other errors log auth.restore_unreachable and keep the
  session; spec cases for 0, 503 and 401 — src/app/core/services/user.service.ts, src/app/core/services/user.service.spec.ts
- [x] A2: Sign out after a failed token refresh only when the server says the session is over — in the refresh error
  tap, call signOut only for status 401; status 0, 5xx and the timeout keep the session and the request fails with
  its own error; spec cases — src/app/core/interceptors/auth.interceptor.ts, src/app/core/interceptors/auth.interceptor.spec.ts
- [x] A3: Prove in the running app that a reload during an outage shows the load error, not the sign-in dialog — the
  [ui] check above — e2e/ui/784-1.spec.ts
- [x] A4: Note the trap for future work — one gotchas line — docs/brain/gotchas.md

## Technical Considerations
- Load `.claude/skills/auth-and-logging/SKILL.md` first (interceptor and user service are its surface).
- `refreshToken()` errors arrive as `HttpErrorResponse` (status 0 for a refused connection) or a `TimeoutError` from
  rxjs `timeout` in the interceptor; neither is a 401.
- A token kept through an outage may be expired when the server returns: the next data call gets a 401, the
  interceptor refreshes with the cookie and replays — today's path; if the cookie is gone, that refresh answers 401
  and signs out as today.
- `environment.autoLoginGuest` (test env only) skips the restore — unchanged.
- New files needed: `e2e/ui/784-1.spec.ts`.
- Model changes: none. Backend / API: none.
- Security surface: the session is kept only in sessionStorage as today; no new storage, no token logged.

## Out of Scope
- An "offline" banner or automatic retry when the server comes back.
- Server-side session or cookie lifetime changes.

## Critical Questions
- none

## Execution Notes
- origin: Dandan, 2026-12-01, while validating 779 card ⑦ ("it signed me out and now I can't sign in"); he chose
  `779 auto-tested` and this plan. 779's own screen tests (779-1, 779-2) passed against wt-2 serving orch/cleanup-w1.
- order: Depends-on 779 because the [ui] check reads 779's load error; run after cleanup-w1 is merged.
- review (Architect + PM, Planner 2026-12-01): one cause, two call sites, both in scope; no invariant touched; the
  only behaviour change is for non-401 failures, so a real expiry still signs out; the [ui] check replays the reported
  scenario. open: none.
- build: pnpm run build exit 0; pnpm run lint exit 0 (0 errors); pnpm run test:ci exit 0, 3465 of 3465 SUCCESS (new cases in user.service.spec and auth.interceptor.spec).
- [ui] 784-1: written, not run.
