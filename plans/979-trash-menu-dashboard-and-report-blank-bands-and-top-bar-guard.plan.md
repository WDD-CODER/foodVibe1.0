# Plan 979 — Trash rows keep their actions behind one button on a phone, the dashboard and report lose their blank bands, and the stale top-bar font and tap rows are closed by a guard

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: ed51dbb0
Source: Style QA run 4 re-check (2026-12-20), FINAL/styleqa-run4.md and wt-1 .claude/styleqa/report.md (G5-09107ed6, G5-0b61997e, G5-0f9683eb, G5-21d5c2e2, G5-2729c38d, G5-361657c3, G5-3b9a62c5, G5-3db3f965, G5-4106b503, G5-41563b32, G5-4c329681, G5-572ddfb7, G5-5f41b0a4, G5-68f859c7, G5-690b59a7, G5-74f126f2, G5-7d042fd6, G5-7f68eaa6, G5-97bf428b, G5-9af1c051, G5-9d2cb946, G5-a228e803, G5-a4bc4d38, G5-a52c9bbd, G5-b186692c, G5-b7d8fa55, G5-b7f50baf, G5-b952aeff, G5-bf0443a6, G5-c93c517d, G5-ca10245b, G5-ca224caf, G5-d8aa6dc4, G5-dc15f7db, G5-ddae5484, G5-dfa4d872, G5-e0f70155, G5-e61f5281, G5-ea87c72a, G5-f0d67cea, G5-f410cf4c, G5-f6d8150e, G5-f8bdd8b9, G5-fc90a69e, P1-5ea2c526, P1-c83dec0c, P2-5877aacb, T2-02c44d3d, T2-04849750, T2-053b2cf2, T2-0616a666, T2-0a7ac641, T2-0b3a94b1, T2-0b4a05c0, T2-0eeab998, T2-10210f23, T2-112b8caa, T2-11a9686b, T2-12c937ff, T2-1ab05ce6, T2-1b3711cc, T2-1d42e3ef, T2-1da34bd5, T2-1f655891, T2-20640289, T2-2109f280, T2-221e1b16, T2-2292083c, T2-22b4c5ca, T2-22dd838a, T2-243f0369, T2-267f9934, T2-27c5feac, T2-2a335456, T2-2c823497, T2-2f857146, T2-37ad1b04, T2-47fa0232, T2-480023c9, T2-48f2579c, T2-4b4d0f72, T2-507ed831, T2-50be59d7, T2-50c9459f, T2-56577a2b, T2-5851a099, T2-58972617, T2-596a235b, T2-5ac197e4, T2-61db58a3, T2-6201b1d2, T2-624b75c4, T2-66fbb71b, T2-6afd9b90, T2-6b286bcf, T2-6ef7f6c3, T2-6fe210ba, T2-710f5ee0, T2-74c6bee7, T2-774530b7, T2-8087306b, T2-8981c377, T2-8beac5e3, T2-8c5eea5c, T2-94e30147, T2-97389b6e, T2-97918329, T2-9f2e4095, T2-9fa93b16, T2-a4421fcc, T2-a5596a49, T2-a6ed381e, T2-a7e263eb, T2-ad096db5, T2-af5c0b83, T2-b53aca03, T2-b7560941, T2-c6b2f9ec, T2-c7e15d3c, T2-c835d481, T2-cb638328, T2-cdc786d0, T2-d203b42a, T2-d22b2816, T2-d42cd262, T2-dbf35261, T2-dd97141f, T2-de755c20, T2-e3159f84, T2-e40607a4, T2-e778d576, T2-ebe8810e, T2-ec93d3db, T2-eea02780, T2-f2b189d6, T2-f3429564, T2-f36fe62b, T2-f3f056f1, T2-f51a3ebb, T2-fc2f0194, V8-21bc0722, V8-406c6224, V8-9cf8b746, V8-a66404f2, V8-b83eae65, V8-f7d60012, V8-fbcaadb9)

## Problem Statement

The second half of the Style QA run 4 re-check batch (plan 978 has the tap areas of boxes, buttons and the column arrows). Counted from `.claude/styleqa/known.json` and the screenshots of the 2026-12-20 report:

