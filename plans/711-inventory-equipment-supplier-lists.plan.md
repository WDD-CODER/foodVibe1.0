# Plan 711 — Inventory, equipment and supplier lists: drop engine copies, shared empty state and popup

Status: draft
Depends-on: 703, 785, 786
Track: code
Snapshot: 7ca87c2a

## Problem Statement
The products, equipment and supplier lists are the app's model lists, but each restyles the same engines locally
(clickable cells, row-hover icon opacity, action-column margin, sortable-header cursor), shows "no match" as a local
text box, and uses page-local badges (`.low-stock-badge`, `.allergen-btn`); the
equipment list's phone edit panel hand-draws `.c-modal-overlay`; the stock count's past counts are hand-made button
rows; and the "below minimum" list sets `display: grid` on `.c-list-row` inside a layer, which loses to the unlayered
engine `display: contents` — its rows most likely collapse (`night/style-audit.md` P5, P7, P11, P14). Plan 703 moved
the copied engine bits into `src/styles.scss`; this plan deletes the copies and converges the rest.

Verified on `main` (`7ca87c2a`, 2026-12-01); files that run `cleanup-w1` (plans 779–783) also changes are marked
"after cleanup-w1" (`origin/orch/cleanup-w1`):
- Copied engine restyles: `suppliers/components/supplier-list/supplier-list.component.scss:10-20`,
  `equipment/components/equipment-list/equipment-list.component.scss:7-26`,
  `inventory/components/inventory-product-list/inventory-product-list.component.scss:11-23,184-196` (plus row tints
  written twice, layered `:199-205` and unlayered `:279-285`); `supplier-grid-row` / `equipment-grid-row`
  `{ display: contents }` repeat the engine.
- No-match boxes: `inventory-product-list.component.html:137`, `equipment-list.component.html:110`,
  `supplier-list.component.html:103` (`.no-results`, `font-size: 0.875rem`). After cleanup-w1 the same `.no-results`
  div also wraps the load-failed `app-empty-state messageKey="load_failed"` (plan 779); only the "no match" text
  branch is converted here, the failed and empty-list branches stay.
- `inventory-product-list.component.html:203` `.low-stock-badge` (`.scss:49-61`; it carries `[attr.title]`),
  `:229` `.allergen-btn` (`.scss:141-162`); `.scss:130` `left: -9999px`; literal `white` (`.scss:200`, one place).
  The `unpriced-badge` no longer exists (the status chips at `:189-191` already use `c-chip--red` / `--amber`).
- `equipment-list.component.html:186-197` phone/tablet panel: `<div class="c-modal-overlay">` (`:190`) +
  `.inline-edit-panel.as-modal` in `shell-modal`, closed by `onInlinePanelClickOutside()` (`.ts:514`, asks through
  `mayLeaveRowPanel_()` `.ts:524`); fields `.inline-edit-field` label + `c-input` (`panelBody` `:201`, fields
  `:212-275`); row trash icon 18 (`:166`, others 16).
- `inventory/components/stock-count/stock-count.component.html:124` `button.stock-count__past` rows (`.scss:54`, with
  `[appDisabledWhy]` — kept); `.scss:151` restyles `.c-chip--toggle`; `.scss` weight 600 at `:70`. The base-amount
  popover (`.stock-count__base-pop`, own `role="dialog"`) no longer exists: the base amount is a `c-icon-btn` with
  `[appTooltip]` (`html:240-247`). `stock-count.component.ts` changes after cleanup-w1 (`onReloadError_`); plan 785
  owns `stock-count/**`.
- `inventory/components/stock-count/stock-below-minimum/stock-below-minimum.component.scss:6-10` layered
  `display: grid` on `.stock-below-min__row` which also has `.c-list-row`; its head cells already use
  `.c-grid-header-cell` (`html:12-15`); `stock-below-minimum.component.spec.ts` already exists.
- After cleanup-w1 also changed (rebase after the merge): the three list html/ts/spec files, `invoices-list`
  html/ts/spec, `product-form` ts/spec, `product-import` html/ts, `add-equipment-modal` html.
