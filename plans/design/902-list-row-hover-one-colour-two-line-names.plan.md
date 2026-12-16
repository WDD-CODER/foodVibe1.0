# Plan 902 — List rows: a hover you can see, one colour for an unfinished row, names on two lines

Status: active
Track: design
Depends-on: none
Caused-by: 895
Snapshot: 6d0e3d87

## Problem Statement

Card replies of 2026-12-15 on the combined validation list (slot wt-3, branch orch/style-w3):

- Products list and suppliers list: "I don't see any row hover effect, nothing changes on hover." Plan 895's rule
  (`src/styles.scss` near the end, `.c-list-row:is(:hover, :focus-within):not(.is-selected) .c-list-body-cell`)
  paints `--bg-glass-hover`, which is `#ffffff` in the light theme, the same as the resting `--bg-glass`. A row is
  `.c-list-row { display: contents }` (`styles.scss` ~1096): every cell is its own grid item, there is no row box, so
  the hover must colour every cell of the row the same, including the measured carousel cell
  (`.cc-box--cell` in `src/app/shared/column-carousel/column-carousel-cell.component.html`).
- Products list, unfinished (incomplete) rows: the Human removed the per-cell rule
  `.product-grid-row.row--incomplete .c-list-body-cell { background: color-mix(in srgb, var(--color-warning) 5%, transparent) }`
  (`inventory-product-list.component.scss` ~170) in the browser and said: "this is redundant, can be removed; I want
  all the row to have the same colour when it's in an undone state". Today the carousel cell misses the component
  rule (no `_ngcontent` attribute) and gets the global 50% amber (`styles.scss` ~1119 `.row--incomplete
  .c-list-body-cell`, `--bg-warning-soft`), while the other cells get 5%: two colours in one row.
- Card ③ (rows on one line, names whole) passed, but the Human wants: "try always as much as possible to show the
  name of the item in a row; if the cell is too short, have the text become 2 lines, smaller text, and fit in the same
  size of row without changing it". Today `.name-text` is one line with an ellipsis.

## Goals & Success Criteria

