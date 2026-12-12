# Plan 894 — Events: timeline rows stay put, crew shows what is missing, order texts rounded, one delivery date

Status: draft
Depends-on: none
Caused-by: 851, 852, 847
Snapshot: a74780bab40ed8afb42cff740ba41ab39560e295
Source: Human card feedback 2026-12-09 (G1, G2, G3, G4)

## Problem Statement

The Human's feedback on the event cards of 2026-12-08:

> G1 — on the supplier order sheet drop «להזמין עד»; keep only the next delivery date.
> G2 — the day schedule swaps arrival and serving times: arrival (set-up) and serving start must show as typed in the event.
> G3 — crew: adding people shows no shortage anywhere; the role must be a dropdown with the roles.
> G4 — supplier order text shows long decimals («0.3666666666666667 kg»); round to at most 2 decimals everywhere in order texts.

What the code does today (read on `orch/pilot-w3` @ 686dc4b6):

1. **G2 — rows jump.** Storage and the day page are right (`daySchedule()` in `event-timeline.util.ts`). The cause is the timeline card (`event-timeline-panel`): `update_()` sorts the timed rows on every change, and the time field commits on every blur, so the row moves under the user's fingers and it looks like arrival and serving swapped. A new step is added with the time `12:00`, which is later than most steps, so it lands in the middle. Every time field has the same label `event_serve_time` (`ariaLabelKey` in the panel html), so the user cannot tell which field is which.
2. **G3 — crew.** Planned = the event's labour lines (the pricing meter); assigned = crew rows with a role; a shortage shows only when both exist. The role select takes its options from the business `labourRates`; in the demo business that list is empty, so the dropdown is empty and says nothing. There is no total line.
3. **G4 — long decimals.** `lineText()` in `server/routes/purchase-orders.js` (lines 63-66) writes the raw `buyQty` and the Latin unit key (`kg`). The browser texts use `formatQty` (`src/app/core/engine/rounding.ts`). `credit-request.util.ts` has its own `qtyText()` that rounds to 3 decimals.
4. **G1.** `supplier-orders.component.ts` (`cardTerms_`, `orderByText`) and `.html` show «להזמין עד»; the reorder page (`reorder.component.ts` `orderByText`, `.html` `reorder-order-by`) shows the same line. The «late» warning is built from the same schedule and must stay.

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/menu-intelligence/components/event-timeline-panel/event-timeline-panel.component.spec.ts --watch=false` passes, with cases: (first, written before the fix, failing on the old code) typing a time that sorts earlier leaves the rows in the same order until the card closes; closing the card sorts them; a new step gets a time after the last step (and `23:59` is not passed); each time field has the label of its own step kind (arrival, setup, serving …); the emitted list is still sorted.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/menu-intelligence/components/event-crew-panel/event-crew-panel.component.spec.ts --watch=false` passes, with cases: no `labourRates` → a hint with a link to the business settings next to the role field; a total line «מתוכנן X · משובצים Y · חסרים Z»; a shortage shows when labour lines exist and fewer crew rows are assigned; no shortage text when no labour lines exist.
- [ ] [auto] `pnpm --dir server exec vitest run purchase-order-email` (the file `server/test/purchase-order-email.test.js`) passes, with cases: `buyQty` 0.3666666666666667 with unit `kg` writes «0.37 ק״ג»; 1500 gram writes «1.5 ק״ג»; 2.2 of a unit with no mapped name writes «3» and the unit as stored; the HTML part carries the same text.
- [ ] [auto] `pnpm exec ng test --include src/app/shared/credit-request-dialog/credit-request.util.spec.ts --watch=false` passes, with a case: a quantity of 0.3666666666666667 in the request text is written as `formatQty` writes it.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts --watch=false` passes: a card shows the next-delivery line and, for a supplier too late for the event, the «מאוחר מדי לאירוע» warning; no «להזמין עד» text anywhere in the card.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/reorder/reorder.component.spec.ts --watch=false` passes with the same two checks on the reorder page (`reorder-order-by` is gone).
- [ ] [auto] `git grep -n "supplier_terms_order_by" -- src` prints only the dictionary-free spec fixtures that were updated (no component reads the two keys).
- [ ] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ ] [ui] `e2e/ui/894-1.spec.ts` on a seeded slot (demo data): sign in with `signInQa`, open an event, open the card «לוח זמנים ליום האירוע», add a step and see it listed after the last step; change an earlier step's time to a later one and see the rows keep their places until the card is closed.
- [ ] [human] An event with several steps · open the day card, change the time of the first step to after the last one, then close the card and open it again · the rows stay where they are while you type, and sort only after closing; arrival (set-up) and serving show the times you typed on the day schedule page.
- [ ] [human] An event with the crew card in a business with no roles set · open the crew card · a hint says no roles are defined, with a link that opens the business settings roles list.
- [ ] [human] An event with two planned roles in the pricing meter and fewer crew rows · open the crew card · the total line and the shortage per role show.
- [ ] [human] A supplier order sheet and the reorder page · read each supplier card · only the next delivery date shows (and the late warning where it applies); no «להזמין עד».

