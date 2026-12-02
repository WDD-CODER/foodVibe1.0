# Plan 809 — Quick edit asks before changing supplier prices when you leave the box, shows five suppliers at a time, and locks the price on the average

Status: draft
Depends-on: 807
Snapshot: 6dbb3ffb

## Problem Statement

Dandan, 2026-12-02, validating plan 807 on wt-2 (`orch/cleanup-w1` @ 136990ba):

1. **③ The confirm comes at the wrong moment.** 807 asks "write this price to all marked suppliers?" when Save is
   pressed, which feels like asking permission to save. Wanted: the question appears **when the user leaves the price
   box** (blur / click outside) after changing it, so the user knows at that moment that supplier prices are changing
   — for **one** marked supplier as well as several. Save itself asks nothing more.
2. **④ The quick-edit supplier list is endless.** Inside the quick-edit popup the «ספק» list opens its whole length
   and the popup grows by all of it. Wanted: the list shows **at most 5 options**, scrolls inside itself with the
   app's arrows (default `house-scroll`), and the popup grows only by those 5 rows. Only the quick edit's supplier
   list; the product page's supplier list is fine.
3. **No supplier marked → the average, locked.** When the quick edit opens and no supplier is marked, the price box
   shows **the average of all the product's priced suppliers**, labelled «ממוצע», and the box **cannot be edited**:
   it is disabled with the shared tooltip saying why (mark a supplier to change its price) — default
   `disabled-explains-why`. Reverses plan 787 D62 (typing with no chip marked wrote the general price). A product with
   no suppliers keeps today's editable general price.

## Goals & Success Criteria

Goal: the price box is either a marked supplier price you change knowingly (asked on leaving the box) or a locked
average with a reason; the supplier list never runs longer than 5 rows.

Done when:
- [auto] `pnpm run build`, `pnpm run lint` and `pnpm run test:ci` pass, with new spec cases: change the price with one
  marked chip and blur → the confirm opens; yes keeps the new price for Save, no restores the previous value; same
  with two marked; Save opens no confirm; blur without a change opens nothing; no chip marked on a product with
  suppliers 7 and 5 → box shows 6, «ממוצע», is not editable and carries `appDisabledWhy`; a product with no
  suppliers → the box is editable; the quick-edit supplier list's max height equals 5 option rows.
- [ui] `e2e/ui/809-1.spec.ts`: phone 390×700, quick-edit popup with 24 suppliers → open «ספק» → at most 5 options are
  inside the list's visible box (the rest scroll inside the list), and the list has no native scroll bar.
- [ui] `e2e/ui/809-2.spec.ts`: desktop, quick edit for a product with suppliers 7 and 5, no chip marked → the price box
  shows 6 and «ממוצע» and is not editable.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used —
  here: the quick-edit price box with no supplier marked.
- [human] any form with a dropdown on a field near the bottom of the screen · open the dropdown · the page scrolls down a little and the whole list shows right under the field, as wide as the field; nothing opens above the field or to its side
- [human] Quick edit: mark one supplier, change its price, click outside the box · asked right away; mark two, same ·
  asked; Save then saves without another question. On a phone the supplier list shows 5 rows and scrolls with arrows.