| Group | Count (pages) | What the report says | Cause found in code |
| --- | --- | --- | --- |
| Row with 3 buttons (P2) and the trash row's tap areas | 1 P2 + 2 P1 (trash) | "3 action buttons in one row at the phone width — at most 2; collapse the rest into one menu"; the icons are 40×41 | `src/app/pages/trash/trash.page.html`: the last cell is a plain `div.actions-cell` holding restore, delete and (for some types) history as three inline icon buttons; every other list puts its row actions in `app-row-actions-menu` ("⋮" on a phone) |
| Blank band under the "ביצועים" heading (V8) | 4 (monthly-plan, restaurant-menu, sales-import, and dashboard at 1440) | "about 80px of blank space between the heading and the first card" | all four screenshots show the dashboard. `dashboard-overview.component.scss` `.dashboard-main` is a flex column with `gap: var(--space-6)`; its children (the diagnosis, setup, front-desk week, price-rises and front-desk checklist cards) are empty host elements when they have nothing to show, and an empty flex item still gets a gap: 3 to 5 gaps of 24 px |
| Dashboard cards that leave room empty (V8) | 2 (dashboard, 1440) | the upcoming-events card is as tall as the funnel card beside it; the prep checklist hugs one edge of a wide card | `business-performance.component.scss` `.perf__lists` is a grid with the default `align-items: stretch`; `front-desk-checklist-card.component.scss` `.fd-card__rows` is one flex column at any width |
| The report's front-desk panel (V8) | 1 (report, 1440) | "all labels and values are packed in the right third and the left two thirds of the panel are blank" | `report.page.scss` has no rule for `.report__frontdesk` (a `.c-glass-panel`, which has no padding of its own) and `.report__fd` is a one-column grid |
| Top bar, floating button and scroll rail text and tap rows (T2 93, G5 44) | 137 rows, all last seen 2026-12-03 | "font-size 10.3125px / 11px / 11.5px / 15px is not a font-size token"; "tap target 85×19px", "17×18px" | the pages were not re-swept on 2026-12-20; since then plans 821, 970, 973 and 974 changed the sources: every `font-size` in `header.component.scss`, `scroll-rail.component.scss` and `hero-fab.component.scss` is already a `var(--fs-*)`; `.auth-username-btn` is `min-block-size: 1.75rem` (and `var(--tap)` up to 1023 px; plan 974 hides it on a tablet); the closed floating-menu items are `visibility: hidden` since plan 821. Nothing is left to fix; this plan adds a guard so they cannot come back |
| The floating flame button over rows (V6 ×3) | 3 (recipe-book, trash, requests; 360 and 375 px) | "the round teal button overlaps the star ratings of the bottom rows" | by design: the button is a fixed lane above the tab bar (`--fab-lane`, `src/styles.scss`); the list card already ends above the lane (`list-shell.component.scss`, `$break-phone-max` block) and the page ends with `padding-block-end` for it, so every row can be scrolled clear of the button. The screenshot is the first screen of a page taller than the screen. Closed as accepted (Critical Questions) |

Not in this plan, by decision: the menu-library header's five buttons and the page header's "filter + add + more" rows at 600 px (P2 ×4): `app-row-actions-menu` is built for icon buttons and no shared "more" piece exists for text buttons — it needs the Human's design; the rating stars (P2 ×4, five stars are one control, not five actions); the tab and chip groups (P2 ×6, chips are a choice, not actions); the V8 rows that are the list shell's design or one card in a wide grid: V8-3fea9daf, V8-84ffc8b3, V8-c5f093df, V8-53ab7434, V8-e3ef131b.

## Goals & Success Criteria

Goal: on a phone the trash rows show one "⋮" button instead of three icons; the dashboard has no blank band under its heading and no card stretched over empty room; the report's front-desk panel is padded and spreads its pairs across the panel; and the header, floating button and scroll-rail text and tap sizes are guarded by a test.