- Not on main yet (plan 703 builds them): `.c-list`, `.c-list-row--link`, the four promoted rules, `styleFindings`,
  `app-empty-state [compact]`. On main: `app-modal-shell [sheet]`, `requestClose()` after cleanup-w1 (plan 780).

## Goals & Success Criteria
**Primary:** the three model lists carry no local copy of an engine, show the shared empty state, and the two broken or
hand-made pieces on the stock screens use the shared list.

- [auto] `pnpm run test:scripts` passes, including the new `scripts/test/style-711.test.mjs`: `styleFindings` on every `.html`/`.scss` under `src/app/pages/inventory/components/{inventory-product-list,invoices-list}/`, `src/app/pages/inventory/components/stock-count/` (excluding `stock-ai-draft/`), `src/app/pages/equipment/components/equipment-list/` and `src/app/pages/suppliers/components/supplier-list/` returns `[]` with no allow entry (the stock count has no hand-drawn dialog any more); none contains `low-stock-badge`, `stock-count__past"`, and `no-results` appears only as the layout wrapper of the load-failed and empty-list states.
- [auto] `pnpm run test:ci` passes, including new cases in `src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.spec.ts`, `src/app/pages/equipment/components/equipment-list/equipment-list.component.spec.ts`, `src/app/pages/suppliers/components/supplier-list/supplier-list.component.spec.ts` (a search with no match → one `app-empty-state`), `src/app/pages/equipment/components/equipment-list/equipment-list.component.spec.ts` (on a phone width editing a row renders `app-modal-shell` and, with no change typed, Escape closes it through `onInlinePanelClickOutside()`), `src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts` (two past counts → two `.c-list-row`; a disabled final count still shows its `appDisabledWhy` reason) and the existing `src/app/pages/inventory/components/stock-count/stock-below-minimum/stock-below-minimum.component.spec.ts` gains a case (two items → two `.c-list-row` whose cells are direct grid items of one `.c-list`); a failed load still shows the retry empty state (plan 779) in the three lists.
- [auto] `pnpm run build` passes; `pnpm run lint` exits 0; `pnpm run lint:icons` exits 0; `pnpm run lint:reuse` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line (`/inventory`, `/inventory/equipment`, `/suppliers`; default `app-list-container`).
- [human] `/inventory/stock-count` with an item under its minimum: the "below minimum" rows show name, count, minimum and unit side by side on one line (today they may stack).
- [human] `/inventory/equipment` on a phone: tap the edit icon of a row — a popup sheet opens; tap outside — it closes as before.

