# Plan 993 — Style QA judges a 600 px screen as the tablet it is in this project, not as a phone

Status: draft
Track: fix
Depends-on: 989
Caused-by: unknown
Snapshot: 5546796c
Source: Style QA on main 2026-12-23, FINAL/styleqa-main-2026-12-23-all.md (every P1, P2 and L6 "no scroll-snap" finding measured at exactly 600 px wide: P1-3ad6b5fc, P1-e0eda2aa, P1-d643e362, P1-f40f74a7, P2-37cc5d95, P2-38efbc6f, P2-4d399096, L6-bcdf3e94, and the 103 `app-scroll-rail` "tap target 28×28px" ids that list only 600)

## Problem Statement

Style QA treats a screen as a "phone" when its width is at most `PHONE_MAX`. The checker's constant is `export const PHONE_MAX = 620` (`scripts/styleqa/probe.mjs`, line 30). FoodVibe's one breakpoint set says a phone ends at 599 px: `$break-phone-max: 599px` (`src/app/core/styles/_breakpoints.scss`, tablet from `$break-tablet-min: 600px`), and `scripts/test/breakpoints-no-literals.test.mjs` already keeps the scss, `src/styles.scss` and `src/app/core/utils/breakpoints.ts` (`PHONE_MAX = 599`) equal. The probe is the one copy nobody keeps equal.

Style QA's widths include 600 px (the first tablet width). Because 600 ≤ 620, the sweep judges the tablet layout with the phone rules: P1 "tap target under 44 px at the phone width", P2 "more than 2 action buttons in one row at the phone width", and L6 "scrolls sideways with no scroll-snap at phone width" (`l6()` reads `PHONE_MAX` itself; `phoneLayout()` runs when `opts.phone` is set, and `scripts/styleqa/sweep.mjs` sets `phone` and `touch` from `vp.width <= PHONE_MAX` on line 244 and opens the browser context as a mobile, touch device on line 206). The Human decided on 2026-12-23 that 600 px is a tablet here (for example the scroll-rail arrows stay 28 px on a tablet). So every finding measured only at 600 px is a false reading of the checker, not a defect of the app:

- P1 at 600 only: the 103 `app-scroll-rail` "tap target 28×28px" findings (the rail arrows, 28 px on a tablet by decision), the top bar's `P1-3ad6b5fc` (70×31) and `P1-e0eda2aa` (36×36) on `/welcome` at 600.
- P2 at 600 only: `app-page-header` "3 action buttons in one row" (P2-37cc5d95 recipe-book, P2-38efbc6f inventory, P2-4d399096 invoices). At 360–430 px the page header does not show this finding (plan 973 folded its buttons), so it was a 600 px reading only.
- L6 "no scroll-snap" at 600: L6-bcdf3e94 (`app-list-shell`, invoices).

Fix: the probe reads the project's phone limit instead of a literal of its own.

Chosen way (the simplest robust one): `PHONE_MAX = 599` with a comment naming `$break-phone-max`, and a `node --test` test that fails when the number and the scss value differ. Reading the scss file at run time was rejected: `probe.mjs` is "Node built-ins only, no placeholders" and part of it is serialised into the browser page (`collectPage`), a file read inside the probe would tie a kit-shaped file to a FoodVibe path, and `scripts/styleqa/breakpoints.mjs` only knows `--bp-*` tokens from `styleqa.tokenFiles`, not the `$break-*` scss names (it is not used for the phone limit). A test that compares the two numbers keeps one source of truth (the scss) and costs nothing at run time.

## Goals & Success Criteria

Goal: Style QA's phone width is 599 px, equal to `$break-phone-max`, and a test keeps it equal; the 600 px readings above stop being produced.
Source findings: see Source ([styleqa-main-2026-12-23-all.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\styleqa-main-2026-12-23-all.md)).

Done when:
- [auto] `node --test scripts/test/styleqa-phone-max.test.mjs` passes: `PHONE_MAX` exported by `scripts/styleqa/probe.mjs` equals `$break-phone-max` read from `src/app/core/styles/_breakpoints.scss`; the comparison `sweep.mjs` makes (`width <= PHONE_MAX`) is `false` at 600 and `true` at 599; `measure()` on a fixture with one 40×44 button reports no P1 with `phone: false` and one P1 with `phone: true` (the checker still reports P1 when told "phone"; the sweep no longer tells it so at 600); an L6 fixture (a container that scrolls sideways with `scrollSnapType: 'none'`) at viewport width 600 reports no "no scroll-snap" finding, and at viewport width 599 reports one.
- [auto] `node scripts/kit-manifest-check.mjs` → exit 0 (the new test file is classified in `docs/workflow-kit/manifest.json`, tier `project`, action `stay`).
- [auto] `node --test scripts/test/breakpoints-no-literals.test.mjs scripts/test/styleqa-clip.test.mjs` passes (the neighbouring tests that read the same files stay green).
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.

