# Plan 916 — A sauce or other preparation put on an event starts at a real share per guest, not 1 gram

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-04 (finding F-056)

## Problem Statement

A chef puts a preparation (a 5.44 kg tomato sauce, saved as a "הכנה") on an event for 50 guests. The event takes "גרם לסועד" = 1, so it
buys 50 grams of sauce and costs ₪0.70 (the same recipe costs ₪75.62); the shopping list says 50 grams; the price meter and
minimum price per guest use ₪0.70. Finding: `C:\Users\danwe\Documents\foodvibe-readiness\findings\F-056.md` (Blocker).

Code path, verified on main:
- `selectRecipe` in `src/app/pages/menu-intelligence/menu-intelligence.page.ts` patches the new row with `serving_portions: 1` for
  every recipe, including a preparation whose yield unit is a weight or a volume. For such a preparation the engine reads the item's
  "portions" as an amount in the yield unit (`computePortions` in `src/app/core/engine/portions.ts` keeps decimals for weight and
  volume items; `computeEventPlan` walks `portions / yieldAmount` batches), so 1 means 1 gram (or 1 kg for a kg-yield preparation).
- The row (`src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.html`) draws every editable detail value
  as plain text; the field opens only when its text is clicked, and nothing says so.
- "מנות לאירוע" on that row is really the quantity in grams, and "עלות למנה" (`getFoodCostPerPortion`) divides the cost by that
  quantity, so it is the cost of one gram (₪0.01), never one guest's share.

## Goals & Success Criteria

