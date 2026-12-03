# Plan 817 — Style QA wave: underlined tab labels, mixed field looks, clipped lists, small tap targets and an honest colour check

Status: draft
Depends-on: 812
Snapshot: be3eea25

## Problem Statement

Style QA of 2026-12-03 on the restaurant run branch (`orch/rs-polish` @ 0a7a41b8, 24 pages, measured layers;
report copy `scratchpad/styleqa-report-2026-12-03.md`): 1605 open findings (783 new). The ones worth fixing, by shared
piece:

1. **Tab and chip labels look like browser links (V1).** Tab chips (`app-tab-chips`, `src/app/core/components/tab-chips/`)
   and sub-navigation tabs show underlined labels, one with a stray underscore (inventory tabs מוצרים/ציוד/חשבוניות,
   requests filters, mode switch chips).
2. **Fields in one form have different looks (V2).** Text inputs and textareas are grey filled with no border while
   the select / custom-select beside them is white with a border (equipment form, a quick-add form). One field look.
3. **A blank pill field with no label or placeholder (V1)** beside the add button on the equipment and inventory list
   headers.
4. **Lists clip their last column (L2):** `app-list-shell > .list-container > section.table-area` cuts content at the
   inline-end edge and cannot scroll (6 findings).
5. **Text cut with no ellipsis (L3)** and **icons overlapping text (L4)** in list rows and the page header.
6. **Tap targets under 24×24 (G5)**: list-row checkboxes, rating stars, a few icon buttons.
7. **Back button looks different (V7)**, **recipe header card has a big empty gap (V8)**, **cook view ends in a light
   footer under the dark kitchen mode (V2)**.
8. **The colour check reports token values as "not a colour token" (T1, 559 new).** Example: `rgb(219, 229, 228)` is
   exactly `--border-default` (#dbe5e4) yet is reported. Fix the check first (compare computed colours against the
   resolved token values of the active theme, alpha included), then fix only the real literals it still finds.
9. **The page map misses 12 routes** (`docs/qa/styleqa-pages.json`): /inbox, /inbox/:id, /frontdesk/simulator,
   /frontdesk/floor-plan, /frontdesk/assistant, /frontdesk/assistant/runs/:id, /menu-design, /menu-design/new,
   /menu-design/:id, /restaurant-menu, /restaurant-menu/sales, /monthly-plan.

## Goals & Success Criteria

Goal: the shared pieces that every page uses look like one app, and the style check tells the truth.

Done when:
- [auto] `pnpm run build`, `pnpm run lint`, `pnpm run test:ci`, `pnpm run test:scripts` pass; a new
  `scripts/test/styleqa-colour-token.test.mjs` proves a computed colour equal to a token's resolved value is not a
  finding and a real literal is.
- [auto] `node scripts/styleqa/run.mjs --list` lists the 12 routes (as pages or as excluded with a reason) and the
  run's map check prints no `map check failed` line.
- [ui] `e2e/ui/817-1.spec.ts`: inventory tabs and the requests filters → each tab label's computed
  `text-decoration-line` is `none`; equipment form → the text input and the select have the same border and background.
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line
- [human] Inventory, equipment, recipe builder and cook view: no underlined tabs, one field look per form, no empty
  pill field, no clipped last column, the back button like the other buttons, no light footer under the dark cook view.

