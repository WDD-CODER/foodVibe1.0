# Plan 962 — In the stock count, every row the AI added goes to the top and is clearly marked as waiting for the user

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 9666f878
Source: run-4 validation 2026-12-18, FINAL/cards-run4-results.md (stock count `stk-move-counted`)

## Problem Statement

The Human's stock-count check: "AI-suggested items with no unit, left uncounted, still jump to the top as counted." Their rule for it:
"every item that has been added by the AI will go to the top so the user can resolve it."

Diagnosis A, item 5, and what the code does today (`src/app/pages/inventory/components/stock-count/stock-count.component.ts`):

- `onExtracted` fills each suggested row through `place_`, then calls `moveToTop_(filled)` (line 843), so rows the AI filled, including the
  ones with no unit (`line.unit === null`: the amount waits, uncounted, with a note "באיזו יחידה?" or a unit to fix), do go to the top.
- Every such row carries the same amber chip "הצעת AI" (`stk_ai_tag`) as a suggestion that is already counted, so a row that still needs
  the user looks like one that is done: its amount is filled and it sits at the top beside the counted rows.
- The button `stk-move-counted` ("העברת המסומנים לראש הרשימה", `moveCountedToTop()`, line 732) rebuilds the top list from the **counted** rows only, so
  pressing it throws the uncounted AI rows out of the top group and back into the alphabetical list, hiding exactly the rows the user was
  meant to resolve. The button is also disabled while nothing is counted, so it cannot even be used for them.

## Goals & Success Criteria