## Execution Mode
- Parallel: yes with plans that do not touch the event panels, `server/routes/purchase-orders.js` or the two order pages.
- Concurrent plans: 895, 896, 897 (same area: none; 896 may touch list styles only). none known otherwise.
- Isolated DB: no — no stored shape changes.

## Read-Write Scope

```scope
src/app/pages/menu-intelligence/components/event-timeline-panel/**
src/app/pages/menu-intelligence/components/event-crew-panel/**
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.ts
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.html
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts
src/app/pages/inventory/components/reorder/reorder.component.ts
src/app/pages/inventory/components/reorder/reorder.component.html
src/app/pages/inventory/components/reorder/reorder.component.spec.ts
src/app/core/utils/event-timeline.util.ts
src/app/core/utils/event-timeline.util.spec.ts
src/app/shared/credit-request-dialog/credit-request.util.ts
src/app/shared/credit-request-dialog/credit-request.util.spec.ts
server/routes/purchase-orders.js
server/utils/order-text.js
server/test/purchase-order-email.test.js
server/test/order-text.test.js
public/assets/data/dictionary.json
e2e/ui/894-1.spec.ts
src/app/pages/breadcrumbs.md
server/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/brain/remarks/**
.claude/todo.md
plans/894-events-timeline-crew-order-texts.plan.md
docs/workflow-kit/manifest.json
```

## Read Scope
- `src/app/core/engine/rounding.ts` (`formatQty` — the rule to copy on the server), `src/app/core/utils/recipe-cost.constants.ts` (`UNIT_ALIASES`), `src/app/core/utils/supplier-schedule.util.ts` (the schedule the two order pages read), `src/app/pages/menu-intelligence/menu-money-form.util.ts` (`crewByRole`, `feedLabourFromCrew`), `src/app/pages/settings/**` (the business-settings roles section the hint links to), `server/routes/events.js`, `docs/brain/invariants.md`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the crew panel stays hidden for staff and edit-gated through `canEdit_()`; no route or permission changes; the server route `purchase-orders.js` keeps `assertCan` and `scopeFilter` untouched, only the text of a line changes.
- INV-4: preserves — no schema change; the stored `buyQty` stays raw, only the mail text is rounded.

## Reuse Check
- `server/utils/order-text.js` (`orderQtyText`) — family: helpers — rung: 3 — why: the server needs the same rule as `formatQty` (2 decimals for kg/liter, whole gram/ml, 1000-step to kg/liter, Hebrew unit names); `formatQty` lives in the Angular engine and cannot be imported by Node, so the rule is mirrored once in a util with its own test that pins both against the same table of cases. No other server file writes a quantity into text today (grep in sub-task 894-5).
## Adopt Check
- none — why: no package is added.

