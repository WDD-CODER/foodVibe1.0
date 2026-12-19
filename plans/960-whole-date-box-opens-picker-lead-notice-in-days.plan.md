# Plan 960 — The whole date box opens the calendar, and the booking form tells the guest the notice in days and clears it when the date is fixed

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 9666f878
Source: run-4 validation 2026-12-18, FINAL/cards-run4-results.md (cards ⑲, ㉑ and booking form step 2)

## Problem Statement

Three things the Human found while running the run-4 cards, all on the date box `app-date-field`
(`src/app/shared/date-field/`) and the guest booking form (`src/app/pages/public-request/public-request.page.ts`):

1. Cards ⑲ and ㉑: "the date box opens the picker only from its bottom-right quarter (booking form, waste form). Whole box must
   open it." Diagnosis A, item 2: on the touch path the native `<input type="date">` is stretched over the field
   (`.date-field-picker--touch`, `date-field.component.scss`) and Chrome on a touch laptop opens its calendar only from the small
   calendar indicator inside that input; on the mouse path `onTextClick` (`date-field.component.ts:88-97`) calls `showPicker()` only
   for a click that lands on the text input itself.
2. Booking form, step 2: the notice "מוקדם מדי — צריך לפחות 336 שעות מראש" (`fd_reason_too_soon`, params `hours`, from
   `shared/schemas/front-desk/qualify.ts:158`, shown by `notes_` / `reasonText` in `public-request.page.ts`)
   (a) "stays after a valid date is picked, until 'next'" and (b) "must say days, rounded up". A guest does not think in hours: 336 hours
   is 14 days.

Not reproduced by reading the code (Diagnosis A, item 3a): `notes_` is a `computed` of `date_()`, and the date field writes its value
only in `apply` (typing) and `onPicked` (the calendar). So the first step of this plan is to reproduce (a) through the real date box in a
spec before changing anything. One thing the code does show: `qualify` measures the notice to 12:00 of the picked date
(`jerusalemEpoch(date, wanted.time ?? '12:00')`), so a date exactly N days ahead can still be flagged in the afternoon. That rule is
shared with the server (`server/utils/request-create.js`) and is not changed here (see Critical Questions).

## Goals & Success Criteria