Goal: every list row shows a visible, even hover; an unfinished row is one colour; a long name wraps to two smaller lines inside the same row height.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/list-shell/list-shell.component.spec.ts` passes.
- [ui] `e2e/ui/902-1.spec.ts`: on `/inventory/list` at 1280 px, hovering a resting row gives every cell of that row one background that differs from a resting row's cells; an incomplete row's cells all have one background (carousel cell included); at 375 px a product with a long name shows its name on at most two lines and its row is as tall as a short-name row.
- [human] Products list and suppliers list · move the mouse down the rows · the hovered row changes colour as one, clearly but softly, and an unfinished row is one even colour that gets slightly darker on hover.
- [human] Products list on a phone · look at products with long names · the name shows on two smaller lines instead of being cut, and the rows stay the same height.
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line
- [human] any list with many columns, narrowing the window slowly · the columns fall one by one into the switching column in the list's order, a cell is never cut (the column falls before that), on a phone you see the name, one switching column and the actions, press its arrow and every row shows the next piece of information, no row wraps and nothing scrolls sideways
- [auto] `pnpm run build` and `pnpm run lint` pass.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/list-shell/**
src/app/shared/column-carousel/**
src/app/pages/inventory/components/inventory-product-list/**
src/app/pages/suppliers/components/supplier-list/**
src/app/pages/clients/components/client-list/**
src/app/pages/equipment/components/equipment-list/**
src/app/pages/inventory/components/invoices-list/**
src/app/pages/inventory/components/stock-count/stock-count.component.*
src/app/pages/inventory/components/stock-variance/**
src/app/pages/menu-library/components/menu-library-list/**
src/app/pages/recipe-book/components/recipe-book-list/**
src/app/pages/restaurant-menu/restaurant-menu.page.*
src/app/pages/restaurant-menu/dish-sales/dish-sales.page.*
src/app/pages/trash/trash.page.*
e2e/ui/902-1.spec.ts
src/app/shared/breadcrumbs.md
docs/brain/inventory.md
docs/brain/component-families.md
docs/workflow-kit/manifest.json
_shared/debt-baseline.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — no ownership change.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.
- INV-6: preserves — no AI call.

## Reuse Check

- two-line name fit (measure a name cell, switch it to two lines at the smaller size) — family: list-page — rung: 2 — why: extends the list frame's name column; no new component; a local directive inside src/app/shared/list-shell/ only if CSS alone cannot tell a one-line name from a long one

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — applies — how: every change lands in the shared list frame and the engine row classes, so all lists get it
- one-breakpoint-set — applies — how: no literal width; the shared breakpoints only
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: this plan does not change that behaviour
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — applies — how: the hover and the unfinished tint also paint the carousel's measured cell; a row still never wraps
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want to see which row my mouse is on, and an unfinished product to stand out as one row, so I click the right one.
- As a chef on a phone, I want to read a product's whole name in the list without opening it.

## Functional Requirements

### Must Have (P0)
- [x] A hover colour token for list rows that differs visibly from the resting cell in the light theme (and stays right in the kitchen dark theme); every cell of the hovered row uses it, including the carousel's measured cell.
- [x] Unfinished (incomplete) and invalid rows: one tint for every cell of the row (carousel cell included), from one rule; the products list's own per-cell 5% rule is removed; on hover the tint gets a little darker, never white.
- [x] Name cell: one line at the normal size when it fits; when it does not, two lines at the smaller text size, clamped, with an ellipsis only after the second line; the row height never changes.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: list-page — products list, suppliers list (frame unchanged).
- Logical properties only (RTL). Hover colour: a soft tint of the primary colour over the glass, decided once as a token.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Give list rows a hover colour you can actually see and paint every cell with it — new hover token, the shared hover rule and the carousel cell — src/styles.scss, src/app/shared/column-carousel/**
- [x] A2: Make an unfinished product row one even colour and drop the duplicate per-cell rule — one tint rule for all cells, hover a little darker — src/styles.scss, src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.scss
- [x] A3: Let a long name wrap to two smaller lines instead of being cut, in the same row height — name cell in the list frame and the products list — src/app/shared/list-shell/**, src/app/pages/inventory/components/inventory-product-list/**
- [x] A4: Prove hover, tint and two-line names with a screen test — 902-1 — e2e/ui/902-1.spec.ts

## Technical Considerations
- `styles.scss` is append-only: add the new rules after the plan 895 block; they win by order.
- The carousel cell gets `c-list-body-cell` only when not measured (`column-carousel-cell.component.ts` ~33): target `.cc-box--cell` too.
- Two-line fit: try CSS first (`-webkit-line-clamp: 2` with a smaller size only when the text overflows); if CSS cannot tell, a ResizeObserver-based measure sets a class. Same row height: the two-line size × line-height must fit the one-line row's content box.

## Out of Scope
- Row click and row actions (plan 903).
- Other pages' own list styles beyond the shared frame.

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-15, card replies on the combined pilot-w3 + style-w3 validation list (wt-3, orch/style-w3), then "write the plans to all needed ... so I resume them one by one later".
- card ① and ⑧ failed (no hover), ③ passed with this change asked, inventory extra c (tint).
- Step 0: REALITY drift listed 7577b7d7 (883) and f9c5a491 (875); neither touches the list frame, the carousel or the row rules - ok.
- decision: design: hover token `--bg-list-row-hover` = 7% primary over `--bg-glass` (light); the kitchen dark theme keeps `--bg-glass-hover` - reverse: change the % in the appended :root block of styles.scss.
- decision: design: the one tint of an unfinished row is the existing global `.row--incomplete` (`--bg-warning-soft`, the colour the carousel cell already had); invalid rows likewise use the global `.row--invalid`; the products list's own 5% / 4% rules are removed. Hover: 14% warning (or danger) mixed in - reverse: restore the component rules.
- decision: design: the two-line name needs a measure (CSS cannot tell a name that fits): `NameFitDirective` (`appNameFit`, src/app/shared/list-shell/name-fit.directive.ts) - nearest family list-page; it sets `is-two-lines` on the name when its one-line text is wider than its box; styles in list-shell.component.scss (two lines at --fs-xs, --lh-tight, clamped). Used on the products and suppliers lists (the supplier name is now a span inside its cell).
- Human 2026-12-16 (card ③): "apply it to all the shared lists in the app so in mobile the names will show" - the scope above
  grew by the ten list pages (the Human's request is the approval). `appNameFit` is now on the row name of every app-list-shell
  row list: products, suppliers, clients, equipment, invoices (supplier name), stock count, stock variance, menu library,
  recipe book, restaurant menu, dish sales, trash. Left out: the card layouts (menu designs, venues), the knowledge page
  (topic rows, not names) and the dev catalog.
- [human] validated 2026-12-16 by the Human: cards ①②④ done, ③ done after the two-line name reached every shared list.
- [ui] 902-1 passed against wt-3 (4203/3003), 2026-12-16; list-shell + products + suppliers specs 40/40.
