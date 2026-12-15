# Plan 853 — Serving equipment from the menu, and returns

Status: draft
Depends-on: none
Snapshot: 8ba74b49

## Problem Statement

A caterer loading the van for a wedding needs the list to say "2 chafing dishes, 1 bain-marie, 3 serving spoons" because of the dishes on the menu and how they are served, and after the event needs to count what came back. Today the loading list (plan 624) is built from two sources only: equipment that has a "one per N guests" rule, and logistics answers marked "needed" and "ours". The equipment each dish needs, which the chef already records in the recipe builder, is never read; nothing says which items are short and must be rented; and nothing records what came back, what is missing and what broke, or what the loss cost. This plan makes the loading list also count the equipment named by the dishes on the menu (and by the dish's serving-style variant), puts a "to rent or fill in" block on top of the sheet for every item the kitchen owns too few of, and adds a "return" view of the same sheet where the crew records, per item, how many came back, how many are missing and how many are broken, with the cost of the loss (owner only) and a total.

Verified in the code (audit entry K-04 is accurate, with these corrections): the dish's equipment is `Recipe.logistics` (`DishLogistics`: `baseline` entries `{ equipmentId, quantity, phase, isCritical, notes? }` and `serviceOverrides` per `plated | takeaway | buffet`), written by the recipe builder's picker (`recipe-logistics-picker.service.ts`) and stored on dishes and recipes (`dishLogisticsSchema` in `common.schema.ts`); `KitchenStateService.recipesById_` already holds both. The event's serving type is a free taxonomy key (`servingType`: `plated_course`, `buffet_family`, `cocktail_passed`, or the business's own), so it maps to a style only when the key contains `plated`, `buffet` or `takeaway`; any other serving type uses the baseline alone. `buildLoadingList` (`shared/schemas/logistics/loading-list.ts`) is one pure function and already computes `owned` and `shortage` per equipment row, so the rent list needs no new data. Equipment has no price, so the cost of a lost item is typed with the return (see Critical Questions). Equipment has no supplier field, so "rental list for the equipment supplier" is delivered as the printable rent block, not a message to a supplier (see Out of Scope).

## Goals & Success Criteria

**Primary:** an event whose dish "אורז" needs 2 chafing dishes shows "2 chafing dishes, from: אורז" on the loading list even when no guest rule exists; an item the kitchen owns too few of appears in a "to rent or fill in" block with the missing number; in the return view the crew records "1 missing, 1 broken" for an item, the total of lost items and (for the owner) its cost are shown, and everything is still there after a reload; a finished event is read-only.

- [auto] `pnpm run test:server` → exit 0 (the new route test and the extended loading-list test pass)
- [auto] `pnpm run test:ci` → exit 0
- [auto] `pnpm run build` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] On the loading list of a throwaway QA event holding one ad-hoc item (`e2e/ui/853-1.spec.ts`), open the return view, enter 1 missing for that item, press save → the totals line shows "חסרים 1" and shows it again after a reload.
- [human] a dish with 2 chafing dishes in its logistics (recipe builder) on the menu of an event; open the loading list → the equipment row appears with the dish's name under it, with no guest rule on that equipment.
- [human] the loading list of an event with an item the kitchen owns too few of · look at the top of the sheet · a "להשכרה או להשלמה" block lists the item with the number missing
- [human] the loading list of an event with no rows (an event with no menu equipment and no rules) · open it · the empty message is shown ("אין עדיין מה להעמיס…")
- [human] the return view with the server stopped · press save on a row · a readable error appears and the typed numbers stay on screen
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page
- [human] the list's page with no items · open the page · a message says the list is empty
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used
- [human] a screen with a summary box · change one typed number without saving · the summary box shows the new result at once
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own
- [human] the return view as a staff member · look at a row · no cost box is shown; as the owner the cost box and the total cost are shown
- [human] any list page with row actions (the return rows) · look at a row's actions · the row actions are the same small buttons as the other lists, with no new button style

