# Plan 852 — Staff assignment per event: who works the event, and when to show up

Status: draft
Depends-on: 830, 833
Snapshot: 8ba74b49

## Problem Statement

A caterer plans an event with "2 cooks for 6 hours and 4 waiters for 5 hours" (plan 830, role-rate labour lines), but nobody is named. To know who actually works the event, the chef keeps a separate list in a notebook or a WhatsApp group: names, phone numbers, who comes at what time. Today the only trace of staff on an event is the logistics checklist item "צוות" (a text or a number), and member accounts are not linked to events. Casual waiters and cooks never have an account at all.

This plan adds a "צוות באירוע" crew list to the event editor: one row per person (name, role, optional phone, optional call time, a short note). The list is a roster only. It holds no pay: the cost of staff stays exactly what plan 830 computes from role lines (role, head-count, hours, rate), so per-person pay stays owner-only and unchanged (INV-1, ADR 0035 untouched). The panel shows, per role, "planned 4 · assigned 3" so a missing waiter is visible, a button copies the assigned head-counts into the labour lines (the feed to the labour cost line), and each person gets a ready WhatsApp message with the event, date and their call time. The whole crew list is a money-class field: only the owner edits it, and staff never see the panel.

## Goals & Success Criteria

**Primary:** the owner lists the crew of an event by name and role, sees which roles are short, pushes the head-counts into the labour cost with one press, and sends each person their schedule in one tap.

