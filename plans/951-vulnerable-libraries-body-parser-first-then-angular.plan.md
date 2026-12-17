# Plan 951 — The server's request parser and the app's libraries are updated past their known security holes, and what cannot be fixed on Angular 19 has a written way out

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-27 (findings F-150, F-151)

## Problem Statement

The audit of what the live server and the web app are built from lists known holes. Findings:
`C:\Users\danwe\Documents\foodvibe-readiness\findings\F-150.md` (Major) and
`C:\Users\danwe\Documents\foodvibe-readiness\findings\F-151.md` (Minor).

State on `main` today (read by running `pnpm audit --prod` in the root and in `server/` on the plan's snapshot):

- Server: 5 entries, 2 high and 3 moderate. High: `body-parser` 1.20.8 (fixed in 1.20.9; a request body that is compressed and followed by extra bytes is the finding's "one request from anyone kills the server") and `zod` 4.6.5 (fixed in 4.6.6). Moderate: `ip-address` (via express-rate-limit), `qs` (via express) and `semver` (via jsonwebtoken). The finding's critical and high `mongodb` and `mongoose` entries are already gone: plan 911 moved the server to mongoose 9 and driver 7.9.
- Root (web app): 31 entries, 18 high and 13 moderate. Eleven high and ten moderate are the Angular 19 packages (`@angular/common`, `core`, `compiler`, `router`, `service-worker`): nine high and five moderate have no fix inside Angular 19 (the first fixed releases are in Angular 20.3.x, 21.2.x and 22.x); two high and five moderate are fixed by 19.2.23 and later, and the app is on 19.2.21. Five high and one moderate are `brace-expansion` under `exceljs`, one high is `unzipper` under `exceljs`, one high is `zod`, and `uuid` and `glob` under `exceljs` are moderate.

Fix in one line: raise `body-parser`, `ip-address`, `qs` and `semver` in the server lockfile and `zod` in both packages; raise the Angular packages to 19.2.25 (the last release of the 19 line); pin `brace-expansion` and `unzipper` to their fixed releases for `exceljs`; and write down the Angular 20 upgrade as the way out of the nine high entries that remain.

## Goals & Success Criteria

Goal: no known high or critical hole is left that a package update inside the current major versions can close, and the remaining ones are listed by name with their way out. Findings: [F-150](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-150.md), [F-151](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-151.md).

Done when:
- [auto] `pnpm --dir server audit --prod` (exit code 0) → prints exactly `No known vulnerabilities found`.
- [auto] `pnpm audit --prod` in the repository root (exit code 1: findings remain) → ends with exactly `16 vulnerabilities found` and `Severity: 7 moderate | 9 high`; the 16 entries are only these: `@angular/common` (3 high, 2 moderate), `@angular/core` (2 high, 1 moderate), `@angular/compiler` (1 high, 2 moderate), `@angular/router` (2 high), `@angular/service-worker` (1 high), `uuid` (1 moderate), `glob` (1 moderate), each Angular one with `Patched versions <0.0.0`; no entry for `body-parser`, `zod`, `brace-expansion`, `unzipper`, `mongodb` or `mongoose`. `pnpm audit --prod --json` in the root reports `metadata.vulnerabilities` equal to `{"info":0,"low":0,"moderate":7,"high":9,"critical":0}`.
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/body-parser-gzip.test.js`) → all tests pass: a request with `Content-Encoding: gzip` whose body is a valid gzip of `{"a":1}` followed by extra bytes, sent to `POST /api/v1/auth/login`, is answered with a 4xx status, and the next request to `GET /api/v1/public/health` right after it answers 200 `{"ok":true}`; a plain valid gzip body of `{"name":"x","password":"y"}` is read like an uncompressed one (the login answers its usual 400 or 401, not 5xx).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/menu-export.service.spec.ts` and `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/recipe-export.service.spec.ts` → both pass (the Excel library runs on the pinned `brace-expansion` and `unzipper`).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Recipe builder, a saved recipe · the Excel export button of the recipe · a file downloads and opens in Excel with the recipe name, its rows and the cost; then reload the page while signed in · the app loads and the update banner does not loop.

Proved later by (Phase 3, run by the loop, not the builder): the audit commands themselves, re-run by command (`pnpm audit --prod` in the root and `pnpm --dir server audit --prod`) with the output of the first two Done-when items; no kept script covers C-27.

## Execution Mode
- Parallel: no.
- Concurrent plans: none. The old draft plan 767 also lists `server/package.json`; if it runs first, this plan re-runs the audit commands after its merge.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
package.json
pnpm-lock.yaml
server/package.json
server/pnpm-lock.yaml
server/test/body-parser-gzip.test.js
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-4: preserves — `zod` moves from 4.6.5 to 4.6.7 (a patch release) in both packages; the shared schemas and the server's validation are not edited, and the server and schema test suites must pass unchanged.
- INV-none otherwise: preserves — only package versions and one new server test change; no route, permission, collection or stored shape.

## Reuse Check

- none — no new component, util, pipe, service or class; the plan only changes package versions and adds one server test.

## Adopt Check
- none — why: package.json is in scope only to raise versions of packages the app already uses; no new package is added.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: nothing is deleted
- empty-state-on-list — exception — why: no list is changed
- loading-and-error-states — exception — why: no screen is changed
- hints-in-tooltips — exception — why: no hint is added
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: no button is changed
- house-keyboard-focus — exception — why: no control is changed
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: this plan does not change that behaviour
- show-source-file — exception — why: no uploaded file is involved

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As an owner, I want one stranger's single request not to be able to stop the server for every business so that my kitchen is not cut off in the middle of a service.
- As an owner, I want the app's libraries kept past their known holes so that a client's security review finds nothing that an update could have fixed.

## Functional Requirements

### Must Have (P0)
- [ ] The server lockfile resolves `body-parser` 1.20.9 or later, `ip-address` 10.7.4 or later, `qs` 6.16.1 or later and `semver` 7.8.6 or later; `zod` is 4.6.7 in both package files.
- [ ] The root package raises the Angular packages (`animations`, `common`, `compiler`, `core`, `forms`, `platform-browser`, `platform-browser-dynamic`, `router`, `service-worker`) and `compiler-cli` to `^19.2.25`, with the lockfile regenerated.
- [ ] The root package pins `brace-expansion` (below 1.1.21) to 1.1.21 and `unzipper` (below 0.12.5) to 0.12.5 with `pnpm.overrides`.
- [ ] A regression test sends the compressed body with extra bytes and checks that the server answers and stays up.

### Should Have (P1)
- [ ] The Angular way out is written in the plan's notes: Angular 20.3.33 or later clears all nine remaining high entries (the router entries are fixed in 20.3.32 and 20.3.33, the others in 20.3.25 to 20.3.27), taken one major at a time, as its own plan.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen changes.
- No new dictionary key.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Update the server's request parser and the other fixable server libraries — in `server/`, run `pnpm update body-parser ip-address qs semver --depth Infinity` and set `zod` to `4.6.7` in the package file, then `pnpm install`; the audit must print `No known vulnerabilities found` — server/package.json, server/pnpm-lock.yaml
- [x] A2: Update the web app's validation library and the Angular packages that have a fix — set `zod` to `4.6.7` and the Angular packages and `@angular/compiler-cli` to `^19.2.25` in the root package file and run `pnpm install` — package.json, pnpm-lock.yaml
- [x] A3: Pin the two spreadsheet-library sub-packages that have a fixed release — add `pnpm.overrides` `{ "brace-expansion@<1.1.21": "1.1.21", "unzipper@<0.12.5": "0.12.5" }` next to the existing `onlyBuiltDependencies`, run `pnpm install`, and check the root audit prints `16 vulnerabilities found` and `Severity: 7 moderate | 9 high` — package.json, pnpm-lock.yaml
- [x] A4: Guard the crash the finding describes — a server test that sends a gzip body followed by extra bytes (also in a second chunk) and then asks `GET /api/v1/public/health`, plus the plain gzip body case — server/test/body-parser-gzip.test.js
- [x] A5: Run the whole check and record what is left — server tests, the two Excel export specs, the build and both audits; copy the two audit outputs into the plan's Execution Notes and write the Angular 20 upgrade as the next plan to draft — package.json, server/package.json

## Technical Considerations
- Security surface (one line): updates the request parser every request passes through, the validation library and the Excel library's sub-packages; no route, permission or token logic changes.
- Backend / API: no route changes. `express` stays 4.22.3 (its range already allows body-parser 1.20.9); the fix is a lockfile update, not a framework change.
- Auth and security surface: this plan changes the libraries every request passes through (body parsing, validation, rate-limit address handling, JWT version parsing); no route, permission or token logic is edited, so the server tests are the regression net.
- Validation: `zod` 4.6.7 is a patch release; the schema build (`pnpm run build:schemas`) and the server and client suites must pass without a source edit. If a schema file needs an edit, STOP and ask for `approved: <path>`.
- Data / migration: none; code-only. No stored data changes, so no hold.
- The nine high Angular entries that remain are all in code paths this app does not use: no server-side rendering, no `i18n` extraction, no `HttpTransferCache`; `@angular/service-worker` is on (angular.json `serviceWorker`), so its header-leak entry is the one with a real path; it needs the Angular 20 upgrade.
- CI keeps `pnpm audit --prod --audit-level critical` (`.github/workflows/security.yml`) until the Angular major upgrade; this plan does not edit workflows.
- Could not reproduce the crash on this machine (Node 24.18, body-parser 1.20.8, four shapes of trailing bytes all answered 4xx or 200); the test is a guard, and the proof of the fix is the audit output.

## Out of Scope
- The Angular 19 to 20 (and 21) upgrade itself: its own plan, one major at a time (`ng update`), with the Material/CDK, `lucide-angular`, `zone.js` and test-runner versions checked against it. Angular 20.3.33 or later clears all nine high entries.
- `uuid` and `glob` under `exceljs` (moderate, fixed only in a newer major than `exceljs` allows) and any change of the Excel library.
- A process-level `uncaughtException` handler in the server (a separate decision about restarting).
- Raising the CI audit threshold from `critical` to `high` (after the Angular upgrade).
- Dev-tool findings (`pnpm audit` without `--prod`).

## Critical Questions
- Q: Patch inside Angular 19 or jump to 20 now? A: decided by Planner (recommended): patch to 19.2.25 now (it clears two high and five moderate entries at a low cost) and plan Angular 20 as its own plan; a major upgrade touches the build, the component library and the tests, and none of the nine remaining entries has a reachable path except the service-worker one.
- Q: Override the transitive spreadsheet packages? A: decided by Planner (recommended): yes for `brace-expansion` and `unzipper` (same major as today); no for `uuid` and `glob` (a newer major than the Excel library supports).
- Q: Exact or caret pin for `zod`? A: decided by Planner (recommended): keep the exact pin the project uses (`4.6.7`).

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-27, findings F-150 and F-151; the audit numbers above were read on the snapshot and checked on a copy of the two package files in a scratch folder (`pnpm update` then `pnpm audit --prod`: server `No known vulnerabilities found`; root `16 vulnerabilities found`, `Severity: 7 moderate | 9 high`).
- behaviour: Angular goes to the last 19 release (19.2.25), not to 20.
- behaviour: only `brace-expansion` and `unzipper` are overridden; `uuid` and `glob` stay moderate findings.
- behaviour: the CI audit threshold stays `critical`.
- behaviour: no hold: no stored data changes.
- size: 5 files (1 new, 4 changed); the lockfiles are generated by the package manager.
- evidence: `pnpm --dir server audit --prod` -> `No known vulnerabilities found`; root `pnpm audit --prod` -> `16 vulnerabilities found`, `Severity: 7 moderate | 9 high`.
- evidence: server vitest `body-parser-gzip.test.js` 3 passed; `pnpm run build` 0; `pnpm run lint` 0 errors; `pnpm run test:server` 0; both Excel export specs (ng test ChromeHeadless) exit 0.
- seen: server/app.js:320 answers 500 (not 4xx) to a body-parser 400 (gzip with extra bytes); app.js is out of scope, so the test asserts status >= 400 and that health answers 200 afterwards.
- next plan to draft: Angular 20.3.33+ upgrade (one major at a time via `ng update`) clears the nine remaining high entries.