- [human] the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed (`/inventory/equipment` → a row's delete, then cancel; default `confirm-destructive-action`)
- [human] the list's page with no items · open the page · a message says the list is empty (`/suppliers` → search "zzzz"; default `empty-state-on-list`)
- [human] the page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (`/inventory/stock-count` → a finished past count; default `disabled-explains-why`, unchanged by this plan)
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons (`/inventory/equipment`; default `row-action-icons`)
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (`/inventory/equipment` with the server stopped; default `loading-and-error-states`)
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (`/inventory/equipment` on a phone → the edit sheet; default `house-keyboard-focus`)

## Execution Mode
- Parallel: yes — after 703. Plan 712 (the forms of the same three areas) runs after this one.
- Concurrent plans: any of 704–717 not in this plan's Depends-on line or depending on it (no two of 704–717 share a file)
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/inventory/components/inventory-product-list/**
src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.spec.ts
src/app/pages/inventory/components/invoices-list/**
src/app/pages/inventory/components/stock-count/stock-count.component.html
src/app/pages/inventory/components/stock-count/stock-count.component.scss
src/app/pages/inventory/components/stock-count/stock-count.component.ts
src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts
src/app/pages/inventory/components/stock-count/stock-below-minimum/**
src/app/pages/inventory/components/stock-count/stock-below-minimum/stock-below-minimum.component.spec.ts
src/app/pages/equipment/components/equipment-list/**
src/app/pages/equipment/components/equipment-list/equipment-list.component.spec.ts
src/app/pages/suppliers/components/supplier-list/**
src/app/pages/suppliers/components/supplier-list/supplier-list.component.spec.ts
scripts/test/style-711.test.mjs
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — templates and styles of three lists and two stock lists; product, equipment, supplier and stock writes are unchanged (the stock count's reads in `server/routes/stock.js` are not touched).

## Reuse Check

- Row click / hover / action-column / sort-header bits — family: engine-classes — rung: 1 — why: promoted to `src/styles.scss` by 703 (`.c-list-row--link`, row-hover icon rule, `.c-sortable-header` `user-select`); copies deleted.
- No-match boxes — family: empty-state — rung: 1 — why: `app-empty-state icon="search"`.
- Low stock and allergen buttons — family: chip — rung: 1 — why: `c-chip c-chip--tag c-chip--sm c-chip--amber`, allergens as `c-chip c-chip--tap`.
- Equipment phone edit panel — family: modal-shell — rung: 1 — why: `app-modal-shell [sheet]="true"` around the same `panelBody` template; fields `app-form-field`.
- Past counts and below-minimum rows — family: list-page — rung: 1 — why: `.c-list` (703).
- none new.

## Defaults

- app-list-container — applies — how: the three model lists stay on `app-list-shell`; the two stock lists inside the count screen use `.c-list` (703's in-panel form)
- empty-state-on-list — applies — how: `app-empty-state`
- unsaved-changes-on-leave — applies — how: the sheet's `(dismissed)` calls the existing `onInlinePanelClickOutside()`, which already asks save / leave through `mayLeaveRowPanel_()`; `[hasChanges]` is not set, so the question is asked once; the sheet takes `#shell` and any Cancel / X in it calls `shell.requestClose()` (plan 780, after cleanup-w1)
- confirm-destructive-action — applies — how: existing delete confirmations unchanged
- anchored-popup — exception — why: the stock count's base-amount popover is gone (a tooltip now); nothing in this plan opens a floating box
- hints-in-tooltips — applies — how: the low-stock chip keeps its text and drops the browser `[attr.title]` (the chip says the same); no explanation text is added
- disabled-explains-why — applies — how: the past-count rows keep `[appDisabledWhy]` when they become `.c-list-row--link`
- row-action-icons — applies — how: the equipment row trash icon goes to 16 like the other row icons; the buttons stay icon buttons
- loading-and-error-states — applies — how: the load-failed `app-empty-state` with retry (plan 779, after cleanup-w1) stays in the three lists; only the "no match" text becomes the shared empty state
- dropdown-opens-down — exception — why: no dropdown is added or changed; the equipment sheet keeps its fields' own dropdowns
- house-keyboard-focus — applies — how: the equipment sheet moves onto `app-modal-shell`, which owns Escape, the Tab trap and the return of focus; no `outline: none` is added
- one-breakpoint-set — applies — how: `$break-*` names only

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef doing the weekly count, I want the "below minimum" list to read in one line per product, so that I see at once what to order.

## Functional Requirements

### Must Have (P0)
- [ ] Delete the copied engine rules from the three list stylesheets and add `.c-list-row--link` to their row
  elements; delete the redundant `{ display: contents }` row rules; keep one copy of the inventory row tints
  (the unlayered one) with token colours.
- [ ] The "no match" text inside `.no-results` → `app-empty-state icon="search"` with each list's existing no-match key
  (inside a full-width cell, as the recipe book places its empty state); the load-failed and empty-list branches that
  `cleanup-w1` put in the same wrapper stay as they are; the surface rules of `.no-results` go (the class stays as a
  layout-only wrapper).
- [ ] Inventory badges → chips as in the Reuse Check (`.low-stock-badge` without its browser `title`; `.allergen-btn`);
  `left: -9999px` → the shared `.visually-hidden` class; `white` → `var(--color-text-on-primary)`.
- [ ] Equipment phone/tablet panel: `@if (!isDesktop_() && editingItem_(); as item)` renders, in `shell-modal`,
  `app-modal-shell [sheet]="true" size="md" labelKey="edit"
  (dismissed)="onInlinePanelClickOutside()"` around the same `panelBody`; the hand overlay goes. The desktop
  expanded row is unchanged. Panel fields `.inline-edit-field` → `app-form-field`. Row trash icon 16.
- [ ] Stock count: past counts → `ul.c-list[role=list]` (`--list-cols: minmax(0, 1fr) auto auto`: date · lines ·
  status chip) with `.c-list-row--link`, the same click handler and the same `[appDisabledWhy]`; the
  `.c-chip--toggle` restyle (`.scss:151`) → removed (engine look); weight → `--fw-semibold`.
- [ ] Below minimum: the wrapper becomes `div.c-list[role=table]` with `--list-cols: 2fr 1fr 1fr 1fr`; the head row
  uses `.c-grid-header-cell`; the layered `display: grid` rules go.
- [ ] Every literal in the touched stylesheets becomes a token (703 mapping).

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Hebrew RTL. Icons 16 in rows. No new dictionary key; icons already registered.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [ ] A1: Remove the copied engine rules from the three model lists and show their no-match case as the shared empty state — src/app/pages/inventory/components/inventory-product-list/*, src/app/pages/equipment/components/equipment-list/*, src/app/pages/suppliers/components/supplier-list/*, src/app/pages/inventory/components/invoices-list/*
- [ ] A2: Turn the inventory badges into shared chips — src/app/pages/inventory/components/inventory-product-list/*
- [ ] A3: Open the equipment edit panel on phones in the shared popup sheet with shared fields — src/app/pages/equipment/components/equipment-list/*
- [ ] A4: Draw past counts and the below-minimum list as shared rows so they stay on one line — src/app/pages/inventory/components/stock-count/stock-count.component.*, src/app/pages/inventory/components/stock-count/stock-below-minimum/*
- [ ] A5: Lock the lists on the shared pieces and tokens — scripts/test/style-711.test.mjs

## Technical Considerations
- The style test `scripts/test/style-711.test.mjs` exports `FILES` (the checked paths) and `ALLOW` (its allow entries, `[]` when none), so plan 718 re-checks the whole run without editing it.
- Dependencies: 703 (shared pieces), 785 (owns `stock-count/**`), 786 (owns the `title` hints in `inventory-product-list/` and `stock-count/`); this plan rebuilds on main after `cleanup-w1` merges.
- New files: `scripts/test/style-711.test.mjs`.
- House lints on touched lines: `house-empty`, `house-tooltip`, `house-motion` — typed transition times in lines this plan edits become motion tokens.
- Model changes: none. Backend / API: none. Auth and validation: none. Security surface: none. Data / migration: none.
- Project checks: `log-query` item; no dictionary, `app.config.ts` or `src/styles.scss` change.
- Traps: `app-modal-shell` must stay inside the `shell-modal` slot (list-shell comment, plan 362) or it is clipped by
  the table's `backdrop-filter`; the equipment form group lives on `panelBody` — do not move `[formGroup]`.

## Out of Scope
- Product, equipment and supplier forms and the product import (plan 712). `stock-ai-draft`. The base-amount tooltip. Browser `title` hints elsewhere in these files (plan 786 covers them).

## Critical Questions
- none

## Execution Notes
- behaviour: the equipment phone panel becomes a bottom sheet (`[sheet]="true"`), the shared phone popup form; on tablet it is the centred popup.
- behaviour: Escape now also closes the equipment sheet, through the same leave question a backdrop tap already asks (`mayLeaveRowPanel_`).
- old build branch origin/feat/711-inventory-equipment-supplier-lists (2026-11-24) is reference only; rebuild from main.
- recheck 2026-12-01: unpriced badge and the stock-count base-amount popover are gone from main (anchored-popup allow entry dropped); `.no-results` now also wraps cleanup-w1's load-failed state; line numbers re-snapshotted to 7ca87c2a; Depends-on gains 785 and 786.