- [auto] `pnpm run test:ci` → exit 0, including the new cases in `src/app/core/utils/crew-schedule.util.spec.ts` (assigned-versus-planned per role; a crew role with no labour line is reported as unplanned; the head-count feed raises or lowers a line's count to the crew size, keeps its hours and rate, adds a line with the business rate for a role that has none, and leaves a role with zero crew rows untouched; the schedule text names the event, date, call time and role, falls back to the event start time when the person has no call time, and gives a null WhatsApp link when there is no phone) and in `src/app/pages/menu-intelligence/menu-money-form.util.spec.ts` (an event with no `crew` reads as an empty list; `moneyFieldsFromForm` always writes `crew`, an empty array when the list is empty; a row with an empty name is dropped).
- [auto] `cd server && npx vitest run server/test/event-crew.test.js` → all tests pass (the event schema accepts a crew row and refuses an empty name, a 61st row, a bad call time such as "25:00", and an unknown field; a staff member's write that changes `crew` is refused or ignored like any money field; an owner's write saves and reads back; an event without `crew` still validates).
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run lint:icons` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/852-1.spec.ts`: signed in as the QA account, open `/menu-intelligence/<id of a seeded event>`, in the panel "צוות באירוע" press "הוספת איש צוות" (data-testid `crew-add`), type the name "דני" in the name box (`crew-name-0`), leave it → the box shows "דני" and the panel text "משובצים 1" is shown (the spec removes the row again before it ends, without saving the event).
- [human] On the QA account: on an event with labour lines from plan 830 (for example 2 cooks and 4 waiters), add 3 waiters and 2 cooks by name. The panel shows "תפקיד: מלצר — מתוכנן 4 · משובצים 3" and a warning that one waiter is missing. Press "העברת הכמויות לעלות הצוות": the waiter line now says 3, hours and rate are as before, and the labour total drops accordingly. Save the event and reopen it: the crew is still there.
- [human] Give one person a real phone number (yours) and a call time "17:30", press their WhatsApp button: WhatsApp opens with a message naming the event, the date, their role and "17:30". Press "העתקת לוח זמנים לכולם": paste into a note and check every person with a name appears once.
- [human] Log in as a staff member and open the same event: the "צוות באירוע" panel is not shown, and the event still opens and saves its other parts as before.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page.
- [human] the list's page with no items · open the page · a message says the list is empty
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it
- [human] any form with a dropdown on a field near the bottom of the screen, and any popup with a dropdown · open the dropdown · the page or the popup scrolls down a little and the whole list shows right under the field, as wide as the field, long names wrapping; it shows at most 5 rows and scrolls inside; in a popup it floats over the content below and nothing hangs outside the popup; nothing opens above the field or to its side
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it.

## Execution Mode
- Parallel: yes — shares `menu-event.schema.ts`, `menu-event.model.ts`, `menu-money-form.util.ts`, `menu-intelligence.page.ts/.html` and `dictionary.json` with plans 830, 833 (built before this one) and with sibling wave-2 plans that add an event field (additive edits only).
- Concurrent plans: sibling wave-2 plans 843–854 that touch the event editor.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/menu-event.schema.ts
shared/schemas/money-fields.ts
src/app/core/models/menu-event.model.ts
src/app/core/utils/crew-schedule.util.ts
src/app/core/utils/crew-schedule.util.spec.ts
src/app/core/breadcrumbs.md
src/app/pages/menu-intelligence/menu-money-form.util.ts
src/app/pages/menu-intelligence/menu-money-form.util.spec.ts
src/app/pages/menu-intelligence/menu-intelligence.page.ts
src/app/pages/menu-intelligence/menu-intelligence.page.html
src/app/pages/menu-intelligence/components/event-crew-panel/**
src/app/pages/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
server/test/event-crew.test.js
public/assets/data/dictionary.json
e2e/ui/852-1.spec.ts
src/app/core/utils/event-copy.util.ts
src/app/core/utils/event-copy.util.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the crew list carries names, roles, phone numbers and call times, never pay: no per-person rate or wage field exists, and per-employee pay lines (ADR 0035) are neither read nor written. `crew` is added to `MONEY_FIELDS.menuEvents`, so only the owner (`editMoney`) can change it, a staff write of it is refused by the existing generic-route money check, and the panel is shown only where the owner-only money check says so. Staff reads of an event are unchanged by this plan (hiding money fields from a cook's read is the wave-3 plan).
- INV-4: preserves — `crew` is defined in the shared Zod schema `menu-event.schema.ts` and validated on every write by the existing generic menuEvents route; no unvalidated route is added.
- INV-2: preserves — the crew sits inside the event document of the caller's own business; the business role rates are read from the caller's own business settings; nothing crosses tenants.

## Reuse Check

- `src/app/core/utils/crew-schedule.util.ts` — family: helpers — rung: 4 — why: no helper compares a roster with labour lines or builds a per-person schedule message; `wa-link.util.ts` only builds the link from a phone and is reused inside it; `event-pricing.ts` computes money and must stay money-only. Pure functions, kept beside the other core utils.
- `src/app/pages/menu-intelligence/components/event-crew-panel/` — family: form-field — rung: 1 — why: built from existing pieces only (plain `<input>`, `app-custom-select` for the role, `app-time-field` from plan 537 for the call time, `.c-btn-ghost`, `[appTooltip]`, `[appDisabledWhy]`); the panel is a new component but no new family and no new `.c-*` class; component-local styles stay in its own `.scss`. Layout is `.c-stack` / `.c-cluster` / `.c-note` and the empty list is `app-empty-state`; the only new local classes are `.crew-panel` (the panel's inner padding and stack gap), `.crew-panel__row` (the field widths of a row) and `.crew-panel__short` (the shortage colour).
- `.crew-panel`, `.crew-panel__row`, `.crew-panel__short` — family: event-crew — rung: 1 — why: component-local classes of the crew panel only (inner padding and stack gap, the field widths of a row, the shortage colour); layout itself is `.c-stack` / `.c-cluster`, no new `.c-*` class or token.

## Adopt Check

- `src/app/core/utils/crew-schedule.util.ts` — verdict: skip — why: counting a roster against labour lines and building a message string is domain logic, no package fits.
- none — why: no npm package is added; the maths is counting and string building, the WhatsApp link is the existing `waLink`.

## Defaults

- unsaved-changes-on-leave — applies — how: `crew` is a control of the event editor's existing money form group (plan 830's pattern), so the editor's existing `canDeactivate` guard covers it.
- confirm-destructive-action — exception — why: removing a crew row on an unsaved form is undone by re-adding the row, and nothing is stored until the event is saved.
- empty-state-on-list — applies — how: an event with no crew shows the line `crew_empty` ("עוד לא שובצו אנשי צוות לאירוע") with the add button.
- hints-in-tooltips — applies — how: the call-time explanation and the "feed head-counts" explanation use `[appTooltip]`, never a browser `title`.
- house-tooltip — applies — how: every hover hint added here uses the shared tooltip directive.
- tooltip-tap-dismiss — applies — how: the shared tooltip directive already handles tap dismissal; no hint of our own.
- disabled-explains-why — applies — how: the feed button (no labour lines and no crew, or nothing to change) and the WhatsApp button (no valid phone) carry `[appDisabledWhy]` with the reason.
- row-action-icons — applies — how: the remove button of a row and the WhatsApp button are icon buttons with `aria-label` and `[appTooltip]`; icons `trash-2`, `message-circle` and `copy` are already registered in `src/app/app.config.ts`.
- one-breakpoint-set — applies — how: component styles use the project's `$break-*` breakpoints only; on a phone each crew row wraps into two lines.
- house-keyboard-focus — applies — how: every control is a real `<input>`, `<button>` or `app-custom-select`.
- app-list-container — exception — why: the crew list is a short inline editor inside the event editor, not a list page.
- house-sideways-row — exception — why: no chips or tabs row is added.
- house-scroll — exception — why: no inner scroll area is added.
- loader-centered — exception — why: nothing new loads.
- loading-and-error-states — exception — why: the panel reads the already loaded event and business; it requests nothing.
- live-summary — exception — why: the planned-versus-assigned numbers sit inside the panel and update as rows change; no separate summary.
- modal-centered — exception — why: no modal is added.
- modal-scrollable — exception — why: no modal is added.
- anchored-popup — exception — why: the only popup is the existing `app-custom-select`.
- dropdown-opens-down — applies — how: the role picker is the existing `app-custom-select`, which opens down.
- unit-dropdown-add — exception — why: roles are not units.
- leave-and-return — exception — why: no navigation to another page is added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `labourLineSchema` and `labour` in `menu-event.schema.ts` (plan 830), `LabourLine` in `menu-event.model.ts`, `BusinessSettings.labourRates` (plan 830), `startTime` and `serveTime` on the event (plan 833), `MoneyFormValue`, `createMoneyGroup`, `moneyFormFromEvent`, `moneyFieldsFromForm` in `menu-money-form.util.ts`, `MONEY_FIELDS.menuEvents`, `waLink` in `wa-link.util.ts`, `TimeFieldComponent`.

## User Stories
- As a caterer, I want to list who works an event, by name and role, so that I do not keep the crew in a notebook.
- As a caterer, I want casual waiters without an app account on the list so that the roster is complete.
- As a caterer, I want to see "planned 4 · assigned 3" per role so that I notice a missing waiter before the day.
- As a caterer, I want one press to set the labour head-counts from the crew so that the profit meter matches the people I really booked.
- As a caterer, I want to send each person their date and call time on WhatsApp so that I do not retype it.
- As an owner, I want the crew list to hold no pay so that nobody's wage is exposed on an event.
- As a staff member, I do not see the crew list or any rate.

## Functional Requirements

### Must Have (P0)
- [ ] An event holds an optional crew list of up to 60 rows. A row has an id (`crypto.randomUUID()`), a name (1–80 characters), a role (the key and name of one of the business's roles from plan 830, or empty for "no role yet"), an optional phone (up to 30 characters), an optional call time (`HH:MM` or empty), and an optional note (up to 200 characters). A row never holds a rate, pay or account id.
- [ ] `crew` is a money-class field: only the owner changes it; it is sent as an array on every save (an empty array clears the stored list, because an update merges).
- [ ] Per role the panel shows planned head-count (sum of the plan 830 labour lines of that role) and assigned head-count (crew rows with that role); a role short of people shows a warning "חסרים N", a role with more crew than planned shows "יש N מעבר לתכנון"; crew rows with a role that has no labour line show "לא מתוכנן בעלות הצוות".
- [ ] The button "העברת הכמויות לעלות הצוות" sets each labour line's head-count to the crew size of its role (only for roles that have at least one crew row; hours, rate and unit stay), and adds a labour line (hour unit, hours empty, the rate and unit from the business role) for a crew role that has no line. It never removes a line. The labour total in the pricing meter follows at once.
- [ ] Each row with a valid phone has a WhatsApp button that opens `waLink(phone, text)` with the schedule text; the panel has "העתקת לוח זמנים לכולם" that copies every row's message to the clipboard, one block per person.
- [ ] The schedule text for a person names the event, its date, their role, their call time (or the event start time from plan 833 when they have none) and the serve time when it exists; no money appears in it.
- [ ] The panel is shown only to the owner; a staff member does not see it.
- [ ] An event with no `crew` behaves exactly as today.

### Should Have (P1)
- [ ] A row's role picker lists the business's labour roles; with no roles the picker shows a hint pointing to the business settings (reuse the plan 830 key `labour_no_roles_hint`).
- [ ] Rows keep the order in which they were added.

### Nice to Have (P2)
- [ ] none — see Out of Scope.

## UI/UX Notes
- Page recipe: none — no new page and no page frame change; the editor gains one panel.
- The panel "צוות באירוע" (`data-testid="crew-panel"`) is a `c-glass-panel` section placed in `menu-intelligence.page.html` right after the logistics panel and before the pricing meter, inside the same owner-only check the pricing meter uses for money. Hebrew RTL, logical CSS only; phone numbers and times are `dir="ltr"`.
- Row (`crew-row-<i>`): name input (`crew-name-<i>`), role `app-custom-select` (`crew-role-<i>`), phone input (`crew-phone-<i>`), `app-time-field` for the call time (`crew-call-<i>`), note input, WhatsApp icon button (`crew-wa-<i>`), remove icon button (`crew-remove-<i>`). Below the rows: add button "הוספת איש צוות" (`crew-add`), the feed button (`crew-feed`), the copy button (`crew-copy`). Above the rows a one-line summary "משובצים N" (`crew-assigned`) and, per role, the planned-versus-assigned line (`crew-role-<roleKey>`).
- Dictionary keys to add (append only, same object as the plan 830 `labour*` keys): `crew_title` "צוות באירוע", `crew_add` "הוספת איש צוות", `crew_name` "שם", `crew_role` "תפקיד", `crew_phone` "טלפון", `crew_call_time` "שעת הגעה", `crew_note` "הערה", `crew_assigned` "משובצים", `crew_planned` "מתוכנן", `crew_short` "חסרים", `crew_extra` "יש מעבר לתכנון", `crew_unplanned_role` "לא מתוכנן בעלות הצוות", `crew_empty` "עוד לא שובצו אנשי צוות לאירוע", `crew_feed` "העברת הכמויות לעלות הצוות", `crew_feed_why_none` "אין אנשי צוות עם תפקיד או שהכמויות כבר תואמות", `crew_copy_all` "העתקת לוח זמנים לכולם", `crew_copied` "לוח הזמנים הועתק", `crew_wa` "שליחה בוואטסאפ", `crew_wa_why_no_phone` "הוסיפו מספר טלפון תקין", `crew_remove` "הסרה", `crew_msg_line_event` "אירוע", `crew_msg_line_date` "תאריך", `crew_msg_line_role` "תפקיד", `crew_msg_line_call` "שעת הגעה", `crew_msg_line_serve` "שעת הגשה", `crew_msg_greeting` "היי {name}, ההזמנה שלך לאירוע:".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: The shared shapes know a crew list and treat it as an owner-only field — in `menu-event.schema.ts` add `crewMemberSchema = z.strictObject({ id: z.string().min(1).max(60), name: z.string().trim().min(1).max(80), roleKey: z.string().max(60).optional(), roleName: z.string().trim().max(60).optional(), phone: z.string().trim().max(30).optional(), callTime: z.union([z.literal(''), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]).optional(), note: z.string().trim().max(200).optional() })` and `crew: z.array(crewMemberSchema).max(60).optional()` next to `labour` (comment "Plan 852 (money field): the people who work the event; a roster, never pay"). In `money-fields.ts` append `'crew'` to `menuEvents` (comment "Plan 852"). In `menu-event.model.ts` add `CrewMember` and `MenuEvent.crew?: CrewMember[]`. — `shared/schemas/entities/menu-event.schema.ts`, `shared/schemas/money-fields.ts`, `src/app/core/models/menu-event.model.ts`
- [x] A2: The crew maths and the schedule text live in one tested helper — create `src/app/core/utils/crew-schedule.util.ts` with pure functions: `crewByRole(crew, labour)` (per role key: planned = sum of labour-line counts, assigned = crew rows with that key, plus a list of crew roles without a labour line), `feedLabourFromCrew(crew, labour, roles)` (returns a new labour list per Functional Requirements; roles = the business `labourRates`; a crew role missing from `roles` is added with rate 0 and unit hour; never mutates), `crewScheduleText(member, event, t)` (builds the message from the dictionary keys, `t` = translate function; the event start time is the fallback call time) and `crewScheduleLink(member, event, t)` (`waLink(member.phone, text)`). Write `src/app/core/utils/crew-schedule.util.spec.ts` with the cases listed in the Done-when. Add one line to `src/app/core/breadcrumbs.md` and the helper to `docs/brain/inventory.md` under the helpers family (and `docs/brain/component-families.md` helpers family line). — `src/app/core/utils/crew-schedule.util.ts`, `src/app/core/utils/crew-schedule.util.spec.ts`, `src/app/core/breadcrumbs.md`, `docs/brain/inventory.md`, `docs/brain/component-families.md`
- [x] A3: The editor's money form carries the crew — in `menu-money-form.util.ts` add `crew: CrewMember[]` to `MoneyFormValue` (control `fb.control<CrewMember[]>([])`), read it in `moneyFormFromEvent` (`event.crew ?? []`), and write it in `moneyFieldsFromForm` as `crew` ALWAYS present (an empty array when empty; rows with an empty trimmed name are dropped; an empty `phone`, `callTime` or `note` is omitted except `callTime: ''`, which stays so a cleared time clears the stored one). Add the cases from the Done-when to `src/app/pages/menu-intelligence/menu-money-form.util.spec.ts`. — `src/app/pages/menu-intelligence/menu-money-form.util.ts`, `src/app/pages/menu-intelligence/menu-money-form.util.spec.ts`
- [x] A4: The crew panel lets the owner add, edit and remove people — create the component `event-crew-panel` (`.ts/.html/.scss`, OnPush, signals only, `inject()`, `input()`) with inputs `moneyForm` (the editor's money form), `event` (the live event, for name, date, times and labour), and `roles` read from `BusinessService` (`business.settings.labourRates ?? []`). Rows are edited by writing a new array into `moneyForm.controls.crew` and calling `markAsDirty()` (the plan 830 pattern for `labour`). Methods: add a row (fresh id, empty name), edit a field, remove a row (no confirm), set the role (copies the role's key and name). An empty name is shown as an invalid row (red border and `[appTooltip]` "שם חובה") and is dropped on save. — `src/app/pages/menu-intelligence/components/event-crew-panel/event-crew-panel.component.ts`, `.html`, `.scss`
- [x] A5: The panel shows planned versus assigned and feeds the labour lines — computed signals from `crewByRole`: the per-role lines with "מתוכנן N · משובצים M" and the shortage or extra warning, and the unplanned-role line. The feed button calls `feedLabourFromCrew` and writes the result into `moneyForm.controls.labour` (marks dirty); disabled with `[appDisabledWhy]` `crew_feed_why_none` when the result equals the current labour. — `src/app/pages/menu-intelligence/components/event-crew-panel/event-crew-panel.component.ts`, `.html`
- [x] A6: The panel sends each person their schedule — the WhatsApp button per row opens `crewScheduleLink(...)` in a new tab (`window.open(url, '_blank', 'noopener')`), disabled with `[appDisabledWhy]` `crew_wa_why_no_phone` when the link is null; "העתקת לוח זמנים לכולם" copies the messages of all named rows, joined by a blank line, with `navigator.clipboard.writeText`, then shows the toast `crew_copied` through `UserMsgService`; on a clipboard error it shows the existing generic error toast and copies nothing. An unsaved row is included (the text is built from the form, not the stored event). — `src/app/pages/menu-intelligence/components/event-crew-panel/event-crew-panel.component.ts`, `.html`
- [x] A7: The editor shows the panel to the owner only — in `menu-intelligence.page.ts` import `EventCrewPanelComponent`; in `menu-intelligence.page.html` after the logistics panel add `<app-event-crew-panel [moneyForm]="form_.controls.money" [event]="liveEvent_()" />` inside the same owner-only money check the pricing meter's money block uses. No change to saving: the editor already writes the money group through `moneyFieldsFromForm`. Add one line about the component to `src/app/pages/breadcrumbs.md` (the `menu-intelligence/` row) and the component to `docs/brain/inventory.md`. — `src/app/pages/menu-intelligence/menu-intelligence.page.ts`, `src/app/pages/menu-intelligence/menu-intelligence.page.html`, `src/app/pages/breadcrumbs.md`, `docs/brain/inventory.md`
- [x] A8: The server test, dictionary keys and the UI spec — append the keys listed in UI/UX Notes to `dictionary.json` (append only). Write `server/test/event-crew.test.js` as described in the Done-when (reuse the helpers of the neighbouring `server/test/event-*.test.js` files for the owner and staff sessions). Write `e2e/ui/852-1.spec.ts` (sign in with `signInQa`, a seeded event from `pnpm run seed:qa`, save a screenshot; the spec adds and removes the row without saving the event so no seed data changes). Run `pnpm run build`, `pnpm run test:ci`, `pnpm run test:server`, `pnpm run lint:icons` and the spec against the slot. — `public/assets/data/dictionary.json`, `server/test/event-crew.test.js`, `e2e/ui/852-1.spec.ts`

## Technical Considerations
- Dependencies: plan 830 (`labour` lines, `LabourLine`, `settings.labourRates`, the money-form `labour` control) and plan 833 (`startTime`, `serveTime`, `app-time-field` in the editor). The crew panel only reads labour and writes labour through the money form; the profit maths in `event-pricing.ts` is not touched, so cost stays computed in one place (C-PRICING).
- New files needed: `src/app/core/utils/crew-schedule.util.ts` and its spec, `src/app/pages/menu-intelligence/components/event-crew-panel/*` (ts, html, scss), `server/test/event-crew.test.js`, `e2e/ui/852-1.spec.ts`.
- Model changes: `CrewMember`, `MenuEvent.crew`.
- Backend / API: none new. The crew is stored on the event through the existing generic menuEvents write; the server validates it with the shared schema.
- Auth and validation: owner only for `crew` (money field + `editMoney`); the Zod shape bounds sizes (60 rows, name 80, phone 30, note 200, call time `HH:MM`).
- Security surface: a phone number is personal data of a third party, stored in the owner's own business event only; it is never logged (the crew list is not written to logs) and never leaves the app except when the owner presses the WhatsApp or copy button. No secret, no new input channel, no pay data.
- Data / migration: none. Old events have no `crew` and read as an empty list; nothing is backfilled.
- Project checks: translation via `translatePipe` and `dictionary.json` (append only); logical CSS properties; `ng build` passes before commit; signals only; `inject()`; `input()`; no `any`; single quotes and no semicolons in `.ts`; double quotes in `.html`; the component follows `.claude/skills/angularComponentStructure/SKILL.md`; icons verified with `pnpm run lint:icons`.
- Shared files with other plans: `menu-event.schema.ts`, `menu-event.model.ts`, `menu-money-form.util.ts`, `menu-intelligence.page.ts/.html` and `dictionary.json` with 830 and 833 (built before this one, additive lines in different places) and possibly with sibling wave-2 plans adding event fields; a rebase conflict is resolved by keeping both.

## Out of Scope
- Per-person pay, hourly wage per person, or a payroll: stays owner-only elsewhere (ADR 0035); the labour cost stays role rates only (Human decision 2026-12-03).
- Linking a crew row to a member account or inviting a person through the app: follow-up; a crew row is plain text so casual staff without accounts fit.
- A "my shifts" screen for staff, a staff-facing schedule page or push notifications: wave 3 together with hiding money from cooks.
- Hiding the crew list from a staff member's API read of the event (the panel is hidden and writes are blocked; read-side field hiding is the wave-3 plan).
- Per-person hours or a shift start and end per person, availability, double-booking of one person across events, and a shifts calendar: follow-up (needs the timeline plan K-02).
- Sending email or SMS directly from the app: the owner sends through WhatsApp or pastes the copied text.
- Seeding crew into `pnpm run seed:qa` data.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 2 (catering). Source: audit-K.md K-03. Decisions: Human 2026-12-01 / 2026-12-03.
- behaviour: the crew list is a roster only (no pay); cost keeps coming from the plan 830 role-rate lines, and one button copies head-counts into those lines. Reason: role rates are the Human's decision, and a second cost source would double count.
- behaviour: the crew is owner-only to see and edit in the editor (a money-class field), because the audit's privacy question is open and names plus phone numbers of casual staff are personal data; read-side hiding for cooks is wave 3.
- behaviour: a crew row is free text (no account link); the schedule goes out through WhatsApp or copy, not through the app's own messaging.
- behaviour: the feed never removes a labour line and never touches hours, rate or unit of an existing line.

### Build — round 2 (fresh builder, from the base; run pilot-w2cat)
- Step 0: `scope-check --drift` → REALITY: drift, one commit 6c94cba2 (plan 821, menu paper hit areas: page .html/.scss only) → ok; every symbol of Step 0 present.
- Ask 852-1 answered (advisor): `crew` added to `OCCURRENCE_FIELDS` in `event-copy.util.ts`; spec case "a copy and a template never carry the crew".
- A1 → `crewMemberSchema` + `crew` (max 60) in `menu-event.schema.ts`; `'crew'` in `MONEY_FIELDS.menuEvents`; `CrewMember`, `MenuEvent.crew`.
- A2 → `crew-schedule.util.ts` (+ `crewScheduleAll` for the copy button) and its spec; `core/breadcrumbs.md` row; helpers line in `component-families.md`. `node scripts/inventory.mjs` → written, no change (the generated file carries no per-helper lines).
- A3 → `crew` control, read and always written; nameless rows dropped; empty phone / note / role left out; `callTime: ''` kept.
- A4–A6 → `event-crew-panel` component. Buttons with a reason use `[appDisabledWhy]` (+ `[disabledWhyTip]` for the ordinary hint, one tooltip per element); copy failure shows the existing `logistics_copy_failed` ("ההעתקה נכשלה").
- A7 → panel after the logistics / timeline / dietary panels, before the pricing meter, under `crewShown_` (`!isStaff_ && can('editMoney')`); shown on a new unsaved event too.
- A8 → dictionary keys (plan list + `crew_name_required`, `crew_call_time_hint`, `crew_feed_hint`, `crew_full_why` for the hints the Defaults ask for); `server/test/event-crew.test.js`; `e2e/ui/852-1.spec.ts` written, not run (no app in the worktree).
- Done-when server command as written (`cd server && npx vitest run server/test/event-crew.test.js`) → "No test files found" (the path repeats `server/`); `cd server && npx vitest run test/event-crew.test.js` → exit 0, 17 passed.
- `pnpm run build` → 0 · `pnpm run lint` → 0 (0 errors) · `pnpm run lint:icons` → 0 · `pnpm run test:ci` → TOTAL: 4640 SUCCESS.
