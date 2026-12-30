# Plan 1033 — The app guide is checked by script and feeds every page tour

Status: done
Track: feature
Depends-on: none
Snapshot: 0d8f55edeff7ce94401bc3e5b6b8c9eb03efdd69

## Problem Statement

The three first-visit tours (plans 1031, 1032) are hand-written in code, and nothing says when a page has no tour or
when a tour no longer fits its page. The guide in `docs/app-guide` now describes all 55 screens and proposes the tour
steps of 40 of them. This plan makes that guide the one source: a script checks it against the routes, the process book
and the templates, and writes the file the app reads its tours from. The next three plans then only add anchors.

## Goals & Success Criteria

**Primary:** the app shows exactly the tours the guide pages describe, and a new route, a missing anchor or an outdated
tour file fails the checks.

- [auto] `node scripts/app-guide.mjs --check` exits 0.
- [auto] `node --test scripts/test/app-guide.test.mjs` passes, with one case per rule of A1 that must fail: a route without a page, an unknown process id, a process no page names, a module that does not match the route's guard, a live tour whose anchor is missing or stands twice, a text over 90 characters, more than 5 steps, a `readyAnchor` that is no step, an outdated tours file.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` exits 0.
- [auto] `pnpm run test:ci` passes, including the cases of A3 in `src/app/shared/tour/tour.service.spec.ts`.
- [auto] `node scripts/reuse-lint.mjs --check-registry` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `/inventory/list` · with `localStorage.fv_tour_force` set to `1` before the page loads, open the page · the text «המוצרים שלכם» is visible, and no step has the title «חיפוש».
- [human] The dashboard, the products list and the recipe builder show their new tours: the dashboard points at the flame button, the products list has no step about searching or adding, and the recipe builder explains the yield and the approval stamp.
- [human] «אל תציגו לי סיורים» on any first step stops every tour, on every page, also after a new sign-in.
- [human] On a computer and on a phone, each step points at the right control, the box does not cover it, and the texts read naturally in Hebrew.

## Execution Mode
- Parallel: no
- Concurrent plans: none — the next three plans build on it.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing
entry without escalating).