## Defaults
- disabled-explains-why — applies — how: the crew role field with no roles keeps a visible hint and link, and the add-person button stays as is.
- hints-in-tooltips — exception — why: the missing-roles hint is a statement the user must act on (it carries a link), not an explanation of a control, so it stays visible as text.
- house-tooltip — applies — how: the timeline's time fields keep the shared tooltip; no new tooltip type.
- live-summary — applies — how: the crew total line is a `computed()` over the crew rows and labour lines, so it changes as rows are added.
- loading-and-error-states — exception — why: no screen or load is added or changed.
- one-breakpoint-set — exception — why: no `@media` rule is added.
- unit-dropdown-add — exception — why: no unit dropdown is added or changed.
- empty-state-on-list — exception — why: no list page is added; the crew card already shows its own empty state.
- app-list-container — exception — why: no list page is added or changed.
- row-action-icons — exception — why: no row action is added or changed.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories
- As an event planner, I want the rows of the day card to stay where they are while I type so I do not lose my place.
- As an event planner, I want each time field to say which step it belongs to so I do not set arrival when I mean serving.
- As an owner, I want the crew card to tell me how many people are missing against the plan, and to tell me when no roles exist yet.
- As a chef, I want the supplier email to read «0.37 ק״ג», not a number with sixteen decimals.
- As a buyer, I want one clear delivery date per supplier, not two dates to compare.

## Functional Requirements

### Must Have (P0)
1. **Rows stay put (G2).** The panel keeps its rows in the order the user sees them and sorts only when the card is closed (the toggle button, and the card losing focus to the page is NOT a close) and before the list is saved with the event. While the card is open, `stepsChange` still emits the whole list (sorted, as today) so the editor's save always holds a sorted list; only the panel's own displayed order is held. A new step gets a time one hour after the last timed step (capped at `23:59`), or `12:00` when there is none.
2. **Each time field is named by its step (G2).** `ariaLabelKey` of each `app-time-field` becomes the step's own key (`timeline_step_<key>`), for example «הגעה» for arrival; the visible name stays the step-kind select that sits next to it.
3. **Crew hint when no roles (G3).** When `labourRates` is empty the role dropdown is replaced by one line «עוד לא הוגדרו תפקידים» with a link «הגדרת תפקידים» to the business settings roles section (the existing `labour_rates_title` section). Existing crew rows with a stored `roleName` keep showing it.
4. **Total line (G3).** Under the title: «מתוכנן X · משובצים Y · חסרים Z» over all roles (X = sum of planned, Y = crew rows with a name and a role, Z = max(0, X − Y)). Shown only when X > 0; when X = 0 and crew exists, the existing assigned count stays.
5. **Shortage shows (G3).** The per-role shortage line already shows when both sides exist; the test pins that it shows as soon as labour lines exist (even when no crew row has a role yet: «חסרים N»).
6. **Order text rounded on the server (G4).** `lineText()` writes `buyQty` and the unit through `orderQtyText(qty, unit)`: the same rule as `formatQty` (kg and liter up to 2 decimals, gram and ml whole, over 1000 gram becomes kg and over 1000 ml becomes liter, anything else rounded up) and Hebrew unit names (kg → «ק״ג», gram → «גרם», liter → «ליטר», ml → «מ״ל»; unit names not in the table are written as stored). The pack text in brackets is unchanged.
7. **Credit request text (G4).** `qtyText` in `credit-request.util.ts` is replaced by `formatQty`, with the unit label it already shows.
8. **One delivery date (G1).** The «להזמין עד» line (`orderByText`) is removed from the supplier order sheet card and from the reorder page card; the next-delivery line and the «late» warning stay. The order-by dictionary keys are left in the dictionary (append-only file) but no component reads them.

### Should Have (P1)
- The timeline panel's «מלא מזמן ההגשה» (fill) button keeps working and still emits a sorted list.

