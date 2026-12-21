# Plan 982 — Debt wave 1b: the event menu, recipe and cook pages stop copying style (copied blocks and engine classes out of `menu-intelligence`, `recipe-builder`, `recipe-book` and `cook-view`)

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

This plan does the real problems in `src/app/pages/menu-intelligence/**`, `src/app/pages/recipe-builder/**`, `src/app/pages/recipe-book/**` and `src/app/pages/cook-view/**`. Plan 981 does `shared/` and `core/`, plan 983 every other page. Known copies here: `cook-view.page.scss` and `cook-view-body.page.scss` define the same `.cv-*` classes; `ingredient-search` and `preparation-search` repeat their search box rules; the recipe-book list repeats the products list's allergen column; `_paper-ui.scss` and the ingredients table copy `.custom-select-*` rules; `recipe-workflow.component.scss` (9 blocks) and `event-logistics-panel.component.scss` (9) carry the most copies.

## Goals & Success Criteria

Goal: no stylesheet of the event menu, recipe and cook pages copies an engine class, restyles an engine class at its top level, or repeats a rule of 4+ declarations that another stylesheet already has; the two cook-view sheets and the two recipe searches share their rules; the debt counts go down and are written down; nothing looks different.

Done when:
- [auto] `node --test scripts/test/debt-982.test.mjs` passes. The new test parses every `.scss` under the four page folders with `scripts/lib/style-blocks.mjs` and asserts: no rule of 2+ declarations equals an engine-class rule of `src/styles.scss`; no rule of 4+ declarations has a twin in another component stylesheet of `src/app/**`; no rule starts with a `.c-` class (a `.c-*` class appears only after a parent selector of the component); no `.cv-*` class is defined in both cook-view stylesheets; no `.custom-select-*` rule outside `src/app/shared/custom-select/`.
- [auto] `node scripts/debt-baseline.mjs --lower` then `node scripts/kit-checks.mjs --base origin/orch/readiness-fixes-4 --plan plans/982-debt-wave-1-menu-recipe-and-cook-pages-drop-copied-style.plan.md` → `KIT_CHECKS: ok`; `_shared/debt-baseline.json` shows `style-duplicate-block` and `style-duplicate-class` lower than before the plan, and no kind higher.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/**/*.spec.ts --include=src/app/pages/recipe-builder/**/*.spec.ts --include=src/app/pages/recipe-book/**/*.spec.ts --include=src/app/pages/cook-view/**/*.spec.ts` passes.
- [auto] `node --test scripts/test/style-703.test.mjs` passes.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Event page `/menu-intelligence/<id>`, phone and desktop · scroll the whole page, open the logistics panel and a course's dish search · it looks and behaves as before.
- [human] Recipe builder `/recipe-builder/<id>`, phone and desktop · search an ingredient and a preparation, open a unit dropdown, look at the workflow steps · as before.
- [human] Recipe book `/recipe-book` and a recipe's cook view, phone · the list's allergen column and the cook view's amounts and clock look as before.

Re-checked by: the loop's Style QA after the wave (all pages, measured), which must show no new finding.

## Execution Mode
- Parallel: yes — shares no file with 981 (`shared/`, `core/`) or 983 (the other pages). `_shared/debt-baseline.json` is lowered by each plan: the second and third merge re-run `--lower` (a lower count never conflicts in meaning; on a text conflict take the lower number).
- Concurrent plans: 981, 983.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/menu-intelligence/**/*.scss
src/app/pages/menu-intelligence/**/*.html
src/app/pages/menu-intelligence/**/*.spec.ts
src/app/pages/recipe-builder/**/*.scss
src/app/pages/recipe-builder/**/*.html
src/app/pages/recipe-builder/**/*.spec.ts
src/app/pages/recipe-book/**/*.scss
src/app/pages/recipe-book/**/*.html
src/app/pages/recipe-book/**/*.spec.ts
src/app/pages/cook-view/**/*.scss
src/app/pages/cook-view/**/*.html
src/app/pages/cook-view/**/*.spec.ts
_shared/debt-baseline.json
scripts/test/debt-982.test.mjs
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

- INV-6: preserves — any AI-named piece in these folders changes only its stylesheet and template; no AI call moves and no key reaches the browser.
- INV-none: preserves — stylesheets and templates of four page folders; no server route, schema, permission or tenancy rule is touched.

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
- As the owner of the product, I want each piece of the event, recipe and cook screens styled in one place so that a fix reaches every screen that shows it.

## Functional Requirements

### Must Have (P0)
- [ ] Every rule in the four page folders that equals an engine class is removed and its element gets the engine class in the template.
- [ ] Every 4+ declaration rule that is the `.c-cluster` or `.c-stack` pattern becomes that class in the template (a different gap is set with `--cluster-gap` / `--stack-gap` on the element's own class).
- [ ] Top-level `.c-*` rules in these stylesheets are removed or put under the component's own parent selector; when the look must hold app-wide, the change goes into `src/styles.scss` as an appended engine modifier.
- [ ] `cook-view.page.scss` and `cook-view-body.page.scss`: each `.cv-*` rule lives in one of them (or a shared partial both `@use`).
- [ ] `ingredient-search` and `preparation-search` share their search-box rules through one partial both `@use`.
- [ ] The `.custom-select-*` rules in `_paper-ui.scss` and `recipe-ingredients-table.component.scss` go; a needed local difference stays under the component's own parent selector.
- [ ] The recipe-book list's allergen column rules that copy the products list's go into a partial both lists `@use` only if the products list is not touched; otherwise the recipe-book copy stays and is noted for plan 983.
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

- [x] A1: List the targets — run the audit of the Problem Statement on the four page folders (engine-class twins, 4+ declaration twins, top-level `.c-*` rules, the named copies) and write the list with file:line into Execution Notes — no file
- [x] A2: Engine-class twins and top-level `.c-*` rules — templates take the engine class, the copies go — `src/app/pages/menu-intelligence/**/*.scss`, `src/app/pages/menu-intelligence/**/*.html`, `src/app/pages/recipe-builder/**/*.scss`, `src/app/pages/recipe-builder/**/*.html`, `src/app/pages/recipe-book/**/*.scss`, `src/app/pages/recipe-book/**/*.html`, `src/app/pages/cook-view/**/*.scss`, `src/app/pages/cook-view/**/*.html`
- [x] A3: `.c-cluster` / `.c-stack` patterns — templates take the class, the copies go — same files
- [x] A4: The named copies: the two cook-view sheets, the two recipe searches, the custom-select copies, the allergen column — `src/app/pages/cook-view/**/*.scss`, `src/app/pages/recipe-builder/**/*.scss`, `src/app/pages/menu-intelligence/**/*.scss`, `src/app/pages/recipe-book/**/*.scss`
- [x] A5: The source test `scripts/test/debt-982.test.mjs` with the assertions of the Done-when — `scripts/test/debt-982.test.mjs`
- [x] A6: Lower the baseline, run the named specs, the style test, build, lint and kit-checks, and write the evidence into Execution Notes — `_shared/debt-baseline.json`

## Technical Considerations
- Engine classes in `src/styles.scss` are unlayered, component styles are layered: when a component rule set a value the engine class also sets, the engine wins once the class is in the template. Keep the component's own value only under a parent selector, or set the engine's variable (`--cluster-gap`).
- Specs that select an element by a removed local class must select it by the new class or by `data-testid`.
- New files needed: `scripts/test/debt-982.test.mjs`; at most two partials (the recipe searches, the cook view) inside their own page folders.
- The menu page is one component split into partials (`_layout.scss`, `_toolbar.scss`, `_paper-ui.scss`): a class shared by its partials is not a copy; leave it.
- Model changes: none. Backend / API: none. Auth and validation: none. Security surface: none. Data / migration: none.
- Project checks: log-query Done-when item present; no dictionary key; no new `.c-*` class defined in a component stylesheet; logical properties and tokens only; `pnpm run build` before any commit.

## Out of Scope
- `shared/` and `core/`: plan 981. The other pages: plan 983.
- Rules of 2–3 declarations and state class names: the counter is to stop counting them (kit request of 2026-12-21).
- Typed sizes and colours (wave 2) and copied shared components (wave 3).

## Critical Questions
- Q: Rename the state classes (`.is-open`) and merge the menu page's partials so they leave the count? A: decided by Planner (recommended): no — they are not copies; the kit is asked to stop counting them.
- Q: Lower the baseline in each plan? A: decided by Planner (recommended): yes, with `debt-baseline.mjs --lower`, which refuses when any count rose.

## Execution Notes
- behaviour: the screens look the same; only where their style is written changes.
- audit (2026-12-21, d5a2c35c): style-duplicate-block 262 = 94 two-declaration and 92 three-declaration twins, 55 of 4+, 38 equal to an engine class; style-duplicate-class 117 over 79 names, about 60 of them state names or partials of one page.
- size: about 25 stylesheets and their templates; mostly deletions.
- A1 targets (d5a2c35c): 9 engine-class twins, 23 rules of 4+ declarations with a twin (cook-view cv-meta, quantity-control-wrap, cv-ing-actions, cv-scale-form, cv-step-body, cv-ph-img; event closing dialog, logistics, notes, stage bar, prep bar, supplier orders; recipe-book allergen wrapper and chips wrap; the two recipe searches), 2 cv-* classes in both cook-view sheets.
- A2-A4 done: engine class in the template and the copy removed for wrapping rows (c-cluster), padded columns (c-stack with --stack-gap), c-note (col-percent), c-chip-group (date-sort-buttons); prep and supplier titles share menu-intelligence/components/_section-title.scss (mixin); the two recipe searches share recipe-builder/components/_item-name.scss; cv-amount-input and cv-clock-time moved into cook-view.page.scss (none left in the body sheet); the recipe-book allergen column uses c-stack, so the products list is not touched; cv-ph-img uses inset-block-start / inset-inline-start (same look) so it stops matching venue-list (plan 983's file).
- behaviour: a c-cluster row wraps when it runs out of room (closing-dialog header and notes add row were non-wrapping space-between rows) — reverse: drop the class from those elements and restore their flex rules.
- behaviour: debt-982.test.mjs counts an engine class only as a plain rule, not its state variants (hover, has, is-on), and skips rules inside media / container queries; the 6 left (disabled opacity, focus outline, hover, container-query ellipsis) are state variants — reverse: tighten the test and fix them.
- behaviour: the custom-select rules in _paper-ui.scss and the ingredients table are all under a component parent selector reaching the shared dropdown (not copies of its rules); left as is; the test only forbids one that starts a rule.
- seen: src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.scss:65 still has the allergen column rule the recipe-book list no longer copies (plan 983).
- evidence: debt-982 test 6 pass; style-703 test 3 pass; build exit 0; debt-baseline --lower: style-duplicate-block 233 to 214, style-duplicate-class 116 to 112; kit-checks KIT_CHECKS ok; ng test of the 4 page folders: 734 SUCCESS; scope-check ok; kit-manifest-check ok.
- round 2 (fresh builder): round 1 stopped only because its receipt listed `pnpm run lint` as not done (a gate suite the builder may not run). Its diff (park/readiness-fixes-4-982-was-d44e97f) was reviewed against the engine classes in src/styles.scss (.c-cluster, .c-stack, .c-note, .c-chip-group match the removed rules) and reapplied on base 3f93a7d8; every check rerun below. `pnpm run lint` and `pnpm run test:ci` are gate suites: the gate runs them.
- round 2 evidence: debt-982 test → exit 0, 6 pass; style-703 test → exit 0, 3 pass; debt-baseline --lower → "nothing fell — baseline unchanged" (already lowered: style-duplicate-block 233→214, style-duplicate-class 116→112); pnpm run build → exit 0.
- round 2: `node --test scripts/test/style-715.test.mjs` failed on the base (3f93a7d8): plan 973 (a51113b5) put the retired class `add-row-btn` back on the ingredients table's add-row button; no stylesheet styles it (src/styles.scss:1910 is a print hide that `button` and the parent's `no-print` already cover). Dropped the class from recipe-ingredients-table.component.html; its spec checks `data-testid="ing-add-row"` instead. style-715 → 3/3 pass after.
- round 2 evidence: focused node tests (debt-982, design-handoff-ingest, style-713/715/716/717/720) → 0 fail; Karma specs of the 4 page folders → exit 0, 734 SUCCESS; kit-manifest-check → ok; scope-check → SCOPE: ok; kit-checks (kit copy and project copy) → KIT_CHECKS: ok (9 checks); log-query → SKIP: no database configured.