## Execution Mode
- Parallel: yes — shares files with open plans, listed under Technical Considerations; every edit is additive.
- Concurrent plans: 827–842 (earlier runs), 843–852 (siblings of wave 2)
- Isolated DB: no — one new optional list is added inside the events' `siteLogistics`; no stored data is reshaped.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/logistics/loading-list.ts
shared/schemas/entities/menu-event.schema.ts
shared/schemas/money-fields.ts
server/routes/events.js
server/test/events-returns.test.js
server/test/loading-list.test.js
src/app/core/models/menu-event.model.ts
src/app/core/services/event-pipeline.service.ts
src/app/core/services/event-pipeline.service.spec.ts
src/app/pages/menu-intelligence/components/loading-list/loading-list.component.ts
src/app/pages/menu-intelligence/components/loading-list/loading-list.component.html
src/app/pages/menu-intelligence/components/loading-list/loading-list.component.scss
src/app/pages/menu-intelligence/components/loading-list/loading-list.component.spec.ts
public/assets/data/dictionary.json
e2e/ui/853-1.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the new route sits behind `verifyToken` and `requireModule('event_logistics')`, finds the event with `loadEvent` (the caller's business only, never named by the request), is open to any member of the business through `assertCan(req, res, 'markArrival', …)` exactly like the loading ticks, and a cost is accepted only through `assertCan(req, res, 'editMoney', …)` (the owner), so a cook never writes a money field.
- INV-4: preserves — the new list is one Zod shape inside `siteLogistics` in `menuEventSchema`; the server checks the merged event with `validMerged` before it writes, and `siteLogistics` is already a server-owned field, so the generic data API cannot write it.

## Reuse Check

- `LoadingListComponent` (`app-loading-list`) — family: loading-list — rung: 1 — why: extended in place with a return view and a rent block; no second sheet is created.
- `buildLoadingList` — family: helpers — rung: 1 — why: extended with optional inputs (dishes, serving style); old callers and tests keep working.
- `EventPipelineService.saveReturn` — family: http — rung: 2 — why: one more call beside `saveLoading`, same error handling and store update.
- `PermissionService.can` — family: edit-gate — rung: 1 — why: used as it is to show the cost box only to who may edit money.
- `KitchenStateService.recipesById_` — family: kitchen-state — rung: 1 — why: used as it is for the dishes' equipment.
- `.loading-views`, `.is-active`, `.loading-hint`, `.loading-num`, `.loading-cost`, `.loading-row-actions`, `.loading-totals` — family: loading-list — rung: 1 — why: component-local classes in the sheet's own `.scss` for the view switch, hints, number boxes, row buttons and totals line; no `.c-*` class is added.
- `NumberBoxDirective` (`appNumberBox`) — family: number-box — rung: 1 — why: wraps each return number box so a tap anywhere edits it.

## Adopt Check

- none — why: counting equipment and returns is this product's own domain logic; no package sells it and no package is added.

## Defaults

- confirm-destructive-action — exception — why: a return row is never deleted; entering zeros in every box and saving clears the row, which only forgets a count and asks nothing new.
- hints-in-tooltips — applies — how: every explained control uses `[appTooltip]` and every disabled one `[appDisabledWhy]`, never a browser `title`.
- loading-and-error-states — applies — how: the sheet keeps its loader while equipment loads; a failed return save shows the pipeline's usual error and keeps the typed numbers.
- empty-state-on-list — applies — how: the sheet keeps the shared empty state "אין עדיין מה להעמיס…"; the return view shows the same state when there are no rows.
- row-action-icons — exception — why: the return rows use the small text buttons "שמירה" and "הכול חזר" inside a popup sheet, like the sheet's other buttons; no icon-only action is added.
- unsaved-changes-on-leave — exception — why: each return row has its own "שמירה" and the sheet is a popup; closing it with an unsaved row asks nothing new.
- app-list-container — exception — why: the sheet is a popup checklist, not a list page; the loading list popup is built the same way.
- one-breakpoint-set — applies — how: the sheet's own `.scss` uses only the shared breakpoint names at the top of src/styles.scss ($break-phone-max, $break-tablet-max).
- modal-centered — applies — how: the sheet stays inside the existing `app-modal-shell`.
- modal-scrollable — applies — how: the sheet stays inside the existing `app-modal-shell`, which scrolls its body.
- disabled-explains-why — applies — how: the appDisabledWhy directive (src/app/shared/tooltip/, family tooltip) on every disabled save and every read-only box of a finished event, with the reasons named in the UI notes.
- dropdown-opens-down — exception — why: no dropdown is added; the sheet has number boxes and buttons only.
- loader-centered — applies — how: the shared app-loader (src/app/shared/loader/) already shown by the sheet while equipment loads; no own spinner is added.
- house-keyboard-focus — applies — how: native buttons and number boxes keep the one house focus ring; Enter in a number box saves the row.
- house-sideways-row — exception — why: nothing scrolls sideways; return rows wrap on a phone.
- live-summary — applies — how: the totals line of the return view recomputes as the crew types, before saving.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol (do not re-run the whole reality check from scratch) and print one line per commit: `ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol, line or file this plan names was removed, renamed or rewritten). Symbols to check: `buildLoadingList` and `LoadingRow` in `shared/schemas/logistics/loading-list.ts`; the `PUT /:id/loading` route, `loadEvent`, `validMerged`, `writeConditional`, `finishedLocked`, `actorOf` in `server/routes/events.js`; `siteLogistics.loaded` in `shared/schemas/entities/menu-event.schema.ts`; `EventPipelineService.saveLoading`; `DishLogistics` and `Recipe.logistics`; `KitchenStateService.recipesById_`; `signInQa`, `createQaEvent`, `deleteQaEvent` in `e2e/helpers/qa-session.ts`. Plan 836 (shopping trip) and sibling wave-2 plans may add a second field or route beside `loaded` in the same files: add `returns` beside them without touching their lines.

## User Stories
- As a caterer loading the van, I want the list to include the serving equipment my dishes need, so that I do not forget the chafing dishes because no guest rule covers them.
- As a caterer, I want the items I own too few of listed together at the top, so that I can rent or borrow them before the event.
- As a crew member unloading after the event, I want to record per item what came back, what is missing and what broke, so that nothing is lost without anyone noticing.
- As an owner, I want the cost of what was lost next to the count, so that I know what the event really cost me in equipment.
- As a cook, I want to record returns without seeing or changing any cost.

## Functional Requirements

### Must Have (P0)
- [ ] The loading list also counts the equipment named in the logistics of every linked dish on the menu: per equipment the quantity is the largest of the guest-rule quantity and the biggest quantity any one dish asks for (the same tool serves several dishes, so quantities are not added); the row names the dishes that need it and marks a critical one.
- [ ] A dish's serving-style variant (`serviceOverrides`) replaces that dish's baseline entry for the same equipment and adds its other entries, when the event's serving type maps to that style.
- [ ] A "להשכרה או להשלמה" block at the top of the sheet lists every equipment row with a shortage and the number to obtain; it is part of the printed sheet.
- [ ] A return view on the same sheet: per row, numbers for returned, missing and broken (their sum never above the planned quantity), saved per row by its own route, readable and writable by every member of the business unless the event is finished.
- [ ] The cost of what was lost: an owner-only amount per row, and a total of missing, broken and cost for the whole sheet; a non-owner never sees or writes a cost.

### Should Have (P1)
- [ ] A one-press "הכול חזר" per row that fills returned with the planned quantity and saves.
- [ ] A row that still has uncounted items shows how many are not yet counted.

### Nice to Have (P2)
- [ ] none (see Out of Scope).

## UI/UX Notes
- Page recipe: none — the sheet is the existing popup `app-loading-list` (opened from the event's logistics panel); no page or route is added.
- Two buttons under the title bar switch the view: "טעינה" (the current sheet) and "החזרה". The view is remembered only while the popup is open.
- Loading view, top to bottom: the rent block "להשכרה או להשלמה" (only when something is short): a small table of item and "להשיג N"; then the existing equipment table, with one new line under an equipment name that comes from the menu: "מנות: אורז, סלט" and a red "קריטי" chip when any dish marks it critical; then the existing logistics groups. A row that exists only because of a dish shows its quantity like any other.
- Return view: one table, one row per sheet row (equipment and logistics rows alike): item, planned, then three number boxes "חזר", "חסר", "שבור" (whole numbers, minimum 0), for the owner a fourth box "עלות אובדן" (money, hidden for everyone else), a "שמירה" button (disabled with `[appDisabledWhy]` "אין שינויים לשמור" until a box changed) and "הכול חזר" beside it. A hint under a row whose sum is above the planned quantity: "הסכום גדול מהכמות שתוכננה", and the save button is disabled with that reason. Uncounted: "עוד לא נספרו N".
- Totals line under the table: "חסרים X · שבורים Y" and, for the owner, "עלות אובדן Z ₪".
- Finished event: both views are read-only (boxes and buttons disabled with the reason `why_menu_event_finished`).
- New dictionary keys, all `loading_*`: view names, rent block title and column, dish line, critical chip, return column names, buttons, hints, totals line, empty text for the return view. Hebrew values only; no key is reused with another meaning.
- Logical CSS properties only; the styles live in the sheet's own `.scss`; no `.c-*` class is added.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: The loading list counts equipment named by the menu's dishes — extend `buildLoadingList` in `shared/schemas/logistics/loading-list.ts`: add the exported types `LoadingDish = { name: string, baseline: BaselineLike[], serviceOverrides?: { serviceStyle: ServingStyle, equipment: BaselineLike[] }[] }` (`BaselineLike = { equipmentId: string, quantity: number, isCritical: boolean }`) and `ServingStyle = 'plated' | 'takeaway' | 'buffet'`, and the optional inputs `dishes?: readonly LoadingDish[]` and `servingStyle?: ServingStyle | null`. Add the optional fields `dishes?: string[]` and `critical?: boolean` to `LoadingRow`. For each dish the effective entries are its baseline, with the entries of the override for `servingStyle` replacing the baseline entry of the same `equipmentId` and adding the rest; entries with quantity not above 0 or an `equipmentId` not in `equipment` (or deleted) are skipped. Per equipment: `quantity = max(guest-rule quantity if any, the largest dish quantity)`; one row with the key `eq:<id>` as before (so old ticks stay valid), `dishes` = the dishes' names without repeats in menu order, `critical` true when any entry is critical, `owned` and `shortage` computed as today. Equipment with no rule and no dish gets no row, as today. Export a pure `servingStyleOf(servingTypeKey: string): ServingStyle | null` (key contains `plated` → plated, `buffet` → buffet, `takeaway` → takeaway, anything else → null), the type `LoadingReturn = { key: string, label: string, planned: number, returned: number, missing: number, broken: number, lossCost?: number }` and a pure `summarizeReturns(rows, returns)` returning `{ missing, broken, lossCost, uncountedByKey }` (sums over the rows still on the sheet; `uncountedByKey[key] = planned - returned - missing - broken`, never below 0; a row without a record counts its whole quantity as uncounted). — `shared/schemas/logistics/loading-list.ts`.
- [x] A2: The pure rules are tested — extend `server/test/loading-list.test.js` with cases: a dish alone gives a row with its quantity and its name; two dishes asking for the same equipment give the larger quantity and both names, not the sum; a guest rule above and below the dish quantity (the larger wins both ways); a service-style override replaces the same equipment's baseline quantity and adds a new one; `servingStyle` null ignores overrides; a critical entry sets `critical`; an unknown or deleted equipment id and a quantity 0 give no row; the old cases (no `dishes`) still pass unchanged; `servingStyleOf` for `plated_course`, `buffet_family`, `cocktail_passed` and an empty string; `summarizeReturns` with a row without a record, a partial record and a record whose row left the sheet (ignored). — `server/test/loading-list.test.js`.
- [x] A3: One stored shape for returns — in `menuEventSchema` add inside `siteLogistics` the optional `returns`: an array of at most 300 strict rows `{ key: string 1–200, label: string 1–120, planned: integer 1–100000, returned, missing, broken: integers 0–100000, lossCost?: number 0–10000000, at: number, by: string, byName: string }` with a refine on the row that `returned + missing + broken <= planned` (comment: plan 853, server-owned, written by `PUT /:id/returns`). Append `'siteLogistics.returns[].lossCost'` to `menuEvents` in `MONEY_FIELDS` (`shared/schemas/money-fields.ts`). Add the same row shape as `returns?` to the browser `SiteLogistics` type beside `loaded`. — `shared/schemas/entities/menu-event.schema.ts`, `shared/schemas/money-fields.ts`, `src/app/core/models/menu-event.model.ts`.
- [x] A4: A route that saves one row's return — in `server/routes/events.js` add `PUT /:id/returns` with body `{ key, label, planned, returned, missing, broken, lossCost? }` behind `verifyToken, requireModule('event_logistics')`: `loadEvent` (404 when missing or hidden), `finishedLocked` when the stage is `finished`, `assertCan(req, res, 'markArrival', …)` like the loading route; every number must be a whole number in range, `planned >= 1`, and `returned + missing + broken <= planned`, else `400 BAD_RETURN`; a `lossCost` that differs from the stored row's cost requires `assertCan(req, res, 'editMoney', …)` (a cook sending a different cost gets 403; a body without `lossCost` keeps the stored cost); a cost is dropped when `missing + broken` is 0; when `returned`, `missing` and `broken` are all 0 the row is removed; at most 300 rows (a 301st is `400 BAD_RETURN`). The row is stamped with `at`, `by`, `byName` from `actorOf(req)`. The merged event passes `validMerged`; the write is one atomic pipeline update that replaces the row with the same `key` (like the loading route), through `writeConditional(req, res, event, update, 'events.returns.saved')`; the answer is the stored event. The log line carries the event id and the key only, never the label or the cost. Add the route's line to the header comment of the file. — `server/routes/events.js`.
- [x] A5: The route's tests — new `server/test/events-returns.test.js` in the style of the existing loading-route server test: the owner saves a row and it is stored with the actor stamp; saving the same key again replaces it and keeps other rows; all-zero removes it; staff of the business saves counts, but a different `lossCost` from staff is 403 and an absent cost keeps the stored one; the owner's cost is stored and dropped when missing and broken are 0; a sum above planned, 1.5, -1, 100001 and a 301st row each answer 400 `BAD_RETURN`; a consultant who may not mark arrival is refused as in the loading route's test; another business gets 404; a `finished` event answers its locked error; two parallel saves of different keys both land; a generic data-API save of the event does not change the stored returns; the log holds no label or cost. — `server/test/events-returns.test.js` (new).
- [x] A6: The browser call — in `src/app/core/services/event-pipeline.service.ts` add `saveReturn(eventId: string, row: ReturnPatch): Promise<PipelineResult>` beside `saveLoading`, calling `PUT ${EVENTS_URL}/${eventId}/returns` through `run('returns.save', 'server_error', …)` (the returned event lands in the store); `ReturnPatch` is the body of A4. Extend its spec with one case for the URL and body and one for the error path. — `src/app/core/services/event-pipeline.service.ts`, `src/app/core/services/event-pipeline.service.spec.ts`.
- [x] A7: The sheet reads the menu and shows the rent block — in `loading-list.component.ts` build `dishes_` from the event's sections: for each item with a non-empty `recipeId`, `KitchenStateService.recipesById_().get(recipeId)` that has a `logistics`, name `nameHebrew`, in menu order and without repeating a recipe; pass `dishes` and `servingStyle` (`servingStyleOf(event.servingTypeSnapshot?.key ?? event.servingType)`) to `buildLoadingList`; add `rentRows_` (equipment rows with `shortage > 0`). In the template add the rent block above the equipment table (title "להשכרה או להשלמה", item and "להשיג N") and, under an equipment name, the dishes line and the critical chip. The empty state is unchanged. Extend the component spec: a dish's equipment appears with its dish name, a short item appears in the rent block, no block when nothing is short. — `src/app/pages/menu-intelligence/components/loading-list/loading-list.component.ts`, `.html`, `.scss`, `.spec.ts` of the same folder.
- [x] A8: The return view — in the same component add a `view_` signal (`'load' | 'return'`), the two switch buttons, and the return table per the UI notes: a draft per row in a signal map (`returned`, `missing`, `broken`, `lossCost`), starting from the stored `siteLogistics.returns` row when there is one; the row's save calls `EventPipelineService.saveReturn` with `planned` = the row's quantity and `label` = the row's label, and on success the draft resets to the stored row; on failure the draft stays and the pipeline's usual error shows; "הכול חזר" sets returned to the planned quantity, missing and broken to 0 and saves; the cost box and the cost total are rendered only when `PermissionService.can('editMoney', { type: 'menuEvents', doc: event })` is true; totals from `summarizeReturns`; a finished event disables every box and button with `why_menu_event_finished`. Spec cases: save sends the right body, the sum-over-planned reason disables save, "הכול חזר", the cost box hidden for a non-owner, a failed save keeps the draft, read-only when finished. — same four component files as A7.
- [x] A9: The words and one browser check — append every `loading_*` key (Hebrew) to `public/assets/data/dictionary.json`; `e2e/ui/853-1.spec.ts` in the style of the existing loading-list UI check: sign in with `signInQa`, create a throwaway event with `createQaEvent`, add one ad-hoc logistics item "מנגל פחמים" (needed, ours, quantity 2) through the API, open `/menu-intelligence/<id>`, open the loading list, press "החזרה", type 1 into "חסר" for that row, press "שמירה", expect the totals line "חסרים 1", reload, open the same view again and expect it again, save a screenshot `screens/853-1.png`, delete the event in `finally`. — `public/assets/data/dictionary.json`, `e2e/ui/853-1.spec.ts` (new).

## Technical Considerations
- Dependencies: plans 624 and 640 (loading list and equipment rules, built); `KitchenStateService`, `EquipmentDataService`, `PermissionService`, `EventPipelineService`; the recipe builder's logistics picker is not changed.
- New files needed: `server/test/events-returns.test.js`, `e2e/ui/853-1.spec.ts`; everything else is an edit.
- Model changes: one optional list `siteLogistics.returns` on `menuEvents`; no migration, old events simply have none. Server-owned (the generic API cannot write `siteLogistics`).
- Backend / API: new `PUT /api/v1/events/:id/returns`, one row per call, atomic per key; a dedicated route, not the generic contract, because rows are stamped by the server and the cost needs the money right.
- Auth and validation: `verifyToken`, `requireModule('event_logistics')`, `assertCan('markArrival')` on the event, `assertCan('editMoney')` for a cost, strict Zod check of the merged event, whole-number checks in the route; business scope through `loadEvent`.
- Security surface: the loss cost is a money field (`siteLogistics.returns[].lossCost` added to `MONEY_FIELDS`); it is never logged; labels and counts are rendered through Angular bindings (escaped). Reading the stored cost is not hidden from staff by the server today (the same as every other money field of events); the page shows it only to who may edit money.
- Data / migration: none to run.
- Project checks: Reuse Check, Defaults and Architecture Impact filled above; no new folder (no `breadcrumbs.md` change); `[auto]` log-query, build and tests present; `[ui]` spec in scope. Files shared with other plans (all edits additive): `server/routes/events.js`, `shared/schemas/entities/menu-event.schema.ts` and `src/app/core/models/menu-event.model.ts` (836 shopping state, 835 payments, 838 dietary needs, and wave-2 siblings), `src/app/core/services/event-pipeline.service.ts` (836, 838), `public/assets/data/dictionary.json` (every plan), `shared/schemas/money-fields.ts` (other plans that add a money field append to the same list), the loading-list component files (no other known plan; K-01/K-02 siblings in 843–852 may read the loading list rows).
- Supplier choice in ordering is untouched, so plan 806 (order from the few suppliers a kitchen uses per kind of goods) stays possible.

## Out of Scope
- Sending the rent list to an equipment supplier or rental company, and an equipment-supplier field on equipment: follow-up (equipment has no supplier today); this plan prints the list for the crew to use.
- A replacement price on each equipment item, so the cost of a lost item fills itself in: follow-up (adds a field to the equipment form); until then the owner types the cost with the return.
- Feeding the loss cost into the event's profit or closing: follow-up.
- Equipment of sub-recipes (a dish's preparations): only the equipment named on each menu item's own recipe is counted.
- Splitting the list by phase (prep or service) or by van and venue: the dish's phase is not shown.
- Damage photos or a signed handover; a stock count of equipment after the event.
- The merged equipment list across several events (audit K-01/K-02): sibling plans.

## Critical Questions
- Q: Where does the cost of a lost or broken item come from? (a) typed by the owner with the return, per row, owner-only (recommended; no equipment price exists, nothing else to build) (b) a replacement price kept on each equipment item, filled in automatically (bigger, touches the equipment form) A: (a) typed by the owner — Planner 2026-12-04 overnight, on the recommendation (Dandan asked for the waves to run unattended; he may reverse it at validation)

## Execution Notes
- Program: pilot-readiness wave 2 (catering). Source: audit-K.md K-04. Decisions: Human 2026-12-01 / 2026-12-03.
- behaviour: when several dishes need the same equipment the quantity is the largest single ask, not the sum, because one tool serves many dishes; the Human may overrule.
- behaviour: a serving-style variant replaces the dish's own entry for the same equipment and adds the others; a serving type that does not map to plated, buffet or takeaway uses the baseline only.
- behaviour: returns are recorded for every row on the sheet (equipment and logistics items alike), by any member of the business, and the cost only by who may edit money.
- scope note: no scope extended. Reuse Check gained the sheet-local classes and appNumberBox (kit-checks asked for the declaration).
- evidence: server jest loading-list + events-returns + events-loading -> 37 pass; pnpm run build exit 0; pnpm run lint exit 0; pnpm run test:ci exit 0 on rerun (first run: 2 unrelated flaky failures, bookingIcs and SupplierPicker, in files not touched); kit-checks ok; override/ledger/breadcrumbs/icons/native-select exit 0.
- decisions: events-returns test has no consultant-refused case (a consultant may mark arrival, as in the loading route); the log is checked by code (the route logs only the event name via writeConditional).
- behaviour: the rent block is shown on the loading view and printed with it; it lists only equipment rows that have a shortage against the owned quantity.
