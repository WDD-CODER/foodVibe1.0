# Plan 938 — The event page stops tripping the chef: a course that blocks later saves, a deposit that leaves the stage behind, a locked returns tab with no hint

Status: draft
Track: fix
Depends-on: 936
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-18 (findings F-026, F-055, F-091)

## Problem Statement

Three traps on the event page, each found by a chef who did the normal thing.

- A course the chef never named is accepted on the first save (`name: ""`), and then refuses every later save of the same event with a toast that vanishes in
  about 3 seconds ("חסרים שדות חובה: שם מקטע"), no mark on the heading, and "שם מקטע" is a developer word. Changing guests 12 to 14 is blocked.
  ([F-026](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-026.md))
- Typing the deposit (5000, 15/12/2026) in "מקדמה" saves the two boxes by themselves and the "תשלומים" chip says ₪5,000.00, but the stage stays "הצעת מחיר נשלחה";
  only a second step (the stage chip "מקדמה שולמה" and its dialog) moves it, and nothing says so.
  ([F-055](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-055.md))
- After an event is finished, the "החזרה" tab of the loading list has every box and the buttons "שמירה" and "הכול חזר" disabled with no visible hint that the owner can
  open the event again ("סגירת אירוע" then "פתח מחדש"). Severity lowered to Minor: the way out exists.
  ([F-091](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-091.md))

Code today:
- `addSection` in `src/app/pages/menu-intelligence/menu-intelligence.page.ts` builds a course with `name: ['']` and no validator; the loader of a saved event builds it with
  `name: [section.name, Validators.required]`. `missingMenuFieldsMessage` in `menu-form.util.ts` names "שם מקטע" (`menu_field_section_name`) and the heading button
  (`.section-title-plain`, id `section-title-<n>`) shows no mark.
- `onDepositAmountChange` and `onDepositDateChange` in `event-stage-bar.component.ts` only call `saveFields`; the stage moves in `onDepositPaid` (after the dialog).
  `needsDateFor('deposit_paid', eventDate)` and `move()` (which also freezes the plan snapshot) already exist.
- `loading-list.component.html` disables the return boxes with `appDisabledWhy` ("האירוע הסתיים — כדי לשנות צריך קודם לפתוח אותו מחדש") that shows only on hover; the
  closing dialog's "פתח מחדש" is owner-only (`canMoney_`).

## Goals & Success Criteria