```scope
scripts/app-guide.mjs
scripts/test/app-guide.test.mjs
package.json
docs/app-guide/**
public/assets/data/tours.he.json
public/assets/data/dictionary.json
src/app/shared/tour/**
src/app/shared/breadcrumbs.md
src/app/core/components/header/header.component.html
src/app/core/components/header/header.component.ts
src/app/core/components/header/header.component.spec.ts
src/app/core/components/hero-fab/hero-fab.component.html
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html
src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.html
src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.html
src/app/pages/recipe-builder/recipe-builder.page.html
src/app/shared/approve-stamp/approve-stamp.component.html
AGENTS.md
docs/agent/plan-checks.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
e2e/ui/1031-1.spec.ts
e2e/ui/1032-1.spec.ts
e2e/ui/1032-2.spec.ts
e2e/ui/1033-*.spec.ts
e2e/helpers/qa-session.ts
.github/workflows/rules.yml
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside the
`## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope; offer
`approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — a static file and client code; no server code, no schema, no stored data.

## Reuse Check

- `scripts/app-guide.mjs` — family: none — rung: 4 — why: `scripts/operator-coverage.mjs` checks the assistant's actions, skills and process pages; this one checks screens, routes and templates. Read its header reader and copy the approach — uses: none (a script)
- tours loaded from a file — family: tour — rung: 2 — why: the `tour` family gets its data from `tours.he.json` in place of the TypeScript files — uses: .c-tour
- `tour-registry` (`src/app/shared/tour/tour-registry.service.ts`) — family: tour — rung: 2 — why: the family's loader of the tours file, in place of the TypeScript registry — uses: .c-tour

## Adopt Check

- scripts/app-guide.mjs — verdict: skip — why: a small project check on our own files; the tours keep the wrapper of plan 1031

## Defaults

- loading-and-error-states — exception — why: no screen loads anything new; a tours file that does not load means no tour and one warn line
- one-breakpoint-set — exception — why: no @media is written
- house-tooltip — exception — why: no control with an explanation is added
- tooltip-tap-dismiss — exception — why: no tooltip is added
- hints-in-tooltips — exception — why: no dialog text is added
- house-keyboard-focus — exception — why: no control is added; the tour box keeps its focus rules
- anchored-popup — exception — why: the tour box is placed by the package (accepted for plan 1031)
- modal-centered — exception — why: the tour box is not a modal
- modal-scrollable — exception — why: the tour box is not a modal
- empty-state-on-list — exception — why: no list is added
- app-list-container — exception — why: attributes only on list pages
- row-action-icons — exception — why: no row action is added
- house-column-carousel — exception — why: attributes only
- confirm-destructive-action — exception — why: nothing is deleted by a user
- disabled-explains-why — exception — why: no control is disabled
- deleted-product-keeps-recipe-row — exception — why: no product or recipe data is touched
- unsaved-changes-on-leave — exception — why: no form is added
- ai-knows-now — exception — why: no AI request is made
- show-source-file — exception — why: no upload is made
- live-summary — exception — why: no draft form is added
- house-scroll — exception — why: no scroll area is added
- loader-centered — exception — why: no loader is added

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one line
per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef on a page I have not used, I want to be told only what I could not have guessed so that the guide is worth my minute.
- As a chef who said no to tours, I want none to come back when new ones are added.

## Functional Requirements

### Must Have (P0)
- [x] `docs/app-guide` is the only place a tour's text, order and anchors are written.
- [x] The app loads the tours file once, after sign-in; it is not in the first bundle, and its texts are not in `dictionary.json`.
- [x] A step can depend on a module; a page's tour can depend on its query.
- [x] A tour, and the header button, exist for a user only when at least 2 of its steps are his (role and modules).
- [x] «אל תציגו לי סיורים» is remembered as one word, `all`, so tours added later stay silent too.

## UI/UX Notes
- Page recipe: recipe-board — dashboard (no frame change: attributes only)
- Page recipe: recipe-list — products list (no frame change: attributes only)
- Page recipe: recipe-form — recipe builder (no frame change: attributes only)
- The tour box and the header button look as they do now.
- Why the texts are not in `dictionary.json`: they are content, like the terms (`public/assets/legal/terms.he.json`), and the dictionary's reverse map turns Hebrew values back into stored keys, so a step titled like a category or a unit could be stored by mistake. Button words (`tour_next`, `tour_skip` …) stay in the dictionary.

## Mockups
- none — the approved tour box of plan 1031 as it is; only its texts and the control it points at differ

## Atomic Sub-tasks

- [x] A1: The guide script — `scripts/app-guide.mjs [--check | --write] [--root=<dir>]`, no packages, header lines read as in `scripts/operator-coverage.mjs`. `--check` (also the default) fails, one line per problem, when: a page breaks the format of `docs/app-guide/README.md` (keys, `title` of a step over 4 words, `text` over 90 characters, over 5 steps, `readyAnchor` that is no step's anchor); a route of `src/app/app.routes.ts` that draws a page is in no page's `routes` and not in `docs/app-guide/excluded.json` (redirects, `**` and empty parents do not count), or a page names a route that does not exist; a page's `modules` differ from the route's `moduleGuard` (an extra module on a route with no guard is allowed); a process id has no file in `docs/operator/processes`, or a process file is named by no page and not excluded; an anchor of a page with `live: true` is not exactly once as `data-tour="…"` in the templates under `src/app` (two pages may share one anchor); `public/assets/data/tours.he.json` is not what `--write` would write. `--write` writes that file from the live pages only, sorted by id: `[{ id, routes, query, notWithQuery, modules, readyAnchor, steps: [{ anchor, title, text, side, ownerOnly, module }] }]`, empty keys left out, a tour's own `routes` before the page's. Add `"guide:check": "node scripts/app-guide.mjs --check"` to `package.json`. Write `scripts/test/app-guide.test.mjs` on temporary trees, plus one case that runs the check on the repository itself, so CI's `test:scripts` guards it. — `scripts/app-guide.mjs`, `scripts/test/app-guide.test.mjs`, `package.json`
- [x] A2: The tours come from the file — in `src/app/shared/tour/tour.types.ts` a step has `title` and `text` in place of `titleKey` and `textKey`, and `module?: ModuleKey`; a tour has `routes: string[]`, `query?: string`, `notWithQuery?: string`. Replace `tour-registry.ts` and the files under `tours/` with a `TourRegistryService` that loads `/assets/data/tours.he.json` once when a user is signed in (signal; a failed load logs `tour.load.failed` at warn and leaves no tours). The setup-status watcher of the dashboard tour stays code: a small map from tour id to `watchData`. Remove the `tour_dash_*`, `tour_inv_*` and `tour_rb_*` keys from the dictionary (added by plans 1031 and 1032, used nowhere else). — `src/app/shared/tour/**`, `public/assets/data/dictionary.json`
- [x] A3: The engine learns the guide's rules — in `src/app/shared/tour/tour.service.ts`: a route matches segment by segment, `:id` matches any one segment, and the whole path must match; among several matches a tour with a `query` wins over one without, then the one with fewer `:id` segments; `query` `"tab=metadata"` must be in the URL; the user's steps are those left after `ownerOnly` and `module` (`ModuleService.has`), and with fewer than 2 there is no tour and no header button; «אל תציגו לי סיורים» calls `markSeen(['all'])`, and `all` in `user.toursSeen` stops every auto-start (the header button still works); the look for a tour runs again when the tours file or the modules arrive. Spec cases for each of these, and the existing cases kept. — `src/app/shared/tour/tour.service.ts`, `src/app/shared/tour/tour.service.spec.ts`
- [x] A4: The first three pages — put the anchors that `docs/app-guide/dashboard.md`, `inventory-list.md` and `recipe-builder.md` name on the elements their `on` names, remove the `data-tour` attributes no page names any more, set `live: true` in the three pages, run `--write`. Check each anchor has a size at 360 px and 1440 px (`display: contents` has none); `src/app/shared/tour/tour-anchors.spec.ts` follows the new anchors. — `src/app/core/components/header/header.component.html`, `src/app/core/components/hero-fab/hero-fab.component.html`, `src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html`, `src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.html`, `src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.html`, `src/app/pages/recipe-builder/recipe-builder.page.html`, `src/app/shared/approve-stamp/approve-stamp.component.html`, `docs/app-guide/**`, `public/assets/data/tours.he.json`
- [x] A5: The `[ui]` tests — `e2e/ui/1033-1.spec.ts` for the `[ui]` item; `e2e/ui/1031-1.spec.ts`, `e2e/ui/1032-1.spec.ts` and `e2e/ui/1032-2.spec.ts` expect the new texts. — `e2e/ui/1033-1.spec.ts`, `e2e/ui/1031-1.spec.ts`, `e2e/ui/1032-1.spec.ts`, `e2e/ui/1032-2.spec.ts`
- [x] A6: Everybody finds the guide — a row in the skill triggers of `AGENTS.md`: "How is something done in the app; a new screen; a control that moves or changes its name" → `docs/app-guide/README.md` (`node scripts/app-guide.mjs --check`); in `docs/agent/plan-checks.md` under Page recipe: a plan that adds a route lists `docs/app-guide/<id>.md` and `public/assets/data/tours.he.json` in its scope and a step that writes the page; the `tour` entry of `docs/brain/component-families.md` says a tour is a guide page; folder map and inventory (`node scripts/inventory.mjs`). — `AGENTS.md`, `docs/agent/plan-checks.md`, `docs/brain/component-families.md`, `docs/brain/inventory.md`, `src/app/shared/breadcrumbs.md`, `docs/workflow-kit/manifest.json`

## Technical Considerations
- Dependencies: the `tour` family of plans 1031 and 1032; the guide pages on the run branch.
- New files needed: `scripts/app-guide.mjs`, `scripts/test/app-guide.test.mjs`, `public/assets/data/tours.he.json`, the registry service, `e2e/ui/1033-1.spec.ts`.
- Model changes: none stored; `toursSeen` may hold `all`, which the existing body schema accepts.
- Backend / API: none. Auth and validation: none. Security surface: none (a public static file with help texts).
- Data / migration: none — whoever pressed «אל תציגו לי סיורים» before this plan has the three old ids, so new tours do open once for them.
- Project checks: the error-log item; page recipe lines; folder maps in scope. Model option: not relevant, fixed texts.

## Out of Scope
- Anchors and tours of the other 37 pages (the next three plans).
- A help page inside the app, and the assistant reading the guide.
- Fixing the oddities the guide pages list under Good to know.

## Critical Questions
- Q: Where does the full guide live? A: one shared source in the project, on top of the process book, that later features use too — Dandan, 2026-12-29
- Q: When does a tour open by itself? A: every page, once — Dandan, 2026-12-29

## Execution Notes
- Planner 2026-12-30: `test:server`, `test:ci`, the build and the lint are run by the gate, after the builder. List each one only in checksRun, with status not-run, never in notDone.
- Planner 2026-12-30: the guide pages in `docs/app-guide` are on the run branch `orch/app-guide`, written before the run. The Human chose: every page opens its tour once, on the first visit; one run branch; no merge to main before his word.
- Builder: `node --test scripts/test/app-guide.test.mjs` -> exit 0, pass 15, fail 0; `node scripts/app-guide.mjs --check` -> ok (71 routes, 55 pages, 3 live tours).
- Builder: `pnpm run build` -> exit 0.
- Builder: focused Angular specs, one `ng test` run with one `--include` per file -> exit 0, TOTAL 562 SUCCESS; focused script tests 89/89; focused server tests (vitest) 333/333.
- Builder: A4 size check was read from the styles only (no `display: contents` / `display: none` on an anchor), not measured in a browser. On a phone the price column can fall, and its step is then dropped.
- behaviour: the dashboard guide page had 6 steps (limit 5); the «משהו לא עובד?» step and its `data-tour="header-support"` are removed (that button has its own hint) — reverse: put the step back in `docs/app-guide/dashboard.md` in place of another one, add the attribute, run `--write`.
- behaviour: the guide check reads every id segment of a route as `:id` (`/receiving/:orderId` matches the page's `/receiving/:id`) — reverse: drop `sameIds` in `scripts/app-guide.mjs` and write the real names in the pages.
- behaviour: a tours file that failed to load is not asked for again until the app is reloaded — reverse: clear `isAsked_` in the error branch of `tour-registry.service.ts`.
- Builder (retry): `guide-typos-pass` fixed — unknown header and tour keys and unknown module keys now fail the check; `node --test scripts/test/app-guide.test.mjs` -> exit 0, pass 17, fail 0; the tester's script prints OK.
- Builder (retry): `guide-only-pr-skips-check` open — the fix is a step `run: node scripts/app-guide.mjs --check` in `.github/workflows/rules.yml`, which is outside the scope.
- Builder (answer 1033-1, approved by the Human): `guide-only-pr-skips-check` fixed — `.github/workflows/rules.yml` has the step `App guide` (`node scripts/app-guide.mjs --check`).

- Closed 2026-12-30: the Human answered the cards with done; merged to main in #839.
