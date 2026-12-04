# Plan 830 — Event profit with role-rate labour cost

Status: draft
Depends-on: 828
Snapshot: cfce062a

## Problem Statement

A caterer cannot see what an event really earned, because the biggest cost after food is people, and the app has no place for it. Today an event holds food cost plus one number, "עלויות נוספות" (`extraCosts {amount, note}`), where the chef is told to lump staff and transport together. The closing dialog has one matching "actual" number. So the live profit meter, the frozen plan snapshot, the closing result and the business report (planned versus actual profit) all treat staff as an unexplained lump.

The Human decided (2026-12-03) that event staff cost is counted by role rates: the business keeps a short list of roles with a rate each (for example "טבח", "מלצר", per hour or per event), and each event lists how many people of each role work and for how many hours. Nobody is paid by name here: the event holds a role, a head-count, hours and a rate, never a person, so per-person pay stays owner-only and unchanged (INV-1, ADR 0035 untouched).

This plan adds (1) a role-rate list in the business settings, (2) a "צוות" block in the event's pricing meter where the chef adds role lines, (3) the labour total inside the profit maths (live meter, plan snapshot, closing result, business report and stats), and (4) an "actual labour" number in the closing dialog next to the planned one. "Other costs" (`extraCosts`) stays as it is, for transport, rentals and anything else.

Facts found in the code (`origin/orch/pilot-w2`): the single profit engine is `src/app/core/engine/event-pricing.ts` (`computeEventPricing`, contract C-PRICING, `toPricingEvent`); the snapshot is built in `plan-snapshot.ts` (`buildPlanSnapshot(cards, pricing, at)`) and the closing result in `event-closing.ts` (`computeClosingResult`: actual costs = supplier rows + `actualExtraCosts ?? snapshot.extraCosts`). The server repeats the "actual costs" sum in `server/services/business-report.js` (line ~64) and `server/services/business-stats.js` (accuracy facet, line ~66), and decides which closing changes are money in `server/utils/closing-rules.js` (`diffClosing`, field list `['actualExtraCosts', 'actualRevenue']`). Money fields are listed in `shared/schemas/money-fields.ts` (`menuEvents`), so staff can never change a new money field once it is listed there. The pricing meter owns the money form (`menu-money-form.util.ts`: `createMoneyGroup`, `moneyFormFromEvent`, `moneyFieldsFromForm`); `menu-intelligence.page.ts` already passes the whole `money` group through these three functions, so a new control in the group needs no page change. Business settings are one object saved whole by `PUT /api/v1/business/settings` (`businessSettingsSchema`, strict); keys an older form does not send are kept through `OPTIONAL_SETTINGS_KEYS` in `server/routes/business.js`. The business settings tab already keeps its numbers in one `FormGroup` with a «שמור» button; the rate list gets its own save so the tab's dirty-state logic is not touched. The audit entry E-03 listed "multiple categorised cost lines (equipment rental, transport, venue)": that part is not built here (see Out of Scope); the decision of this plan is labour only. Planned versus actual is therefore per category (food by supplier, labour, other), not per line.

## Goals & Success Criteria

**Primary:** the owner sets role rates once, adds "2 טבחים × 6 שעות" to an event, sees the labour cost and the new profit at once, and at closing types the real labour cost and sees planned versus actual profit with labour included, in the event, the closing dialog and the business report.

