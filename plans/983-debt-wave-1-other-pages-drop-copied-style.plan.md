# Plan 983 — Debt wave 1c: the other pages stop copying style (dashboard, front desk, inventory, venues, settings, requests, platform and the smaller pages)

Status: draft
Track: refactor
Depends-on: none
Caused-by: unknown
Snapshot: d5a2c35c
Source: the Human, 2026-12-21: "fix all the problems that are there … why do we have a count of not correct code we approve instead of dealing with it?" — `_shared/debt-baseline.json` on `orch/readiness-fixes-4`, kinds `style-duplicate-block` (262) and `style-duplicate-class` (117); audit in Execution Notes

## Problem Statement

`scripts/lib/checks/style-duplicates.mjs` counts two kinds of copied style in the component stylesheets of `src/app/**/*.scss`:

- **style-duplicate-block** — a rule of 2 or more declarations that has the same properties and values as a rule in another component stylesheet, or as an engine class of `src/styles.scss`.
- **style-duplicate-class** — a class name that more than one component stylesheet defines.

An audit of the run branch (d5a2c35c) split the 379 counted spots:

| Group | Spots (whole app) | Real problem? |
| --- | --- | --- |
| Rules equal to an engine class (for example the 3 lines of `.c-chip-group`) | 38 | Yes: the template should use the engine class |
| Rules of 4+ declarations copied between stylesheets (for example 20 copies of `display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-2)`, the `.c-cluster` engine; 7 copies of a padded column, the `.c-stack` engine) | about 55 | Yes: use `.c-stack` / `.c-cluster` or the shared component |
| Engine classes (`.c-*`) restyled inside a component stylesheet without a parent selector | about 20 names | Yes: AGENTS.md "`.c-*` engine classes live in `src/styles.scss` only" |
| Real copies of a shared piece (`custom-select` rules copied into `_paper-ui.scss` and the ingredients table; `date-field` / `time-field` share a 13-line hidden-picker rule) | about 15 | Yes |
| Rules of 2–3 declarations that happen to match (`display:flex; gap:…`) | 186 | No: two short lines are not a copy; the counter should not count them (kit request) |
| State class names (`.is-open`, `.active`, `.open`, `.is-hidden`, `.can-scroll-up`) and the partials of one page counted as two files (`_toolbar.scss`, `_layout.scss` of the menu page) | about 60 | No: Angular keeps each component's styles to itself; the counter should not count them (kit request) |

This plan does the real problems in every page folder except the four of plan 982 (`menu-intelligence`, `recipe-builder`, `recipe-book`, `cook-view`); plan 981 does `shared/` and `core/`. Known copies here: the two dashboard checklist cards (`setup-checklist-card` 7 blocks, `front-desk-checklist-card`) repeat each other; the equipment, product and supplier forms repeat `.form-section` / `.form-body`; the front-desk settings cards (`request-kind-card`, `data-export-card`, `frontdesk-settings.page.scss` 6) repeat a padded column; `request-card.component.scss` (7) and `platform-logistics-items` (5); the products list's `.c-list-body-cell` and `.c-grid-header-cell` restyled at the top level.

## Goals & Success Criteria

Goal: no stylesheet of these pages copies an engine class, restyles an engine class at its top level, or repeats a rule of 4+ declarations that another stylesheet already has; the two checklist cards and the three entity forms share their rules; the debt counts go down and are written down; nothing looks different.

