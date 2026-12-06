# Plan 850 — Merge events into one purchase and prep

Status: draft
Depends-on: 845, 848
Snapshot: 8ba74b49

## Problem Statement
A caterer rarely cooks for one event at a time. A weekend with three events, or a week of small ones, is bought in one trip and prepped in one kitchen day. Today the supplier orders and the prep sheets take exactly one event, so the chef opens each event, copies three orders per supplier, and cooks the same sauce three times because nothing shows that three events need it. Nothing says "these events belong together", the totals are never added, and when a guest count changes after the order went out nothing says the order is now wrong. This plan lets the chef group several events (or a date range) into a saved "production unit" and see one purchase list per supplier and one prep list, each with the total and the split per event, and a clear "changed since sent" mark on an order already sent.

## Goals & Success Criteria
**Primary:** the chef picks several events (by date range or by ticking them), saves them as a production unit, sees one merged purchase list per supplier and one merged prep list with the per-event split on every line, sends or copies a supplier's merged order, and sees which lines changed if an event changes afterwards.

- [auto] `pnpm run test:ci` → exit 0, including the new `src/app/core/engine/merged-plan.spec.ts` and `src/app/pages/production-units/production-units.page.spec.ts`
- [auto] `pnpm run test:server` → exit 0, including the new cases in `server/test/collections.test.js` and `server/test/invariants.test.js`
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run lint` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/850-1.spec.ts`: `/production-units` (signed in as the QA owner) · tick the first two events in the list, type the name "סוף שבוע" and press "שמור" · the page shows the tab "רשימת קנייה" and the text "סוף שבוע"; screenshot `screens/850-1.png`
- [human] Card — one purchase for two events: make two events on the same weekend that both use the same product (for example 5 kg of tomatoes in each), group them in one unit, open "רשימת קנייה" · the supplier of that product has one card with one line "10 ק״ג" and under it the split "אירוע א׳ 5 · אירוע ב׳ 5"
- [human] Card — one prep for two events: in the same unit open "הכנות" · a sauce both menus use appears once, with the total and the split per event, and each event's own amount is the amount its own prep sheet shows
- [human] Card — changed since sent: on a supplier card press "שליחה בוואטסאפ" (or "העתקה"), then change the guest count of one event in the unit and come back · the card shows "השתנה מאז השליחה" and lists the changed line as "נשלח X · עכשיו Y"; press "סמן כנשלח שוב" and the mark goes away
- [human] Card — a range: on a new unit choose a date range around three events · the three events are ticked, and unticking one removes its quantities from both lists
- [human] the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed (the trash icon on a saved unit)
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it ("שמור" with no name or no event ticked)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (the delete confirmation)
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons (a saved unit's row)
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own (the page while the events load)
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used ("שמור" with no event ticked)
- [human] the list's page with no items · open the page · a message says the list is empty (`/production-units` before any unit exists, with an offer to make one)
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (`/production-units` with the server stopped)

## Execution Mode
- Parallel: yes — shares `menu-library-list.component.html`, `dictionary.json`, `app.routes.ts`, `app.config.ts` and the breadcrumbs files with sibling plans (additive edits only)
- Concurrent plans: 847, 852 (same relaunch). 845 (saved purchase orders) and 848 (saved prep sheets) must be built first; 843–854 add keys and routes to the same append-only files; open plans 824 and 826 edit `menu-library-list/**`
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/production-unit.schema.ts
shared/schemas/entities/index.ts
server/constants/collections.js
server/routes/generic.js
server/test/collections.test.js
server/test/invariants.test.js
src/app/core/models/production-unit.model.ts
src/app/core/services/production-unit-data.service.ts
src/app/core/engine/merged-plan.ts
src/app/core/engine/merged-plan.spec.ts
src/app/pages/production-units/**
src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html
src/app/app.routes.ts
src/app/app.config.ts
public/assets/data/dictionary.json
src/app/pages/breadcrumbs.md
src/app/core/breadcrumbs.md
src/app/core/models/breadcrumbs.md
src/app/core/services/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
e2e/ui/850-1.spec.ts
server/test/business-data.test.js
server/test/cross-business.test.js
server/test/generic-lineage.test.js
server/test/menu-design-schema.test.js
server/test/restaurant-registry.test.js
src/app/core/guards/pending-changes-routes.spec.ts
src/app/pages/frontdesk/assistant/assistant-settings.data.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — a production unit is a business-owned item stored through the generic data route, so it is scoped to its business like every other item; it holds event ids and ordered quantities only, no price and no wage data, so no money field is added and staff read and write it like they read the events. An event a staff member may not see (stage not allowed) is simply left out of that member's merged lists.
- INV-2: preserves — the new collection is not cloneable (no `_masterId`, no clone into a new business); it joins the "no lineage" list in `server/test/invariants.test.js` beside `clients`.
- INV-3: preserves — no cascade or re-key is added: a unit only references event ids and nothing is written to an event when a unit changes; the only server file in scope (`generic.js`) is checked, not changed, unless the new type needs an entry.
- INV-4: preserves — the unit's shape is one strict Zod schema in `shared/schemas/entities/`, registered in `SCHEMA_BY_COLLECTION`, so the server validates every write.

## Reuse Check

- merged-plan.ts (`mergePurchases`, `mergePrep`, `changedSinceSent`) — family: event-plan — rung: 3 — why: a new pure file in `src/app/core/engine/` beside `event-plan.engine.ts`; it adds up what the engine already computed per event (it calls the engine's per-event result and `buildSupplierOrders`, never re-derives a quantity) so the merged lists cannot differ from the single-event ones.
- ProductionUnitDataService (`production-unit-data.service.ts`) — family: entity-data-service — rung: 3 — why: extends `BaseEntityDataService` for the new `productionUnits` type exactly as `MenuDesignDataService` does.
- ProductionUnitsPage (`src/app/pages/production-units/`, classes `.pu-panel` `.pu-fields` `.pu-field` `.pu-events` `.pu-units` `.pu-lines` `.pu-diffs` `.pu-event` `.pu-event-name` `.pu-event-meta` `.pu-unit-meta` `.pu-line-split` `.pu-missing` `.pu-group` `.pu-actions` `.pu-unit` `.pu-unit-name` `.pu-chips` `.pu-tabs` `.pu-card-head` `.pu-card-spacer` `.pu-line` `.pu-line-qty` `.pu-manual` `.pu-back`) — family: none — rung: 4 — why: no screen picks several events and shows a merged work list; it is built from the existing pieces (`app-page-header`, `app-date-field`, `app-empty-state`, the `c-chip--tab` chips, `c-icon-btn`, `ConfirmModalService`) and is too specific to the event flow for a shared family. Its page-local layout classes (layout only, no restyled shared piece): `.pu-panel`, `.pu-fields`, `.pu-field`, `.pu-events`, `.pu-units`, `.pu-lines`, `.pu-diffs`, `.pu-event`, `.pu-event-name`, `.pu-event-meta`, `.pu-unit-meta`, `.pu-line-split`, `.pu-missing`, `.pu-group`, `.pu-actions`, `.pu-unit`, `.pu-unit-name`, `.pu-chips`, `.pu-tabs`, `.pu-card-head`, `.pu-card-spacer`, `.pu-line`, `.pu-line-qty`, `.pu-manual`, `.pu-back`.

## Adopt Check
- ProductionUnitsPage (src/app/pages/production-units/) — verdict: skip — why: domain screen over the business's own events and plans; no package merges recipe plans, and no npm package is added.

## Defaults

- unsaved-changes-on-leave — exception — why: the unit is saved by one explicit "שמור" press on the picker and every later change (events ticked on a saved unit, "נשלח") saves at once; the only unsaved state is the new-unit form, which has no data worth a leave question until saved.
- confirm-destructive-action — applies — how: deleting a saved unit asks through `ConfirmModalService` and does nothing on cancel.
- empty-state-on-list — applies — how: the shared empty-state piece for no units, no events in the chosen range and an empty merged list.
- loading-and-error-states — applies — how: the app's full-page loader while events and kitchen data load (the route resolvers the menu-library route uses), and `app-empty-state` with a retry on a failed load.
- hints-in-tooltips — applies — how: the shared tooltip `[appTooltip]` on the info marks, with an aria-label when a control has no visible name; never the browser title.
- leave-and-return — applies — how: the "back" link of the page header returns to the page the user came from through `ReturnToService`, as the menu-library list does.
- app-list-container — exception — why: the saved units are a short list in a panel of the page, not a list page; the events list keeps its own list shell unchanged (one header button is added).
- one-breakpoint-set — applies — how: the shared breakpoint names at the top of src/styles.scss ($break-phone-max, $break-tablet-max) in every @media of the page's scss.
- disabled-explains-why — applies — how: the appDisabledWhy directive (src/app/shared/tooltip/, family tooltip) on "שמור" when there is no name or no event ticked, and on the send buttons when a supplier has no phone.
- house-keyboard-focus — applies — how: the one `:where(…):focus-visible` ring in src/styles.scss; the page uses native buttons and checkboxes reached by Tab, and the confirm modal owns Escape and the return of focus.
- house-tooltip — applies — how: the shared tooltip [appTooltip] and [appDisabledWhy] (src/app/shared/tooltip/, family tooltip); icon buttons use aria-label plus appTooltip, never the browser title.
- row-action-icons — applies — how: src/styles.scss .c-icon-btn with the Lucide icon trash-2 for deleting a saved unit, as on the products list.
- live-summary — exception — why: the merged lists are computed from the saved events and recalculate as soon as a tick changes; there is no draft sum to keep.
- tooltip-tap-dismiss — applies — how: the shared tooltip directive [appTooltip] and appDisabledWhy (src/app/shared/tooltip/, family tooltip).
- loader-centered — applies — how: the shared `app-loader` centred in the area that loads, as the other pages do.
- house-scroll — exception — why: the page scrolls with the app's own page scroll; it adds no inner scroll area.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef with three events in one weekend, I want to group them so that I buy once per supplier and not three times.
- As a chef, I want every merged line to show how much each event needs so that I can still split the goods when they arrive.
- As a chef, I want a prep both menus share to appear once with the total so that I cook it in one go and not three times.
- As a chef, I want each event to keep its own safety margin so that merging never makes one event short because another was generous.
- As a chef, I want to be told when an order I already sent no longer matches the events so that I call the supplier before the delivery, not after.
- As a staff member, I want to open the unit and see the same lists so that I can prep from it.

## Functional Requirements

### Must Have (P0)
- [ ] A saved "production unit" holds a name (1 to 100 characters), up to 30 event ids, an optional date range (`dateFrom`, `dateTo`, text `yyyy-mm-dd`, used only to pick events and to label the unit) and the record of what was sent to each supplier.
- [ ] The merged purchase list has one card per supplier. A line is one product in one unit of measure: its quantity is the sum of the events' own quantities, and it lists each event's share. A supplier is the one each event's plan chose (including that event's supplier moves), so the same product can appear under two suppliers when two events moved it differently.
- [ ] The merged prep list has one row per prep (same prep id, same unit) with the total and each event's share, grouped by the dish's station like the single-event sheet's station view.
- [ ] Each event's quantities come from that event's own plan (its guest count, its portion rules, its safety coefficients and its waste), then are added. Nothing is recomputed from the summed guest count.
- [ ] A line that cannot be ordered (no product link, deleted product, no unit conversion) is listed once in a "לבדיקה" panel with the events it comes from, never inside a supplier card, as the single-event screen does.
- [ ] "Changed since sent": pressing "שליחה בוואטסאפ" or "העתקה" on a supplier card stores a snapshot of that card's lines (product key, name, unit, quantity) and the time on the unit. From then on the card is compared with the snapshot: a line added, removed or with a quantity differing by more than 0.01 shows under the card as "נשלח X · עכשיו Y" and the card carries the chip "השתנה מאז השליחה". "סמן כנשלח שוב" stores a new snapshot. A supplier never sent has no mark.
- [ ] The page shows no price or cost anywhere (quantities only), so it needs no money permission.
- [ ] An event in the unit that was deleted, or that the member may not see, is skipped and a line says how many events are missing.
- [ ] Owner, consultant and staff may open, make, change and delete units; platform admin as for any page.

### Should Have (P1)
- [ ] The supplier's WhatsApp message uses the unit name as the event name and lists the merged totals only (no per-event split, which is the chef's, not the supplier's).

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: new — a page that picks several records and shows one merged work list does not match `recipe-list`, `recipe-detail` or `recipe-board`; the review raises one `open:` line and the builder follows `recipe-detail` (page header with back, panels with `.c-glass-panel` and an `h2`, `app-empty-state` inside a panel) until the Human decides whether it becomes a recipe of `docs/agent/house-style.md`.
- Routes: `/production-units` (the saved units in a panel, and the form for a new unit) and `/production-units/:id` (one unit). Both behind `authGuard` and `moduleGuard(['events'])`, with the same resolvers as `menu-library` (menu events, kitchen data) plus the unit's own `ensureLoaded`.
- New unit form: a name field, two `app-date-field` (from, to), and under them the list of the business's live events (stage active, not "לא נסגר") whose date is inside the range, one checkbox row per event with its date and guest count; choosing or changing the range ticks every event inside it, and the chef can tick or untick any row; events with no date appear in a closing group "ללא תאריך". "שמור" is disabled until there is a name and one tick (`[appDisabledWhy]`). Saving opens `/production-units/:id`.
- One unit: the page header (back, the unit name, a pencil to change the ticked events and the name, a trash icon), a line with the event names as chips, tabs `app-tab-chips` "רשימת קנייה" and "הכנות". Purchase tab: one `.c-glass-panel` per supplier with its name, buttons "שליחה בוואטסאפ" and "העתקה" (the same WhatsApp link and clipboard helper the single-event supplier orders use, with the manual-copy fallback), the lines as rows (name, total with unit and the purchase pack count when the plan has one, and below it a muted line "אירוע א׳ 5 · אירוע ב׳ 5"), the chip "השתנה מאז השליחה" with the difference lines and "סמן כנשלח שוב" when changed; the "לבדיקה" panel last. Prep tab: panels per station, rows with name, total and the split line.
- Menu library: one header button "ייצור משותף" (icon `layers`) beside the existing header buttons, linking to `/production-units`.
- Right-to-left, logical CSS only; quantities `dir="ltr"`; phone width shows one column with the split line wrapping under the name.
- New Lucide icon `layers` registered in `src/app/app.config.ts` (the others used — `trash-2`, `pencil`, `alert-triangle`, `message-circle`, `copy` — are already registered; the builder checks the registry and adds only what is missing).
- Dictionary keys to add (append-only): `production_units`, `production_unit_new`, `production_unit_name`, `production_unit_from`, `production_unit_to`, `production_unit_events`, `production_unit_no_date`, `production_unit_save`, `production_unit_empty`, `production_unit_missing_events`, `production_unit_tab_purchase`, `production_unit_tab_prep`, `production_unit_split_line`, `production_unit_changed`, `production_unit_sent_now`, `production_unit_mark_sent`, `production_unit_review`, `production_unit_open`, `production_unit_delete_confirm`, `production_unit_no_phone`, `production_unit_msg_name`, `why_unit_needs_name_and_events`. Hebrew values: "ייצור משותף", "יחידת ייצור חדשה", "שם", "מתאריך", "עד תאריך", "אירועים", "ללא תאריך", "שמור", "עוד אין יחידות ייצור. בחרו כמה אירועים וקנו והכינו אותם יחד.", "{n} אירועים חסרים או לא זמינים", "רשימת קנייה", "הכנות", "{event} {qty}", "השתנה מאז השליחה", "נשלח {sent} · עכשיו {now}", "סמן כנשלח שוב", "לבדיקה", "פתח", "למחוק את יחידת הייצור? האירועים עצמם לא יימחקו.", "לספק אין מספר טלפון", "{name} ({n} אירועים)", "כתבו שם ובחרו לפחות אירוע אחד".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let the app store a production unit — a strict Zod schema `productionUnitSchema` with `baseDocShape`, `name` (1–100), `eventIds` (array of non-empty strings, 1–30), `dateFrom` and `dateTo` optional text, and `sent` an optional record keyed by supplier id (or `none` for the no-supplier card) whose value is `{ at: number, name: string, lines: { key: string, name: string, unit: string, qty: number }[] }` (lines max 500); register it in `SCHEMA_BY_COLLECTION` as `productionUnits` and export it from the entities index; add the collection `{ name: 'productionUnits', userData: true, cloneable: false, backup: true, searchable: false, softDelete: true }`; mirror the type in `production-unit.model.ts` as `ProductionUnit` and `NewProductionUnit` the way `menu-design.model.ts` does — `shared/schemas/entities/production-unit.schema.ts`, `shared/schemas/entities/index.ts`, `server/constants/collections.js`, `src/app/core/models/production-unit.model.ts`
- [x] A2: Prove the server accepts it — add `productionUnits` to the no-lineage list in `server/test/invariants.test.js`; in `server/test/collections.test.js` add cases: the collection is `userData`, not cloneable, soft delete; the schema parses a unit with and without `sent`; rejects an empty name, an empty `eventIds`, 31 event ids and an unknown key (run after `pnpm run build:schemas`); confirm in `server/routes/generic.js` that the type needs no extra entry (it is derived from `collections.js`) and add one only if it does — `server/test/collections.test.js`, `server/test/invariants.test.js`, `server/routes/generic.js`
- [x] A3: Write the merging once as pure functions — `mergePurchases(entries, productsById, suppliersById, t)` where `entries` is `{ eventId, eventName, plan }[]`: for each entry call `buildSupplierOrders(plan, …)` (so each line is priced and grouped as the single-event screen does), then merge cards by `supplierId` and lines by `productId` plus unit, summing `buyQty` and `purchase.count`, keeping `perEvent: { eventId, eventName, qty }[]` in the order of `entries`; a merged line has the same fields as `RawLine` plus `perEvent` so `buildOrderMessage` takes the card as it is; the `review` lines are merged by name plus unit with their events; `mergePrep(entries)` merges `plan.prepLines` by `prepId` plus `unit` (the `mise:` ids included), sums `qty`, keeps `perEvent`, the first non-empty `station` (blank = general), `category` and the dishes it serves; `lineKey(line)` = the product id, or `name|unit` for a line with none; `changedSinceSent(card, sent)` returns `{ changed: boolean, diffs: { key, name, unit, sent: number | null, now: number | null }[] }` comparing the card's lines with the stored snapshot, a difference counting above 0.01, a line only in the card as `sent: null`, only in the snapshot as `now: null`, and `{ changed: false, diffs: [] }` when `sent` is undefined; every sum goes through `cleanFloat`. The spec covers: two events with the same product (sum and split), two events with different suppliers for one product (two cards), a line only in one event, a review line in two events, a prep in two events with different coefficients (each share is that event's own number, the total is their sum), a `mise:` prep, a unit mismatch (kg and unit stay separate rows), float noise (0.1 + 0.2 is 0.3), no entries (empty result), and every `changedSinceSent` case (never sent, unchanged, quantity changed by 0.5 and by 0.005, line added, line removed) — `src/app/core/engine/merged-plan.ts`, `src/app/core/engine/merged-plan.spec.ts`
- [x] A4: Add the data service — `ProductionUnitDataService` extends `BaseEntityDataService<ProductionUnit>` for `productionUnits` the way `MenuDesignDataService` does (`ensureLoaded`, `allUnits_`, `add`, `update`, `remove` through the generic route, a failed load remembered so the page can show a retry); `update` takes the whole unit; a failed write throws so the page shows the `server_error` toast — `src/app/core/services/production-unit-data.service.ts`
- [x] A5: Build the page's form and list — `ProductionUnitsPage` (selector `app-production-units-page`, OnPush) with the route param `id` (absent = list and new-unit form): the saved units panel (name, number of events, date range, open link, trash icon behind `ConfirmModalService`), the new-unit form described under UI/UX Notes (events from `MenuEventDataService.allMenuEvents_()` filtered by `isActiveStage` and the range; the range sets the ticks, a manual tick wins until the range changes again), and "שמור" writing `{ name: trimmed, eventIds, dateFrom, dateTo }` then navigating to `/production-units/:id`; `app-empty-state` for no units and for no events in the range; a failed save keeps the form and shows the `server_error` toast — `src/app/pages/production-units/production-units.page.ts`, `.html`, `.scss`
- [x] A6: Build the unit view — with an `id`: resolve the unit (not found → `app-empty-state` in place of the page with a link back), build `entries` from the unit's `eventIds` that exist in `allMenuEvents_()` (count the rest for `production_unit_missing_events`), call `eventPlan_.planFor(event)` for each, `mergePurchases` and `mergePrep`; show the tabs and panels described under UI/UX Notes; the pencil reopens the form's name and tick list inside the page and saves on commit through `update`; "שליחה בוואטסאפ" opens `https://wa.me/<toWhatsAppPhone(phone)>?text=<encoded buildOrderMessage>` (header: business name, event name `production_unit_msg_name` with the unit name and event count, no date) and "העתקה" copies the message with the manual-copy textarea fallback the single-event screen has; both then write the card's snapshot into `sent[supplierKey]` through `update`; a supplier without a phone disables the WhatsApp button with `[appDisabledWhy]` text `production_unit_no_phone`; the chip and difference lines come from `changedSinceSent(card, unit.sent?.[key])`; "סמן כנשלח שוב" writes a new snapshot without sending; a card whose supplier was removed since is shown by its stored name — `src/app/pages/production-units/production-units.page.ts`, `.html`, `.scss`
- [x] A7: Test the page — a spec with the real data service stubbed by a signal: the form ticks the events in a range and an unticked one drops out of the merged purchase; "שמור" is disabled with no name or no tick; a changed event marks the sent card; "סמן כנשלח שוב" clears it; a deleted event is counted as missing; no price text appears — `src/app/pages/production-units/production-units.page.spec.ts`
- [x] A8: Wire the routes and the entry point — add the two routes to `app.routes.ts` (append only) with the lazy page and the resolvers named under UI/UX Notes; add the "ייצור משותף" header button to the menu-library list header as a `routerLink` ghost button with the `layers` icon (the component already imports `RouterLink`); register `layers` in `app.config.ts` if it is not registered — `src/app/app.routes.ts`, `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html`, `src/app/app.config.ts`
- [x] A9: Add the keys, the maps and the registry rows — the dictionary keys under UI/UX Notes (Hebrew values, append-only); a row each in the breadcrumbs of `src/app/pages/`, `src/app/core/`, `core/models` and `core/services` for the new page folder, `merged-plan.ts`, the model and the service; the family and inventory entries for the new engine file, the service and the page — `public/assets/data/dictionary.json`, `src/app/pages/breadcrumbs.md`, `src/app/core/breadcrumbs.md`, `src/app/core/models/breadcrumbs.md`, `src/app/core/services/breadcrumbs.md`, `docs/brain/component-families.md`, `docs/brain/inventory.md`
- [x] A10: Write the UI spec against the seeded QA account — `850-1` signs in with `signInQa`, opens `/production-units`, ticks the first two events, types the name "סוף שבוע", presses "שמור", asserts the tab "רשימת קנייה" and the name, and saves `screens/850-1.png`; no `page.route` mock — `e2e/ui/850-1.spec.ts`

## Technical Considerations
- Dependencies: `EventPlanService.planFor`, `buildSupplierOrders`, `buildOrderMessage` and `toWhatsAppPhone` (`src/app/core/utils/supplier-orders.util.ts`), `KitchenStateService` (`productsById_`, `suppliersById_`), `MenuEventDataService`, `isActiveStage`, `ConfirmModalService`, `ReturnToService`, `BusinessService`, `cleanFloat` (`src/app/core/engine/rounding.ts`). Plans 845 (saved purchase orders) and 848 (saved prep sheets) are built first: where they already export a helper for pack counts, a merged line or a saved prep row, the builder uses it instead of the local equivalent and logs a `behaviour:` line; this plan does not write their records (see Out of Scope).
- Supplier choice: a line's supplier is whatever the event's plan chose, so a later "order by kind of goods" choice (open placeholder plan 806) flows into the merged cards without a change here; this plan adds no supplier-choice rule.
- New files needed: `shared/schemas/entities/production-unit.schema.ts`, `src/app/core/models/production-unit.model.ts`, `src/app/core/services/production-unit-data.service.ts`, `src/app/core/engine/merged-plan.ts` (+spec), `src/app/pages/production-units/` (ts, html, scss, spec), `e2e/ui/850-1.spec.ts`.
- Model changes: new `ProductionUnit` type; no change to `MenuEvent`.
- Backend / API: no new route; the unit is saved through the generic data route (`/api/v1/data/productionUnits`). Run `pnpm run build:schemas` before the server tests so `server/generated/` picks up the schema.
- Auth and validation: any signed-in member of the business may read and write units; the strict Zod schema validates name length, 1–30 event ids and the snapshot on every write; the unit never carries money, so `MONEY_FIELDS` is untouched.
- Security surface: no secret and no outside service; the WhatsApp link opens the supplier's own number from the supplier record, as the single-event screen does. Event ids in a unit are not checked against the member's visible events on the server (the lists show only the events the client loaded for that member).
- Data / migration: none. A new collection with no existing data; no stored event changes.
- Project checks: reuse check, dictionary keys, logical CSS, `[appDisabledWhy]` for disabled hints, new-collection checklist (`collections.js`, schema, `generic.js`, invariants test), breadcrumbs rows, `log-query` check, `pnpm run build:schemas` before server tests.

## Out of Scope
- Writing saved purchase-order records (plan 845) or saved prep-sheet records (plan 848) from a unit, status flows, goods receiving against the unit: follow-up once 845 and 848 are built; this plan keeps its own send snapshot so the "changed since sent" mark works on its own.
- Offsetting stock already on the shelf from the merged list (audit K-05): follow-up that depends on this plan.
- A production-day schedule, oven or kitchen capacity, and a timeline across the events (audit K-02 and the gaps list).
- A printed or Excel version of the merged lists: the single-event prep sheets keep their print and Excel export; a merged print is a follow-up.
- Prices, totals and savings on the merged cards: this page shows quantities only.
- Choosing a supplier per kind of goods (placeholder plan 806): not built here; the merged cards follow each event's plan.
- Changing the single-event supplier orders or prep sheets.
- Hiding money from cooks: wave 3.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 2 (catering). Source: audit-K.md K-01. Decisions: Human 2026-12-01 / 2026-12-03.
- Audit check: the audit is right that supplier orders (`supplier-orders.component.ts`) and prep sheets (`prep-sheets.component.ts`) take one `event` input and compute from `EventPlanService.planFor(event)`, that the menu-library list has no row selection, and that no production-unit entity exists. Not in the audit: the engine does not round up to whole packs (`buyQty` is the net quantity over the waste divisor, `purchase.count` only a division), so merging is a plain sum with no "buy fewer boxes" saving; if plan 845 adds pack rounding the builder merges before rounding. The list's selection bar is built for bulk edit and delete, so the events are ticked on the unit's own form instead of changing a shared piece. I read 845 as the saved purchase order and 848 as the saved prep sheet from the program table order; the builder checks their saved plans and corrects the Depends-on if a number differs.
- behaviour: the unit stores event ids, not copies of the events, so any change to an event shows in the unit at once; the "changed since sent" mark is what tells the chef the order is now stale.
- behaviour: pressing "שליחה בוואטסאפ" or "העתקה" counts as sent (the app cannot see the message leave), and "סמן כנשלח שוב" is the manual way.
- behaviour: events offered in the picker are those in a live stage (`isActiveStage`), not "לא נסגר"; an event in a unit that later moves to "לא נסגר" stays in the unit and in the lists until the chef unticks it.
- behaviour: the merged page shows quantities only, no prices, so staff see it without a money rule.
- behaviour: a snapshot difference counts above 0.01 in the line's unit, so rounding noise never marks an order as changed.
- Evidence (builder): `pnpm run build:schemas` → exit 0; `pnpm exec ng build` → exit 0; `pnpm run lint` → exit 0 (0 errors); focused `ng test` of `merged-plan.spec.ts` + `production-units.page.spec.ts` → 22 of 22 pass; kit-checks → ok (6 checks); kit-manifest-check → ok; override-check, lint:icons, lint:no-native-select, plan-ledger-check, breadcrumbs-check → exit 0.
- Plans 845 and 848 were built first; the plan's own send snapshot is kept (out of scope to write their records), no helper of theirs was reused for pack counts: the merge sums the per-event `purchase.count` / `pack.count` the single-event cards already hold.
- behaviour: the tabs are two `c-chip--tab` buttons in the page (the app's `app-tab-chips` is the router sub-nav, not a content tab) — reverse: swap for a shared tab piece when one exists.
- behaviour: the two buttons read "שליחה בוואטסאפ" and "העתקה" (two added keys `production_unit_send_whatsapp`, `production_unit_copy`) so the card text matches the plan; the single-event screen keeps its own wording.
- behaviour: with a date range set, events with no date are not offered (and never auto-ticked); with no range every live event is listed and none is ticked — reverse: show the undated group always.
- behaviour: the "ייצור משותף" header button and the empty states use the already registered `clipboard-list` icon, not the new `layers`: the menu-library list spec (outside this plan's scope) builds its icon set from `TEST_LUCIDE_ICONS`, which has no `layers`, and 32 of its cases failed with it — reverse: register `layers` in `app.config.ts` and `src/testing/test-lucide-icons.ts` and swap the name.
- seen: shared/schemas/modules-pure.ts:57 — `MODULE_OF_TYPE` has no `productionUnits` entry, so the generic data route is not gated by the `events` module (the page routes are); the file is outside this plan's scope.
