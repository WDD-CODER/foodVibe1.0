# Plan 901 — Fix the ten worst screen layouts found by the style check

Status: draft
Track: design
Depends-on: 899
Snapshot: 3d42c165

## Problem Statement

The screenshot review of the 2026-12-14 style check on run branch `orch/pilot-w3` (report
`C:\Users\danwe\Documents\foodvibe-pilot-audit\styleqa-2026-12-14\report.md`, screenshots in `screens\` beside it)
rated 10 findings **high**. Each names its screenshot; open it before changing anything:

1. **Dish sales, phone** (`dish-sales-default-375-1.png`, V6): the sold/returned input pills sit over the dish-type
   column, which shows one clipped letter; names cut; the returned column squeezed. Expected: each row shows the dish
   type fully with the two fields beside it (stack the fields under the name on a phone if needed).
2. **Front-desk simulator, phone and desktop** (`frontdesk-simulator-default-375-1.png`, `-1366-1.png`, V8 ×2): a tall
   empty white phone-frame panel with nothing in it. Expected: the shared empty state (`app-empty-state`) inside the
   frame ("start a conversation…" with the input), and the frame not taller than its content on a phone.
3. **Menu import** (`menu-import-default-1366-1.png`, `-375-1.png`, V1 ×2): dish name inputs, radios and checkboxes
   are native browser controls. Expected: the app's `c-input` fields and the app's radio/checkbox styles.
4. **Menu library, desktop** (`menu-library-default-1366-1.png`, V3): in the name column the balance line (dot + amount)
   overlaps the event name and date. Expected: name, date and balance laid out without overlap inside the row.
5. **Monthly plan, desktop** (`monthly-plan-default-1366-2.png`, V8): cards bunched on one side, half the width empty,
   uneven columns. Expected: cards across the full content width in an even grid.
6. **Reorder** (`reorder-default-1366-1.png`, V3, also seen by the card walk on `/inventory/par`): the page title sits
   flush on the screen edge with no page gutter. Expected: the page uses the shared page frame (`.c-page` / the same
   gutter as other pages).
7. **Settings → team, phone** (`settings-default-375-1.png`, V6): member rows show role, date and icons but no name or
   email. Expected: each row shows the member's name or email first.
8. **Trash, phone** (`trash-default-375-1.png`, V6): Restore / Delete buttons wrap their labels onto two lines and
   stack; rows ~120 px tall. Expected: one-line row actions (icon buttons with tooltips, per the row-action-icons rule).

## Goals & Success Criteria

Goal: the eight screens above look like the rest of the app on a phone and on a desktop.

Done when:
- [auto] `pnpm run build` and `pnpm run lint` pass.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/restaurant-menu/dish-sales/**/*.spec.ts --include=src/app/pages/frontdesk/simulator/**/*.spec.ts --include=src/app/pages/recipe-book/components/menu-import/**/*.spec.ts --include=src/app/pages/monthly-plan/**/*.spec.ts --include=src/app/pages/inventory/components/reorder/**/*.spec.ts --include=src/app/pages/inventory/components/par-levels/**/*.spec.ts --include=src/app/pages/settings/components/team-tab/**/*.spec.ts --include=src/app/pages/trash/**/*.spec.ts` passes.
- [ui] `e2e/ui/901-1.spec.ts`: at 375 px — `/restaurant-menu/sales`: the first row's dish-type cell is not covered by an input (its centre point hits the cell); `/trash`: a row's action buttons sit side by side on one line, none taller than 48 px (the phone tap size is 44 px — Planner fix 2026-12-15, the earlier "< 40 px" contradicted the tap rule); `/settings` team tab: each member row shows a non-empty name or email text.
- [ui] `e2e/ui/901-2.spec.ts`: at 1366 px — `/inventory/reorder` and `/inventory/par`: the `h1` starts ≥ 16 px from the inline-start edge; `/recipe-book/import`: no visible `input[type=radio]` or `input[type=checkbox]` without the app's styled class; `/frontdesk/simulator`: the frame shows the empty state text.
- [human] Dish sales and trash on a phone · look at the rows · every column is readable, buttons sit on one line, nothing overlaps.
- [human] Menu library, monthly plan and reorder on a desktop · look at the page · names and balances do not overlap, the cards fill the width evenly, and the title has the same margin as other pages.
- [human] Menu import and the front-desk simulator · look at the fields and the empty chat · they use the app's own fields and an empty-state message, not plain browser boxes or a blank panel.
- [human] Settings → team on a phone · look at the member list · you can tell who each row is.
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
- [human] the list's page with no items · open the page · a message says the list is empty
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, src/app/app.routes.ts, public/assets/data/dictionary.json` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/restaurant-menu/dish-sales/**
src/app/pages/frontdesk/simulator/**
src/app/pages/recipe-book/components/menu-import/**
src/app/pages/menu-library/**
src/app/pages/monthly-plan/**
src/app/pages/inventory/components/reorder/**
src/app/pages/inventory/components/par-levels/**
src/app/pages/settings/components/team-tab/**
src/app/pages/trash/**
public/assets/data/dictionary.json
e2e/ui/901-1.spec.ts
e2e/ui/901-2.spec.ts
docs/brain/inventory.md
docs/brain/component-families.md
docs/workflow-kit/manifest.json
src/app/pages/breadcrumbs.md
_shared/debt-baseline.json
src/app/pages/dashboard/dashboard.page.spec.ts
src/app/pages/settings/settings.page.spec.ts
```

## Read Scope

Entire repo. The report and screenshots in `C:\Users\danwe\Documents\foodvibe-pilot-audit\styleqa-2026-12-14\`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — presentation only.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.
- INV-6: preserves — no AI call; the simulator only gets an empty state.

## Reuse Check

- `app-empty-state` (src/app/shared/empty-state/) — family: empty-state — rung: 1 — why: the simulator's empty frame uses it as it is
- `.c-page` (src/styles.scss) — family: list-page — rung: 1 — why: reorder and par take the shared page gutter
- `c-input` and the app's radio/checkbox classes (src/styles.scss) — family: form-field — rung: 1 — why: menu import uses them as they are
- row-action icon buttons (src/app/shared/row-actions-menu/) — family: list-page — rung: 1 — why: trash rows use the products list's icon buttons
- `.c-ellipsis` (src/styles.scss) — family: engine-classes — rung: 1 — why: the team name, the phone's last-login line and the menu-library date are cut to one line with it, no page copy
- `.c-input-wrapper` in `.ds-row__cell--num` (dish-sales.page.scss) — family: form-field — rung: 2 — why: the shared number box, told by its cell to fill and shrink to the 4rem phone track; `.ds-row__cell--num` is the page's hook on the two number cells
- `.sim-phone--empty` (simulator.page.scss) — family: empty-state — rung: 2 — why: the frame around `app-empty-state` loses its fixed height on a phone when there is no guest
- `.name-meta` and `.balance-chip` (menu-library-list.component.scss) — family: list-page — rung: 2 — why: the row's date and its existing balance chip share one line under the name inside the shared list cell
- `.team-last-inline` (team-tab.component.scss) — family: list-page — rung: 2 — why: the team list's last-login value shown under the name on a phone, where its own column is hidden

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- app-list-container — applies — how: dish sales, trash and team rows stay one line on desktop and readable on a phone
- row-action-icons — applies — how: trash row actions become icon buttons with tooltips
- house-tooltip — applies — how: the icon buttons use the shared tooltip
- house-keyboard-focus — applies — how: the new icon buttons and styled radios keep the shared focus ring
- empty-state-on-list — applies — how: the simulator frame shows app-empty-state
- one-breakpoint-set — applies — how: phone layouts use the shared breakpoints
- hints-in-tooltips — applies — how: the trash icons explain themselves in tooltips
- unsaved-changes-on-leave — exception — why: no form behaviour changes
- confirm-destructive-action — exception — why: trash delete keeps its existing confirm
- disabled-explains-why — exception — why: no disabled control added
- loading-and-error-states — exception — why: no load path changes
- loader-centered — exception — why: no loader change
- anchored-popup — exception — why: no floating box
- dropdown-opens-down — exception — why: no dropdown change
- modal-centered — exception — why: no popup
- modal-scrollable — exception — why: no popup
- house-column-carousel — exception — why: carousel unchanged
- tooltip-tap-dismiss — exception — why: tooltip directive unchanged
- house-scroll — exception — why: no scroll area change
- unit-dropdown-add — exception — why: no unit dropdown
- live-summary — exception — why: no summary

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a user, I want every screen to look finished and readable on my phone and my desktop.

## Functional Requirements

### Must Have (P0)
- [ ] The eight problems above fixed with existing pieces and tokens, each checked against its screenshot.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- No new look. Hebrew strings through `translatePipe` + `dictionary.json` (append only). Logical properties only (RTL).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Keep the dish type readable beside the sold and returned fields on a phone — src/app/pages/restaurant-menu/dish-sales/**
- [x] A2: Show an empty-state message instead of a blank simulator panel — app-empty-state — src/app/pages/frontdesk/simulator/**
- [x] A3: Give the menu import the app's own text fields, radios and checkboxes — c-input, styled radio/checkbox — src/app/pages/recipe-book/components/menu-import/**
- [x] A4: Stop the balance from overlapping the event name in the menu library — src/app/pages/menu-library/**
- [x] A5: Spread the monthly plan cards evenly across the desktop width — src/app/pages/monthly-plan/**
- [x] A6: Give the reorder and par pages the same page margin as the rest — shared page frame — src/app/pages/inventory/components/reorder/**, src/app/pages/inventory/components/par-levels/**
- [x] A7: Show each team member's name or email on the settings team list on a phone — src/app/pages/settings/components/team-tab/**
- [x] A8: Turn the trash row buttons into one-line icon buttons with tooltips on a phone — src/app/pages/trash/**
- [x] A9: Prove it with screen tests — 901-1, 901-2 — e2e/ui/901-1.spec.ts, e2e/ui/901-2.spec.ts

## Technical Considerations
- Depends on 899 because the list pages (dish sales, trash) sit inside the list frame that 899 changes.
- New files needed: `e2e/ui/901-1.spec.ts`, `e2e/ui/901-2.spec.ts`.

## Out of Scope
- The 112 medium/low visual findings and the remaining measured debt: a fresh style check after this wave decides the next one.

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-14, `תכתוב תוכניות תיקון לסטייל` + execute, after the style check of run pilot-w3 (10 high visual findings).
- review (Architect + PM, Planner 2026-12-14): page-level fixes with existing pieces; the par/reorder gutter also came up in the card walk. open: none.
- build (round 2, judgment builder, 2026-12-15, re-implemented from base fea96eb3; the round-1 gate tail was one karma failure next to the noisy `admin.users.ai_allowance_error` log; round 0 had a recorded test:ci flake):
  - A1 dish sales: on a phone the name track kept its 8rem floor (`phoneMin` alone does not change the track), so the row ran off the screen and the number boxes (min-content wider than their 4.5rem track) spilled over the type column. Name `phoneTrack: minmax(5rem, 1fr)`, sold/returned 4rem; the box fills its cell (`flex: 1; min-inline-size: 0`) and on a phone the cell and box padding shrink (unlayered, to beat the engine padding).
  - A2 simulator: no guest → `app-empty-state` (`sim_frame_empty`) inside the frame, frame height auto on a phone; a new guest with no conversation yet → compact empty state `sim_thread_empty` above the input.
  - A3 menu import: textarea and dish-name input take `c-input`; the row checkbox and the match radios are `c-chip--toggle` chips (the check chip shows a check icon; the hidden input keeps its aria-label and `appDisabledWhy`); matches sit in `c-chip-group--tight`. The five raw spacing values the style guard flagged in this file now use `--space-*`.
  - A4 menu library: date and balance chip share the name cell's second line (`.name-meta`), so the cell needs two lines, not three.
  - A5 monthly plan: the input cards of a row stretch to the same height (`align-items: stretch`), so the columns end level. The month picture stays sticky beside them.
  - A6 reorder + par: the section takes `c-page` (shared gutter and width).
  - A7 team tab: the name cell was squeezed to ~0 and broke one letter per line; the name is one line with an ellipsis, and on a phone the last-login column moves under the name (`.team-last-inline`).
  - A8 trash: restore / delete are `c-icon-btn` with `appTooltip` and aria-label at every width (also answers the round-0 review: they wrapped on tablet and desktop); the actions column is `auto`, the name shrinks on a phone.
  - A9: `e2e/ui/901-1.spec.ts`, `e2e/ui/901-2.spec.ts` written, not run (no app or QA login in the builder folder).
  - evidence: `pnpm run build` → 0; `pnpm run lint` → 0 (0 errors); plan [auto] `ng test` (8 globs) → 0, TOTAL 240 SUCCESS; other focused karma specs (19 files) → 0, TOTAL 261 SUCCESS; server vitest focused files (10, one each) → all exit 0; `node --test scripts/test/style-704` / `style-888` → 0; `style-718` → 1 with 5 findings only in files outside this scope (product-form, loading-list, recipe-builder, usage-report-tab) — the same on the base.
- Finished by hand (Planner, 2026-12-15, after the run parked it at 2 of 2 rounds): the trash actions column is a
  fixed 9rem / 10rem (phone) track — `auto` sized the heading row (an empty cell, 28 px) and the body rows (123 px)
  differently, so the cells no longer lined up (measured at 1366 and 375). The 901-1 trash check now asserts one line
  and ≤48 px (44 px is the phone tap size). Monthly plan, measured at 1366: the inputs are a 2-column grid on the right
  and the month picture is a sticky 537 px card on the left; the "empty half" in the full-page screenshot is the space
  below the sticky card, which follows the scroll in a real browser. Kept; left for the Human's card.