Goal: every row the AI added to the count, counted or not, sits at the top until the user resolves it; a row that still needs the user
(no unit yet, uncounted) is marked so it cannot be mistaken for a counted one; and the "move counted" button keeps them on top.
The Human's words: "every item that has been added by the AI will go to the top so the user can resolve it." Source:
[cards-run4-results.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\cards-run4-results.md).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts` passes. New cases on a count of products אורז, קמח, תפוח, בצל: (1) an AI answer with one line for קמח with no unit (`unit: null`, `unitMissing: true`) puts קמח first, its checkbox unchecked, and the row shows `[data-testid="stk-ai-needs-action"]` (key `stk_ai_needs_action`) and not `[data-testid="stk-ai-tag"]`; (2) an AI answer with a counted line for תפוח (`unit: 'kg'`) and the unit-less line for קמח puts both on top, קמח before תפוח, and תפוח shows `stk-ai-tag` and not the needs-action mark; (3) after the person counts אורז by hand and presses `stk-move-counted`, the order is קמח (needs action), תפוח (AI, counted), אורז (counted), בצל; (4) with only the unit-less AI row and nothing counted, `stk-move-counted` is enabled and keeps קמח first; (5) when the person picks a unit for קמח its needs-action mark goes and the row is counted; (6) the needs-action mark is not shown for a row the person added by hand.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Stock count `/inventory/count` · press the AI box "ספירה בקול או בטקסט", write "3 קמח, 2 ק"ג תפוח" where קמח has no unit that fits, read it · the rows קמח and תפוח are the first two rows; קמח is unchecked and carries a red-amber mark "AI הוסיף — צריך להשלים"; תפוח carries the plain "הצעת AI" chip and is checked.
- [human] Same page · count another product by hand, then press "העברת המסומנים לראש הרשימה" · קמח and תפוח are still the first two rows, with the hand-counted product right after them; pick a unit on קמח · its mark goes away.

Re-checked by: the Human's stock-count check (`stk-move-counted`, re-sent after the run).

## Execution Mode
- Parallel: yes — shares no file with 959, 960, 961, 963.
- Concurrent plans: 959, 960, 961, 963.
- Isolated DB: no
- No stored-data change: the mark and the order are screen state; nothing new is saved in the draft.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/inventory/components/stock-count/stock-count.component.ts
src/app/pages/inventory/components/stock-count/stock-count.component.html
src/app/pages/inventory/components/stock-count/stock-count.component.scss
src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is one page component of the inventory stock count; no server route, schema, permission or tenancy rule is touched and the saved draft shape does not change.

## Reuse Check

- `.stock-count__row--needs-action` — family: list-page — rung: 2 — why: a page-local accent on the list's own row, beside `.stock-count__row--error`; no new component, util, pipe, service or `.c-*` class, and the mark is the existing `c-chip c-chip--tag` (as the "הצעת AI" chip is) — uses: .c-list-row, .c-chip, .c-chip--tag, .c-chip--amber, --color-warning, --space-1

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- disabled-explains-why — exception — why: this plan does not change that behaviour (the `stk-move-counted` button keeps its `why_nothing_counted` reason; it is now disabled only when there is neither a counted row nor an AI row)
- empty-state-on-list — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour (no media query is added)
- row-action-icons — exception — why: this plan does not change that behaviour
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour (the unit dropdown and its add-unit option are untouched)
- leave-and-return — exception — why: this plan does not change that behaviour (the add-product round trip of plan 651 is untouched)
- ai-knows-now — exception — why: this plan sends no new AI request and changes no prompt; it changes only how the answer's rows are shown

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef counting stock by voice, I want everything the AI added to the sheet at the top so that I resolve it first.
- As a chef, I want a row that still needs my unit to look different from a counted row so that I do not leave it unfinished.

## Functional Requirements

### Must Have (P0)
- [ ] A row the AI added keeps its place in the top group until the person changes or resolves it (the existing `unmark_` on any edit); the top group is: rows still needing the user (AI row, uncounted, with `fix` or `choose`) first, then the other AI rows, then the counted rows.
- [ ] `moveCountedToTop()` builds the top group from the AI rows and the counted rows in that order, and the button `stk-move-counted` is enabled whenever there is at least one counted row or one AI row (its `why_nothing_counted` reason stays for an empty sheet).
- [ ] A row that needs the user shows `[data-testid="stk-ai-needs-action"]` (chip "AI הוסיף — צריך להשלים") instead of the plain "הצעת AI" chip, and its row gets an accent (a page-local class `stock-count__row--needs-action`); a counted AI row keeps the plain chip.
- [ ] A row the person adds or changes by hand never shows either mark (already true through `unmark_`; covered by a spec).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or reframed; one chip variant and one row accent on the existing stock-count sheet.
- New key in `public/assets/data/dictionary.json` (append): `stk_ai_needs_action`: "AI הוסיף — צריך להשלים". The existing `stk_ai_tag`, `stk_choose_unit`, `stk_unit_needs_fix` and `stk_move_counted_top` are not rewritten.
- The row accent is a logical-property start border and a light tint with `--color-warning` (like `stock-count__row--error` uses `--color-danger`); no physical `left`/`right`.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Keep the rows the AI added on top when the person presses "move counted" — build the top list from the AI rows and the counted rows, needs-action rows first, then AI counted, then counted, each group in sheet order; enable the button when a counted or an AI row exists — `src/app/pages/inventory/components/stock-count/stock-count.component.ts`, `src/app/pages/inventory/components/stock-count/stock-count.component.html`
- [x] A2: Tell the user which AI rows still wait for them — a helper `needsAction_(state)` (uncounted with `fix` or `choose`) and an `@if` that shows the new chip instead of "הצעת AI", plus the row class; append the dictionary key — `src/app/pages/inventory/components/stock-count/stock-count.component.ts`, `src/app/pages/inventory/components/stock-count/stock-count.component.html`, `public/assets/data/dictionary.json`
- [x] A3: Style the waiting row so it cannot pass for a counted one — accent on the row's start edge and a light warning tint, in the component's own stylesheet — `src/app/pages/inventory/components/stock-count/stock-count.component.scss`
- [x] A4: Cover the order, the mark and the button with specs — the six cases of the Done-when, using the existing `child().extracted.emit(...)` pattern of the "AI suggestion" and "(a)–(e)" describes — `src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts`

## Technical Considerations
- Dependencies: `topIds_` (the pinned order read by `visibleRows_`), `aiRows_` (the AI-marked product ids), `rows_` (per-row state with `counted`, `fix`, `choose`). `onExtracted` already pins `filled`; it is not changed.
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none; the saved draft and the final count are unchanged.
- Project checks: log-query item present; dictionary key named; no folder gets a new file, so no `breadcrumbs.md` line.

## Out of Scope
- Unmatched words that have no product yet (they live in the "לא זוהו" list, not as rows) and the "already counted" conflicts list.
- The voice/text AI call and its prompt.
- Changing what a counted row looks like or how counting works.

## Critical Questions
- Q: How is a row that needs the user marked? A: decided by Planner (recommended): a different chip text ("AI הוסיף — צריך להשלים") in the same amber family plus a row accent, because a second look-alike chip is what made the rows pass for counted.
- Q: Does the button still say "move counted"? A: decided by Planner (recommended): yes, same words and test id; it now also keeps the AI rows on top, so the Human's rule holds whichever way the list was reordered.
- Q: What happens to a row once resolved? A: decided by Planner (recommended): its mark goes (existing `unmark_` on any edit), and it stays in place until the next reorder.

## Execution Notes
- behaviour: top group order = needs action, then AI counted, then counted by hand.
- behaviour: the `stk-move-counted` button is enabled for an AI row even when nothing is counted.
- behaviour: the mark text is a new dictionary key; the old `stk_ai_tag` keeps its words for counted AI rows.
- size: 4 files plus the dictionary hotspot.
- cause note: Caused-by unknown — new request from the Human's validation; the code is plan 651 (top group) and 655 (unit-less rows).
- behaviour: the top order also holds after a later AI answer or a picked spoken line (a waiting row stays above); `onExtracted` is unchanged, the sort sits in `moveToTop_`.
- evidence: `ng test --include=.../stock-count.component.spec.ts` -> exit 0, TOTAL: 95 SUCCESS.
- evidence: `vitest run` of the 10 selected server test files -> 319 passed.
- rev-1: the waiting row's tint moved outside `@layer` (the global cell background beat it); it targets the row's cells only and skips a row with a save error.
- evidence: `ng test --include=.../stock-count.component.spec.ts` -> exit 0, TOTAL: 96 SUCCESS (new case 1b reads the computed cell background).