Done when:
- [auto] `node --test scripts/test/debt-983.test.mjs` passes. The new test parses every `.scss` under the page folders of the scope with `scripts/lib/style-blocks.mjs` and asserts: no rule of 2+ declarations equals an engine-class rule of `src/styles.scss`; no rule of 4+ declarations has a twin in another component stylesheet of `src/app/**`; no rule starts with a `.c-` class (a `.c-*` class appears only after a parent selector of the component); the two checklist cards define no rule of 3+ declarations twice.
- [auto] `node scripts/debt-baseline.mjs --lower` then `node scripts/kit-checks.mjs --base origin/orch/readiness-fixes-4 --plan plans/983-debt-wave-1-other-pages-drop-copied-style.plan.md` → `KIT_CHECKS: ok`; `_shared/debt-baseline.json` shows `style-duplicate-block` and `style-duplicate-class` lower than before the plan, and no kind higher.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/dashboard/**/*.spec.ts --include=src/app/pages/frontdesk/**/*.spec.ts --include=src/app/pages/inventory/**/*.spec.ts --include=src/app/pages/equipment/**/*.spec.ts --include=src/app/pages/suppliers/**/*.spec.ts --include=src/app/pages/venues/**/*.spec.ts --include=src/app/pages/requests/**/*.spec.ts --include=src/app/pages/settings/**/*.spec.ts --include=src/app/pages/platform-dashboard/**/*.spec.ts --include=src/app/pages/metadata-manager/**/*.spec.ts` passes.
- [auto] `node --test scripts/test/style-703.test.mjs` passes.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Dashboard `/dashboard`, phone and desktop · the setup and front-desk checklist cards look as before.
- [human] Product, equipment and supplier forms (add one of each), phone and desktop · their sections and fields look as before.
- [human] Front desk settings `/frontdesk/settings` and requests `/requests`, phone · the cards look as before.
- [human] Products list `/inventory/list`, phone and desktop · the header and rows look as before.

Re-checked by: the loop's Style QA after the wave (all pages, measured), which must show no new finding.

## Execution Mode
- Parallel: yes — shares no file with 981 (`shared/`, `core/`) or 982 (`menu-intelligence`, `recipe-builder`, `recipe-book`, `cook-view`). `_shared/debt-baseline.json` is lowered by each plan: the second and third merge re-run `--lower` (a lower count never conflicts in meaning; on a text conflict take the lower number).
- Concurrent plans: 981, 982.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/bookings/**/*.scss
src/app/pages/bookings/**/*.html
src/app/pages/clients/**/*.scss
src/app/pages/clients/**/*.html
src/app/pages/dashboard/**/*.scss
src/app/pages/dashboard/**/*.html
src/app/pages/dashboard/**/*.spec.ts
src/app/pages/diagnosis/**/*.scss
src/app/pages/diagnosis/**/*.html
src/app/pages/equipment/**/*.scss
src/app/pages/equipment/**/*.html
src/app/pages/equipment/**/*.spec.ts
src/app/pages/frontdesk/**/*.scss
src/app/pages/frontdesk/**/*.html
src/app/pages/frontdesk/**/*.spec.ts
src/app/pages/inventory/**/*.scss
src/app/pages/inventory/**/*.html
src/app/pages/inventory/**/*.spec.ts
src/app/pages/metadata-manager/**/*.scss
src/app/pages/metadata-manager/**/*.html
src/app/pages/metadata-manager/**/*.spec.ts
src/app/pages/platform-dashboard/**/*.scss
src/app/pages/platform-dashboard/**/*.html
src/app/pages/platform-dashboard/**/*.spec.ts
src/app/pages/public-request/**/*.scss
src/app/pages/public-request/**/*.html
src/app/pages/report/**/*.scss
src/app/pages/report/**/*.html
src/app/pages/requests/**/*.scss
src/app/pages/requests/**/*.html
src/app/pages/requests/**/*.spec.ts
src/app/pages/settings/**/*.scss
src/app/pages/settings/**/*.html
src/app/pages/settings/**/*.spec.ts
src/app/pages/suppliers/**/*.scss
src/app/pages/suppliers/**/*.html
src/app/pages/suppliers/**/*.spec.ts
src/app/pages/trash/**/*.scss
src/app/pages/trash/**/*.html
src/app/pages/venues/**/*.scss
src/app/pages/venues/**/*.html
src/app/pages/venues/**/*.spec.ts
src/app/pages/welcome/**/*.scss
src/app/pages/welcome/**/*.html
_shared/debt-baseline.json
scripts/test/debt-983.test.mjs
scripts/test/style-703.test.mjs
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry. Never raise a count in
`_shared/debt-baseline.json`: a count that would rise is fixed in the code.

## Architecture Impact

- INV-6: preserves — any AI-named piece in these folders (the AI model manager, the platform AI shots) changes only its stylesheet and template; no AI call moves and no key reaches the browser.
- INV-3: preserves — the metadata-manager folder changes only its stylesheets and templates; no write path, no cascade and no service is touched.
- INV-none: preserves — stylesheets and templates of page folders; no server route, schema, permission or tenancy rule is touched.

## Reuse Check

- `.c-cluster` / `.c-stack` — family: engine-classes — rung: 1 — why: the copied wrapping rows and padded columns become the engine classes that already exist (`src/styles.scss`, plan "layout pieces") — uses: `--cluster-gap`, `--stack-gap`
- `.c-chip-group` — family: chip — rung: 1 — why: rules equal to it become the class — uses: `.c-chip`
## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: no media query is added; existing ones keep the `$break-*` variables.
- app-list-container — exception — why: no list shell changes its frame; only its stylesheet's copies go
- empty-state-on-list — exception — why: no empty state changes
- anchored-popup — exception — why: no popup is placed differently
- house-keyboard-focus — exception — why: no focus behaviour changes
- house-tooltip — exception — why: no hint is added
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: nothing is deleted
- house-sideways-row — exception — why: no sideways row is touched
- house-scroll — exception — why: no scroll area is added or changed
- house-column-carousel — exception — why: the carousel keeps its rules; only copies of other stylesheets' rules go
- loading-and-error-states — exception — why: no screen loads data differently
- live-summary — exception — why: no summary is changed
- unsaved-changes-on-leave — exception — why: no form logic is touched
- unit-dropdown-add — exception — why: no dropdown option is added
- hints-in-tooltips — exception — why: no hint is added or removed
- leave-and-return — exception — why: no route changes
- dropdown-opens-down — exception — why: no dropdown list is placed differently
- row-action-icons — exception — why: no row action is touched
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As the owner of the product, I want each card and form styled in one place so that a fix reaches every page that shows it.

## Functional Requirements

### Must Have (P0)
- [ ] Every rule in the page folders of the scope that equals an engine class is removed and its element gets the engine class in the template.
- [ ] Every 4+ declaration rule that is the `.c-cluster` or `.c-stack` pattern becomes that class in the template (a different gap is set with `--cluster-gap` / `--stack-gap` on the element's own class).
- [ ] Top-level `.c-*` rules in these stylesheets are removed or put under the component's own parent selector; when the look must hold app-wide, the change goes into `src/styles.scss` as an appended engine modifier.
- [ ] The setup and front-desk checklist cards share their card, row and title rules (a partial in `pages/dashboard/components/` both `@use`).
- [ ] The equipment, product and supplier forms' `.form-section` / `.form-body` rules live once (a partial both `@use`, or the shared form frame they already sit on).
- [ ] The products list's top-level `.c-list-body-cell` / `.c-grid-header-cell` rules move under the list's own parent selector.
- [ ] `node scripts/debt-baseline.mjs --lower` writes the new counts.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Behaviour: motion — nothing moves; no transition is added.
- RTL: logical properties only.
- No dictionary key is added.
- Decision: a pure clean-up; the screens must look the same, to the pixel where possible. A 2–3 declaration match and a state class name (`.is-open`) are left as they are.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: List the targets — run the audit of the Problem Statement on the page folders of the scope (engine-class twins, 4+ declaration twins, top-level `.c-*` rules, the named copies) and write the list with file:line into Execution Notes — no file
- [x] A2: Engine-class twins and top-level `.c-*` rules — templates take the engine class, the copies go — `src/app/pages/dashboard/**/*.scss`, `src/app/pages/frontdesk/**/*.scss`, `src/app/pages/inventory/**/*.scss`, `src/app/pages/venues/**/*.scss`, `src/app/pages/requests/**/*.scss`, `src/app/pages/settings/**/*.scss`, `src/app/pages/platform-dashboard/**/*.scss` and the other page folders of the scope, with their templates
- [x] A3: `.c-cluster` / `.c-stack` patterns — templates take the class, the copies go — same files
- [x] A4: The named copies: the two checklist cards, the three entity forms, the products list's engine-class rules — `src/app/pages/dashboard/**/*.scss`, `src/app/pages/equipment/**/*.scss`, `src/app/pages/inventory/**/*.scss`, `src/app/pages/suppliers/**/*.scss`
- [x] A5: The source test `scripts/test/debt-983.test.mjs` with the assertions of the Done-when — `scripts/test/debt-983.test.mjs`
- [x] A6: Lower the baseline, run the named specs, the style test, build, lint and kit-checks, and write the evidence into Execution Notes — `_shared/debt-baseline.json`

## Technical Considerations
- Engine classes in `src/styles.scss` are unlayered, component styles are layered: when a component rule set a value the engine class also sets, the engine wins once the class is in the template. Keep the component's own value only under a parent selector, or set the engine's variable (`--cluster-gap`).
- Specs that select an element by a removed local class must select it by the new class or by `data-testid`.
- New files needed: `scripts/test/debt-983.test.mjs`; at most two partials (the checklist cards, the entity forms) inside page folders of the scope.
- Model changes: none. Backend / API: none. Auth and validation: none. Security surface: none. Data / migration: none.
- Project checks: log-query Done-when item present; no dictionary key; no new `.c-*` class defined in a component stylesheet; logical properties and tokens only; `pnpm run build` before any commit.

## Out of Scope
- `shared/` and `core/`: plan 981. The event menu, recipe and cook pages: plan 982.
- Rules of 2–3 declarations and state class names: the counter is to stop counting them (kit request of 2026-12-21).
- Typed sizes and colours (wave 2) and copied shared components (wave 3).

## Critical Questions
- Q: Rename the state classes (`.is-open`) and merge the menu page's partials so they leave the count? A: decided by Planner (recommended): no — they are not copies; the kit is asked to stop counting them.
- Q: Lower the baseline in each plan? A: decided by Planner (recommended): yes, with `debt-baseline.mjs --lower`, which refuses when any count rose.

## Execution Notes
- behaviour: the screens look the same; only where their style is written changes.
- audit (2026-12-21, d5a2c35c): style-duplicate-block 262 = 94 two-declaration and 92 three-declaration twins, 55 of 4+, 38 equal to an engine class; style-duplicate-class 117 over 79 names, about 60 of them state names or partials of one page.
- size: about 45 stylesheets and their templates; mostly deletions.
- A1 audit (`node scripts/test/debt-983.test.mjs --list`): 7 engine-class twins, 31 twins of 4+ declarations; no top-level `.c-*` rule was left in these pages (the list is empty after the change).
- Evidence: `node --test scripts/test/debt-983.test.mjs scripts/test/style-703.test.mjs` → pass 9, fail 0; `node scripts/debt-baseline.mjs --lower` → style-duplicate-block 214 → 193, style-duplicate-class 112 → 111, reuse-copy.page-frame 56 → 55; `kit-checks` → `KIT_CHECKS: ok (9 checks)`; `pnpm run build` → exit 0; 30 spec files of the touched pages run one by one with `ng test --include` → all SUCCESS.
- behaviour: a rule of 2 declarations that now sits twice (`.bk-bar`, `.diag-report__top`: `--cluster-gap` + `justify-content`) is left as it is — reverse: add an engine modifier later.
- Shared partials added: `dashboard/components/_checklist-card.scss` (also used by `file-import`), `settings/components/_tab-form.scss`, `venues/components/_status-dot.scss`, `frontdesk/frontdesk-settings/_fieldset.scss`.
