# Plan 005 — publish it automatically and wake the app for visitors

Status: draft
Depends-on: 004
Snapshot:

## Problem Statement

After plans 001-004 the marketing site is complete inside its project, but nobody can reach it: it exists only as files
that `node build.mjs` writes on a developer's machine. It needs a public address that updates by itself when the
content changes. And one problem remains for the visitor: the site's main button leads to the app, which sits on a
free server that sleeps and takes about 50 seconds to wake. A visitor who reads the page for a minute should find the
app already awake when they press the button.

## Goals & Success Criteria

**Primary:** every merge to `main` publishes the site to its public address within a few minutes,
and opening the site quietly wakes the app.

- [auto] `pnpm run test` → exits 0, and its output has no `# fail` count above 0 (new tests cover: `.github/workflows/site.yml` runs on pushes to `main` and on pull requests, runs the site's unit tests, builds with `--check-launch`, publishes only from `main`, and asks only for the three permissions it needs; opening the home page sends exactly one request to `<appUrl>/api/v1/health` and a second page view in the same browser session sends none; when that request fails the page shows no error and logs nothing)
- [auto] `pnpm run build` → exits 0 and prints a line starting `SITE_BUILD ok`
- [human] In this project's repository settings on GitHub, under Pages, set the source to "GitHub Actions" · then open the Actions tab and run the "site" workflow on `main` · the run is green and prints the site's address
- [human] Open the published address on a phone and on a desktop · the home page and the three legal pages load in the approved look, and "פתיחת חשבון חינם" opens the app's welcome page
- [human] Open the published address, wait one minute, then press "פתיחת חשבון חינם" · the app opens in a few seconds instead of about 50
- [human] Paste the published address into Google's PageSpeed Insights · the mobile scores for performance and accessibility are 90 or higher (tell the Planner the numbers if not)

## Execution Mode
- Parallel: no — the last plan of the marketing site program
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (this project has none).

```scope
.github/workflows/site.yml
README.md
content/site.json
src/sections/nav.mjs
src/sections/nav.client.mjs
src/client/wake.mjs
test/**
docs/brain/decisions/**
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — a static site with no data, no sign-in and no server of its own; the project has no architecture invariant that these files reach.

## Reuse Check

- none — a new project: every piece is new and is named in the Atomic Sub-tasks; from plan 002 on, a section reuses the helpers plan 001 builds (`src/lib/html.mjs`, the section contract) instead of writing its own.

## Adopt Check

- none — why: no package is added and no `package.json` is written; the workflow uses GitHub's own Pages actions and installs nothing.

## Defaults

<!-- Filled by the Planner of the site project from its own `_shared/product-defaults.md` when the plan is saved there. -->

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Also confirm: `node build.mjs --check-launch` exists (plan 004); `git remote get-url origin` prints a GitHub address (the site's address is derived from it); `appUrl` in `content/site.json` is set. If one is not true, STOP and tell the Human.

## User Stories
- As a chef who clicks a link to foodCo, I want the site to open at once so that I do not give up before seeing the product.
- As a chef who decides to try it, I want the app to open quickly when I press the button so that my first impression is not a blank waiting screen.
- As the owner of foodCo, I want the public site to update by itself after I change a text so that I never publish by hand.

## Functional Requirements

### Must Have (P0)
- [ ] A workflow that tests, builds and publishes the site from `main` to GitHub Pages
- [ ] The same workflow tests and builds on pull requests that touch the site, without publishing
- [ ] Publishing stops with a clear message while a launch fact is missing (`--check-launch`)
- [ ] The site wakes the app once per browser session, silently

### Should Have (P1)
- [ ] The README names the site's public address and explains publishing
- [ ] A decision record explains why the site is a separate static project built from content files, and where it is hosted

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Nothing visible changes on the site in this plan. The wake request shows no spinner, no message and no error.
- Site address: with GitHub Pages and no custom domain the address is `https://<owner>.github.io/<repository name>/`. Every address inside the site is relative (plan 001), so the folder name in the address needs no setting.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [ ] A1: Publish the site by itself on every change — a workflow named `site`: triggers `push` to `main`, `pull_request` and `workflow_dispatch`; top-level `permissions: contents: read`; `concurrency` group `site-pages` without cancelling a running publish; job `build` on `ubuntu-latest`: `actions/checkout@v4`, `actions/setup-node@v4` with Node 22, `node --test "test/unit/**/*.test.mjs"`, then `node build.mjs --check-launch`, then, only when the event is not a pull request, `actions/upload-pages-artifact@v3` with the path `dist`; job `deploy`, only on `main` and not on pull requests, `needs: build`, with `permissions: pages: write, id-token: write`, environment `github-pages`, running `actions/deploy-pages@v4`. The workflow runs no package install (the unit tests and the build use Node's standard library only); the browser tests stay in the local gate — `.github/workflows/site.yml`
- [ ] A2: Set the site's public address so search tags and the site map are written — read `git remote get-url origin`; for `github.com/<owner>/<repo>` set `siteUrl` to `https://<owner lower-case>.github.io/<repo>` (no slash at the end), unless `siteUrl` already holds a value the Human entered (a custom domain), which stays — `content/site.json`
- [ ] A3: Wake the sleeping app while the visitor reads — `shouldWake(storage)` returns true once per browser session (it sets the key `fc-woke` in `sessionStorage`, and returns true without a key when storage is blocked) and `wake(appUrl, fetchFn)` sends `fetchFn(appUrl + '/api/v1/health', { mode: 'no-cors', cache: 'no-store' })` and swallows every failure; the `nav` section writes `data-app-url` on its root element and its client script (plan 001's menu button script) also calls `wake` two seconds after the page loads, when `shouldWake` allows it and `appUrl` is not empty — `src/client/wake.mjs`, `src/sections/nav.mjs`, `src/sections/nav.client.mjs`
- [ ] A4: Record the decision and explain publishing — a decision record in `docs/brain/decisions/` (from its `_TEMPLATE.md` and with the next free number when the workflow kit created that folder; otherwise create `docs/brain/decisions/0001-static-site-from-content-files.md`): context (the app's slow first load and strict page policy; a site whose texts and sections must be editable without layout code), decision (a separate project: a static site built by a small Node script from content files and published to GitHub Pages by its own workflow), consequences (the brand colours are a copy in `src/styles/tokens.css` and are updated by hand when the app's brand changes; the terms page is a copy of the app's terms file; the site and the app are released separately); in `README.md` add a "Publishing" section: what triggers a publish, where to see it, the public address, what `LAUNCH missing` means — `docs/brain/decisions/**`, `README.md`
- [ ] A5: Prove the publishing rules and the wake request with tests — `test/unit/workflow.test.mjs` (reads the workflow as text and asserts: the three triggers; the unit-test and `--check-launch` commands; `upload-pages-artifact` and the `deploy` job are guarded against pull requests; the only permissions named are `contents: read`, `pages: write`, `id-token: write`; the text has no `pnpm install`, `npm install` or `npm ci`), `test/unit/wake.test.mjs` (`shouldWake` true then false with a fake storage, true when storage throws; `wake` calls the address with the two options and does not throw when the fetch rejects), `test/browser/wake.test.mjs` (with the health address intercepted: one request after load, none on a second page in the same session, no console error when the request is aborted) — `test/unit/workflow.test.mjs`, `test/unit/wake.test.mjs`, `test/browser/wake.test.mjs`

## Technical Considerations
- Dependencies: plans 001-004. The app's public `GET /api/v1/health` address (it answers without sign-in; checked in the app's `server/app.js` on 2026-12-02).
- New files needed: `.github/workflows/site.yml`, `src/client/wake.mjs`, `src/sections/nav.client.mjs`, the decision record, three test files.
- The page's Content-Security-Policy from plan 001 already allows a request to the app's origin (`connect-src 'self' <appUrl origin>`). The request is `no-cors`: the site cannot read the answer and does not need to, and the app's allowed-origins list needs no change.
- The workflow installs nothing: the unit tests and the build use Node's standard library only. The browser tests run in the local gate, not in this workflow; `workflow.test.mjs` keeps the workflow free of install commands.
- If the workflow kit installed its own CI workflow in this project, leave it as it is; `site.yml` is a separate file.
- Model changes: none. Backend / API: none (an existing public address is called). Auth and validation: none.
- Security surface: the workflow gets `pages: write` and `id-token: write` only in the `deploy` job and only on `main`; pull requests, including from forks, run tests and a build with read-only permissions and no secrets. The wake request sends no cookie, no header and no body.
- Data / migration: none.

## Out of Scope
- A custom domain's DNS records (the Human's, at the domain registrar) — the plan only sets `siteUrl` if a domain was given.
- Moving the app off the free server, or changing how long it sleeps.
- A link to the site from the app's own README (a one-line change in the app's repository).
- Follow-up: analytics, a contact form, an English version, self-hosted fonts, real screenshots.

## Critical Questions
- none

## Execution Notes
- Program: marketing site, plans 001-005, run in order.
- The four `[human]` cards need the Human's GitHub settings and a published address; none can be checked from a local run.