Goal: a preparation put on an event is bought and costed for a real share per guest from the first click, the chef can see that the share is editable, and the row shows the cost of one guest's share (finding [F-056](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-056.md)).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/engine/portions.spec.ts` → passes with new cases for the starting share of a preparation: a 5,440 g sauce for 50 guests → 108.8; a 12 kg preparation for 300 guests → 0.04; 0 guests → 1; a preparation whose yield unit is a count (`unit`) or a dish → 1; and for "is this a measured preparation" (weight or volume yield) true for gram, kg, liter, ml and false for unit and for dishes.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.spec.ts` → passes with new cases for a preparation row (yield 5,440 g, 50 guests, share 108.8, quantity 5,450 after the chef typed 109): the share value sits in an editable-looking field with a pencil and a tooltip text key `dish_field_edit_hint`; the quantity label is the key `event_quantity_in_unit` (not `event_portions`); the cost line uses the key `dish_food_cost_per_guest` and reads ₪1.52 for a total cost of ₪75.76 and 50 guests (not ₪0.01); a dish row keeps `event_portions` and `dish_food_cost_per_portion`.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Event page · open a new event for 50 guests, add the preparation "רוטב עגבניות L1" (5.44 kg) and press "הצג נתוני מנה" on its row · "גרם לסועד" shows 108.8 with a small pencil beside it, "כמות לאירוע (גרם)" shows 5440 and "עלות לסועד" shows the pot's cost divided by 50 (₪1.51 at the diary price of ₪75.62 for the pot).
- [human] Event page, same row · click the pencil value, type 120 and press Enter · "כמות לאירוע (גרם)" shows 6000 and the shopping list's tomato line shows the matching quantity.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (here: the pencil value on the event row's detail strip, tooltip "לחצו כדי לשנות")
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons (here: the pencil beside each editable value of the event row's detail strip)

Proved later by (Phase 3, run by the loop, not the builder): no kept script covers C-04. New check row F-056: in business rdrep_3 (tomatoes ₪0.05 a gram) open a new event for 50 guests, add the preparation `רוטב עגבניות L1` (5,440 g) and press "הצג נתוני מנה" on its row → "גרם לסועד" reads 108.8, "כמות לאירוע (גרם)" reads 5440, "עלות לסועד" reads ₪5.44, the saved event's food cost reads ₪272.00 (not ₪2.50) and the shopping list's tomato line reads 5440 גרם.

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/engine/portions.ts
src/app/core/engine/portions.spec.ts
src/app/pages/menu-intelligence/menu-intelligence.page.ts
src/app/pages/menu-intelligence/menu-intelligence.page.html
src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.ts
src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.html
src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.scss
src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.spec.ts
src/app/core/engine/portions-plan.spec.ts
src/app/pages/menu-intelligence/services/menu-event-save.service.spec.ts
src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — no ownership, tenancy, schema or server change; the stored shape (`portionsPerDiner` on an item) is unchanged, only its starting value for a preparation differs.

## Reuse Check

- `.dish-field-value--editable` and `.dish-field-pencil` — family: menu-dish-cost — rung: 2 — why: two small modifier classes on the existing `.dish-field-value`, so an editable value shows a quiet border and a pencil like the open input
- none else — two small pure functions are added to the existing `src/app/core/engine/portions.ts` (the one place portions are computed, contract C-PORTIONS); the row reuses the shared tooltip, the existing `pencil` icon and the existing `.dish-field` classes.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: the event page already asks on leave; this plan adds no form
- confirm-destructive-action — exception — why: nothing is deleted
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — applies — how: the hint on the editable share value uses the shared tooltip [appTooltip] with the text key `dish_field_edit_hint`, not text on the row
- unit-dropdown-add — exception — why: no unit dropdown is changed
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: this plan does not change that behaviour
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — applies — how: the same shared tooltip [appTooltip] beside the pencil, so it opens on hover, focus and tap like every other hint
- row-action-icons — applies — how: the pencil icon (Lucide `pencil`) marks the value that can be edited
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: the shared tooltip already hides on a tap elsewhere
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: no AI call is involved
- show-source-file — exception — why: no uploaded file is involved

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a private chef, I want a sauce I add to an event to start at a sensible amount per guest so that the event's cost and shopping list are not nearly zero.
- As a chef, I want to see which numbers on the row I can change so that I do not have to guess where to click.

## Functional Requirements

### Must Have (P0)
- [ ] A preparation with a weight or volume yield, picked on an event row, starts with a per-guest amount in its own yield unit equal to its whole batch divided by the event's guests (one batch spread over the guests); a dish, a count-yield preparation and an event with no guests keep 1.
- [ ] The editable values of the detail strip show a pencil and a tooltip, so a chef sees that a click edits them.
- [ ] For a weight or volume preparation the strip calls the quantity "כמות לאירוע" with its unit (not "מנות"), and "עלות לסועד" is the row's cost divided by the event's guests (one guest's share).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — a row inside the existing event page; no frame change.
- New dictionary keys: `event_quantity_in_unit` = "כמות לאירוע ({{unit}})", `dish_food_cost_per_guest` = "עלות לסועד", `dish_field_edit_hint` = "לחצו כדי לשנות".
- The pencil is the existing Lucide `pencil` (already registered); it sits after each editable detail value (sell price, the per-diner field), not on read-only values.
- A dish row keeps its labels "מנות לאירוע" and "עלות למנה".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Work out a preparation's starting amount per guest from its batch and the guests — two small pure functions: one tells a weight or volume preparation from a dish or count preparation (the same test `computePortions` already uses), one returns the batch divided by the guests rounded to 3 decimals, 1 when it is not a measured preparation or there are no guests — src/app/core/engine/portions.ts
- [x] A2: Cover them with the numbers of the finding — the cases listed in the first Done-when item — src/app/core/engine/portions.spec.ts
- [x] A3: Start a picked preparation at that amount instead of 1 — `selectRecipe` patches `serving_portions` with the function's result using the recipe and `getGuestCount()`; the row gets the event's guest count as a new input — src/app/pages/menu-intelligence/menu-intelligence.page.ts, src/app/pages/menu-intelligence/menu-intelligence.page.html
- [x] A4: Show the editable values as editable — a pencil and the shared tooltip on each editable detail value, a quiet border like the open input — src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.html, src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.scss
- [x] A5: Label a preparation's quantity as a quantity and show one guest's cost — for a measured preparation the quantity uses `event_quantity_in_unit` with the yield unit and the cost line uses `dish_food_cost_per_guest` = cost divided by the guests (at least 1); dishes unchanged — src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.ts, src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.html
- [x] A6: Cover the row with specs — the preparation-row and dish-row cases of the second Done-when item — src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.spec.ts

## Technical Considerations
- The share is frozen when the preparation is picked: if the chef changes the guest count afterwards, each guest keeps the same share and the total scales (the engine multiplies per-diner by guests).
- Already saved events keep their stored `portionsPerDiner`; nothing is migrated (current users are test data, Dandan 2026-12-16).
- Overlaps plan 915 in `portions.ts` and the dish row (different functions and lines). It does not depend on 915, because 915 carries a stored-data hold that would otherwise hold this Blocker too; whichever runs second rebases.

## Out of Scope
- Events whose rows were saved with 1 gram before this fix (the chef edits them, or re-adds the preparation).
- The AI menu flow adding preparations (`src/app/pages/menu-intelligence/services/menu-ai-flow.service.ts`): it keeps its own per-diner value.
- The multiplier display (plan 915).

## Critical Questions
- Q: Default to a real share or make the chef type it? A: decided by Planner (recommended): default to one batch spread over the guests (5,440 g for 50 guests = 108.8 g each), because a blank or forced field would block the add flow and 1 gram is never right; the editable pencil lets the chef change it.
- Q: What does "עלות לסועד" mean for a count-yield preparation or a dish? A: decided by Planner (recommended): nothing changes for them; their row keeps "עלות למנה" (cost divided by portions), which is already a per-portion figure.

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-04; Blocker, one finding.
- behaviour: the starting share is the preparation's whole batch divided by the guests at the moment it is picked, rounded to 3 decimals; it is not recomputed when the guest count changes later.
- behaviour: only a weight or volume preparation gets the new start and labels; a count-yield preparation keeps 1 per guest.
- behaviour: the pencil appears on every editable detail value of the strip (sell price too), not only the share, so the strip reads the same everywhere.
- seen: kit-checks reports `default unsaved-changes-on-leave` at menu-dish-row.component.ts:3 (the existing FormGroup import); the row holds no form of its own and the plan declares the exception, so it is left
- evidence: ng test portions.spec + menu-dish-row spec -> exit 0, 38 SUCCESS; pnpm run build -> 0; pnpm run lint -> 0 errors; lint:icons, lint:no-native-select, override-check, breadcrumbs-check, ci-scope-check, log-query, kit-manifest-check -> 0
- size: 8 changed files, no new file; one cause, one plan.
- retry (judgment tier, 2026-12-17): the gate's test:ci failure is `ProductFormComponent plan 881 … a price saved without a supplier has its own row and moves to the chosen supplier` (TypeError reading 'subscribe' in RouterLink). It is order-dependent and not caused by this plan: `src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts:86` saves an owner user to sessionStorage (`_saveUserLocal`) and never clears it, so a later product-form test renders the price-history routerLink against its mock Router. Reproduced with only those two specs: `ng test --include=<metadata-manager spec> --include=<product-form spec>` → exit 1, 1 FAILED. Each spec alone passes; all of this plan's focused specs pass (menu-intelligence + core folders → exit 0; remaining focused page/shared specs → exit 0). Fix needs a file outside the scope: an `afterEach(() => TestBed.inject(UserService)._saveUserLocal(null))` in that spec → ESCALATE for `approved:`.
- resume (2026-12-17, answer 916-2 approved by the advisor): added an `afterEach` in `src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts` that clears the saved owner user; `ng test --include=<metadata-manager spec> --include=<product-form spec>` → exit 0, 102 SUCCESS.
