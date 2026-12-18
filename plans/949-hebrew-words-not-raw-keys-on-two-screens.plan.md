# Plan 949 — Hebrew words, not raw keys and English: the recipe volume tile and the POS sales import read right

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-41 (findings F-005, F-090)

## Problem Statement

Two screens show a developer's words to a chef. On a saved recipe, the green tile in the header shows "ml 40" next to the
English word "VOLUME", and a small warning icon opens a box titled `not_convertible` (a raw key). On the POS sales import
(`/restaurant-menu/sales/import`) the item-column box reads `sales_import_field_none`, the "שם הפריט" column of the sample
file is not recognised ("יש לבחור עמודה לתאריך, לשם הפריט ולכמות"), and the counts line says "8 לא מקושרים" although five of
the eight names are the same as menu dishes. Findings: `C:\Users\danwe\Documents\foodvibe-readiness\findings\F-005.md`
(Minor; private chef) and `C:\Users\danwe\Documents\foodvibe-readiness\findings\F-090.md` (Polish; restaurant).

Cause found in the code: the dictionary (`public/assets/data/dictionary.json`) has no entries for the keys `volume`,
`not_convertible` and `items_not_convertible` that `recipe-header.component.html` uses, so the translate pipe prints the
key (upper-cased for `volume`); `sales_import_field_none` exists ("ללא") but the column boxes are built with
`[translateLabels]="false"` (needed for the file's own header names), so the "none" option is shown as its key
(`columnOptions_` in `sales-import.component.ts`); `WORDS.item` in `src/app/core/utils/sales-import.util.ts` knows
"שם פריט" but not "שם הפריט"; and `links_()` ignores a name that is pre-selected because it equals a dish name until the
owner taps "אישור" (plan 864's choice), so the five same-name dishes stay in the unlinked count.

Fix in one line: add the three missing words to the dictionary, translate the "none" option before it goes into the box,
recognise "שם הפריט" (and its definite-article forms), and count a name that equals a dish name as linked from the start.

## Goals & Success Criteria

Goal: the recipe tile and the sales import show Hebrew words only, find the "שם הפריט" column, and count only the names that really need linking. Findings: [F-005](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-005.md), [F-090](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-090.md).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.spec.ts` → passes with a new case: the dictionary's `general` section has `volume` = "נפח", and non-empty values for `not_convertible` and `items_not_convertible`, none of them equal to its own key.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/sales-import.util.spec.ts` → passes with new cases: `guessSalesColumns(['תאריך', 'שם הפריט', 'כמות', 'סכום נטו'])` returns `{ date: 0, item: 1, qty: 2, amount: 3 }`; "שם המוצר", "שם המנה" and "הפריט" are recognised as the item column; "שם" alone is not.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.spec.ts` → passes with new cases: the first option of every column box reads "ללא" (never `sales_import_field_none`); a file of 112 lines, 14 days and 8 distinct item names of which 5 equal active menu dishes shows, with no tap, the counts line "נמצאו 112 שורות · 14 ימים · 704 יחידות · 3 לא מקושרים · 0 דורשות בדיקה"; after the three other names are linked by hand it shows "נמצאו 112 שורות · 14 ימים · 1122 יחידות · 0 לא מקושרים · 0 דורשות בדיקה"; changing a pre-selected dish to another dish moves its units to that dish; pressing "אישור" on a pre-selected name stores the alias as before.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Recipe builder, a saved recipe with a liquid row · click the weight number in the green tile · the tile label reads "נפח" and the number "40 ml"; hover the small warning icon and open it · the box title and its tooltip are Hebrew sentences, no word with an underscore.
- [human] `/restaurant-menu/sales/import`, choose the sample file with the header `תאריך,שם הפריט,כמות,סכום נטו` · the four column boxes show תאריך, שם הפריט, כמות, סכום נטו with no raw key; open any box · its first option reads "ללא".

Proved later by (Phase 3, run by the loop, not the builder): kept script pc-d01 (truth row PC-D01-21, the volume tile after the click), kept script rs-d13 (truth row RS-D13-04, "3 לא מקושרים" before linking).

## Execution Mode
- Parallel: no.
- Concurrent plans: none. Plan 945 also edits the recipe header spec (a different case), no hard dependency.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.spec.ts
src/app/core/utils/sales-import.util.ts
src/app/core/utils/sales-import.util.spec.ts
src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.ts
src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the plan adds three dictionary entries and changes two front-end files of the sales import; no server file, no stored shape, no permission.

## Reuse Check

- none — no new component, util, pipe, service or class: dictionary entries, one more regex row in an existing word list, one translated option in an existing computed, one changed condition in an existing computed.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: nothing is deleted
- empty-state-on-list — exception — why: no list or empty state changes
- loading-and-error-states — exception — why: both screens keep their loading and failed states
- hints-in-tooltips — exception — why: the icon tooltip only gains its Hebrew text; nothing new is hinted
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: no button is disabled by this plan
- house-keyboard-focus — exception — why: the column boxes keep the shared select, which has the focus behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: this plan does not change that behaviour
- show-source-file — exception — why: the plan does not change how the uploaded file is kept

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want the recipe tile to say "נפח" and its warning to be a Hebrew sentence so that I understand what it tells me.
- As a restaurant owner, I want my POS file's "שם הפריט" column to be found and the "none" choice in Hebrew so that the import does not make me guess.
- As a restaurant owner, I want only the dishes that really have no menu match counted as "not linked" so that the number tells me my work left.

## Functional Requirements

### Must Have (P0)
- [ ] The dictionary has `volume`, `not_convertible` and `items_not_convertible` with Hebrew values.
- [ ] The "none" option of the sales import column boxes is shown in Hebrew; the file's own header names stay as typed.
- [ ] "שם הפריט", "שם המוצר", "שם המנה" and "הפריט" are recognised as the item column.
- [ ] A name equal to an active menu dish counts as linked in the preview (days, units, "לא מקושרים") from the start, still shown pre-selected so the owner can change it.

### Should Have (P1)
- [ ] Pressing "אישור" on such a name still stores the alias (memory for the next month).

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame change on either screen.
- New dictionary keys (append-only): `volume` "נפח", `not_convertible` "לא נכללו בסכום", `items_not_convertible` "יש רכיבים שאי אפשר להמיר ליחידה אחת, הם לא נכללו בסכום".
- Sales import step 3 keeps its rows; a pre-selected name keeps its dish box and its "אישור" button. No new chip.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Give the recipe tile its missing Hebrew words — add `volume`, `not_convertible` and `items_not_convertible` to the dictionary (values in UI/UX Notes) and a spec case that reads them from the dictionary file — public/assets/data/dictionary.json, src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.spec.ts
- [x] A2: Let the sales import find the "שם הפריט" column — extend the item word list with `^שם ה?פריט$`, `^ה?פריט$`, `^שם ה?מוצר$`, `^שם ה?מנה$` and keep the existing rows; spec cases of the second Done-when item — src/app/core/utils/sales-import.util.ts, src/app/core/utils/sales-import.util.spec.ts
- [x] A3: Show the "none" choice of the column boxes in Hebrew — `columnOptions_` takes the first label from `translation_.translate('sales_import_field_none')`; the header names stay raw because the boxes keep `translateLabels` off — src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.ts
- [x] A4: Count a name that equals a dish as linked from the start — in `links_()` an unconfirmed draft that is `preselected` with a `dishId` counts as a `dish` link (factor from its box); `confirm` still stores the alias, `setDish` clears `preselected` as today; replace the old comment that says such a name is never linked until the owner taps confirm — src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.ts
- [x] A5: Cover the sales import with the finding's own numbers — cases of the third Done-when item (Hebrew "none" option; 112 lines, 14 days, 8 names, 5 same-name: 704 units and 3 unlinked at once, 1122 units and 0 after the three are linked; change of a pre-selected dish; confirm stores the alias) — src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.spec.ts

## Technical Considerations
- Backend / API: none; the save still sends the same day rows, now including the pre-selected names the owner left as they were.
- Auth and security surface: none; no permission, route or stored field changes.
- Validation: unchanged; the existing factor check (`cleanFactor`) still applies to a pre-selected name's factor, default 1.
- Data / migration: none; code-only fix. The month page saved from an earlier import is not touched.
- Cost: none.

## Out of Scope
- A hint that the recipe tile can be switched between weight and volume (F-005's "reachable without guessing"); the fix direction of the cause is the missing words only.
- Splitting the warning box title by mode (weight or volume); one sentence serves both.
- The return reasons of the month page (F-090's "not a fault" note).
- Auditing every other screen for raw keys (a separate sweep).

## Critical Questions
- Q: Plan 864 decided that a name equal to a dish name is pre-selected but never linked until the owner taps "אישור". The rule R-D25 and the truth row RS-D13-04 expect "3 לא מקושרים" at once. Which wins? A: decided by Planner (recommended): the truth row wins; an exact-name match counts as linked and is saved with the month, but stays visible and changeable in step 3; this is the one behaviour of plan 864 this plan reverses.
- Q: One warning title for weight and volume mode? A: decided by Planner (recommended): yes, one neutral sentence.

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-41, findings F-005 and F-090.
- behaviour: a name that equals an active menu dish (same name rule as the server) counts as linked from the start; this reverses plan 864's "needs one tap to confirm" and is logged for the Human's grade.
- behaviour: the definite-article forms of the item column word ("שם הפריט", "שם המוצר", "שם המנה", "הפריט") are recognised; a bare "שם" is not.
- behaviour: one neutral Hebrew sentence for the `not_convertible` warning in both weight and volume mode.
- size: 5 files plus the dictionary (0 new, 5 changed).

### Builder evidence
- ng test --include sales-import.component.spec.ts -> exit 0, TOTAL: 10 SUCCESS
- ng test --include sales-import.util.spec.ts -> exit 0, TOTAL: 18 SUCCESS
- ng test --include recipe-header.component.spec.ts -> exit 0, TOTAL: 25 SUCCESS
- pnpm run build -> exit 0
- A4: `setDish` no longer clears `preselected`, so a changed pre-selected dish moves its units at once (third Done-when item), against the sub-task's "clears preselected as today"; `undoSkip` sets it again for a same-name dish.
