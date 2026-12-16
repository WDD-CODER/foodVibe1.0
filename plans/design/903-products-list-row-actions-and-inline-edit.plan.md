# Plan 903 — Products list: row actions always there, and edit in place on a computer

Status: active
Track: split
Depends-on: none
Caused-by: 896
Snapshot: 6d0e3d87

## Problem Statement

Card replies of 2026-12-15 (products list `/inventory/list`, slot wt-3):

- "Why does the inventory list have a column of actions but no buttons in it? It needs to show at least the remove
  button." and "The actions popup opens with no buttons in it": on a phone the ⋮ of
  `src/app/shared/row-actions-menu/` always renders and opens an empty `.ram-popover` when nothing is projected.
- "Something weird happened with the remove button: at the first check it wasn't there, and after I did more things
  it came back." The only row button is delete (`inventory-product-list.component.html` ~283-297), shown when
  `canDelete_(row.product)` (`.ts` ~135) → `PermissionService.can('delete', …)` (`core/services/permission.service.ts`
  ~58-79), which is false when the signed-in user has no `businessRole` yet. The user restored from session
  (`user.service.ts` ~50 `_loadUserFromSession`) may miss it until `refreshToken()` (~275-320) replaces it - a likely
  cause of the button appearing later. Staff only get delete on products they created.
- "At 1020 px and above the edit button should open the inline edit, and only a row click moves to the product form."
  Today there is no edit button and no inline edit; a row click (`onRowClick` ~612) always opens `/inventory/edit/:id`.

## Goals & Success Criteria