## Execution Mode
- Parallel: no — runs into `orch/cleanup-w1` after 807, before 805.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/quick-edit-product-panel/**
src/app/shared/quick-edit-product-modal/**
src/app/shared/chip-search-dropdown/**
src/app/shared/scrollable-dropdown/**
public/assets/data/dictionary.json
e2e/ui/809-1.spec.ts
e2e/ui/809-2.spec.ts
e2e/ui/807-1.spec.ts
e2e/ui/807-2.spec.ts
docs/workflow-kit/manifest.json
docs/brain/inventory.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — prices save through the existing product save path; the average is display only.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. Locked box: `appDisabledWhy` (family `tooltip`,
  rung 1). Confirm: the existing confirm modal service (family `feedback`, rung 1). List height: an input of the
  existing chip-search / scrollable dropdown (family `pickers`, rung 1).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- disabled-explains-why — applies — how: the price box with no supplier marked uses `appDisabledWhy` with the reason in the tooltip
- dropdown-opens-down — applies — how: the quick-edit supplier list still opens under its field; capped at 5 rows, the popup grows by those rows only
- unsaved-changes-on-leave — applies — how: a confirmed price stays in `hasChanges()` until Save
- confirm-destructive-action — exception — why: nothing is deleted; the price confirm is this plan's own behaviour
- house-keyboard-focus — exception — why: focus handling unchanged except that the confirm returns focus to the price box
- house-tooltip — exception — why: no new tooltip piece; the reason goes through `appDisabledWhy` (checked under disabled-explains-why)
- hints-in-tooltips — exception — why: no explanation text is added to the panel; the one reason is the disabled control's tooltip
- empty-state-on-list — exception — why: no list page changes
- loading-and-error-states — exception — why: no load path changes
- app-list-container — exception — why: no list page changes
- one-breakpoint-set — exception — why: no `@media` rule is added
- anchored-popup — exception — why: no small floating box is added
- row-action-icons — exception — why: no row action changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want to be told the moment I change a supplier's price, not when I press Save.
- As a chef, I want the supplier list to stay short and the average price locked until I pick a supplier.

## Functional Requirements

### Must Have (P0)
- [ ] Price box blur after a change, with 1+ marked chips: the confirm modal opens (text names how many suppliers);
  yes keeps the value for Save; no restores the value from before the edit. No change → no confirm. Save opens no
  confirm (remove 807's save-time confirm; keep D74's "marking a chip discards a typed price").
- [ ] No chip marked and the product has priced suppliers: the box shows the average of all priced suppliers with
  «ממוצע», is not editable, and `appDisabledWhy` shows the reason (new dictionary key, e.g. «כדי לשנות מחיר סמנו
  ספק»). Saving then writes no price. No suppliers at all: the general price box stays editable as today.
- [ ] Quick-edit supplier list: max height = 5 option rows (an input on the shared dropdown, set only by the quick
  edit), scrolling inside with the app's arrows and no native bar; the product page's supplier list unchanged.
- [ ] Update 807-1/807-2 where the new behaviour changes their steps.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Confirm text short Hebrew; one new key for the disabled reason.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Ask about supplier price changes when the user leaves the price box, not on Save — blur confirm for 1+ marked, restore on no; specs — src/app/shared/quick-edit-product-panel/**, public/assets/data/dictionary.json
- [x] A2: Lock the price on the average of all suppliers when none is marked, with a reason — appDisabledWhy; 809-2 — src/app/shared/quick-edit-product-panel/**, e2e/ui/809-2.spec.ts
- [x] A3: Keep the quick-edit supplier list to five rows that scroll with the app's arrows — dropdown max-rows input; 809-1 — src/app/shared/chip-search-dropdown/**, src/app/shared/scrollable-dropdown/**, e2e/ui/809-1.spec.ts

## Technical Considerations
- Default `house-scroll` (added by plan 807 on the run branch, not yet on main): the capped list scrolls inside with
  the app's arrows, no native bar.
- A2 computes a simple average locally; plan 805 then moves it onto `chooseSupplier()`'s `basis: 'average'`.
- New files needed: `e2e/ui/809-1.spec.ts`, `e2e/ui/809-2.spec.ts`.
- Model changes: none. Backend / API: none.

## Out of Scope
- The average price outside the quick edit, and event planning (plan 805).

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-02 reply to the 807 cards (③, ④) and `run it` with "no supplier selected → average of all,
  the input disabled with a tooltip why". Cards ①②⑤⑥ of 807 done.
- decision (Human 2026-12-02): reverses 787 D62 — with suppliers and none marked, no typed general price.
- review (Architect + PM, Planner 2026-12-02): stays inside the quick-edit panel and its dropdown; 805 follows. open: none.
- evidence (builder): build, lint, test:ci (3477 SUCCESS) exit 0; kit-manifest-check, kit-checks, override, ledger, breadcrumbs, icons, native-select exit 0. [ui] 809-1, 809-2 written, not run.
- 807-1/807-2 steps still hold unchanged (807-2 marks both chips and still shows 6 and ממוצע), so not edited.
