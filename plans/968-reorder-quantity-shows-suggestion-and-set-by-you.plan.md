# Plan 968 — Reorder: the order quantity shows the suggested amount until you type, and marks your own number

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 9666f878
Source: run-4 validation 2026-12-18, FINAL/cards-run4-results.md (new request "Reorder"; diagnosis B 5c)

## Problem Statement

On `/inventory/reorder` each order line has a box "להזמין" (`data-testid="reorder-qty"`). Today it always shows
`item.qty`: the need rounded up to whole packs (`roundToPacks(need)` in `itemFor`,
`src/app/core/utils/reorder-suggestions.util.ts`) while the chef has not typed, and the chef's number once typed
(`edits_` signal, `editQty` in `src/app/pages/inventory/components/reorder/reorder.component.ts`). The two look
identical, so the chef cannot tell a suggestion from a number they set, and there is no way back to the suggestion
after typing (only changing the supplier clears it).

## Goals & Success Criteria

Goal: the order quantity box shows the suggested amount (the need rounded to packs) in a different colour while the
chef has not typed, and once they type, shows their value in the normal colour with a small "set by you" mark inside
the box. The Human's words: "the order quantity defaults to the amount needed while the user has not typed; auto
values in a different colour; a user-typed value shows a 'set by you' mark inside the input." Source:
[cards-run4-results.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\cards-run4-results.md).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/reorder-suggestions.util.spec.ts` passes. New cases: `itemFor(line, 's1', null).typed` is `false` and `itemFor(line, 's1', 7).typed` is `true`, with `qty` unchanged from today (the 6 packs rounding of the existing spec still gives its number).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/reorder/reorder.component.spec.ts` passes. New cases: before typing, the box `[data-testid="reorder-qty"]` carries the class `reorder__box--suggested`, shows the suggested value (e.g. `6`) and no `[data-testid="reorder-qty-mark"]` exists in the line; after typing `7` the class is gone, the value is `7` and the line holds one mark reading "קבעתם"; typing the same number as the suggestion still counts as typed (mark shown); clicking the mark removes it, restores the suggested value and the class; picking another supplier on the card drops the mark (the suggestion is worked out again, as today); the order text and the line price use the typed number exactly as before.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/inventory/reorder` (a business with target levels and a count) · open an order card without typing · every quantity box shows the suggested number in teal italic text and no mark; then type `9` in one box · that box turns to the normal dark text and a small "קבעתם" mark sits inside it; the other boxes are unchanged · tap the mark · the box goes back to the suggested number in teal.

Re-checked by: the Human's card for the reorder page (re-sent after the run).

## Execution Mode
- Parallel: yes — shares no file with plans 964–967.
- Concurrent plans: 964, 965, 966, 967.
- Isolated DB: no
- No stored-data change: the typed numbers live only in the open screen (`edits_`), as today.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/reorder-suggestions.util.ts
src/app/core/utils/reorder-suggestions.util.spec.ts
src/app/pages/inventory/components/reorder/reorder.component.ts
src/app/pages/inventory/components/reorder/reorder.component.html
src/app/pages/inventory/components/reorder/reorder.component.scss
src/app/pages/inventory/components/reorder/reorder.component.spec.ts
docs/brain/component-families.md
docs/brain/inventory.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is one inventory page and its pure suggestion util; no server route, schema, permission or tenancy rule is touched, and the order built from the lines carries the same numbers as before.

## Reuse Check

- none — no new component, util file, pipe or `.c-*` class: one optional field on the existing `ReorderItem`, one method on the existing component, and component-scoped classes (`reorder__box--suggested`, `reorder__qty-mark`) beside the existing `reorder__box` in the page's own stylesheet. uses: .c-input, --color-primary, --space-1, --space-2
- .reorder__box--suggested — family: reorder-quantity-box — rung: 4 — why: a state look of this page's own quantity box (number-box only covers tap-to-edit on input[type=number]) — uses: --color-primary
- .reorder__box--typed — family: reorder-quantity-box — rung: 4 — why: room for the mark in the same page-local box — uses: --space-12
- .reorder__qty — family: reorder-quantity-box — rung: 4 — why: page-local wrapper that positions the mark inside the box — uses: --space-1
- .reorder__qty-mark — family: reorder-quantity-box — rung: 4 — why: page-local text button inside the box; no family draws a mark inside an input — uses: --space-1, --fs-xs, --color-text-muted

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- confirm-destructive-action — exception — why: the mark only returns a line to its suggestion on the open screen; nothing stored is deleted
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a buyer, I want the order box to show the suggested amount in its own colour so that I know it is a suggestion and not something I decided.
- As a buyer, I want a mark on a number I typed so that I can see which lines I changed by hand.

## Functional Requirements

### Must Have (P0)
- [ ] `ReorderItem` gains `typed: boolean` (true when the quantity came from the chef's own number); `itemFor` sets it from `qty !== null`.
- [ ] A line the chef has not typed on shows its suggested quantity in the box with the class `reorder__box--suggested` (teal, italic) and no mark.
- [ ] A line the chef typed on shows the number in the normal colour and a mark "קבעתם" inside the box's end edge (`data-testid="reorder-qty-mark"`).

### Should Have (P1)
- [ ] The mark is a button: a tap returns the line to the suggestion (removes its entry in `edits_`), tooltip "חזרה לכמות המומלצת".

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or reframed; the box of an existing line changes colour and gets a mark.
- Keys in `public/assets/data/dictionary.json` (append): `reorder_qty_set_by_you`: "קבעתם"; `reorder_qty_back_to_suggestion`: "חזרה לכמות המומלצת".
- The box sits in a wrapper (`reorder__qty`) with `position: relative`; the mark is placed with `inset-inline-end` and `inset-block`, the input gets `padding-inline-end` while the mark shows so the number never runs under it; logical properties only.
- Suggested colour: `var(--color-primary)` (AA on white) with `font-style: italic`; typed: the box's normal text colour. The mark is a small `c-note`-sized button text, not a new chip class.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Tell a suggested quantity from a typed one in the line item — add `typed: boolean` to `ReorderItem`, set `typed: qty !== null` in `itemFor`, spec for both cases with the existing fixtures — `src/app/core/utils/reorder-suggestions.util.ts`, `src/app/core/utils/reorder-suggestions.util.spec.ts`
- [x] A2: Let the chef go back to the suggestion — `resetQty(line)` deletes the product's entry from `edits_`; `pickSupplier` already does the same for a new supplier — `src/app/pages/inventory/components/reorder/reorder.component.ts`
- [x] A3: Draw the suggestion in its own colour and the "קבעתם" mark inside the typed box — wrap the input in `reorder__qty`, bind `[class.reorder__box--suggested]="!item.typed"`, show the mark button `reorder-qty-mark` when `item.typed` and call `resetQty` on click with the tooltip key — `src/app/pages/inventory/components/reorder/reorder.component.html`, `src/app/pages/inventory/components/reorder/reorder.component.scss`
- [x] A4: Add the two dictionary keys named under UI/UX Notes — `public/assets/data/dictionary.json`
- [x] A5: Cover the line behaviour with component specs — suggested class and no mark before typing; typed value, mark and normal colour after; same-as-suggestion typed still marked; mark click restores; supplier change drops the mark; existing value assertions (`6`, `1`, `10.5`) keep passing — `src/app/pages/inventory/components/reorder/reorder.component.spec.ts`

## Technical Considerations
- Dependencies: `itemFor`, `ReorderItem` (only `reorder.component.ts` and the util use it), `TooltipDirective` (already imported by the component).
- New files needed: none.
- Model changes: `ReorderItem.typed` (a client-only interface).
- Backend / API: none.
- Auth and validation: none; money display rules are unchanged.
- Security surface: none.
- Data / migration: none.
- Project checks: dictionary keys named, log-query item present, no new file so no `breadcrumbs.md`.

## Out of Scope
- Keeping typed numbers after leaving the page (they stay screen-only, as today).
- Changing how the suggestion is worked out (`roundToPacks`, the need, the supplier choice).
- The covered/uncounted card layout beyond the quantity box.

## Critical Questions
- Q: Is a way back to the suggestion needed? A: decided by Planner (recommended): yes, the mark itself is the button — one tap, no extra control on the line; the Human called it optional, and it removes the only trap of marking a number "set by you" with no way to undo it.
- Q: Does typing the same number as the suggestion count as set by you? A: decided by Planner (recommended): yes — the chef acted; the mark disappears only when they tap it or change the supplier.
- Q: What does the suggested number look like? A: decided by Planner (recommended): teal italic (`--color-primary`), which is readable on white.

## Execution Notes
- behaviour: the mark text is "קבעתם" (short enough to sit inside a 5.5rem box); the box is widened by the mark's width only while it shows.
- behaviour: the mark button resets only that line; a supplier change resets the line as it does today.
- behaviour: an emptied box counts as typed 0 (the line is dropped from the order, as today) and shows the mark.
- size: 6 files plus the dictionary hotspot.
- The box is `dir="ltr"` inside the RTL page, so the room for the mark is the box's `padding-inline-start` (the same physical side as the wrapper's `inset-inline-end`), not `padding-inline-end`.
- evidence: `pnpm run build` -> exit 0.
- evidence: `ng test --include=src/app/core/utils/reorder-suggestions.util.spec.ts` -> TOTAL: 17 SUCCESS.
- evidence: `ng test --include=src/app/pages/inventory/components/reorder/reorder.component.spec.ts` -> TOTAL: 20 SUCCESS.
- evidence: the other focused spec files, one at a time -> all SUCCESS (angular), all passed (server, `vitest run`).
- scope extended: docs/brain/component-families.md, docs/brain/inventory.md — answer 968-2 (advisor): the `reorder-quantity-box` family entry, then `node scripts/inventory.mjs`.
- evidence: `kit-checks` -> exit 0, `KIT_CHECKS: ok (8 checks)`; `scope-check --reuse` -> exit 0.
- resume after answer 968-3 (run branch with e53a0f58 merged in): `pnpm run build` -> exit 0; `kit-checks` -> ok (8 checks); `scope-check --diff` (this folder's copy) -> SCOPE: ok; 24 Angular spec files and 10 server test files, one at a time -> all SUCCESS; lint and the checks the builder shell hook refuses are left to the gate.