Goal: every products-list row has its actions (edit, and remove when allowed) from the first paint; on a computer edit opens in place and a row click opens the full form.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.spec.ts --include=src/app/shared/row-actions-menu/row-actions-menu.component.spec.ts --include=src/app/core/services/permission.service.spec.ts` passes.
- [ui] `e2e/ui/903-1.spec.ts`: as the QA owner on `/inventory/list` right after a full reload, the first row shows a pencil and a trash; at 1280 px the pencil opens the inline edit panel and the URL stays `/inventory/list`; a click on the row name goes to `/inventory/edit/`; at 375 px the ⋮ opens a menu with at least one button.
- [human] Products list on a computer · reload, then look at the actions column · pencil and trash show at once, every time; the pencil opens a small edit panel in place, a row click opens the full product page.
- [human] Products list on a phone · tap ⋮ on a row · the menu shows edit and remove; a row with no allowed action shows no ⋮ at all.
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons
- [human] the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line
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
src/app/pages/inventory/components/inventory-product-list/**
src/app/shared/row-actions-menu/**
src/app/shared/quick-edit-product-panel/**
src/app/shared/quick-edit-product-modal/**
src/app/core/services/quick-edit-product-modal.service.ts
src/app/core/services/quick-edit-product-modal.service.spec.ts
src/app/core/services/permission.service.ts
src/app/core/services/permission.service.spec.ts
src/app/core/services/user.service.ts
src/app/core/services/user.service.spec.ts
e2e/ui/903-1.spec.ts
src/app/shared/breadcrumbs.md
src/app/core/services/breadcrumbs.md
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

- inline edit on the products list — family: list-page — rung: 1 — why: reuses the quick-edit product panel/modal already used by the recipe table and the equipment list's desktop inline-edit pattern (`useIsDesktop`, `editingId_`)

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — applies — how: the inline panel asks before it closes with changes
- confirm-destructive-action — applies — how: the trash keeps its confirm
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — applies — how: the list stays in the shared list frame
- one-breakpoint-set — applies — how: the inline edit starts at the shared desktop width (1024 px), not 1020
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — applies — how: a remove the user may not do shows disabled with a tooltip, not hidden
- house-keyboard-focus — applies — how: Escape closes the inline panel and focus returns to the pencil
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — applies — how: pencil to edit, trash to delete, shared icon buttons
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want edit and remove on every product row, so I fix or delete a product without hunting.
- As a chef on a computer, I want to fix a price in place without leaving the list.

## Functional Requirements

### Must Have (P0)
- [x] Find and fix why the remove button is missing on first load and appears later (reproduce: full reload as owner; check `businessRole` on the session user before `refreshToken`); the row actions are right from the first paint.
- [x] Every row shows a pencil (edit) and, when allowed, a trash; a remove the user may not do shows disabled with a tooltip that says why.
- [x] The row actions menu never opens empty: with no projected button it renders no ⋮.
- [x] From the shared desktop width (1024 px) the pencil opens the inline quick-edit for that product in place; a row click opens the product form. Below desktop the pencil opens the product form (or the quick-edit modal, as the recipe table does).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: list-page — products list (frame unchanged).
- Decision (behaviour): the Human said "1020 px"; the app has one desktop breakpoint, 1024 px (default one-breakpoint-set), so the inline edit starts there.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] B1: Find why the remove button is missing right after a reload and fix it at the cause — session user role, permission check — src/app/core/services/user.service.ts, src/app/core/services/permission.service.ts
- [x] B2: Show edit and remove on every product row, remove disabled with a reason when not allowed — inventory-product-list template and spec — src/app/pages/inventory/components/inventory-product-list/**
- [x] B3: Stop the row menu from opening empty on phones — hide the trigger when nothing is projected — src/app/shared/row-actions-menu/**
- [x] B4: Open the quick edit in place from the pencil on a computer, keep row click for the full form — reuse the quick-edit panel — src/app/pages/inventory/components/inventory-product-list/**, src/app/shared/quick-edit-product-panel/**
- [x] B5: Prove actions, inline edit and the phone menu with a screen test — 903-1 — e2e/ui/903-1.spec.ts

## Technical Considerations
- Equipment list (`pages/equipment/components/equipment-list/equipment-list.component.ts` ~127-191) is the desktop inline-edit pattern to copy.
- Suppliers list shows edit and delete with no permission check; leave it, but note in Execution Notes if it should follow the same rule.

## Out of Scope
- Row hover and colours (plan 902).
- The suppliers list's permission rule.

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-15, card replies on the combined pilot-w3 + style-w3 validation list (wt-3, orch/style-w3), then "write the plans to all needed ... so I resume them one by one later".
- inventory extra a, b, d and the remove-button remark.
- Step 0: REALITY drift listed 902/900/898/891/897 commits; 902 added appNameFit to the same template (no conflict) - all ok.
- B1 finding: not reproduced for an owner - a real refresh-cookie reload at 1280 and 375 px showed 50/50 trash buttons from
  the first painted row, the session user carrying businessRole `owner` throughout (no user.service / permission change
  needed). The missing trash and the empty ⋮ match a STAFF session (card ⑥ of 2026-12-15 used demo-staff): staff may
  delete only their own products, so those rows had no button and the ⋮ opened empty. Fixed by B2 (both buttons on every
  row, disabled with a reason) and B3 (no ⋮ when nothing is projected).
- decision: behaviour: the pencil is also disabled with a reason for staff on a product someone else made (they may not
  edit it either) - new texts `why_product_edit_own_only`, `why_product_delete_own_only` - reverse: hide instead.
- decision: behaviour: below the desktop width the pencil opens the existing quick-edit popup (as the recipe table does);
  its «עריכה →» goes to the product form - reverse: navigate to the form instead.
- decision: behaviour: a click outside the open quick edit closes it, asking first when a field changed (the equipment
  pattern); Escape does the same and the focus returns to the pencil.
- decision: design: no ⋮ for an empty row menu is CSS only (`:host:has(> .ram-popover:empty)`), so every list gets it.
- decision: seen: the suppliers list shows edit and delete with no permission check (out of scope, per the plan).
- [ui] 903-1 passed against wt-3 (4203/3003), 2026-12-16; product list + row menu + permission specs 53/53.
- Validated by the Human 2026-12-16 ("done merge it"): all 6 cards (row actions every reload, inline edit + Escape focus, leave-with-changes ask, delete cancel, keyboard ring, staff disabled reason).