Re-checked by (Phase 3, run by the loop, not the builder): the next Style QA run — the 600 px-only ids in Source are gone, and the same pages at 360–430 px keep their P1/P2/L6 findings.

## Execution Mode
- Parallel: no — runs after 989, which also adds an entry to `docs/workflow-kit/manifest.json` (Planner review 2026-12-23). Shares no file with 991 or 992.
- Concurrent plans: 991, 992.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
scripts/styleqa/probe.mjs
scripts/test/styleqa-phone-max.test.mjs
scripts/test/breakpoints-no-literals.test.mjs
scripts/test/styleqa-clip.test.mjs
docs/workflow-kit/manifest.json
scripts/test/styleqa-colour-token.test.mjs
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is the Style QA probe (a FoodVibe override copy listed under `overrides` in `kit.config.json`, reason "plans 817, 821"), one script test and the kit manifest; no app code, route, schema, permission or tenancy rule is touched.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. The test follows the pattern of `scripts/test/breakpoints-no-literals.test.mjs` (it reads the same `$break-phone-max` line) and `scripts/test/styleqa-clip.test.mjs` (it imports from `scripts/styleqa/`). uses: `$break-phone-max` (`src/app/core/styles/_breakpoints.scss`), `measure` from `scripts/styleqa/probe.mjs`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: the checker's phone limit becomes the project's `$break-phone-max` (599), and a test keeps the two equal, so the checker judges with the same breakpoint set as every `@media` of the app.
- hints-in-tooltips — exception — why: no screen, hint or control is changed
- dropdown-opens-down — exception — why: no dropdown is touched
- unsaved-changes-on-leave — exception — why: no form is touched
- empty-state-on-list — exception — why: no list is touched
- unit-dropdown-add — exception — why: no unit dropdown is touched
- app-list-container — exception — why: no list page is touched
- row-action-icons — exception — why: no list row action is touched
- house-keyboard-focus — exception — why: no control is touched
- disabled-explains-why — exception — why: no control is disabled or enabled
- house-tooltip — exception — why: no hint or tooltip is touched
- house-scroll — exception — why: no scroll area is touched
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: no screen loads data
- house-column-carousel — exception — why: no list, column or column carousel is touched; the plan changes a checker constant
- house-sideways-row — exception — why: no sideways row or scroll rail is touched; "no scroll-snap" is only the name of a check the constant feeds

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As the Human reading a Style QA report, I want a 600 px tablet screen judged by the tablet rules of this project so that I am not sent to fix findings that are not defects.

## Functional Requirements

