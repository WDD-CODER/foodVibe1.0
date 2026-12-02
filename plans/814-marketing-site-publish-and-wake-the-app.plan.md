# Plan 814 — Marketing site: publish it automatically and wake the app for visitors

Status: draft
Depends-on: 813
Snapshot: df07c93

## Problem Statement

After plans 810-813 the marketing site is complete inside the repo, but nobody can reach it: it exists only as files
that `node site/build.mjs` writes on a developer's machine. It needs a public address that updates by itself when the
content changes. And one problem remains for the visitor: the site's main button leads to the app, which sits on a
free server that sleeps and takes about 50 seconds to wake. A visitor who reads the page for a minute should find the
app already awake when they press the button.

## Goals & Success Criteria

**Primary:** every merge to `main` that changes the site publishes it to its public address within a few minutes,
and opening the site quietly wakes the app.

- [auto] `node --test "site/test/**/*.test.mjs"` → exits 0, and its output has no `# fail` count above 0 (new tests cover: `.github/workflows/site.yml` runs on pushes to `main` and on pull requests that touch `site/**`, runs the site's unit tests, builds with `--check-launch`, publishes only from `main`, and asks only for the three permissions it needs; opening the home page sends exactly one request to `<appUrl>/api/v1/health` and a second page view in the same browser session sends none; when that request fails the page shows no error and logs nothing)
- [auto] `pnpm run build` → exits 0
- [human] In the repository's settings on GitHub, under Pages, set the source to "GitHub Actions" · then open the Actions tab and run the "site" workflow on `main` · the run is green and prints the site's address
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
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
.github/workflows/site.yml
site/README.md
site/content/site.json
site/src/sections/nav.mjs
site/src/sections/nav.client.mjs
site/src/client/wake.mjs
site/test/**
README.md
docs/brain/decisions/0036-marketing-site-static-folder.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — a new workflow file, static site files and one decision record; the wake request is a plain `GET` to the app's existing public health address and carries no data, so no ownership, tenancy or validation rule is reached.

## Reuse Check

- none — the site is a separate static folder outside the Angular app: it adds no component, util, pipe, service or `.c-*` class to `src/`.

## Adopt Check

- none — why: no package is added and no `package.json` is written; the workflow uses GitHub's own Pages actions and installs nothing.

## Defaults

- loading-and-error-states — exception — why: the wake request is invisible by design; its failure must not show anything, and the page has no data to load
- hints-in-tooltips — exception — why: the site has no hints or tooltips; every control has a visible label or an aria-label
- unit-dropdown-add — exception — why: the site has no unit dropdown; units appear only as fixed demo text
- one-breakpoint-set — exception — why: the default's piece is the Sass breakpoint set in src/styles.scss, which a plain-CSS site outside the app cannot import
- house-tooltip — exception — why: the site has no tooltip
- tooltip-tap-dismiss — exception — why: the site has no tooltip

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Also confirm: `server/app.js` still answers `GET /api/v1/health` without sign-in; `node site/build.mjs --check-launch` exists (plan 813); `docs/brain/decisions/` has no file numbered 0036 yet (if it has, use the next free number, rename the scope line through the Escalation Protocol and say so in Execution Notes); the Critical Question below is answered. If one is not true, STOP and tell the Human.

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
- [ ] The repository README names the site and its address
- [ ] A decision record explains why the site is a separate static folder and where it is hosted

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: none — no page is added or reshaped.
- Nothing visible changes on the site in this plan. The wake request shows no spinner, no message and no error.
- Site address: with GitHub Pages and no custom domain the address is `https://wdd-coder.github.io/foodVibe1.0/`; set `siteUrl` in `site/content/site.json` to it (without the last slash) unless the Human gave a domain in the Critical Question. Every address inside the site is relative (plan 810), so the folder name in the address needs no setting.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [ ] A1: Publish the site by itself on every change — a workflow named `site`: triggers `push` to `main` and `pull_request`, both limited to the paths `site/**`, `public/assets/legal/terms.he.json` and `.github/workflows/site.yml`, plus `workflow_dispatch`; top-level `permissions: contents: read`; `concurrency` group `site-pages` without cancelling a running publish; job `build` on `ubuntu-latest`: `actions/checkout@v4`, `actions/setup-node@v4` with Node 22, `node --test "site/test/unit/**/*.test.mjs"`, then `node site/build.mjs --check-launch`, then, only when the event is not a pull request, `actions/upload-pages-artifact@v3` with the path `site/dist`; job `deploy`, only on `main` and not on pull requests, `needs: build`, with `permissions: pages: write, id-token: write`, environment `github-pages`, running `actions/deploy-pages@v4`. The workflow runs no package install (the unit tests and the build use Node's standard library only); the browser tests stay in the local gate — `.github/workflows/site.yml`
- [ ] A2: Set the site's public address so search tags and the site map are written — `siteUrl` per UI/UX Notes — `site/content/site.json`
- [ ] A3: Wake the sleeping app while the visitor reads — `shouldWake(storage)` returns true once per browser session (it sets the key `fc-woke` in `sessionStorage`, and returns true without a key when storage is blocked) and `wake(appUrl, fetchFn)` sends `fetchFn(appUrl + '/api/v1/health', { mode: 'no-cors', cache: 'no-store' })` and swallows every failure; the `nav` section writes `data-app-url` on its root element and its new client script calls `wake` two seconds after the page loads, when `shouldWake` allows it and `appUrl` is not empty — `site/src/client/wake.mjs`, `site/src/sections/nav.mjs`, `site/src/sections/nav.client.mjs`
- [ ] A4: Record the decision and point people to the site — the decision record from `docs/brain/decisions/_TEMPLATE.md`: context (the app's slow first load and strict page policy, a site that must be editable without layout code), decision (a separate static folder `site/` built by a zero-dependency Node script from content files, published to GitHub Pages by its own workflow), consequences (brand colours are copied in `site/src/styles/tokens.css` and must be updated by hand when the app's brand changes; the site's Hebrew lives in `site/content/`, not in `dictionary.json`; the old copy of the app on GitHub Pages is replaced); in the repository `README.md` add one line under the "Live demo" heading: the site's address and "the public marketing site, built from `site/`"; in `site/README.md` add a "Publishing" section: what triggers a publish, where to see it, what `LAUNCH missing` means — `docs/brain/decisions/0036-marketing-site-static-folder.md`, `README.md`, `site/README.md`
- [ ] A5: Prove the publishing rules and the wake request with tests — `site/test/unit/workflow.test.mjs` (reads the workflow as text and asserts: the three path filters on both triggers; the unit-test and `--check-launch` commands; `upload-pages-artifact` and the `deploy` job are guarded against pull requests; the only permissions named are `contents: read`, `pages: write`, `id-token: write`; the text has no `pnpm install`, `npm install` or `npm ci`), `site/test/unit/wake.test.mjs` (`shouldWake` true then false with a fake storage, true when storage throws; `wake` calls the address with the two options and does not throw when the fetch rejects), `site/test/browser/wake.test.mjs` (with the health address intercepted: one request after load, none on a second page in the same session, no console error when the request is aborted) — `site/test/unit/workflow.test.mjs`, `site/test/unit/wake.test.mjs`, `site/test/browser/wake.test.mjs`

## Technical Considerations
- Dependencies: plans 810-813. The app's `GET /api/v1/health` (`server/app.js`), read only.
- New files needed: `.github/workflows/site.yml`, `site/src/client/wake.mjs`, `site/src/sections/nav.client.mjs`, the decision record, three test files.
- The page's Content-Security-Policy from plan 810 already allows a request to the app's origin (`connect-src 'self' <appUrl origin>`). The request is `no-cors`: the site cannot read the answer and does not need to, and the app's allowed-origins list needs no change.
- The workflow file is new and is not in `docs/workflow-kit/kit-owned.json`, so it is a FoodVibe-only file, not a kit change. It contains no install command, lockfile name or package manager, so the kit manifest's coupling check has nothing to record; `workflow.test.mjs` keeps it that way.
- `.claude/workflows/deploy.yml` (kit-owned, an old workflow that published the app to GitHub Pages) is not active and is left as it is.
- Model changes: none. Backend / API: none (an existing public address is called). Auth and validation: none.
- Security surface: the workflow gets `pages: write` and `id-token: write` only in the `deploy` job and only on `main`; pull requests, including from forks, run tests and a build with read-only permissions and no secrets. The wake request sends no cookie, no header and no body.
- Data / migration: none.
- Project checks: no app or server code is touched, so the log-query item does not apply; no step meets the model-option trigger.

## Out of Scope
- A custom domain's DNS records (the Human's, at the domain registrar) — the plan only sets `siteUrl` if a domain was given.
- Moving the app off the free server, or changing how long it sleeps.
- Follow-up: analytics, a contact form, an English version, self-hosted fonts, real screenshots.

## Critical Questions
- Q: Where is the site published? GitHub Pages is free, fast and already switched on for this repository, but it serves one site per repository: the old copy of the app at `https://wdd-coder.github.io/foodVibe1.0/` (the `gh-pages` branch) will be replaced by the marketing site. Options: 1. GitHub Pages, replacing the old app copy (recommended; the live app is on Render) · 2. GitHub Pages with a custom domain you own (give the domain) · 3. a separate free static site on Render (this plan is then rewritten for Render before it runs). A: open

## Execution Notes
- Program: marketing site, plans 810-814, run in order. This plan cannot start until the Critical Question is answered.
- The four `[human]` cards need the Human's GitHub settings and a published address; none can be checked from a local run.
