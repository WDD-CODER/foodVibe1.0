# Plan 958 — Builders get the look and the page recipe, so new pages and panels follow the design

Status: active
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: f5a44c3
Source: the Human, 2026-12-18 — "every time it builds new features and pages, the design is not what we defined; instead of a container with buttons inside I get an empty white container". Kit PR: WDD-CODER/ai-workflow-kit, branch `fix/page-recipe-reaches-builder` (same code; this branch carries it until the kit release reaches FoodVibe through kit-sync).

## Problem Statement

New pages and panels drift from the design because the agents that build them never see what a page is made of:

1. **The builder never reads the look or the page recipe.** `.claude/agents/orch-builder.md` reads
   `docs/brain/inventory.md` and `docs/brain/component-families.md` (which pieces exist) but not
   `.interface-design/system.md` (the look) or `docs/agent/house-style.md` (which pieces make a page and its states).
   `system.md` itself said "No orchestrator agent reads this file yet (only `/design-port` does)". `/feat` and `/plan`
   read neither.
2. **`system.md` contradicts itself.** Its top sections describe frosted glass on a `#f0f4f8` canvas with colour washes
   ("Do not remove"); its last section "Depth" (plan 577, the Human's choice) made every content surface solid white
   on a flat `--bg-body` with glass only on the navigation chrome. A reader who stops early builds the old look.
3. **`Page recipe: none` passes for a new panel or popup.** Plans 947 and 954 wrote `none — no frame change` while
   adding a popup; the rule allows `none` only for a screen-less piece, but nothing checked it (the gate was "Kit
   needs" in `house-style.md`).
4. **The visual check skips new pages.** `scripts/lib/visual-check.mjs:83` skips a change whose templates map to no
   page of `docs/qa/styleqa-pages.json`, and nothing adds a new page to that map.

Example the Human named (2026-12-18): `/settings?tab=usage`, built by plan 842
(`src/app/pages/settings/components/usage-report-tab/`). Plan 842 wrote `Page recipe: none — a tab inside the existing
Settings page` instead of `recipe-settings`, so its builder never saw that recipe's pieces. Against the recipe and the
design, the result:
- three `<div class="c-glass-panel">` with no padding of their own: `.c-glass-panel` carries none (`src/styles.scss:491`),
  and every sibling tab adds it in a local class (`team-tab` `.team-frame`, `business-settings-tab` `.business-form`),
  so the numbers and the month rows sit against the white box's edges;
- the `h2` title outside every panel, and no title row (`.c-card-head`) on the numbers panel;
- the six numbers as a hand-made `dl` grid instead of `.c-stat-tile`; the months as a hand-made list instead of `.c-list`;
- the empty state drawn above a grid of zeros (both show);
- the download button outside every panel; its `justify-self: center` does nothing in a flex column.
The new `scope-check --recipe` refuses that `none` line, and `PAGE_RECIPE` would have handed the builder `recipe-settings`.

A second likely example (from the code, not yet seen in the browser): plan 904's price-history popup
(`src/app/pages/inventory/components/product-form/supplier-prices/`) puts `app-price-history`, whose sections are
`.c-glass-panel` (white since plan 577), inside `.c-modal-body` (white, dashed border) inside the white dialog: white
boxes in a white box, with a hand-made grid instead of `.c-list` / `.c-table`.

## Goals & Success Criteria

Goal: a builder that adds a page or a panel gets the look and that page's recipe (pieces and states), and a plan that
names no recipe for a new component is stopped by the gate, not found by the Human.

Done when:
- [auto] `node --test` of the kit test `tools/test/page-recipe.test.mjs`, pointed at this repo's `scripts/`, passes (6 tests).
- [auto] `node scripts/scope-check.mjs --recipe --plan=plans/958-builders-get-the-look-and-the-page-recipe.plan.md` → `RECIPE: ok (none)`.
- [auto] `node scripts/scope-check.mjs --recipe --plan=plans/954-front-desk-booking-edit-and-real-guest.plan.md` → `RECIPE: bad` (its `none — no frame change` for a popup).
- [auto] `node --check scripts/run-plans.mjs scripts/scope-check.mjs scripts/lib/checks/page-recipe.mjs` passes.
- [human] The next orchestrator run's builder prompt for a UI plan shows `DESIGN: .interface-design/system.md` and a `PAGE_RECIPE` line (`.claude/orchestrator-runs/<run>/` prompt log).
- [auto] `node scripts/scope-check.mjs --recipe --plan=plans/800-900/842-owner-usage-report.plan.md` → `RECIPE: bad` (the usage tab's `none`).
- [auto] The kit test `tools/test/ui-guard.test.mjs`, pointed at this repo's `scripts/`, passes (5 tests).
- [human] In a Claude Code session, an edit that writes `class="c-chip" [class.active]` into a template is refused with the chip fix; the first template edit shows the recipe reminder.
- [human] The Human grades the `behaviour:` decisions in Execution Notes.

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
.claude/agents/orch-builder.md
.claude/commands/feat.md
.claude/references/prd-template.md
.interface-design/system.md
AGENTS.md
docs/agent/house-style.md
docs/agent/plan-checks.md
docs/agent/standards-reuse.md
docs/qa/styleqa-theme.md
kit.config.json
scripts/run-plans.mjs
scripts/scope-check.mjs
scripts/lib/page-recipe.mjs
scripts/lib/checks/page-recipe.mjs
scripts/lib/ui-guard.mjs
docs/agent/ui-guard-rules.json
.claude/settings.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — workflow scripts and agent docs only; no app code, data or API changes.

## Reuse Check

- none — workflow docs and scripts only; uses: none (no app class or token)

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: no app change
- confirm-destructive-action — exception — why: no app change
- empty-state-on-list — exception — why: no app change
- loading-and-error-states — exception — why: no app change
- app-list-container — exception — why: no app change
- one-breakpoint-set — exception — why: no app change

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As the Human, I want every new page or panel the agents build to follow the design I chose, so I stop finding empty white boxes after a run.

## Functional Requirements

### Must Have (P0)
- [x] The orchestrator hands a UI plan's builder `DESIGN` (`.interface-design/system.md`) and `PAGE_RECIPE` (each named recipe's rule, `built from` and `states` from `docs/agent/house-style.md`); `orch-builder.md` and `/feat` say to build to them.
- [x] `scope-check --recipe` refuses an unknown recipe id and a `none` that is not `none — no screen: <why>`.
- [x] The `page-recipe` kit-check fails a branch that adds a component while its plan (958 or later) names no recipe.
- [x] `system.md` opens with which section wins ("Depth", plan 577) and no longer says no agent reads it.
- [x] `plan-checks.md`: a new panel or popup names its page's recipe; a plan that adds a route adds the page to `docs/qa/styleqa-pages.json`.
- [x] The visual reviewer's theme facts name a box inside a box and an empty panel as defects.

## UI/UX Notes
- Page recipe: none — no screen: workflow scripts and docs only.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add the page-recipe reader so the builder, the save check and the gate read recipes one way — `scripts/lib/page-recipe.mjs`
- [x] A2: Give the builder the look and the recipe, so it builds the page from its pieces — `scripts/run-plans.mjs` (`designTask`, `DESIGN`, `PAGE_RECIPE`), `.claude/agents/orch-builder.md`, `.claude/commands/feat.md`, `kit.config.json` (`reuse.designDoc`, `reuse.pageRecipesDoc`)
- [x] A3: Check the recipe lines at save time and at the gate, so `none` for a popup is stopped — `scripts/scope-check.mjs --recipe`, `scripts/lib/checks/page-recipe.mjs`, `.claude/references/prd-template.md`, `docs/agent/standards-reuse.md`
- [x] A5: Stop the mechanical style mistakes at the edit, so the Human stops finding them on screen — `scripts/lib/ui-guard.mjs` (PreToolUse hook, also loaded by orchestrator builders), `docs/agent/ui-guard-rules.json` (a chip that can be active needs its variant; a bare `.c-glass-panel` needs a padded local class), `.claude/settings.json`, `kit.config.json` (`reuse.uiGuardRules`)
- [x] A4: Make the design doc say which section wins and close the plan-rule gaps — `.interface-design/system.md`, `docs/agent/plan-checks.md`, `docs/agent/house-style.md`, `docs/qa/styleqa-theme.md`, `AGENTS.md`

## Technical Considerations
- Kit-owned files changed here (`feat.md`, `prd-template.md`, `scope-check.mjs`, `standards-reuse.md`) carry the same change as the kit PR, so the next `kit-sync` after that release finds no drift. Until then `kit-drift` reports them as differing from the installed kit version.
- `Enforced from plan: 958` in `house-style.md`: open plans below 958 are not stopped by the new gate.

## Out of Scope
- Restyling the usage tab, the price-history popup or any existing page: that is a `/design-port` or fix plan once the Human confirms the example in the browser.
- The visual check screenshotting popups and other states (it shoots each page's default state only).

## Critical Questions
- Q: Which page showed the empty white container? A: (Human, 2026-12-18) not sure — probably one about price changes; plan 904's popup is the likeliest from the code.

## Execution Notes
- behaviour: in `system.md`'s new opening note, content inside a dialog sits directly in `.c-modal-body`, with no white panel inside the white dialog — read from R1 ("never a box inside a box") and the "Depth" section; the Human did not state it for dialogs.
- behaviour: the UI guard runs before the write (PreToolUse), not after: orchestrator builders load only the project's PreToolUse hooks, and a refused write never lands. It judges only what the write adds, so old debt never blocks.
- behaviour: a new component counts as needing a recipe; the gate does not try to tell a new page from a new panel (both name the recipe of the page they sit on).