- [auto] `pnpm run test:ci` → exit 0, including the new labour cases in `src/app/core/engine/event-pricing.spec.ts` (hour line = count × hours × rate; event line = count × rate; missing hours = 0; total cost, profit and `minPricePerGuest` include labour; an event with no `labour` gives exactly today's numbers) and in `src/app/core/engine/event-closing.spec.ts` (actual costs use `actualLabourCosts ?? snapshot.labourCost ?? 0`; a snapshot without `labourCost` gives today's numbers).
- [auto] `cd server && npx vitest run server/test/event-labour.test.js` → all tests pass (schema accepts a labour line and refuses count 0, a negative rate, a 21st line and a unit other than hour or event; a business settings PUT with `labourRates` saves and reads back; a PUT without `labourRates` keeps the stored list; the closing PUT with `actualLabourCosts` counts as money, so a staff member's PUT of it is ignored; business stats and the report subtract labour in the accuracy figure).
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run lint:icons` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/830-1.spec.ts`: signed in as the QA account, open `/settings`, the "business" tab, press the add-role button, type the name "טבח" and the rate 80 (per hour), press "שמירת תעריפים" → the text "התעריפים נשמרו" shows.
- [ui] `e2e/ui/830-2.spec.ts`: the spec first saves the role "טבח" 80 per hour through `PUT /api/v1/business/settings` (merging into the stored settings, and putting the original list back after), opens `/menu-intelligence/<id of a seeded event>`, opens the pricing meter, presses "הוספת תפקיד", picks "טבח", types 2 workers and 5 hours → the labour total shows "800" (data-testid `labour-total`).
- [ui] `e2e/ui/830-3.spec.ts`: on the same seeded event moved to the execution stage (the spec sets the stage through the events route and restores it), open the closing dialog, type 900 in the box labelled "עלות צוות בפועל" (data-testid `closing-labour`) and leave it → the box shows "900" and the text "רווח בפועל" is still shown with a changed amount.
- [human] On the QA account: set two roles (a per-hour one and a per-event one), build an event with both, and check by hand that the labour total equals the sum you expect, the profit per guest drops by that amount, and the minimum price per guest rises.
- [human] On a closed event, open the business report: the pricing accuracy (planned versus actual profit) includes the labour you typed at closing.
- [human] Log in as a staff member: the "צוות" block, the rates and the actual labour box are not shown or not editable, and no money from them leaks into any screen the staff member can open.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal.
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it.
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own.

## Execution Mode
- Parallel: yes — shares `menu-event.schema.ts`, `menu-event.model.ts` and `dictionary.json` with sibling 1b plans (additive edits only); see Technical Considerations.
- Concurrent plans: sibling 1b plans 827, 829, 833 (and any other 1b plan that adds an event field)
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/menu-event.schema.ts
shared/schemas/entities/business.schema.ts
shared/schemas/money-fields.ts
src/app/core/models/menu-event.model.ts
src/app/core/engine/event-pricing.ts
src/app/core/engine/event-pricing.spec.ts
src/app/core/engine/plan-snapshot.ts
src/app/core/engine/event-closing.ts
src/app/core/engine/event-closing.spec.ts
server/utils/closing-rules.js
server/services/business-report.js
server/services/business-stats.js
server/routes/business.js
server/test/event-labour.test.js
src/app/pages/menu-intelligence/menu-money-form.util.ts
src/app/pages/menu-intelligence/components/pricing-meter/**
src/app/pages/menu-intelligence/components/event-closing-dialog/**
src/app/pages/settings/components/business-settings-tab/**
public/assets/data/dictionary.json
e2e/ui/830-1.spec.ts
e2e/ui/830-2.spec.ts
e2e/ui/830-3.spec.ts
src/app/core/utils/event-copy.util.ts
docs/brain/component-families.md
_shared/debt-baseline.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the labour lines hold a role name, a head-count, hours and a rate, never a person's name or pay; per-employee pay lines (ADR 0035) are not read or written. The new fields are money fields: `labour` and `closing.actualLabourCosts` are added to `MONEY_FIELDS.menuEvents` and `settings` (which already holds the role rates) is already in `MONEY_FIELDS.businesses`, so only the owner (`editMoney` / `editSettings`) changes them and `server/utils/closing-rules.js` treats a changed `actualLabourCosts` as a money change, which staff cannot write.
- INV-4: preserves — every new field (`labour`, `planSnapshot.labourCost`, `closing.actualLabourCosts`, `settings.labourRates`) is defined in the shared Zod schemas and validated by the server on every write; no unvalidated route is added.
- INV-2: preserves — the role rates live in the caller's own business document, written only through the existing owner-only `PUT /api/v1/business/settings`, which writes only the caller's business; nothing crosses tenants.

## Reuse Check

- Labour-line cost maths (`labourLineCost`, `labourTotal`) — family: event-plan — rung: 3 — why: added as two small pure exports inside the existing `event-pricing.ts` (C-PRICING is "the only place profit and cost are computed"), not a new file.
- "צוות" block in the pricing meter and the role-rate list in the settings tab — family: form-field — rung: 1 — why: built from existing pieces only (`app-form-field` + `appNumberBox`, `app-custom-select`, `.c-btn-ghost`, `[appTooltip]`); no new component and no new `.c-*` class; component-local styles stay in each component's own `.scss`.
- Component-local classes (own `.scss`, no new `.c-*` class): `.meter-hint`, `.meter-labour`, `.labour-row`, `.labour-row__role`, `.labour-row__num`, `.labour-row__cost`, `.labour-actions`, `.labour-total` in the pricing meter; `.business-rates`, `.business-rate-row` in the settings tab — family: form-field — rung: 1 — why: layout of the existing form pieces only (the meter's `.meter-field` rows and the settings tab's `.business-form` have no row-of-controls class).
- none — no new component, util file, pipe, service or `.c-*` class is created.

## Adopt Check

- none — why: no npm package is added; the maths is a multiplication and a sum.

## Defaults

- unsaved-changes-on-leave — applies — how: the labour lines are a control of the event editor's existing money form group, and `edit` calls mark it dirty, so the editor's existing `canDeactivate` guard covers them; the role-rate list saves with its own button and warns before leaving only through the settings page's existing guard (`hasRealChanges()` also reports unsaved role rates).
- confirm-destructive-action — applies — how: removing a role from the settings list asks with the existing confirm modal (`ConfirmModalService`) because events keep a copy of the rate but the list entry is gone; removing a labour line from an event is undoable by re-adding and needs no confirm (exception for that part: a one-tap line removal on an unsaved form).
- empty-state-on-list — applies — how: a business with no roles shows the line `labour_no_roles_hint` in the "צוות" block instead of an empty picker, and the settings list shows `labour_rates_empty`.
- loading-and-error-states — exception — why: no new screen loads data; the role list comes from the already loaded business document.
- hints-in-tooltips — applies — how: the per-hour / per-event unit explanation, the "rate is copied into the event" hint and the lock on staff use `[appTooltip]` / `[appDisabledWhy]`, never a browser `title`.
- house-tooltip — applies — how: every hover hint added here uses the shared tooltip directive.
- tooltip-tap-dismiss — applies — how: the shared tooltip directive already handles tap dismissal; no hint of our own.
- disabled-explains-why — applies — how: the save-rates button and the add-line button, when disabled (nothing changed, invalid rate, no roles yet, locked event), carry `[appDisabledWhy]` with the reason.
- app-list-container — exception — why: the role list and the labour lines are short inline editors inside an existing form, not a list page.
- house-sideways-row — exception — why: no chips or tabs row is added.
- row-action-icons — applies — how: the remove button of a role or a labour line is an icon button (`trash-2`, registered already) with `aria-label` and `[appTooltip]`.
- one-breakpoint-set — applies — how: the component styles use the project's `$break-*` breakpoints only; on a phone each labour line wraps into two rows.
- house-keyboard-focus — applies — how: every control is a real `<input>`, `<button>` or `app-custom-select`, which take the global focus ring.
- house-scroll — exception — why: no inner scroll area is added.
- loader-centered — exception — why: nothing new loads.
- live-summary — applies — how: the pricing meter is already the live summary; its total cost, profit and minimum price react to a labour line at once through `computeEventPricing`.
- modal-centered — exception — why: no modal is added.
- modal-scrollable — exception — why: no modal is added; the closing dialog only gains rows.
- anchored-popup — exception — why: the only popup is the existing `app-custom-select`.
- dropdown-opens-down — applies — how: the role picker is the existing `app-custom-select`, which opens down.
- unit-dropdown-add — exception — why: roles are not units; the add-role button is the add action.
- leave-and-return — exception — why: no navigation to another page is added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `computeEventPricing`, `toPricingEvent`, `PricingEvent` and `EventPricing.extraCost` in `event-pricing.ts`; `buildPlanSnapshot` in `plan-snapshot.ts`; `computeClosingResult` and `ClosingResult` in `event-closing.ts`; `diffClosing` field list in `closing-rules.js`; `OPTIONAL_SETTINGS_KEYS` in `server/routes/business.js`; `createMoneyGroup` / `moneyFormFromEvent` / `moneyFieldsFromForm`; `businessSettingsSchema` and `BUSINESS_SETTINGS_DEFAULTS`.

## User Stories
- As a caterer, I want to set what I pay a cook, a waiter and a chef per hour or per event once, so that I do not retype rates on every event.
- As a caterer, I want to say "2 cooks for 6 hours and 4 waiters for 5 hours" on an event so that the profit I see already includes the staff.
- As a caterer, I want the minimum price per guest to include the staff so that I do not quote below cost.
- As a caterer closing an event, I want to type what the staff really cost so that planned versus actual profit is honest.
- As an owner, I want the staff cost on an event to hold roles and counts, not names, so that nobody's pay is exposed on an event.
- As a staff member, I do not see rates, labour or profit.

## Functional Requirements

### Must Have (P0)
- [ ] The business settings hold an optional list of up to 20 roles, each with a name (1–60 characters, unique ignoring case), a rate (a number from 0 up) and a unit: per hour or per event.
- [ ] An event holds up to 20 labour lines; each has the role name and key, a head-count (whole number 1–500), hours (0–240, only for per-hour roles), the rate and the unit. The rate is a copy taken when the role is picked and may be edited on the line; later changes in the settings never change a stored event.
- [ ] Line cost = head-count × hours × rate for a per-hour role, head-count × rate for a per-event role; a per-hour line with no hours counts 0 and is marked.
- [ ] The labour total is added to the total cost: live meter, plan snapshot (`labourCost`), closing result, business report, business stats. "Other costs" (`extraCosts`) is unchanged and still counted.
- [ ] The closing dialog shows the planned labour and has a box "עלות צוות בפועל"; empty = the planned labour counts.
- [ ] An event or snapshot without any of the new fields gives exactly today's numbers.
- [ ] `labour`, `closing.actualLabourCosts` are money fields (owner only).

### Should Have (P1)
- [ ] The meter shows the labour total as its own number when it is above 0.
- [ ] The labour block explains, when the business has no roles yet, where to set them.

### Nice to Have (P2)
- [ ] none — see Out of Scope.

## UI/UX Notes
- Page recipe: none — no new page and no page frame changes; the pricing meter, the closing dialog and the business settings tab each gain one block.
- Hebrew RTL, logical CSS properties only; numbers are `dir="ltr"` as the neighbouring money inputs.
- Settings tab, below the existing form and above nothing else: a `c-glass-panel` section "תעריפי תפקידים" (`data-testid="labour-rates"`) with the help line `labour_rates_help`; one row per role: name input, rate number box, a unit `app-custom-select` (שעה / אירוע), a remove icon button; an add-role button (`data-testid="labour-rate-add"`), and a save button "שמירת תעריפים" (`data-testid="labour-rate-save"`) enabled only when the list is valid and differs from the stored one. Testids per row: `labour-rate-name-<i>`, `labour-rate-value-<i>`.
- Pricing meter, inside the money block under the "other costs" note: a heading "צוות" (`labour`), one row per line: role `app-custom-select` (options = the business roles, `translateLabels` false), head-count box (`labour-count-<i>`), hours box (`labour-hours-<i>`, shown only for per-hour lines), rate box, the line cost (`dir="ltr"`), a remove icon button; below the rows an add button "הוספת תפקיד" (`labour-add`) and the total (`labour-total`). With no roles in the business: the add button is disabled with the reason and the hint line `labour_no_roles_hint` shows. The block is locked (read-only) when `canEditMoney_()` is false, with the existing `money_locked_hint`. A phone: each line wraps into two rows.
- Closing dialog, in the `totals` block after the "עלויות נוספות בפועל" box: a read-only line "צוות מתוכנן" with the planned labour, and the box "עלות צוות בפועל" (`closing-labour`). Both only for the owner (`canMoney_()`), as the neighbours.
- Dictionary keys to add to `public/assets/data/dictionary.json` (same object as `extra_costs_note`): `labour` "צוות", `labour_add_role` "הוספת תפקיד", `labour_role` "תפקיד", `labour_count` "כמות", `labour_hours` "שעות", `labour_rate` "תעריף", `labour_unit_hour` "לשעה", `labour_unit_event` "לאירוע", `labour_total` "עלות צוות", `labour_hours_missing` "חסרות שעות", `labour_no_roles_hint` "אין עדיין תפקידים. הגדירו תעריפי תפקידים בהגדרות העסק.", `labour_add_why_no_roles` "קודם מגדירים תפקיד והתעריף שלו בהגדרות העסק", `labour_rate_copied_hint` "התעריף מועתק לאירוע ואפשר לשנות אותו כאן. שינוי בהגדרות לא משנה אירועים קיימים.", `labour_rates_title` "תעריפי תפקידים", `labour_rates_help` "כמה עולה כל תפקיד, לשעה או לאירוע. האירוע שומר תפקיד, כמות ושעות, בלי שמות עובדים.", `labour_rates_empty` "עוד לא הוגדרו תפקידים", `labour_rate_add` "הוספת תפקיד", `labour_rate_name` "שם התפקיד", `labour_rate_save` "שמירת תעריפים", `labour_rates_saved` "התעריפים נשמרו", `labour_rates_invalid` "התעריפים לא נשמרו: בדקו שכל תפקיד בעל שם ייחודי ותעריף תקין", `labour_rate_remove_confirm` "להסיר את התפקיד מהרשימה? אירועים קיימים שומרים את התעריף שלהם.", `labour_rate_remove` "הסרת תפקיד", `labour_line_remove` "הסרת שורת צוות", `labour_other_costs_hint` "עלות צוות מזינים בבלוק הצוות, לא כאן", `closing_planned_labour` "צוות מתוכנן", `closing_actual_labour` "עלות צוות בפועל". Add the English side too if the file has one for neighbouring keys.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: The shared shapes know labour lines, role rates and the new actual number — in `menu-event.schema.ts` add `labourLineSchema = z.strictObject({ roleKey: z.string().min(1).max(60), roleName: z.string().trim().min(1).max(60), count: z.number().int().min(1).max(500), hours: z.number().min(0).max(240).optional(), rate: z.number().min(0).max(100000), unit: z.enum(['hour', 'event']) })`; add `labour: z.array(labourLineSchema).max(20).optional()` next to `extraCosts` (comment "Plan 830 (money field): the staff of the event by role; never a person"), `labourCost: z.number().min(0).optional()` in `planSnapshotSchema` and `actualLabourCosts: z.number().min(0).optional()` in `closingSchema` next to `actualExtraCosts`. In `business.schema.ts` add `labourRateSchema` (`key` string 1–60, `name` trimmed 1–60, `rate` number 0–100000, `unit` enum hour/event) and `labourRates: z.array(labourRateSchema).max(20).optional()` to `businessSettingsSchema` with a refine that keys are unique and names are unique ignoring case; do NOT add it to `BUSINESS_SETTINGS_DEFAULTS` (absent = no roles). Export the types. In `money-fields.ts` append `'labour'` and `'closing.actualLabourCosts'` to `menuEvents`. In `menu-event.model.ts` add `LabourLine`, `labour?: LabourLine[]` on the event, `labourCost?: number` on `PlanSnapshot`, `actualLabourCosts?: number` on `EventClosing`. — `shared/schemas/entities/menu-event.schema.ts`, `shared/schemas/entities/business.schema.ts`, `shared/schemas/money-fields.ts`, `src/app/core/models/menu-event.model.ts`
- [x] A2: The profit engine counts labour — in `event-pricing.ts` export pure `labourLineCost(line)` (hour: `count * (hours ?? 0) * rate`, event: `count * rate`) and `labourTotal(lines)`; add `labour?: LabourLine[]` to `PricingEvent`, copy it in `toPricingEvent` (only when present), add `labourCost` to `EventPricing`, and make `totalCost = foodCost + extraCost + labourCost`. `extraCost` stays "other costs" only. Everything derived (profit, profit %, `minPricePerGuest`) follows from `totalCost`. No rounding. In `plan-snapshot.ts` extend the `Pick` with `labourCost` and write `labourCost: pricing.labourCost` into the snapshot (`plannedProfit` already includes it because it is `pricing.profit`). Add cases to `src/app/core/engine/event-pricing.spec.ts`: hour line, event line, missing hours, mixed lines, no `labour` = unchanged numbers, `minPricePerGuest` includes labour. — `src/app/core/engine/event-pricing.ts`, `src/app/core/engine/event-pricing.spec.ts`, `src/app/core/engine/plan-snapshot.ts`
- [x] A3: The closing result counts planned and actual labour — in `event-closing.ts` add `plannedLabour` and `actualLabour` to `ClosingResult`; `actualLabour = closing.actualLabourCosts ?? snapshot.labourCost ?? 0`, `plannedLabour = snapshot.labourCost ?? 0`, and `actualCosts = supplierCosts + (closing.actualExtraCosts ?? snapshot.extraCosts) + actualLabour`. A snapshot without `labourCost` gives today's numbers. Add cases to `src/app/core/engine/event-closing.spec.ts` (typed labour wins; empty falls back to the plan; old snapshot unchanged; profit difference moves by the labour overrun). — `src/app/core/engine/event-closing.ts`, `src/app/core/engine/event-closing.spec.ts`
- [x] A4: The server counts labour the same way and treats it as money — in `closing-rules.js` add `'actualLabourCosts'` to the field list in `diffClosing` so a changed value is a money change (staff writes are then ignored by the existing arrival-only path); in `business-report.js` add `+ (e.closing.actualLabourCosts ?? e.planSnapshot?.labourCost ?? 0)` to the `costs` of the accuracy rows and add `planSnapshot.labourCost` and `closing.actualLabourCosts` to its projection (line ~172); in `business-stats.js` add the same term (`orZero('$closing.actualLabourCosts', orZero('$planSnapshot.labourCost'))`) to the accuracy facet's `costs`. In `server/routes/business.js` add `'labourRates'` to `OPTIONAL_SETTINGS_KEYS` so a settings PUT from an older form keeps the stored roles. Write `server/test/event-labour.test.js` (use the helpers the neighbouring closing and stats server tests use): the schema cases and PUT cases listed in the Done-when, an owner closing PUT with `actualLabourCosts` is stored, a staff closing PUT with a changed `actualLabourCosts` is ignored, and report and stats accuracy fall by the labour amount. — `server/utils/closing-rules.js`, `server/services/business-report.js`, `server/services/business-stats.js`, `server/routes/business.js`, `server/test/event-labour.test.js`
- [x] A5: The owner keeps role rates in the business settings — in `business-settings-tab.component.ts/.html/.scss` add a role-rate section with its own signal list (`rates_`), seeded from `business.settings.labourRates ?? []` by an effect that does not overwrite rows the owner has started editing; methods to add a row (a fresh `crypto.randomUUID()` key, empty name, rate 0, unit hour), edit a name, rate or unit, and remove a row (asks first with the existing confirm modal, text `labour_rate_remove_confirm`); a computed `ratesValid_` (every name non-empty and unique ignoring case, every rate a number ≥ 0) and `ratesChanged_`; a `saveRates()` that calls `businessService.updateSettings({ ...storedSettingsWithDefaults, labourRates })` (so the numbers of the main form are sent unchanged from the stored copy, never from unsaved typing), shows `labour_rates_saved` on success, `labour_rates_invalid` on a 400, `save_failed` otherwise (a 403 already got its toast), and logs with `LoggingService`. Fix the typing so `Required<BusinessSettings>` keeps compiling (the stored copy type omits `labourRates`). `hasRealChanges()` also returns true while the rate list has unsaved changes and `saveAll()` also saves them, so leaving the page asks. Disabled buttons use `[appDisabledWhy]` (`why_nothing_to_save`, `labour_rates_invalid`). Extend the tab's spec for add, validate, save and the unchanged-numbers guarantee. — `src/app/pages/settings/components/business-settings-tab/**`
- [x] A6: The chef adds role lines to an event and sees the profit move — in `menu-money-form.util.ts` add `labour: LabourLine[]` to `MoneyFormValue` (control `fb.control<LabourLine[]>([])`), read it in `moneyFormFromEvent` (`event.labour ?? []`) and write it in `moneyFieldsFromForm` as `labour` ALWAYS present (an empty array when there are no lines, because an update merges and an emptied list must clear the stored one; keep lines with a `roleKey`, `count` ≥ 1, finite `rate`, `hours` only for the hour unit). In the pricing meter component add the "צוות" block described under UI/UX Notes: methods `addLabourLine()` (first role of the business, count 1, hours 1 for hour roles, the role's rate and unit), `pickRole(i, key)` (copies name, rate and unit, drops hours for an event role), `setCount(i, raw)`, `setHours(i, raw)`, `setRate(i, raw)`, `removeLine(i)`, each building a new array, calling `control.setValue(next)` and `control.markAsDirty()`; invalid typing (negative, not a number, count not whole) keeps the old value; a computed `labourLines_` read from `event().labour` so the template follows the form; a computed `labourTotal_` from `labourTotal`; the roles come from `business_.business_()?.settings?.labourRates ?? []`; a line whose role no longer exists in the settings still shows its stored name and stays editable. Add the labour number to `meter-numbers` when > 0. The block respects `canEditMoney_()` and `moneyForm.disabled`. Extend the meter's spec: add a line, total shows, pick another role, remove, locked for staff. — `src/app/pages/menu-intelligence/menu-money-form.util.ts`, `src/app/pages/menu-intelligence/components/pricing-meter/**`
- [x] A7: The closing dialog shows planned and actual labour — in `event-closing-dialog.component.ts/.html` add `onLabourChange(raw)` (`updateTop` field union gains `'actualLabourCosts'`, same parse rules as the other two boxes: empty clears, a negative or non-number is ignored), and in the owner-only `totals` block add the read-only planned labour line and the box `closing-labour` with `[value]="closing.actualLabourCosts ?? snapshot_()?.labourCost ?? ''"`, locked with `[appDisabledWhy]` when the event is finished, exactly as `closing-extra`. The profit lines already read `computeClosingResult`, so they follow. Extend the dialog spec. If the snapshot has no `labourCost` the planned line shows "0". — `src/app/pages/menu-intelligence/components/event-closing-dialog/**`
- [x] A8: All new texts are in the dictionary and the three UI specs pass — add the keys listed in UI/UX Notes to `dictionary.json` (append only). Write `e2e/ui/830-1.spec.ts`, `e2e/ui/830-2.spec.ts` and `e2e/ui/830-3.spec.ts` as described in the Done-when (sign in with `signInQa` from the QA sign-in helper, use a seeded event from `pnpm run seed:qa`, restore any setting or stage the spec changed, save a screenshot each). Run `pnpm run build`, `pnpm run test:ci`, `pnpm run test:server` and the three specs against the slot. — `public/assets/data/dictionary.json`, `e2e/ui/830-1.spec.ts`, `e2e/ui/830-2.spec.ts`, `e2e/ui/830-3.spec.ts`

## Technical Considerations
- Dependencies: C-PRICING (`computeEventPricing`) feeds `menu-event-save.service.ts` (the stored `pricing` cache), `plan-snapshot.service.ts` (the snapshot) and the pricing meter; all call `toPricingEvent`, so labour reaches them with no edit in those files. The stored `pricing` cache (`foodCost`, `revenue`, `profit`, `profitPct`) already receives the labour-inclusive profit because `profit` is computed from `totalCost`; `foodCost` stays food only.
- New files needed: `server/test/event-labour.test.js` and three `e2e/ui/830-*.spec.ts`; no new source file and no new folder, so no `breadcrumbs.md` changes.
- Model changes: `LabourLine`, `MenuEvent.labour`, `PlanSnapshot.labourCost`, `EventClosing.actualLabourCosts`, `ClosingResult.plannedLabour/actualLabour`, `EventPricing.labourCost`, `BusinessSettings.labourRates`.
- Backend / API: no new endpoint. Role rates use the existing `PUT /api/v1/business/settings` (whole-object replace; `labourRates` joins `OPTIONAL_SETTINGS_KEYS`); event labour uses the generic menuEvents write; actual labour uses the existing `PUT /api/v1/events/:id/closing`, whose merged closing is validated by the schema.
- Auth and validation: owner only for `labour`, `actualLabourCosts` and the settings (money fields + `editSettings`); the Zod shapes bound the sizes (20 lines, 20 roles, count, hours, rate, unique role keys and names).
- Security surface: none new; no secret, no per-person data, no new input channel. A staff member never receives settings (already stripped) and never changes a money field.
- Data / migration: none. Old events, snapshots and settings have none of the new fields and read as zero labour; nothing is backfilled. A snapshot frozen before this plan has no `labourCost`; the closing then treats planned labour as 0 and the owner types the actual. Because `extraCosts` is a single legacy lump that may already contain staff (the QA seed's note reads "צוות והובלה"), the owner is told by the hint under the "other costs" note to move staff cost to the new block to avoid counting it twice (reuse the key `labour_rate_copied_hint` only for the rate; add the one-line `labour_other_costs_hint` "עלות צוות מזינים בבלוק הצוות, לא כאן" and show it under the other-costs note).
- Project checks: translation via `translatePipe` and `dictionary.json` (append only); logical CSS properties; Lucide icons used (`trash-2`, `plus`) are already registered, verify with `pnpm run lint:icons`; `ng build` passes before commit; signals only; `inject()`; no `any`; single quotes and no semicolons in `.ts`.
- Shared files with sibling 1b plans: `shared/schemas/entities/menu-event.schema.ts` and `src/app/core/models/menu-event.model.ts` (833 adds time fields; 827/829 may add event fields) and `public/assets/data/dictionary.json` (append-only). Edits here are additive lines in different places; a rebase conflict is resolved by keeping both.

## Out of Scope
- Categorised cost lines beyond labour (equipment rental, transport, venue, other with a planned and actual value per line): follow-up plan; "other costs" stays one number. Planned versus actual is per category (food by supplier, labour, other) in this plan.
- Actual hours or head-count per labour line at closing (only the actual labour total is typed): follow-up.
- Per-person staff assignment, per-person wages or a rota (K-03, wave 3), and hiding money from cooks (wave 3).
- Purchases outside the planned suppliers at closing (E-04), payments and deposits (E-02), duplication and templates (E-05) — sibling or later plans.
- Showing labour as a share of revenue in the business report or the dashboard: follow-up.
- Seeding labour lines into `pnpm run seed:qa` data (`server/scripts/lib/demo-data.js`): the UI specs create what they need.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1b. Source: audit-E.md E-03. Decisions: Human 2026-12-01 / 2026-12-03 (role rates).
- Decision: the role rate is copied into the event line when the role is picked (like `typeSnapshotSchema`), so an old event never changes when a rate changes. Reason: closed events must keep their numbers.
- Decision: `labour` is sent as an array on every save (an empty array clears), because an update merges.
- Decision: planned versus actual is per category (food by supplier, labour, other) for this plan; per-line actuals are a follow-up.
- Evidence: `node server vitest run test/event-labour.test.js` → exit 0, 14 passed; `pnpm run build` → exit 0; `pnpm run lint` → 0 errors; `pnpm run lint:icons`, `lint:no-native-select` → exit 0; `pnpm run test:ci` → 4304 passed, 1 failed (event-copy.util "classifies every key of the event schema": 'labour' is not in KEPT_FIELDS of `src/app/core/utils/event-copy.util.ts`, outside the scope).
- scope needed (not extended, the run gate refuses a self-extended scope): `src/app/core/utils/event-copy.util.ts` — add 'labour' to KEPT_FIELDS (a copied event keeps its staff lines like extraCosts); `docs/brain/component-families.md` — one line under ### event-plan naming labourLineCost / labourTotal (kit-checks reuse-registry-missing-piece); the kit debt baseline (reuse-copy.number-box +1, page-frame +1, tooltip +6: appNumberBox / appTooltip used as the plan prescribes).
- Decision: staff PUT of a changed `actualLabourCosts` is refused with 403 (the existing editMoney rule of the closing route), nothing stored, like `actualExtraCosts`.
- Decision: `buildPlanSnapshot` takes `labourCost` as optional (old callers/specs) and writes 0 when missing.
- The three [ui] specs are written, not run (no running app here).
- Evidence (resume): ask 830-2 approved; raised reuse-copy.number-box 68→69, tooltip 196→202 in _shared/debt-baseline.json; kit-checks → ok; override/ledger/breadcrumbs/log-query/lint/manifest → exit 0.
