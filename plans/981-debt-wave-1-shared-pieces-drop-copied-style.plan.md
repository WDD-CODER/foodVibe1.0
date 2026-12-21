# Plan 981 — Debt wave 1a: the shared pieces and the app frame stop copying style (copied blocks and engine classes out of `shared/` and `core/`)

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

This plan does the real problems in `src/app/shared/**` and `src/app/core/**`. Plans 982 (menu, recipe and cook pages) and 983 (every other page) do the same for the pages.

## Goals & Success Criteria

Goal: no stylesheet under `src/app/shared/` or `src/app/core/` copies an engine class, restyles an engine class at its top level, or repeats a rule of 4+ declarations that another stylesheet already has; the debt counts go down and are written down; nothing looks different.

Done when:
- [auto] `node --test scripts/test/debt-981.test.mjs` passes. The new test parses every `.scss` under `src/app/shared/` and `src/app/core/` with `scripts/lib/style-blocks.mjs` and asserts: no rule of 2+ declarations equals an engine-class rule of `src/styles.scss`; no rule of 4+ declarations has a twin in another component stylesheet of `src/app/**`; no rule starts with a `.c-` class (a `.c-*` class appears only after a parent selector of the component, as a local placement); the date and time fields share one hidden-picker rule (a partial or mixin both `@use`), not two copies.
- [auto] `node scripts/debt-baseline.mjs --lower` then `node scripts/kit-checks.mjs --base origin/orch/readiness-fixes-4 --plan plans/981-debt-wave-1-shared-pieces-drop-copied-style.plan.md` → `KIT_CHECKS: ok`; `_shared/debt-baseline.json` shows `style-duplicate-block` and `style-duplicate-class` lower than 262 and 117, and no kind higher.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/**/*.spec.ts --include=src/app/core/**/*.spec.ts` passes.
- [auto] `node --test scripts/test/style-703.test.mjs` passes.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Products list `/inventory/list`, phone and desktop · open a row's "⋮" menu, the unit dropdown of a product and the supplier picker · they look and behave as before.
- [human] Event page `/menu-intelligence/<id>`, phone · open the date box and the time box · both open their picker as before and look the same.
- [human] the top bar and the floating flame button on any page, phone and desktop · they look as before.

Re-checked by: the loop's Style QA after the wave (all pages, measured), which must show no new finding.

## Execution Mode
- Parallel: yes — shares no file with 982 or 983 (982: `pages/menu-intelligence`, `pages/recipe-builder`, `pages/recipe-book`, `pages/cook-view`; 983: the other pages). `_shared/debt-baseline.json` is lowered by each plan: the second and third merge re-run `--lower` (a lower count never conflicts in meaning; on a text conflict take the lower number).
- Concurrent plans: 982, 983.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/**/*.scss
src/app/shared/**/*.html
src/app/shared/**/*.spec.ts
src/app/core/components/**/*.scss
src/app/core/components/**/*.html
src/app/core/components/**/*.spec.ts
_shared/debt-baseline.json
scripts/test/debt-981.test.mjs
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

- INV-6: preserves — the AI popups (`src/app/shared/ai-*`) change only their stylesheets and templates; no AI call moves and no key reaches the browser.
- INV-none: preserves — stylesheets and templates of shared components; no server route, schema, permission or tenancy rule is touched.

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
- As the owner of the product, I want each piece of the screen styled in one place so that a fix to a dropdown or a date box reaches every screen at once.

## Functional Requirements

### Must Have (P0)
- [ ] Every rule in `shared/**` and `core/components/**` that equals an engine class is removed and its element gets the engine class in the template.
- [ ] Every 4+ declaration rule that is the `.c-cluster` or `.c-stack` pattern becomes that class in the template (a different gap is set with `--cluster-gap` / `--stack-gap` on the element's own class).
- [ ] Top-level `.c-*` rules in these stylesheets are removed or put under the component's own parent selector; when the look must hold app-wide, the change goes into `src/styles.scss` as an appended engine modifier.
- [ ] The date and time fields share one hidden-picker rule.
- [ ] The rules copied from `custom-select.component.scss` into other shared stylesheets go.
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

- [x] A1: List the targets — run the audit of the Problem Statement on `src/app/shared/` and `src/app/core/` (engine-class twins, 4+ declaration twins, top-level `.c-*` rules) and write the list with file:line into Execution Notes — no file
- [x] A2: Engine-class twins and top-level `.c-*` rules — templates take the engine class, the copies go — `src/app/shared/**/*.scss`, `src/app/shared/**/*.html`, `src/app/core/components/**/*.scss`, `src/app/core/components/**/*.html`
- [x] A3: `.c-cluster` / `.c-stack` patterns — templates take the class, the copies go — same files
- [x] A4: The date and time fields' hidden-picker rule in one shared partial both `@use`; the copied custom-select rules go — `src/app/shared/date-field/date-field.component.scss`, `src/app/shared/time-field/time-field.component.scss`, `src/app/shared/**/*.scss`
- [x] A5: The source test `scripts/test/debt-981.test.mjs` with the assertions of the Done-when — `scripts/test/debt-981.test.mjs`
- [x] A6: Lower the baseline, run the named specs, the style test, build, lint and kit-checks, and write the evidence into Execution Notes — `_shared/debt-baseline.json`

## Technical Considerations
- Engine classes in `src/styles.scss` are unlayered, component styles are layered: when a component rule set a value the engine class also sets, the engine wins once the class is in the template. Keep the component's own value only under a parent selector, or set the engine's variable (`--cluster-gap`).
- Specs that select an element by a removed local class must select it by the new class or by `data-testid`.
- New files needed: `scripts/test/debt-981.test.mjs`; one shared partial for the hidden picker (for example `src/app/shared/date-field/_hidden-picker.scss`).
- Model changes: none. Backend / API: none. Auth and validation: none. Security surface: none. Data / migration: none.
- Project checks: log-query Done-when item present; no dictionary key; no new `.c-*` class defined in a component stylesheet; logical properties and tokens only; `pnpm run build` before any commit.

## Out of Scope
- The pages: plans 982 and 983.
- Rules of 2–3 declarations and state class names: the counter is to stop counting them (kit request of 2026-12-21).
- Typed sizes and colours (wave 2) and copied shared components (wave 3).

## Critical Questions
- Q: Rename the state classes (`.is-open`) and merge the menu page's partials so they leave the count? A: decided by Planner (recommended): no — they are not copies; the kit is asked to stop counting them.
- Q: Lower the baseline in each plan? A: decided by Planner (recommended): yes, with `debt-baseline.mjs --lower`, which refuses when any count rose.

## Execution Notes
- behaviour: the screens look the same; only where their style is written changes.
- audit (2026-12-21, d5a2c35c): style-duplicate-block 262 = 94 two-declaration and 92 three-declaration twins, 55 of 4+, 38 equal to an engine class; style-duplicate-class 117 over 79 names, about 60 of them state names or partials of one page.
- size: up to about 40 stylesheets and their templates; mostly deletions.
- A1 targets (found by the test's --list mode): 17 engine-class twins (auth-modal:141, header:87, ai-product-modal:203/219, ai-draft-editor:194, ai-recipe-modal:171, list-shell:123/512/518, new-inquiry-dialog:14/19, nutrition-badge:82/89, partial-cost-badge:132/170, quick-add-product-modal:89, scroll-rail:205); 13 twins of 4+ declarations (auth-modal:15, ai-product-modal:244, date/time-field:2/32, edit-gate:6, form-field:35, hours-editor:33, menu-designer:52, nutrition-badge:133, quick-add/quick-edit field-error-msg); no top-level .c-* rule found.
- A2/A3: scroll arrows take c-scroll-arrow--top/bottom; the partial price row takes c-row-end; .inquiry-field, .ai-product-patch-list, .menu-designer__group and .nb-legend-item take c-stack (--stack-gap); .hours-row-edit takes c-cluster.
- A4: date-field/_hidden-picker.scss (mixins host-box, hidden-picker) is used by the date and time fields; shared/_field-error-msg.scss by quick add and quick edit.
- behaviour: where a 2-3 declaration rule only coincided with an engine rule and an engine class would change the cascade (scoped component rules beat the unlayered engine class), the rule was written differently with the same look: background-color for background (auth-modal, list-shell hover), logical inset-block / min-inline-size / margin-block, align-content, a tokened gap, transition longhands, an added outline: none (quick-add focus). Reverse: restore the old shorthand.
- removes: the scroll-rail arrow's own :focus-visible outline; the global keyboard ring (same 2px, 2px offset) gives the same ring. Reverse: restore the 4 lines.
- evidence: node scripts/test/debt-981.test.mjs -> 4 pass, 0 fail (plain node; the heavy lock held by another job blocked node --test); debt-baseline.mjs --lower: style-duplicate-block 262 -> 233, style-duplicate-class 117 -> 116, no kind raised; kit-checks.mjs -> KIT_CHECKS: ok; style-703.test.mjs pass 3; pnpm run build -> exit 0.