### Must Have (P0)
- [ ] `scripts/styleqa/probe.mjs`: `export const PHONE_MAX = 599` with a one-line comment above it: `// The project's phone limit: $break-phone-max in src/app/core/styles/_breakpoints.scss (tablet from 600). scripts/test/styleqa-phone-max.test.mjs keeps the two equal.` `sweep.mjs` imports the constant and needs no change (its `vp.width <= PHONE_MAX` lines follow).
- [ ] `scripts/test/styleqa-phone-max.test.mjs` (`node --test`): reads `$break-phone-max` with the same pattern as `breakpoints-no-literals.test.mjs` (`^\$break-phone-max:\s*(\d+)px;`) and asserts it equals `PHONE_MAX`; asserts `600 <= PHONE_MAX` is false and `599 <= PHONE_MAX` is true; feeds `measure()` one fixture (an element record with `interactive: true`, a 40×44 rect, viewport width 600) with `phone: false` and `phone: true` as described in Done-when.
- [ ] `docs/workflow-kit/manifest.json`: one entry for the test file, placed after the `scripts/test/styleqa-clip.test.mjs` entry: `{ "path": "scripts/test/styleqa-phone-max.test.mjs", "tier": "project", "action": "stay", "params": [], "refs": ["scripts/styleqa/probe.mjs"], "notes": "Keeps the Style QA phone width equal to the project's $break-phone-max (FoodVibe override of probe.mjs)." }`.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or reframed; this plan changes a checker constant and a script test.
- No dictionary key is added.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Read the checker's call sites first — `grep -n PHONE_MAX scripts/styleqa/*.mjs scripts/test/*.mjs` and note every place that compares a width with it (`probe.mjs` lines 30 and 228, `sweep.mjs` lines 15, 205, 244); confirm no other script or test hard-codes 620 (`grep -rn "620" scripts/styleqa scripts/test --include=*.mjs`); the only other 620 is the usage example in the header comment of `scripts/styleqa/run.mjs` (`--widths=375,620`), which is a width to measure, not the limit, and stays — no file
- [x] A2: Set the constant — change `export const PHONE_MAX = 620` to `599` and add the comment of the Must Have list — `scripts/styleqa/probe.mjs`
- [x] A3: Write the test — `scripts/test/styleqa-phone-max.test.mjs` as described in the Must Have list; import `PHONE_MAX` and `measure` from `../styleqa/probe.mjs`; build the fixture with the field names listed in the header comment of `probe.mjs` (`i, parent, tag, selector, component, rect, interactive, …` plus a `viewport: { w: 600 }` and a `doc`), copying the `el()` and `record()` helpers of `scripts/test/styleqa-colour-token.test.mjs` (change `viewport.w`, and per case the element's `rect`, `interactive`, `overflowX: 'auto'`, `scrollWidth` and `clientWidth`) — `scripts/test/styleqa-phone-max.test.mjs`
- [x] A4: Classify the test — add the manifest entry, then run `node scripts/kit-manifest-check.mjs` — `docs/workflow-kit/manifest.json`

## Technical Considerations
- Dependencies: `scripts/styleqa/probe.mjs` and `sweep.mjs` are FoodVibe override copies (`kit.config.json` `overrides`, reasons "plans 817, 821"), so editing the probe here is allowed and needs no kit release.
- New files needed: `scripts/test/styleqa-phone-max.test.mjs`.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query Done-when item present; the new test file is in the manifest (tier project, action stay).

## Out of Scope
- Any change to what P1, P2 or L6 measure, or to the widths Style QA visits (600 stays one of them: it is the tablet's first width).
- Making P1 count an absolute `::before`/`::after` hit area the way G5 does (the column-carousel arrows, plan 980) — raised as a question to the Human in the planner's report, not done here.
- Making P2 skip tab rows (`button.c-chip--tab`) — same.
- Reading the phone limit from the scss at run time.

## Critical Questions
- Q: Read the limit from the project's scss, or set 599 and test it? A: decided by Planner (recommended): set 599 with a comment and a test — see Problem Statement for the reasons.
- Q: Where does the `600 px is a tablet` decision come from? A: the Human, 2026-12-23 (scroll-rail arrows stay 28 px on a tablet; `$break-tablet-min: 600px`).

## Execution Notes
- Human 2026-12-23 (Planner review, "go with recommendations"): the probe follow-ups (module seeding, redirect report, tab-row P2, ::before hit areas, transition wait) are plan 996, after this plan.
- behaviour: from the next run Style QA applies the phone-only checks (P1, P2, L6 "no scroll-snap") at 599 px and below only; findings that existed only at 600 px disappear from the report as "gone".
- size: 3 files.
- Overlap: 991 and 992 do not touch these files. `scripts/test/breakpoints-no-literals.test.mjs` already holds the three other copies of `PHONE_MAX` equal and is not edited.
- cause note: Caused-by unknown — the 620 was written when the kit's probe was merged with FoodVibe's copy (plans 817, 821); no plan is proven to have caused it.
- evidence (A1): grep of scripts/styleqa and scripts/test for PHONE_MAX and 620 -> probe.mjs:30, probe.mjs:228, sweep.mjs:15,205,244; the only other 620 is the usage example in run.mjs:4, which stays.
- evidence (A2-A4): `node --test scripts/test/styleqa-phone-max.test.mjs` -> exit 0, pass 3, fail 0; `node --test scripts/test/breakpoints-no-literals.test.mjs scripts/test/styleqa-clip.test.mjs` -> exit 0, pass 8, fail 0; `node scripts/kit-manifest-check.mjs` -> exit 0, 528 classified, 0 unclassified.
- evidence (log): `node scripts/log-query.mjs --since=plan-start --level=error` -> exit 0, "SKIP: no database configured".