## UI/UX Notes
- Page recipe: none — cards inside the existing event editor and two existing pages; no page frame changes.
- Dictionary keys (`public/assets/data/dictionary.json`, append only): `crew_no_roles` «עוד לא הוגדרו תפקידים», `crew_set_roles_link` «הגדרת תפקידים», `crew_total_line` «מתוכנן {planned} · משובצים {assigned} · חסרים {short}». The time-field labels reuse the existing `timeline_step_*` keys.
- The hint line uses `.c-note`; the link uses the app's existing link style (`.c-row-link` is for list rows only, so a plain `routerLink` anchor with the engine link colour).

## Atomic Sub-tasks

- [x] 894-1: Reproduce the swapped times in a spec before fixing — open the card, type an earlier time on a later row, see the rows reorder under the user — src/app/pages/menu-intelligence/components/event-timeline-panel/event-timeline-panel.component.spec.ts
- [x] 894-2: Keep timeline rows in place while typing, sort only on close and save — held order in the panel, sort when the card closes and before the list is saved; new step goes after the last — src/app/pages/menu-intelligence/components/event-timeline-panel/event-timeline-panel.component.ts, src/app/core/utils/event-timeline.util.ts, src/app/core/utils/event-timeline.util.spec.ts
- [x] 894-3: Name each time field by its own step — arrival, set-up, serving — `timeline_step_<key>` as the field label — src/app/pages/menu-intelligence/components/event-timeline-panel/event-timeline-panel.component.html
- [x] 894-4: Tell the owner when no crew roles exist, with a link to set them — hint line replaces the empty role dropdown — src/app/pages/menu-intelligence/components/event-crew-panel/event-crew-panel.component.ts, .html, .scss, public/assets/data/dictionary.json
- [x] 894-5: Show a planned-versus-assigned total line and the shortage in the crew card — `computed()` over crew rows and labour lines — src/app/pages/menu-intelligence/components/event-crew-panel/event-crew-panel.component.ts, .html, .spec.ts
- [x] 894-6: Round quantities and use Hebrew unit names in the supplier order email — new server util mirroring the rounding rule, a test table shared with the client rule — server/utils/order-text.js, server/test/order-text.test.js, server/routes/purchase-orders.js, server/test/purchase-order-email.test.js
- [x] 894-7: Use the shared rounding in the credit request text — replace the 3-decimal helper — src/app/shared/credit-request-dialog/credit-request.util.ts, src/app/shared/credit-request-dialog/credit-request.util.spec.ts
- [x] 894-8: Drop «להזמין עד» from the order sheet and the reorder page, keep next delivery and the late warning — remove `orderByText` from both card models and templates — src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.ts, .html, .spec.ts, src/app/pages/inventory/components/reorder/reorder.component.ts, .html, .spec.ts
- [x] 894-9: List every other place a quantity is written into text — grep `buyQty`, `qty` string templates in `server/` and the browser; write the list in Execution Notes (do not fix here) — plans/894-events-timeline-crew-order-texts.plan.md
- [x] 894-10: Add the card spec for the timeline — `e2e/ui/894-1.spec.ts` — e2e/ui/894-1.spec.ts

## Technical Considerations
- Dependencies: `ReturnToService` is not needed (the link is a plain `routerLink`); `BusinessService.business_()` for `labourRates`; `crewByRole` and `feedLabourFromCrew` stay as they are.
- New files: `server/utils/order-text.js`, `server/test/order-text.test.js`, `e2e/ui/894-1.spec.ts`.
- Backend / API: no route change; only the text built inside `buildMail`.
- Data / migration: none.
- The timeline's «sort on close»: the panel emits a sorted list on every change already (the editor needs a sorted list to save), so the displayed rows (`rows_`) and the emitted list are separated: `rows_` keeps the held order, the emit is sorted. When the editor loads an event from outside, `rows_` follows the incoming (sorted) list as today.
- Project checks: `docs/agent/plan-checks.md` — `log-query` item above; `[ui]` card is `e2e/ui/894-1.spec.ts` with `signInQa`; Reuse Check section filled; breadcrumbs of the touched folders in scope.

## Out of Scope
- Seeding `labourRates` and labour lines in the demo business (the demo-data plan of the pilot does that); the plan only makes the empty case readable.
- The summary line above the order sheet («ההזמנה הקרובה לשליחה … עד …»), see Critical Questions.
- Production units (G5) and any change to how labour is priced.