Goal: saving an event follows one rule every time, a typed deposit does not leave the event in the wrong stage, and a finished event's locked returns tab says how to open it.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/menu-form.util.spec.ts --include=src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts` passes: a new course with a dish and no name refuses the first save (no request), marks the heading and shows the line "צריך לבחור קטגוריה לקורס"; after the course is named "מנות עיקריות" the save goes through and a re-open with guests 14 saves too (F-026's 12 to 14); a course with no name and no dish is dropped before the check and does not block; the message reads "חסרים שדות חובה: שם הקורס".
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/event-stage-ui.util.spec.ts --include=src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.spec.ts` passes: typing a deposit of 5000 on a "הצעת מחיר נשלחה" event with a date saves `deposit.amount` 5000 and moves the event to `deposit_paid` (F-055 / CT-D06-63); the same on an event with no date saves the deposit, does not move the stage and shows "יש להזין תאריך אירוע לפני מעבר ל\"מקדמה שולמה\""; a deposit of 0 or an empty box, an event already in "הזמנות", and a user who may not change the stage move nothing.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/loading-list/loading-list.component.spec.ts` passes: the "החזרה" tab of a finished event shows the owner the line "האירוע הסתיים, ולכן ההחזרות נעולות. כדי להקליד מה חזר: סגירת אירוע ← פתח מחדש."; a user without money permission sees the line "האירוע הסתיים, ולכן ההחזרות נעולות. הבעלים יכול לפתוח אותו מחדש מתוך סגירת אירוע."; an event not finished shows neither.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/menu-intelligence` (a new event) · add a dish, leave the course heading "לחץ לבחור קטגוריה" untouched, press "שמור תפריט" · the page stays, the heading is marked red with the line "צריך לבחור קטגוריה לקורס", and the red message says "שם הקורס"; pick "מנות עיקריות" and save: the menu is saved.
- [human] an event at "הצעת מחיר נשלחה" with an event date · press "מקדמה", type 5000 and a date, press Tab · the stage chip becomes "מקדמה שולמה" and "תשלומים" reads ₪5,000.00.
- [human] a finished event · open the logistics panel, "רשימת העמסה", tab "החזרה" · a line above the table says the returns are locked and how the owner opens the event again.

Proved later by (Phase 3, run by the loop, not the builder): the kept scripts pc-d06 (F-026), ct-d06b (F-055; truth rows CT-D06-63..65) and ct-d13 (F-091; truth rows CT-D13-19..22, which read after the owner presses "פתח מחדש").

## Execution Mode
- Parallel: no — `menu-intelligence.page.ts`, `menu-form.util.ts` and `dictionary.json` are also changed by plan 936, and `event-stage-bar.component.ts` and the page by plan 925; run 936 first (Depends-on), then this plan, in number order.
- Concurrent plans: none.
- Isolated DB: no
- No stored-data change (not a hold): events already saved with an unnamed course are not migrated; they meet the new rule on their next save, with the heading marked. The deposit rule moves the stage through the existing stage route.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/menu-intelligence/menu-form.util.ts
src/app/pages/menu-intelligence/menu-form.util.spec.ts
src/app/pages/menu-intelligence/menu-intelligence.page.ts
src/app/pages/menu-intelligence/menu-intelligence.page.html
src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts
src/app/pages/menu-intelligence/_paper-ui.scss
src/app/core/utils/event-stage-ui.util.ts
src/app/core/utils/event-stage-ui.util.spec.ts
src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.ts
src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.spec.ts
src/app/pages/menu-intelligence/components/loading-list/loading-list.component.html
src/app/pages/menu-intelligence/components/loading-list/loading-list.component.spec.ts
docs/brain/inventory.md
docs/brain/component-families.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-3: preserves — the stage move goes through the existing stage route (`EventPipelineService.changeStage`), which keeps the plan snapshot and the stage history; no cascade or re-key is added.
- INV-4: preserves — no stored shape changes; the deposit and the stage keep their fields.
- INV-1: preserves — the move is made only for a user who may change the stage; the server decides again.

## Reuse Check

- `stageAfterDeposit` in `src/app/core/utils/event-stage-ui.util.ts` — family: helpers — rung: 1 — why: the stage rule next to `needsDateFor` and `canPickNotClosed` that the stage bar already uses, so it is one pure function a spec can reach.
- `pruneUnnamedEmptySections` in `src/app/pages/menu-intelligence/menu-form.util.ts` — family: helpers — rung: 1 — why: sits beside `pruneBlankMenuItems`, which already drops blank dish rows before the check.
- `.is-missing` in `src/app/pages/menu-intelligence/_paper-ui.scss` — family: entity-form — rung: 2 — why: a page-local state on the existing `.section-title-plain` heading (the plan's UI/UX Notes name it); it only takes the danger colour, no new engine class.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- confirm-destructive-action — exception — why: no delete or discard is added; the empty unnamed course is dropped only when it holds no name and no dish
- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: no screen or data request is added
- hints-in-tooltips — exception — why: the new lines are visible text on the page, not an explanation of a dialog control
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: no control is made disabled; the locked returns boxes keep their existing reason, and the new visible line only adds where to open the event again
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: this plan makes no AI request
- activity-log-on-write — exception — why: no write endpoint is added or changed; the stage move uses the existing route that records it
- show-source-file — exception — why: no upload or file is made into something new here

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want one rule for saving a course on the first save and on every later save, so that editing guests never fails for something I did days ago.
- As an owner, I want the event to reach "מקדמה שולמה" when I type the deposit, so that I do not have to find a second step.
- As an owner of a finished event, I want the locked returns tab to tell me how to open it, so that I can record the broken equipment.

## Functional Requirements

### Must Have (P0)
- [x] A new course is required to have a name, like a saved one. A course with no name and no dish is dropped before the check, so a new menu still saves.
- [x] A refused save marks the heading of each unnamed course and shows "צריך לבחור קטגוריה לקורס" under it, moves the focus to the first one, and the toast says "שם הקורס" instead of "שם מקטע".
- [x] A deposit above 0 typed on an event in "פנייה" or "הצעת מחיר נשלחה" moves it to "מקדמה שולמה" after the deposit is saved, when the event has a date and the user may change the stage; with no date the deposit stays saved, the stage stays and the date message shows.
- [ ] On a finished event the returns tab shows one visible line: for the owner how to reopen, for anyone else who can.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — the event page keeps its frame; one red line under a course heading, one note above the returns table.
- New keys in `public/assets/data/dictionary.json` (append; the old key `menu_field_section_name` stays):
  - `menu_field_course_name`: "שם הקורס"
  - `menu_section_needs_name`: "צריך לבחור קטגוריה לקורס"
  - `loading_return_finished_owner`: "האירוע הסתיים, ולכן ההחזרות נעולות. כדי להקליד מה חזר: סגירת אירוע ← פתח מחדש."
  - `loading_return_finished_staff`: "האירוע הסתיים, ולכן ההחזרות נעולות. הבעלים יכול לפתוח אותו מחדש מתוך סגירת אירוע."
- Style: `.section-title-plain.is-missing` in `_paper-ui.scss` takes the danger colour token; logical properties only.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Make a new course follow the same naming rule as a saved one, and drop courses that hold nothing — new courses get the required name validator; `pruneUnnamedEmptySections` runs next to `pruneBlankMenuItems` in both save paths; the message names "שם הקורס"; spec with the 12 to 14 guests re-save — `src/app/pages/menu-intelligence/menu-form.util.ts`, `src/app/pages/menu-intelligence/menu-form.util.spec.ts`, `src/app/pages/menu-intelligence/menu-intelligence.page.ts`
- [x] A2: Show which course needs a name instead of a vanishing toast — red heading, the line under it, focus on the first one, dictionary keys; page spec — `src/app/pages/menu-intelligence/menu-intelligence.page.html`, `src/app/pages/menu-intelligence/_paper-ui.scss`, `src/app/pages/menu-intelligence/menu-intelligence.page.ts`, `src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts`, `public/assets/data/dictionary.json`
- [x] A3: Write the one rule for when a typed deposit moves the stage — `stageAfterDeposit(current, amount, eventDate)` returns 'deposit_paid', 'needs_date' or null; spec with the quote-sent, ordering, no-date and zero cases — `src/app/core/utils/event-stage-ui.util.ts`, `src/app/core/utils/event-stage-ui.util.spec.ts`
- [x] A4: Move the stage when the deposit amount is typed — after `saveFields` in `onDepositAmountChange`, apply the rule through `move()` (snapshot rule kept) or show `stage_needs_date`; spec with ₪5,000 on the quote-sent event — `src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.ts`, `src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.spec.ts`
- [x] A5: Tell the owner how to open a finished event on the locked returns tab — a visible line (owner or other wording) above the table; spec for finished, not finished, owner and staff — `src/app/pages/menu-intelligence/components/loading-list/loading-list.component.html`, `src/app/pages/menu-intelligence/components/loading-list/loading-list.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A6: Record the two new helpers — one line each in the inventory and the `helpers` family — `docs/brain/inventory.md`, `docs/brain/component-families.md`