## Execution Mode
- Parallel: no — after the restaurant merge (812/786) and #724 land.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/components/tab-chips/**
src/app/core/components/header/**
src/app/shared/list-shell/**
src/app/shared/page-header/**
src/app/shared/form-field/**
src/app/shared/custom-select/**
src/app/shared/list-selection/**
src/app/shared/list-selection/list-row-checkbox.component.spec.ts
src/app/shared/list-shell/list-shell.component.spec.ts
src/app/shared/page-header/page-header.component.spec.ts
src/app/shared/rating-stars/rating-stars.component.spec.ts
src/app/shared/rating-stars/**
src/app/pages/equipment/**
src/app/pages/inventory/**
src/app/pages/recipe-builder/components/recipe-header/**
src/app/pages/cook-view/**
src/app/pages/recipe-builder/recipe-builder.page.scss
src/app/pages/recipe-builder/recipe-builder.page.html
src/app/pages/venues/components/venue-detail/**
scripts/styleqa/**
scripts/test/styleqa-colour-token.test.mjs
docs/qa/styleqa-pages.json
_shared/debt-baseline.json
e2e/ui/817-1.spec.ts
docs/workflow-kit/manifest.json
docs/brain/inventory.md
docs/brain/component-families.md
scripts/test/style-720.test.mjs
src/app/appRoot/app.component.spec.ts
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
src/app/pages/recipe-builder/recipe-builder.page.scss
src/app/pages/venues/components/venue-detail/venue-detail.component.html
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — presentation and a QA script only.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.
- INV-6: preserves — no AI call is added or moved; the page folders in scope only change styles.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. Each fix lands in the shared piece the finding names
  (families `tabs`, `form-field`, `list-container`, rung 1); the field look is the existing `.c-input` engine.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- app-list-container — applies — how: the list shell's table area scrolls or wraps instead of clipping its last column
- unsaved-changes-on-leave — exception — why: no form behaviour changes
- confirm-destructive-action — exception — why: nothing is deleted
- house-keyboard-focus — exception — why: focus rings unchanged
- hints-in-tooltips — exception — why: no explanation text
- disabled-explains-why — exception — why: no disabled control
- empty-state-on-list — exception — why: empty states unchanged
- loading-and-error-states — exception — why: no load path changes
- one-breakpoint-set — exception — why: no new `@media` rule
- anchored-popup — exception — why: no floating box changes
- row-action-icons — exception — why: row icons only get a larger tap area
- dropdown-opens-down — exception — why: no dropdown changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a user, I want tabs, fields and lists to look the same on every page.

## Functional Requirements

### Must Have (P0)
- [ ] Fix the colour check (T1) so token values are not findings; re-run and fix the real literals left in the shared
  pieces in scope.
- [ ] Tab chip / sub-nav labels: no underline, no stray glyph.
- [ ] One field look per form (the `.c-input` look) for text inputs, textareas and selects.
- [ ] Remove or label the empty pill field in the equipment/inventory headers.
- [ ] List shell table area: no clipped last column (scroll sideways inside the frame per `house-column-carousel`, or
  let the column fall into the carousel).
- [ ] Ellipsis on cut text; no icon/text overlap; tap targets ≥ 24×24 in the named pieces.
- [ ] Back button styled like the other buttons; recipe header without the big gap; cook view dark to the page end.
- [ ] Map the 12 routes in `docs/qa/styleqa-pages.json`.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- No new looks; every fix moves a spot onto the existing shared look.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Make the colour check honest and map the missing pages — token-value compare, test, page map — scripts/styleqa/**, scripts/test/styleqa-colour-token.test.mjs, docs/qa/styleqa-pages.json
- [x] A2: Remove link underlines from tabs and give every form one field look — 817-1 — src/app/core/components/tab-chips/**, src/app/shared/form-field/**, src/app/shared/custom-select/**, src/app/pages/equipment/**, src/app/pages/inventory/**, e2e/ui/817-1.spec.ts
- [x] A3: Stop lists clipping, cut text without ellipsis and too-small tap targets — src/app/shared/list-shell/**, src/app/shared/page-header/**, src/app/shared/list-selection/**, src/app/shared/rating-stars/**
- [x] A4: Fix the back button, the recipe header gap and the cook view's light footer — src/app/core/components/header/**, src/app/pages/recipe-builder/components/recipe-header/**, src/app/pages/cook-view/**

## Spots (from the style QA report — no browser needed)

The builder has no running app; these are the measured findings to fix from the code. Changing a unit spec that pins
the old small size (e.g. `list-row-checkbox.component.spec.ts:36`) to the new ≥24px size is part of the fix.
- G5 row checkbox (`app-list-row-checkbox`, equipment / inventory / recipe-book / stock-count / suppliers / venues):
  hit area under 24×24 → give the control a ≥24×24 hit area (padding or a pseudo-element) while the box look stays.
- G5 rating stars (`app-rating-stars`, recipe-book / recipe-builder): each star under 24×24 → same.
- L2 `app-list-shell > div.list-container > section.table-area` at 375 px (clients and other list pages): the last
  column is cut at the inline-end and cannot scroll → the table area must not clip (scroll sideways inside the frame,
  or let the column fall into the column carousel).
- L3 `app-page-header` text cut with no ellipsis (39–89 px of text in 1 px; menu-library, stock-count, clients at 375)
  → the title/subtitle gets `min-inline-size: 0`, `overflow: hidden`, `text-overflow: ellipsis`, `white-space: nowrap`
  and its flex item may shrink.
- L4 the `tags` lucide icon overlaps the next icon by 4×7 px in list rows → give the icon slot its own size/gap.
- V7 back button (venue-view at 375): a square white box with a thin border next to pill buttons → use the shared
  pill/ghost button class like its neighbours.
- V8 recipe header card (recipe-builder at 1366): quantity and tags at the right, cost box at the far left, a wide
  blank middle → group the fields (grid with `auto-fit` tracks) so no big hole stays.
- V2 cook view (dark kitchen mode): the page ends in a light footer → the dark background runs to the page end.

## Spots (from the style QA report — no browser needed)

The builder has no running app; these are the measured findings to fix from the code. Changing a unit spec that pins
the old small size (e.g. `list-row-checkbox.component.spec.ts:36`) to the new ≥24px size is part of the fix.
- G5 row checkbox (`app-list-row-checkbox`, equipment / inventory / recipe-book / stock-count / suppliers / venues):
  hit area under 24×24 → give the control a ≥24×24 hit area (padding or a pseudo-element) while the box look stays.
- G5 rating stars (`app-rating-stars`, recipe-book / recipe-builder): each star under 24×24 → same.
- L2 `app-list-shell > div.list-container > section.table-area` at 375 px (clients and other list pages): the last
  column is cut at the inline-end and cannot scroll → the table area must not clip (scroll sideways inside the frame,
  or let the column fall into the column carousel).
- L3 `app-page-header` text cut with no ellipsis (39–89 px of text in 1 px; menu-library, stock-count, clients at 375)
  → the title/subtitle gets `min-inline-size: 0`, `overflow: hidden`, `text-overflow: ellipsis`, `white-space: nowrap`
  and its flex item may shrink.
- L4 the `tags` lucide icon overlaps the next icon by 4×7 px in list rows → give the icon slot its own size/gap.
- V7 back button (venue-view at 375): a square white box with a thin border next to pill buttons → use the shared
  pill/ghost button class like its neighbours.
- V8 recipe header card (recipe-builder at 1366): quantity and tags at the right, cost box at the far left, a wide
  blank middle → group the fields (grid with `auto-fit` tracks) so no big hole stays.
- V2 cook view (dark kitchen mode): the page ends in a light footer → the dark background runs to the page end.

## Technical Considerations
- Build on main after #724 and the restaurant merge; the findings were measured on the restaurant branch.
- New files needed: `scripts/test/styleqa-colour-token.test.mjs`, `e2e/ui/817-1.spec.ts`.

## Out of Scope
- The screenshot (visual) review of all pages — run it after this plan to see what is left.

## Critical Questions
- none

## Execution Notes
- origin: overnight style QA (approved 2026-12-02: "a full style check, and its findings become the next wave").
- replan 2 (Planner 2026-12-03, after the round-2 ESCALATE scope): the empty pill field is the empty
  `.logistics-chips-wrap` (`recipe-builder.page.html:393`), not the equipment/inventory header — hide it when it has no
  chips; the V7 back button is `venue-detail.component.html:4` (`c-btn-ghost--sm`) — give it the pill look of its
  neighbours. Both paths added to the scope. The L3 (page-header) and L4 (tags icon) hits were measured on a 1 px
  visually-hidden label and on SVG paths inside a ≥24 px control: false findings — fixing the probe so it skips them
  (sr-only text, SVG shapes, small boxes inside a ≥24 px control) counts as done for those two P0 items; say so in the
  sub-task note.
- review (Architect + PM, Planner 2026-12-03): shared pieces first; the check is fixed before trusting its 559 colour
  findings. open: none.
- round 2 (fresh builder, from base 148af9a3). Step 0: `scope-check --drift` said drift; commits c5409134, b6388e7f,
  58e62655, b3178a01, bf2b2085 checked by file — ok (only docs/brain/inventory.md and a one-line custom-select.ts
  change touch this plan's files; no symbol it names was removed or renamed).
- Source of the spots: the measured report of 2026-12-03 in `foodVibe1.0-wt-1/.claude/styleqa/report.md` and its
  screenshots (read-only).
- A1: `probe.mjs` — T1 now reads every custom property whose resolved value is a colour (the colour prefix only switches
  T1 on), also inside @layer/@media blocks; `normColor` reads hex and rounds alpha to 2 decimals; new `tokenSets()` used
  by `sweep.mjs`. Same measured-report reading showed three more false findings of the check, fixed in the probe too:
  L3 hits in `app-page-header` are the 1px screen-reader-only labels (the visually-hidden search label "חיפוש" = 39px,
  the hidden add label at phone = 29px), now skipped; the L4 "tags" overlap is the two `<path>` shapes inside the Lucide
  icon (`svg.lucide-tags > path`), SVG shapes no longer compared; G5 skips a 1px hidden control and a small box inside a
  ≥24×24 control. `node --test scripts/test/styleqa-colour-token.test.mjs` → exit 0, 8 pass.
  Page map: 9 pages added for the 12 routes (3 `:id` routes with an `idType` list URL); `run.mjs --pages=inbox` →
  `STYLEQA: map check ok — 53 routes all in pages or excluded`.
  Real literals left in the in-scope shared pieces: rating-stars `#a0833f` fallbacks removed (the token exists);
  custom-select / form-field font sizes 0.875rem / 0.8125rem → `--fs-base` / `--fs-sm` (same values).
- A2: `a.c-chip, a[class*='c-chip--'] { text-decoration: none }` appended to styles.scss (tab chips, cook mode chips,
  requests filters are all `<a class="c-chip c-chip--tab">`). One field look: `app-form-field` sets `--field-fill`,
  `--field-edge`, `--field-pad-block` (the `.c-input` look at rest) and the custom select trigger reads them, falling
  back to its outlined look elsewhere (no page or component reaches into another's styles; kit-checks ok). Covers the
  equipment form, the equipment inline edit and every other form built from `app-form-field`.
  `e2e/ui/817-1.spec.ts` written, not run (no app here).
- A3: list shell at phone width — `.table-area` scrolls sideways inside the card (`overflow-x: auto`) and its pinned
  top pins to the card; desktop/tablet unchanged (plan 346 spec still passes). Row checkbox: the `role="button"` control
  gets padding around the drawn box so it is ≥24×24 px (in px: the phone root is 15px; outside the layer); the box
  keeps its size (a native checkbox ignores its own padding in Chrome — measured 13.125px).
  Rating stars you can press ≥24×24 px; read-only stars stay compact. Specs: list-row-checkbox (new case), new
  rating-stars spec → focused karma run 36 SUCCESS.
- A4 (not ticked): recipe header — desktop `.center-controls` is two equal tracks; yield dock + labels share row 2,
  course + station row 3 (no wide hole). Cook view "light footer": the slice `cook-default-375-2.png` shows the welcome
  page's tagline (`welcome_for`, only in `welcome.page.html`) — the capture was on /welcome after the app left the cook
  view; in kitchen mode the body is `--bg-body: #0a1614` (styles.scss:242) to the page end, so no cook-view change.
  Not done, outside the scope: the back button (V7) is `venue-detail.component.html:4` (`c-btn-ghost--sm`), and the
  blank pill (V1) is the empty `.logistics-chips-wrap` in `recipe-builder.page.html:393` (recipe-builder screenshots,
  not the equipment/inventory list headers). Asked for `approved:` on both.
- resume (answer 817-1, advisor: approved recipe-builder.page.scss and venue-detail.component.html).
  V7: venue detail back button `c-btn-ghost--sm` → `c-btn-ghost` (same padding, radius and font as the
  `c-btn-primary` edit button beside it). V1: `.logistics-chips-wrap:not(:has(.logistics-chip-wrap))` is hidden, so
  the recipe builder shows no blank pill box until a tool is added. The measured blank pill was this box, not the
  equipment/inventory list headers (their header has no empty field in the code). A3's ellipsis and icon overlap
  (L3/L4) were false findings of the check (hidden 1px labels, the two paths inside one Lucide icon), fixed in the probe
  under A1; no page change was needed. A4 done.