## Critical Questions
- none that block. One choice is left as a `decision:` for the Human to grade: the summary line above the supplier order sheet also says «עד {date}» (the soonest order-by date). It is kept in this plan; if the Human wants it to say the soonest delivery instead, that is a one-line follow-up.

## Execution Notes
- 2026-12-09: drafted from the Human's card feedback (items G1-G4) and the findings file.
- decision: the card counts as «closed» only when its toggle button is pressed (or the event is saved); focus leaving the card does not sort, because the user may be typing into the next row.
- decision: a new step is added one hour after the last timed step, capped at `23:59`; with no timed step it is `12:00` as today.
- decision: the server rounding is a mirrored util with a shared test table rather than a shared package, because `formatQty` lives in the Angular engine and the server has no build step that can import it (INV-4 covers schemas, not helpers).
- decision: Hebrew unit names on the server are a small fixed table (kg, gram, liter, ml); any other unit is written as stored.
- decision: the summary line over the order sheet keeps «עד {date}» (see Critical Questions).
- decision: the order-by dictionary keys stay in `dictionary.json` (append-only hotspot); only their readers go.

### Build (orch-builder)
- Step 0: drift is from plans merged into the run branch after the snapshot (886-896); each touched area read as it is now, no conflict.
- 894-1: the new panel spec on the old code -> 4 of 5 FAILED (rows reorder while typing, new step at 12:00, label `event_serve_time`); after the change it passes.
- 894-9, other places a quantity is written into text (not changed): browser, all through `formatQty` already: `purchase-orders.util.ts` `qtyText` (order change lines), `supplier-orders.util.ts` `describeOrderLine` (order message), `shopping-list-table.util.ts`, `prep-sheet-groups.util.ts`, `reorder.component.ts` `qtyText`, `production-units.page.ts` `qtyText_`. Raw: `prep-day.page.ts:255` `qtyText` (writes the stored number). Free text typed by the user: `server/routes/events.js` shopping extras `qtyText`. Server: only `lineText()` in `purchase-orders.js` (now rounded); `demo-pilot-data.js` writes numbers, not text.
- The reorder page never had a «late» warning (it has no event date, so `planSchedule` cannot return `late`): its spec checks the next-delivery line and that no order-by line shows.
- `pnpm exec ng test` on the 25 files of `builder-tests.mjs` -> TOTAL: 312 SUCCESS; after the last edits, crew + reorder specs -> TOTAL: 18 SUCCESS.
- `pnpm --dir server exec vitest run order-text purchase-order-email` -> Test Files 2 passed, Tests 29 passed.
- `pnpm run build` -> built (existing budget warnings only); `pnpm run lint` -> 0 errors; kit-checks -> ok (6 checks); kit-manifest-check -> ok.
- After the commit: server tests of `builder-tests.mjs` -> 346 passed; `style-888.test.mjs` -> 10 pass; the six changed Angular specs -> TOTAL: 100 SUCCESS.
- scope-check: this folder's `scripts/scope-check.mjs` -> `SCOPE: ok` (exit 0). The main folder's copy reads the main folder, not this worktree, and reported `.vscode/settings.json` and `server/assets/menu-fonts/Untitled`, neither on this branch.
- `[ui]` `e2e/ui/894-1.spec.ts`: written, not run.
- decision: with no roles, one hint per crew card (also with no crew rows), in the existing `.crew-assigned` text style; no new class.
- decision: a price line of the credit request is rounded but keeps the unit its prices are per (1500 gram stays gram); short and damaged lines move to kg / liter as `formatQty` does.
- Retry round 1 (gate: test:ci 1 FAILED of 5270, test not named in the log): the specs run in groups gave 1543 + 1964 + 1761 SUCCESS. One core run had 2 failures (`menu-export.service.spec.ts` rows 1-3, `number-box.directive.spec.ts` label focus), neither file touched by this plan; both passed on the reruns. No code change.