Goal: a guest or a chef can open the calendar by pressing anywhere on a date box, on every page that uses `app-date-field`, and the
guest booking form words the lead-time rule in days (rounded up) and removes the note as soon as the date satisfies it.
The Human's words: "the date box opens the picker only from its bottom-right quarter. Whole box must open it." and "the lead-time notice
('336 hours') (a) stays after a valid date is picked, until 'next'; (b) must say days, rounded up." Source:
[cards-run4-results.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\cards-run4-results.md).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/date-field/date-field.component.spec.ts` passes. New cases: a click on the field's wrapper (its padding, away from the text) opens the picker once (`showPicker` called once), a click on the text opens it once, a click on the hidden native input of a touch screen that also has a mouse (`(pointer: coarse)` and `(hover: hover)` both true) opens it once, a tap on a phone (`(pointer: coarse)` true, `(hover: hover)` false) does not call `showPicker` (the native tap opens it, as before), a field blocked with a reason or disabled opens nothing, and the touch picker's calendar indicator is styled to fill the whole input.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/public-request/public-request.page.spec.ts` passes. New cases, with a kind whose rule is `minLeadHours: 336` and the real date box (typing digits into `#pb-date`, and the native picker's `change`): a date 3 days ahead shows one note that contains "14" and the word for days and does not contain "336"; typing a date 30 days ahead then removes the note (no `[data-testid="pb-notes"]` in the page); typing the 3-day date again brings it back; clearing the box removes it; a rule of `minLeadHours: 2` still says hours (no rounding up to a day); `minLeadHours: 24` says "יום אחד" and not "1 ימים".
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Public booking page `/book/<slug>`, step 2 "פרטים" · click the date box at its top-left corner, its middle and its bottom-right, one at a time (close the calendar between clicks) · the calendar opens each time.
- [human] Waste form (`/inventory/waste`, the date box next to the amount) · click the date box at its top-left corner and in the middle · the calendar opens each time.
- [human] Public booking page, step 2, a kind whose notice is 14 days · type a date 3 days from today · the note under the form reads "מוקדם מדי — צריך לפחות 14 ימים מראש" (days, no "336"); then pick or type a date 30 days from today · the note disappears at once, before "המשך" is pressed.

Re-checked by: the Human's cards ⑲ and ㉑, and the booking form step 2 check (re-sent after the run).

## Execution Mode
- Parallel: yes — shares no file with 959, 961, 962, 963; plan 961 also edits `public-request.page.html` / `public-request-status` but not `public-request.page.ts` or this plan's other files (see Execution Notes).
- Concurrent plans: 959, 961, 962, 963.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/date-field/date-field.component.ts
src/app/shared/date-field/date-field.component.html
src/app/shared/date-field/date-field.component.scss
src/app/shared/date-field/date-field.component.spec.ts
src/app/pages/public-request/public-request.page.ts
src/app/pages/public-request/public-request.page.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is one shared UI control and one public page's note text; no server route, schema, permission or tenancy rule is touched, and `shared/schemas/front-desk/qualify.ts` (the rule both sides read) is not changed.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the fix is inside the existing `app-date-field` (family: dates, `docs/brain/component-families.md`) and the guest page's existing `reasonText`. uses: none (no new class; the existing `.date-field-picker` rules are changed).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- disabled-explains-why — exception — why: this plan does not change that behaviour (the date box keeps its existing `disabledWhy` block; a spec case checks a blocked field still opens nothing)
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour (the browser's calendar is not an app dropdown)
- one-breakpoint-set — exception — why: this plan does not change that behaviour (no media query is added; the touch rule keys off the existing pointer check)
- house-tooltip — exception — why: this plan does not change that behaviour (the waste form's tooltip around the date box stays)
- empty-state-on-list — exception — why: this plan does not change that behaviour
- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour (no form is added; the date box only opens its calendar from a larger area)
- loading-and-error-states — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a guest booking a table, I want to press anywhere on the date box to pick a day so that I do not hunt for a small corner.
- As a guest, I want the rule "we need notice" in days, and gone once my date is far enough, so that I know I can go on.
- As a chef filling the waste form, I want the same date box to open from anywhere on it.

## Functional Requirements

### Must Have (P0)
- [ ] A press anywhere on an `app-date-field` (its text, its padding, its border area, the hidden native input of a touch screen) opens the calendar once, on the mouse path and on the touch path; a disabled field or one blocked with a reason opens nothing.
- [ ] On a touch screen whose primary pointer is coarse the native input's calendar indicator fills the whole input, so one press anywhere is a press on the indicator; where the device also has hover (a touch laptop), a press also calls `showPicker()`; a phone (no hover) is left to its native tap.
- [ ] The guest booking form words `fd_reason_too_soon` in days when the rule is 24 hours or more (`days = ceil(hours / 24)`), with its own singular for one day, and keeps the hours wording below 24 hours. The owner-facing key `fd_reason_too_soon` is unchanged.
- [ ] The note follows the date: the page spec drives the real date box and shows that a later valid date removes the note, a too-soon date brings it back and an emptied box removes it. If this spec fails before any change, that failure is the cause of "(a) stays" and is fixed at its cause in `public-request.page.ts` or `date-field.component.ts`.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or reframed; one shared control and one note text change.
- New keys in `public/assets/data/dictionary.json` (append): `fd_reason_too_soon_days`: "מוקדם מדי — צריך לפחות {days} ימים מראש"; `fd_reason_too_soon_day`: "מוקדם מדי — צריך לפחות יום אחד מראש".
- The calendar indicator rule is logical-property CSS and unlayered like the existing `.date-field-picker` rules (exception R2 in `date-field.component.scss`); no physical `left`/`right`.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Reproduce "the note stays after a valid date" through the real date box before touching anything — in the page spec build a kind with `minLeadHours: 336`, type digits into `#pb-date` and fire the native picker's `change`, and assert the note comes and goes with the date; write the result (reproduced or not, and the cause) in Execution Notes — `src/app/pages/public-request/public-request.page.spec.ts`
- [x] A2: Fix the stuck note at its cause when A1 reproduces it — only if A1's spec fails on today's code; otherwise leave the code and keep the spec as the proof — `src/app/pages/public-request/public-request.page.ts`, `src/app/shared/date-field/date-field.component.ts`
- [x] A3: Tell the guest the notice in days, rounded up — in `reasonText` map `fd_reason_too_soon` with `hours` >= 24 to the new guest keys (`days = Math.ceil(hours / 24)`, the singular key for 1), keep the hours text below 24; append the two dictionary keys — `src/app/pages/public-request/public-request.page.ts`, `public/assets/data/dictionary.json`
- [x] A4: Let a press anywhere on the date box open the calendar — move the click handler from the text input to the `.date-field` wrapper, keep the disabled and reason guards, call `showPicker()` on the touch path too when the device has hover, leave phones to the native tap — `src/app/shared/date-field/date-field.component.ts`, `src/app/shared/date-field/date-field.component.html`
- [x] A5: Stretch the touch picker's calendar indicator over the whole input so Chrome opens it from any point — `::-webkit-calendar-picker-indicator { position: absolute; inset: 0; inline-size: 100%; block-size: 100%; margin: 0; padding: 0; opacity: 0; cursor: pointer }` inside the existing unlayered picker rules — `src/app/shared/date-field/date-field.component.scss`
- [x] A6: Cover the date box and the booking note with specs — the cases listed in the Done-when (wrapper click, text click, coarse with hover, phone without hover, disabled and blocked, days wording incl. 2 hours and 24 hours, note follows the date) — `src/app/shared/date-field/date-field.component.spec.ts`, `src/app/pages/public-request/public-request.page.spec.ts`

## Technical Considerations
- Dependencies: `app-date-field` is used on about 25 pages (bookings, waste, stock count, invoices, event pages, front-desk settings, the public form); the change keeps its inputs and outputs, so none of them changes. The existing spec case "does not call showPicker on a tap" of the coarse describe is kept for a phone (hover: none) and extended for a touch laptop.
- Wording rule: `reasonText` already replaces `{name}` params from the reason string; the hours param is read there and the key is swapped before translating.
- New files needed: none.
- Model changes: none.
- Backend / API: none. The server still decides with `fd_reason_too_soon|hours=N`.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query item present; dictionary keys named; no folder gets a new file, so no `breadcrumbs.md` line.

## Out of Scope
- Changing when the rule counts the notice (the 12:00 reference of `qualify`, in `shared/schemas/front-desk/qualify.ts` and the server copy).
- The owner-facing wording of the same rule in the front-desk settings (it stays in hours or days as built by plan 934's settings).
- Showing the earliest allowed date in the note.
- Changing the time field or the other pickers.

## Critical Questions
- Q: Round the guest's notice up to days even below 24 hours? A: decided by Planner (recommended): no — 2 hours would read "1 day" and mislead; below 24 hours the note keeps the hours.
- Q: Change the rule so a date exactly N days ahead always passes? A: decided by Planner (recommended): no — the rule is shared with the server and the Human asked for the wording and the clearing only; if A1 shows the "stuck" note is this boundary, it is written in Execution Notes and left for the Human.
- Q: Singular and plural? A: decided by Planner (recommended): two keys, "יום אחד" for 1 and "{days} ימים" otherwise.

## Execution Notes
- behaviour: days = ceil(hours / 24) only from 24 hours up; below that the hours text stays.
- behaviour: a separate dictionary key for one day ("יום אחד") so Hebrew reads right.
- behaviour: on a touch screen with hover (touch laptop, tablet with a mouse) a press also calls `showPicker()`; on a phone it does not (the native tap opens the calendar, as plan 467 built it).
- behaviour: the click handler lives on the `.date-field` wrapper (one handler for the text and its surroundings), not on the text input.
- Overlap: plan 961 edits `public-request.page.html` and the status page, not `public-request.page.ts`; plan 954/931 are merged. The shared `date-field` files have no other open plan.
- size: 6 files plus the dictionary hotspot.
- cause note: Caused-by unknown — a new request from the Human's validation, not a regression of one plan.
- A1 result: "the note stays after a valid date" is NOT reproduced on the unchanged code. With the real date box on a mouse screen (typing into `#pb-date` and the picker `change`) the note comes, goes, returns and goes with an empty box; the only failing new cases were the days wording. A2: no code change for it. Not proven: the Human's own case. A possible cause is the 12:00 reference of `qualify` (a date exactly N days ahead can still be flagged); that rule is unchanged, left for the Human.
- This PC's headless Chrome reports `(pointer: coarse)`, where the text box is read-only, so the page spec fakes a mouse screen for the typing cases.
- behaviour: a press beside the inputs inside a `<label>` calls `preventDefault`, so the label does not open the picker a second time.
- evidence: `ng test` date-field + public-request specs -> TOTAL: 51 SUCCESS; the other focused Angular specs -> TOTAL: 339 SUCCESS; vitest on 10 focused server files -> 319 passed; `node --test` style-708 + style-888 -> pass 12 fail 0; `pnpm run build` -> Output location written.
