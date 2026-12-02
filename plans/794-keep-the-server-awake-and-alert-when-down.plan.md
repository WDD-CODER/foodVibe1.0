# Plan 794 — Keep the server awake and alert when it is down or throwing errors

Status: draft
Depends-on: none
Snapshot: 10f1788c

## Problem Statement

FoodVibe runs on Render's free tier (`render.yaml:8`, `plan: free`), which puts a service to sleep after about 15 minutes without a request. Two gaps (audit entry P-05):

1. Nothing keeps the live server awake. The browser pings `/api/v1/health` every 4 minutes only while a tab is open and visible (`src/app/core/services/server-heartbeat.service.ts`), so overnight, and whenever nobody has the app open, the server sleeps. A WhatsApp webhook or a guest opening the public page then waits about a minute or fails. The external monitor is a manual step nobody did (`docs/security-go-live.md` "Keeping the server awake (D6)", todo H4 still open).
2. Nobody is told when the server is down or throwing errors. Errors are written to `app_logs` (`server/services/log-sink.js`, `server/routes/log.js`) and read only when someone runs `node scripts/log-query.mjs`.

This plan adds a scheduled GitHub Actions workflow (keep-awake and down alert), a small token-protected endpoint and an hourly check for error spikes. The repository is public, so the workflow log and any issue it opens show only status codes, timings and one count, never a response body, a token or business data.

How this differs from the nearby open plans: plan 784 (stay signed in when the server cannot be reached) and plan 779 (shared load error and retry) change app code; this plan changes no `src/` file. Plan 795, the sibling of this one, adds the in-app "the server is waking up" message and shares no file with this plan.

## Goals & Success Criteria

**Primary:** the live free server stays awake around the clock without anyone opening the app; the Human gets an email and an issue within about 15 minutes of the server being down, and within an hour of an unusual number of errors.

- [auto] `cd server && npx vitest run server/test/monitor-route.test.js` → all tests pass (no token → 401; wrong token → 401; right token → 200 with `windowMinutes` and `errors`; token env unset or under 32 characters → 404; the response has no `message`, `context`, `userId`, `url`, `event` fields).
- [auto] `node scripts/kit-manifest-check.mjs` → exits 0 (the new workflow file is classified in `docs/workflow-kit/manifest.json`).
- [auto] `node scripts/breadcrumbs-check.mjs` → exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Set the repository variable `LIVE_HEALTH_URL` (GitHub, Settings, Secrets and variables, Actions, Variables) to the live service's health address, for example `https://<live-service>.onrender.com/api/v1/health`. In the Render dashboard, confirm that this is the only free web service of the workspace that receives the ping and that any older second service is not pinged (two awake free services use more than the 750 free hours a month).
- [human] Create a random token of at least 32 characters. Set it as `MONITOR_TOKEN` in the Render dashboard (live service, Environment) and as a GitHub repository secret of the same name. Then in GitHub Settings, Notifications, System, Actions: email on, "Send notifications for failed workflows only" (and install the GitHub mobile app if you want a phone push).
- [human] After merge, in GitHub Actions run the `uptime` workflow by hand: both jobs finish green, and the log shows only lines like `health 200 in 1.4s (attempt 1)` and `errors in last 60 min: 3`.
- [human] Missing setting is loud: remove the variable `LIVE_HEALTH_URL`, run the workflow by hand; the run fails with the line `LIVE_HEALTH_URL is not set (repository variable)` and the issue "Server alert: health check failing" is opened. Put the variable back and run again; the issue closes itself with a "recovered" comment.
- [human] Down alert: set `LIVE_HEALTH_URL` to a wrong address, run by hand; the run fails, the issue appears and an email arrives. Restore the value, run again; the issue closes.
- [human] Error-spike alert: run by hand with the input `error_threshold` set to `0`; the error check fails and the issue "Server alert: error spike" appears; run again with the default and it closes.