Done when:
- [auto] `node --test scripts/test/style-979.test.mjs` passes. The new test reads `src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.scss`, `src/app/pages/dashboard/components/business-performance/business-performance.component.scss`, `src/app/pages/dashboard/components/front-desk-checklist-card/front-desk-checklist-card.component.scss`, `src/app/pages/report/report.page.scss`, `src/app/pages/trash/trash.page.html`, `src/app/core/components/header/header.component.scss`, `src/app/shared/scroll-rail/scroll-rail.component.scss` and `src/app/core/components/hero-fab/hero-fab.component.scss` and asserts: `.dashboard-main > :empty` has `display: none`; `.perf__lists` has `align-items: start`; `.fd-card__rows` is a grid with `repeat(auto-fill, minmax(16rem, 1fr))`; `.report__frontdesk` has `padding-block` and `padding-inline` and `.report__fd` is a grid with `repeat(auto-fill, minmax(18rem, 1fr))`; the trash template has no `div.actions-cell` and wraps `data-testid="trash-restore"`, `trash-dispose` and `trash-history` inside one `app-row-actions-menu`; every `font-size` declaration of the three top-bar and rail stylesheets is a `var(--fs-…)`; `.auth-username-btn` has `min-block-size` of at least `1.75rem`; no `@media` of the touched stylesheets holds a typed pixel width.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/trash/trash.page.spec.ts` passes. New case: after the rows load, every `.c-list-row` holds exactly one `app-row-actions-menu` and no `.actions-cell`; the restore, dispose and (for a type with history) history buttons are inside it and keep their `data-testid` and aria labels; clicking the restore button of the first row (as the plan 966 case does) still calls the service's restore for that row.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Trash `/trash`, 360 px, with at least three deleted things · look at the last column of a row · one "⋮" button instead of three icons; press it · a small box opens with restore, delete (and history for a recipe or dish), each a comfortable fingertip target; press restore · the item comes back as before.
- [human] Trash, 1440 px · look at the last column · the three icons are there as before and no "⋮".
- [human] Dashboard `/dashboard`, 360 px and 1440 px, a business that has not finished opening · look between the "ביצועים" heading and the first card · the cards follow the heading directly; no blank band of about 80 px (phone) or 120 px (desktop).
- [human] Dashboard, 1440 px · look at the "אירועים קרובים" card with one event and at the prep checklist card · the events card is only as tall as its content; the checklist runs in two or three columns, one column at 360 px.
- [human] Report `/report`, 1440 px · look at the "קבלה ופניות" panel · its text no longer touches the panel's edge, and the label and value pairs are spread across the panel in two or three columns.
- [human] any list with many columns, narrowing the window slowly · the columns fall one by one into the switching column in the list's order, a cell is never cut (the column falls before that), on a phone you see the name, one switching column and the actions, press its arrow and every row shows the next piece of information, no row wraps and nothing scrolls sideways
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons

Re-checked by: the loop's Style QA, once for the whole batch (not a builder step), for the finding ids above; and the Human's cards above.

## Execution Mode
- Parallel: yes — shares no file with 978 or with 977 (it edits the row menu's stylesheet and spec; this plan only uses the component). Run after 977 if both are open: on a tablet the trash row then also shows the "⋮".
- Concurrent plans: 978.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/trash/trash.page.html
src/app/pages/trash/trash.page.ts
src/app/pages/trash/trash.page.scss
src/app/pages/trash/trash.page.spec.ts
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.scss
src/app/pages/dashboard/components/business-performance/business-performance.component.scss
src/app/pages/dashboard/components/front-desk-checklist-card/front-desk-checklist-card.component.scss
src/app/pages/report/report.page.scss
scripts/test/style-979.test.mjs
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry. Expected asks: another page spec
that clicks a trash row's icon at a width where the menu hides it (reply `approved: <that spec>`).

## Architecture Impact

- INV-none: preserves — the scope is one page's template, imports, stylesheet and spec, four stylesheets and one source test; no server route, schema, permission or tenancy rule is touched.

## Reuse Check

- `app-row-actions-menu` — family: list-page — rung: 1 — why: the shared "⋮" popover every other list uses for its row icons; the trash page adopts it instead of a hand-made inline cell — uses: `.c-icon-btn`, `.c-col-actions`, `app-list-shell`

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- row-action-icons — applies — how: restore, delete and history stay `.c-icon-btn` icon buttons with tooltips, now inside `app-row-actions-menu` as on the products list. Card: the last human card.
- house-column-carousel — applies — how: the trash list keeps its falling columns and the carousel cell; only its last (actions) cell changes. Card: the sixth human card.
- app-list-container — exception — why: the trash page keeps `app-list-shell` with its header and rows; only the content of the actions cell changes
- empty-state-on-list — exception — why: no list's empty state is touched
- one-breakpoint-set — exception — why: no media query is added; the new rules hold at every width
- anchored-popup — exception — why: the "⋮" popover keeps the shared component's placement code; nothing is placed differently
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-keyboard-focus — exception — why: no focus behaviour changes; the "⋮" keeps its Escape and focus return
- house-tooltip — exception — why: the icon buttons keep the tooltips they have; no hint is added
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: the delete keeps its existing confirm; nothing new is deleted
- deleted-product-keeps-recipe-row — exception — why: no product or recipe data is touched; the restore keeps its existing message
- house-sideways-row — exception — why: no sideways row is touched
- house-scroll — exception — why: no scroll area is added or changed
- loading-and-error-states — exception — why: no screen loads data differently
- live-summary — exception — why: no summary is changed
- unsaved-changes-on-leave — exception — why: no form logic is touched
- unit-dropdown-add — exception — why: no unit dropdown is touched
- hints-in-tooltips — exception — why: no hint is added or removed; the icon buttons keep the tooltips they already have
- leave-and-return — exception — why: no page is left or entered differently; the trash and the dashboard keep their routes
- dropdown-opens-down — exception — why: no dropdown list is changed

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef on a phone clearing the trash, I want one "⋮" button per row so that I do not press delete when I meant restore.
- As a chef opening the dashboard, I want the cards to follow the heading without a blank band so that I see my numbers without scrolling past nothing.
- As an owner reading the report on a big screen, I want the front-desk numbers spread across the panel with room around them so that I can read them at a glance.

## Functional Requirements

### Must Have (P0)
- [ ] Trash: the last cell of a row becomes `<app-row-actions-menu class="c-col-actions c-list-body-cell" role="cell">` holding the same buttons (restore, dispose, and history when `row.historyType` is set) with their classes, `data-testid`s, aria labels, tooltips and handlers; `RowActionsMenuComponent` is added to the component's `imports`; the `.actions-cell` rule is removed from `trash.page.scss`.
- [ ] Dashboard: `dashboard-overview.component.scss` gets `.dashboard-main > :empty { display: none }` (an empty card host keeps no gap).
- [ ] Dashboard: `.perf__lists` in `business-performance.component.scss` gets `align-items: start`.
- [ ] Dashboard: `.fd-card__rows` in `front-desk-checklist-card.component.scss` becomes `display: grid; grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr)); gap: var(--space-2) var(--space-5)` (one column when the card is narrow).
- [ ] Report: `report.page.scss` gets `.report__frontdesk { padding-block: var(--space-4); padding-inline: var(--space-5) }` and `.report__fd { grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr)); gap: var(--space-3) var(--space-5) }`.
- [ ] Top bar, floating button and scroll rail: no code change; the source test guards the token font sizes and the username button's floor.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-list — trash (the list keeps its shell, header and rows; only the actions cell changes)
- Page recipe: recipe-board — dashboard (the board keeps its cards and heading; only gaps and one card's height change)
- Page recipe: recipe-detail — report (the report's panels keep their frame; the front-desk panel gets padding and columns)
- Behaviour: motion — nothing moves; no transition or animation is added.
- RTL: logical properties only; no physical `left`/`right`/`top`/`bottom`.
- No dictionary key is added; the "⋮" button's label is the shared component's own.
- Decision: the "⋮" is the shared row menu: a phone and (with plan 977) a tablet show the button, a desktop keeps the inline icons.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Move the trash row's actions into the shared row menu — in `trash.page.html` replace the `div.c-list-body-cell.actions-cell` by `app-row-actions-menu` with the classes of the Must Have list, keep every button as it is; add the component to the page's `imports` and delete the `.actions-cell` rule — `src/app/pages/trash/trash.page.html`, `src/app/pages/trash/trash.page.ts`, `src/app/pages/trash/trash.page.scss`
- [x] A2: Prove the trash row — add the spec case of the Done-when to `src/app/pages/trash/trash.page.spec.ts`; check the plan 901 and 966 cases still pass (they click buttons by `data-testid`, which stay in the DOM) — `src/app/pages/trash/trash.page.spec.ts`
- [x] A3: Close the blank band under the dashboard heading — append `.dashboard-main > :empty { display: none }` after the `.dashboard-main` rule — `src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.scss`
- [x] A4: Size the events card to its content — `.perf__lists { align-items: start }` — `src/app/pages/dashboard/components/business-performance/business-performance.component.scss`
- [x] A5: Spread the prep checklist — change `.fd-card__rows` as the Must Have list says — `src/app/pages/dashboard/components/front-desk-checklist-card/front-desk-checklist-card.component.scss`
- [x] A6: Pad and spread the report's front-desk panel — the two rules of the Must Have list, after the `.report__fd` rule — `src/app/pages/report/report.page.scss`
- [x] A7: Write the source test — `scripts/test/style-979.test.mjs` (the pattern of plan 973's source test: read the files, match the blocks by braces) with the assertions of the first Done-when line — `scripts/test/style-979.test.mjs`
- [x] A8: Run build, lint and the trash spec and write the evidence into Execution Notes — no file

## Technical Considerations
- Dependencies: `app-row-actions-menu` is used by ten list screens; this plan only adds one more user. `:empty` ignores comment nodes, and Angular strips whitespace-only text, so an `@if` that renders nothing leaves a matching empty host; if a card host holds a text node, the rule does not match and the card keeps its gap (the card then shows something).
- New files needed: `scripts/test/style-979.test.mjs` (a folder with no `breadcrumbs.md`).
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query Done-when item present; no dictionary key; no `.c-*` class defined in a component stylesheet; logical properties and tokens only; `pnpm run build` before any commit.

## Out of Scope
- Tap areas of boxes, buttons and the column arrows: plan 978. The `.sr-arrow` buttons (28 px on a tablet, plan 974) are an accepted exception, not touched here either.
- The menu-library header's five buttons (P2-52f415f5, V6-08aa6b7a) and the page header's three-button rows at 600 px (P2-38efbc6f, P2-37cc5d95, P2-4d399096): need the Human's design for a "more" menu of text buttons.
- The floating flame button over rows (V6-43e0b180, V6-24f67df3, V6-17e459b2) and the report page's sideways overflow at 360–430 px (L1-95c581e8, L1-61edbdd8, L1-631f9158): the overflow's source element is not visible from the code; it needs one look at the running page.
- The scroll rail's sliver rows (L6 ×16) and its tap rows: the sliver is the mask of plan 898 beside plan 974's arrows; a decision for the Human.
- The V8 rows left on purpose: V8-3fea9daf, V8-84ffc8b3, V8-c5f093df, V8-53ab7434, V8-e3ef131b (the list shell's screen-high card, one card in a wide grid, a QR beside its print button, a stock-count toolbar that needs an HTML move and its spec for one low finding).
- Pages not in the measured set (the rows last seen 2026-12-03).

## Critical Questions
- Q: Rewrite the header, rail and floating-button rows? A: decided by Planner (recommended): no — their sources already use the scale and the floors, and the rows are last seen 2026-12-03; a guard test keeps them true and the loop's re-check closes the rows.
- Q: Move or hide the floating flame button over the rows? A: decided by Planner (recommended): no — it is a fixed button in a reserved lane and a row can always be scrolled clear of it; hiding it while scrolling is a product choice for the Human.
- Q: Hide the empty card hosts or remove the gap? A: decided by Planner (recommended): `:empty { display: none }` on the host, so a card that appears later brings its gap with it, and no component changes.
- Q: A "more" menu for the menu-library header's buttons? A: decided by Planner (recommended): not in this batch; `app-row-actions-menu` is built for icon buttons and the Human has not drawn a text-button menu.

## Execution Notes
- behaviour: the trash row keeps its three actions, now behind one "⋮" button on a phone (and a tablet with plan 977).
- behaviour: no code change for the top bar, floating button and scroll-rail rows; a guard test only.
- behaviour: the floating button stays where it is; its three V6 rows stay open for the Human.
- size: 9 files (trash 4, four stylesheets, one test) — within the usual 10.
- Overlap: open plan 977 edits the row menu's stylesheet and spec; this plan only adds a user of the component. Plan 935 (stock, waste, receiving gaps) is another open plan on other pages.
- cause note: Caused-by unknown — found by Style QA, not by a card.
- A3: if the sweep still shows a gap after this rule, look for a host with a text node (a stray `{{ }}` or `@else` text) in the cards named in the Problem table.
- behaviour: the restore click case confirms through a spied ConfirmModalService.open (the file's stub returns false) and asserts the first row (r1) is restored.
- evidence: node --test scripts/test/style-979.test.mjs pass 8 fail 0; trash spec TOTAL: 6 SUCCESS; pnpm run build exit 0.