## Technical Considerations
- Dependencies: `needsDateFor`, `EVENT_STAGE_ORDER` (event-stage-ui util), `EventPipelineService.changeStage`, `canMoney_` and `finished_` already in the loading list.
- New files needed: none.
- Model changes: none.
- Backend / API: none; the stage route and the generic event update are used as they are.
- Auth and validation: the move runs only when `canChangeStage_()`; the server checks again.
- Security surface: none.
- Data / migration: none (see Execution Mode).
- Project checks: reuse (helpers family; two functions in existing files), dictionary keys named, log-query item.

## Out of Scope
- The deposit date shown as `2026-12-15` while the rest of the page is dd/mm/yyyy (F-055 side note): a format fix in the deposit chip and the payment row, left for the C-xx that owns date display.
- Duplicate names in the course category list (two "מנות פתיחה", two "מרקים"...): starter catalog data.
- Letting staff reopen a finished event (needs the money permission by design) and a reopen button on the returns tab itself.
- The top-menu counter "יתרות פתוחות" (a side observation the finding did not test).

## Critical Questions
- Q: First save refuses an unnamed course, or later saves accept it? A: decided by Planner (recommended): refuse every time (the cause's first option), because a course with dishes and no name prints an empty heading on the prep sheet and the shopping list.
- Q: Does a typed deposit move the stage by itself, or only say a second step is needed? A: decided by Planner (recommended): it moves, from "פנייה" or "הצעת מחיר נשלחה" only and only with an event date; "מקדמה שולמה" is what the deposit means and the stage chip and its dialog stay for the owner who wants to set the date and amount together.
- Q: Does the returns tab get its own reopen button? A: decided by Planner (recommended): no, only a line that says where; reopening stays one place (the closing dialog) so the confirmation and the history are kept.

## Execution Notes
- behaviour: an unnamed course with no dish is dropped on save instead of refusing, so a new menu saves as before.
- behaviour: the refusal is shown on the heading and under it, not only in the toast; the toast keeps its text with the word "שם הקורס".
- behaviour: a typed deposit never moves a stage that is already later than "מקדמה שולמה" and never moves an event marked "לא נסגר" or finished.
- behaviour: a deposit typed on an event with no date stays saved and the date message shows (the same rule as the stage chip).
- behaviour: only the amount box moves the stage; changing only the deposit date does not.
- behaviour: the returns-tab line is shown to everyone who sees the tab; its wording depends on the money permission.
- size: 12 files in three small pieces (one cause: the event page's save, stage and finished-event flow); no split because no spare number was given.
- open plans sharing files: 936 (the page, `menu-form.util.ts`, `dictionary.json`; Depends-on), 925 (the page and `event-stage-bar.component.ts`), 916, 919, 921 and 923 (the page), 770 and 776 (the page; 770 also `menu-form.util.ts`).
- Step 0: ok — the drift commits on the scoped files (925, 936, 919, 921, 923, 916, 914, 913, 927, 930, 933, 942, 945, 917, 904, 905, 907) leave `addSection`, the loader's validator, `pruneBlankMenuItems`, `missingMenuFieldsMessage`, `onDepositAmountChange`, `needsDateFor`, `move()` and the returns tab as the plan describes; no conflict.
- A courses-without-validator case: the AI menu flow builds its courses without the required name, so the save check adds it to every course before it reads the form.
- A6: `docs/brain/inventory.md` is generated (`node scripts/inventory.mjs` leaves it unchanged, it lists families, not functions); the two helpers are recorded in the `helpers` family.
- Evidence: ng test menu-form.util + page specs → 47 SUCCESS; event-stage-ui + event-stage-bar specs → 57 SUCCESS; loading-list spec → 20 SUCCESS; the other FOCUSED_TESTS Angular specs (one combined run, not one by one) → 347 SUCCESS; the 10 server test files and `style-717` passed; `style-888` → 10 pass; `pnpm run build` → exit 0.
- [human] items are not run here: they need a running app and a QA login.