## Execution Mode
- Parallel: yes — no file shared with plan 795 or with 779 or 784; shared files are append-only or one-line edits.
- Concurrent plans: 793 (backup) also adds a workflow file and a manifest entry — different entries, both additive. Plans 662, 683, 752 and 767 list `server/app.js`; 683 and 767 list `render.yaml`; 676 and 683 list `docs/security-go-live.md`; 784 lists `docs/workflow-kit/manifest.json`. All of these are one-line or append-only edits here.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
.github/workflows/uptime.yml
docs/workflow-kit/manifest.json
docs/security-go-live.md
render.yaml
server/routes/monitor.js
server/app.js
server/test/monitor-route.test.js
server/test/**
server/breadcrumbs.md
docs/brain/component-families.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope reaches no invariant's `Touches` glob. For the record, INV-1 (ownership): the new `GET /api/v1/monitor/errors` reads only a count from `app_logs`, a system collection with no business and no items; it writes nothing, returns no user id, event name, message or context, and is not a member or guest door (it needs the machine token `MONITOR_TOKEN`, never a user session). INV-2 to INV-6: not touched.

## Reuse Check

- `server/routes/monitor.js` — family: none — rung: 4 — why: no existing route returns an operator-only count for a machine caller; it is a leaf route like `server/routes/log.js` and uses `createRateLimiter` from `server/middleware/rate-limit.js`.

## Adopt Check
- server/routes/monitor.js — verdict: skip — why: small domain route with no package; Node's `crypto` (`createHash`, `timingSafeEqual`) and `curl` plus `jq` on the GitHub runner do the work.

## Defaults

- loading-and-error-states — exception — why: no screen is added or changed (the in-app message is plan 795)
- empty-state-on-list — exception — why: no list is added or changed
- confirm-destructive-action — exception — why: nothing is deleted or discarded
- house-tooltip — exception — why: no control is added
- row-action-icons — exception — why: no row or action icon is added
- hints-in-tooltips — exception — why: no dialog or control is added
- leave-and-return — exception — why: no page or link is added
- app-list-container — exception — why: no list is added or changed
- one-breakpoint-set — exception — why: no screen or style is added

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As the owner of the pilot, I want the live server to stay awake all day and night without anyone opening the app, so that a WhatsApp message or a guest's request never lands on a sleeping server.
- As the owner of the pilot, I want an email and an issue when the server stops answering, so that I hear about it before my customer does.
- As the owner of the pilot, I want a warning when the app starts logging many errors in an hour, so that I find a broken feature before the chefs complain.

## Functional Requirements

### Must Have (P0)
- [ ] A workflow `uptime` runs from the schedule and by hand. The health job runs every 5 minutes (cron `2-57/5 * * * *`, off the busy top of the hour). It reads the repository variable `LIVE_HEALTH_URL` (never a URL written in the file) and calls it up to 3 times (60 second limit each, 20 seconds apart); it passes on the first answer with HTTP 200 and `"ok":true`, and fails when none of the 3 answers or the passing answer took more than `SLOW_SECONDS` (repository variable, default 20) seconds. A missing `LIVE_HEALTH_URL` fails the job at once with the line `LIVE_HEALTH_URL is not set (repository variable)`.
- [ ] The error job runs hourly (cron `17 * * * *`) and by hand. It derives the base address by removing the trailing `/api/v1/health` from `LIVE_HEALTH_URL`, calls `GET <base>/api/v1/monitor/errors?minutes=60` with the header `X-Monitor-Token` from the secret `MONITOR_TOKEN`, and fails when `errors` is above `ERROR_THRESHOLD` (repository variable, default 10; the by-hand input `error_threshold` overrides it). A missing `LIVE_HEALTH_URL` or `MONITOR_TOKEN`, or an answer of 401 or 404, fails with a plain one-line message naming the missing or rejected setting (never the token value).
- [ ] Log hygiene (public repository): every step prints only HTTP status codes, timings in seconds, the attempt number and the numeric `errors` count. Response bodies go to a temporary file read by `jq` and are never printed; the token is only passed as a masked secret; `set +x` around the call; issue text contains only the run link, the check name and the status code.
- [ ] A failing job opens one GitHub issue per kind ("Server alert: health check failing" or "Server alert: error spike") assigned to the repository owner, or adds a comment to the one already open; a passing job closes that kind's open issue with a "recovered" comment. The workflow has `permissions: contents: read, issues: write` and nothing else, and no checkout step.
- [ ] `GET /api/v1/monitor/errors` on the server: 404 when `MONITOR_TOKEN` is not set or is shorter than 32 characters (fails closed: a missing secret never opens the route); 401 `{ error: 'Unauthorized' }` for a missing or wrong `X-Monitor-Token` (compared with `timingSafeEqual` over SHA-256 digests); 200 `{ windowMinutes, errors }` otherwise, counting `app_logs` rows with `level: 'error'` and `createdAt` in the last `minutes` (integer, default 60, clamped to 5 to 1440). Rate limit 30 per minute per IP. A wrong token writes one `warn` log `monitor.auth_failed` with no token and no IP, never an `error` (so guessing cannot raise the spike count). Behaviour with the secret still missing: the route is 404 and the workflow's error job fails with its clear message; nothing else in the server is affected.
- [ ] `render.yaml` gains the env var `MONITOR_TOKEN` (`sync: false`, no value, a comment that it is set by hand in the dashboard with the same value as the GitHub secret). `docs/security-go-live.md` "Keeping the server awake (D6)" is rewritten to this setup in plain words (the `[human]` steps above, how to test, and the honest notes below).

### Should Have (P1)
- [ ] The first lines of `uptime.yml` explain in two sentences what it does and which settings the Human must make, so a future reader does not delete it as noise.

### Nice to Have (P2)
- none

## UI/UX Notes
- No screen, style or Hebrew text in this plan.
- Page recipe: none — no page is added or changed.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let the monitor ask the server how many errors were logged in the last hour, without exposing any customer data — new route `GET /api/v1/monitor/errors` per the P0 requirement; uses `mongoose.connection.db.collection('app_logs')` and its `level_createdAt` index; mounted in `server/app.js` with one line next to the other `/api/v1` routers and before `app.get('/api/v1/health')`; add `MONITOR_TOKEN` to `render.yaml`; vitest cases for 404 (unset and short token), 401 (missing and wrong), 200 count, window clamp, and that the response has no `message`, `context`, `userId`, `url`, `event` fields; one line in the breadcrumbs — server/routes/monitor.js, server/app.js, server/test/monitor-route.test.js, render.yaml, server/breadcrumbs.md
- [x] A2: Add the scheduled workflow that keeps the live server awake and raises the alerts — `.github/workflows/uptime.yml`, `name: uptime`; triggers `schedule` (cron `2-57/5 * * * *` for the health job, `17 * * * *` for the error job, each job guarded with `if: github.event_name == 'workflow_dispatch' || github.event.schedule == '<its cron>'`) and `workflow_dispatch` with the input `error_threshold`; `permissions: contents: read, issues: write`; `runs-on: ubuntu-latest`; no checkout; health and error jobs, missing-setting messages and log hygiene exactly as the P0 requirements say, using `curl --max-time 60 --silent --output <tmpfile> --write-out '%{http_code} %{time_total}'` and `jq`; alert steps use `gh issue list/create/comment/close` with `GH_TOKEN: ${{ github.token }}` and `--assignee ${{ github.repository_owner }}`; the P1 header comment. Add its entry to `docs/workflow-kit/manifest.json` as `tier: project`, `action: stay`, `refs: []` with a one-line note, copying the shape of the `stale-branches.yml` entry (an additive entry; plan 793's backup workflow adds a different one) — .github/workflows/uptime.yml, docs/workflow-kit/manifest.json
- [x] A3: Replace the manual monitor step with the real setup, in plain words — rewrite "Keeping the server awake (D6)" in `docs/security-go-live.md`: set `LIVE_HEALTH_URL`, check in the Render dashboard that only the live service is pinged, create and set `MONITOR_TOKEN` in Render and GitHub, switch on the failed-workflow email, run the workflow by hand and read the checks; the honest notes copied from Technical Considerations (jitter, 60-day rule, free hours, cost, deploy blip) — docs/security-go-live.md

## Technical Considerations
- Dependencies: `server/services/log-sink.js` (the `app_logs` collection and indexes), `server/middleware/rate-limit.js` (`createRateLimiter`). The live health endpoint is `/api/v1/health` (`server/app.js:243`); `server/routes/public.js:36` has a second `/api/v1/public/health` that this plan does not use. The browser heartbeat stays as it is.
- New files needed: `.github/workflows/uptime.yml`, `server/routes/monitor.js`, `server/test/monitor-route.test.js`.
- Model changes: none.
- Backend / API: one new read-only endpoint `GET /api/v1/monitor/errors?minutes=` (machine caller, one count).
- Auth and validation: no user session; the header `X-Monitor-Token` must equal `MONITOR_TOKEN`; `minutes` must be an integer, else 60, then clamped to 5 to 1440; no other input.
- Security surface: a new secret (`MONITOR_TOKEN`, only in the Render env and GitHub secrets, never in the repo or any log). The endpoint returns one number. The workflow token has `contents: read` and `issues: write` only. `.github/workflows` and `server/routes` are sensitive paths for the lane classifier, so expect the security lane in `/ship`.
- Why an endpoint and not a script against the database: a script needs the Atlas connection string (full access to every business's data) as a GitHub secret and a network rule that lets GitHub's changing runner addresses in (0.0.0.0/0). The endpoint exposes one number behind one token and needs neither.
- Data / migration: none (the existing `level_createdAt` index serves the count).
- Project checks: reuse check (above); `server/breadcrumbs.md` listed in scope; no `any`, single quotes and no semicolons in `.ts`; the workflow is not kit-owned (`docs/workflow-kit/kit-owned.json` lists only `brain-capture-reminder.yml`, `ci.yml`, `security.yml`, `todo-sync.yml`; `rules.yml` and `stale-branches.yml` are `project`/`stay` in the manifest), so `uptime.yml` collides with nothing.
- GitHub facts, stated honestly in the go-live doc:
  - Schedule jitter: scheduled runs start late, commonly 3 to 15 minutes at busy times, and sometimes are skipped. Render sleeps after about 15 minutes without a request, so a 10 minute schedule could leave a sleeping gap; 5 minutes absorbs one or two late runs. It is a strong help, not a guarantee.
  - Cost: the repository `WDD-CODER/foodVibe1.0` is public (`gh repo view`: PUBLIC), so standard runner minutes are free and unlimited. If it ever becomes private, the 2,000 free minutes a month run out (about 8,600 a month at 5 minutes) and the interval would have to go to 30 minutes, which no longer keeps Render awake.
  - GitHub switches off scheduled workflows in a public repository after 60 days with no repository activity; if work stops for two months the keep-awake silently stops.
  - Scheduled workflows run only from `main`, so nothing happens before the merge to main.
  - GitHub emails the person who last changed the cron line when a scheduled run fails, if their settings allow it; the assigned issue is the dependable alert. The issue is public too (public repository), which is why it holds no detail.
  - Render's free tier gives 750 instance hours a month per workspace; one service awake all month uses about 744. Only the live service may be pinged.
  - After a deploy or restart one health run is slow or fails (a cold start takes 30 to 60 seconds) and opens an issue that closes itself on the next green run. Expected.

## Out of Scope
- Plan 795: the in-app "the server is waking up" message.
- Later option: an outside uptime monitor (for example UptimeRobot's free tier, about 5 minute checks) as a second independent watcher. Not now; its free plan is limited to non-commercial use as far as is known, to be verified first.
- The very first page load when the app itself is served by the sleeping service: the browser shows its own wheel before any app code exists; only the keep-awake job prevents it.
- Any paid tier or paid monitor; Slack, SMS or WhatsApp alerts; a status page or uptime history; alerting on `warn` logs or per-business errors.
- Ticking todo H4 in `.claude/todo.md` (the Planner does it after the Human checks pass; `.claude/` is not in this plan's scope).

## Critical Questions
- Q: Add an outside uptime monitor besides the GitHub job? (a) GitHub job only (recommended) (b) GitHub job plus UptimeRobot free (c) UptimeRobot only. A: (a) GitHub job only; the outside monitor is a later option (Human, 2026-12-02)
- Q: Keep the server awake all 24 hours? (a) Yes, around the clock, live service only (recommended) (b) only 06:00 to midnight Israel time. A: (Human, 2026-12-02) (a), and only the live service is pinged: the workflow reads `LIVE_HEALTH_URL` instead of a hard-coded address, and the Human confirms in the hosting dashboard that no older second free service receives the ping

## Execution Notes
- Program: pilot-readiness wave 1, run 1a. Source: audit-P.md P-05. Decisions: Human 2026-12-02.
- Split: this is the server and workflow half of the former single draft; the in-app message is plan 795 (no shared file).
- A builder never sets or prints a secret. Every `[human]` item above waits for the Human after the run branch is merged; the code is safe with the settings still missing (route 404, workflow fails with a clear one-line message).
- scope extended: docs/brain/inventory.md — generated by scripts/inventory.mjs from the new component-families row (kit-checks inventory-stale); the run gate may ask for approval.
- Checks: monitor-route vitest 7 pass; build, lint, test:ci (3321), kit-manifest, breadcrumbs, override, ledger all exit 0. The [human] items wait for the Human.
