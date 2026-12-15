# Plan 862 — Waste logging: a thirty-second form for what was thrown away, and where the loss comes from

Status: draft
Depends-on: 861
Snapshot: 055badcd

## Problem Statement
A restaurant kitchen throws food away every day: a tray of cut vegetables that went off, a sauce made too much of, a dish dropped on the floor, a case past its date. Today the app has no place to write that down (audit R-05). The only traces are a global "waste percent" typed once in the business baseline settings, and the dish return reasons on the monthly sales page, which count portions per month and say nothing about ingredients, preps, stations or money. So the owner cannot answer "what do we throw away, why, and what does it cost?", and the stock numbers drift away from the truth because nothing takes the thrown-away goods off the shelf.

This plan adds one quick form and one small report. The form is built for a phone at the pass or the walk-in: pick what was wasted (a product, a prep or a dish), type how much, tap a reason, tap the station if it is not already filled, save. Each save is one tap-and-go record. When the thing wasted is a product, the same save also takes it off the stock through the stock ledger of plan 861 (a waste movement), so the on-hand number follows reality. Under the form, a report shows the chosen period by reason, by station and the most wasted items, with money for the owner only.

Facts found in the code (`origin/orch/pilot-1b`) and in the audit:
- There is no waste entity, route or screen (audit R-05). `wastePct` is a business-wide baseline estimate (`src/app/core/models/business-report.model.ts`), and `DISH_RETURN_REASONS` in `shared/schemas/entities/dish-sales-month.schema.ts` (`guest_returned`, `kitchen_mistake`, `staff_meal`, `comp`, `expired`, `other`) are portions per month. Neither is touched; the new reason list reuses the same meanings in its own list.
- Plan 861 (the stock ledger, drafted in the same batch, not yet saved) adds the movements collection and a server helper that appends one movement, with a `waste` movement type. This plan only appends through that helper and never reads or changes the ledger's own documents. Step 0 pins the exact names and the sign convention against 861's built code.
- The pattern to copy is the stock count (plan 635) and plan 846's receiving: a router-written collection (`routerWrites: true` in `server/constants/collections.js`, the generic data API only reads it), a router file checking each body with a shared Zod schema, base amounts worked out on the server with `toBase` and `loadUnitRates`, and the stored document checked with `checkStoredDoc`. The browser page sits under the inventory group next to the stock count (`/inventory/count`, route in `src/app/app.routes.ts`, chip in `src/app/core/components/tab-chips/tab-chips.component.ts`).
- A recipe or dish has a `defaultStation` (`shared/schemas/entities/recipe.schema.ts`) and the kitchen's stations come from `StationRegistryService` (taxonomy kind `station`). A product has no station; waste of a product has the station the person taps, or none ("כללי").
- Cost: the app already prices a product, a prep or a dish with `RecipeCostService.getCostForIngredient({ type: 'product' | 'recipe', referenceId, amount, unit })`. Waste cost is therefore worked out in the browser at today's prices and shown to the owner and the consultant only (`PermissionService.isOwner_()`). No money is stored on the waste record, so `MONEY_FIELDS` does not change and a price change later does not rewrite history; the report says "לפי מחירים של היום".
- Product and prep quantities of different units cannot be added together, so the report counts entries and, for the money view, adds cost, never raw quantities of mixed units.
- Hiding money from cooks on every read is wave 3 (P-01) and is not done here; this screen simply does not draw cost for staff.

## Goals & Success Criteria
**Primary:** a cook opens "פסולת" in the inventory chips, picks what was wasted, types the amount, taps a reason and saves in under thirty seconds; the entry shows in today's list and in the report, and when it was a product the stock on hand goes down by that amount through the ledger.

- [auto] `pnpm run test:server` → exit 0, and every test in `server/test/waste.test.js` passes (a product entry is stored with `baseQuantity` and appends exactly one waste movement through the ledger helper; a prep and a dish entry are stored with no movement and no `baseQuantity`; any member of the business may create; an unknown product, prep or dish id, a unit that does not convert, a reason that is not on the list, a negative or zero amount, an amount above 100000, a `wastedAt` in the future or older than 30 days, a repeated body key and a body of an unknown shape each answer 400; if the ledger append fails the entry is not stored and the answer is 500; voiding sets `voidedAt` and appends the opposite movement, voiding twice answers 409 `ALREADY_VOIDED`; staff may void only their own entry and get 403 on another member's, the owner and consultant may void any; `GET /api/v1/waste?from=&to=` returns the period's entries newest first without voided ones, refuses a range over 92 days with 400, and never returns another business's entries; a user of another business gets 404 on void).
- [auto] `pnpm run test:ci` → exit 0, including `src/app/pages/inventory/components/waste/waste.service.spec.ts` (the URLs; grouping of entries by reason, by station and by item; cost added only for entries whose item still exists and is priced, the others counted as "ללא מחיר"; period bounds for today, 7 days and 30 days), `src/app/pages/inventory/components/waste/waste.component.spec.ts` (the form starts empty with the save button blocked and a reason shown; picking a prep fills its station and unit; saving resets the item and amount but keeps the kind and station; no cost column or total for staff; the empty and error states) and the chip case in `src/app/core/components/tab-chips/tab-chips.component.spec.ts` (the «פסולת» chip shows in the inventory group).
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run lint` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/862-1.spec.ts`: signed in as the QA account, open `/inventory/waste`, pick the first product in the item picker, type 2 in the amount, press "שמור פסולת" → the text "הפסולת נשמרה" shows on the page.
- [human] Card — on a phone, open the inventory chips and tap «פסולת»; tap «מוצר», pick a product, type an amount, tap the reason «פג תוקף» and press «שמור פסולת»: a message «הפסולת נשמרה» shows, the item and amount fields are empty again, and the entry shows at the top of «היום» with your name and the time.
- [human] Card — open the stock count page for the same product before and after the entry: the "on hand" figure the app shows for it is lower by the amount you wasted (ledger from plan 861). Then press «ביטול» on the entry in today's list and confirm: the entry disappears from the report and the on-hand figure goes back.
- [human] Card — pick «הכנה» (a prep) and then «מנה» (a dish): the station chip fills itself from the recipe's station and the unit is the recipe's yield unit; save one of each and see both in the report.
- [human] Card — as the owner, the report shows the period chips «היום», «7 ימים», «30 יום», the groups by reason, by station and the top wasted items, and money next to each with the line «לפי מחירים של היום»; as a staff member the same page shows counts and no money anywhere.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (here: "שמור פסולת" while no item or no amount is chosen)
- [human] the list's page with no items · open the page · a message says the list is empty (here: a day with no entries shows "לא נרשמה פסולת היום", and a period with none in the report shows "אין פסולת בתקופה הזו")
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (here: the report with the server stopped shows "לא ניתן לטעון את הפסולת" with a retry, and a failed save keeps what was typed)
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (here: the item picker and the cancel-entry confirm question)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (here: the reason chips)
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own (here: the report panel)

## Execution Mode
- Parallel: yes — shares append-only files (`public/assets/data/dictionary.json`, `src/app/app.routes.ts`, `docs/brain/component-families.md`, `docs/brain/inventory.md`, the two `breadcrumbs.md`, `shared/schemas/entities/index.ts`, `server/constants/collections.js`, `server/app.js`, `src/app/core/services/http-storage.adapter.ts`, `src/app/core/components/tab-chips/tab-chips.component.ts`) with siblings 857–869.
- Concurrent plans: 860, 863 (same wave-3b run). 861 (the stock ledger — this plan starts only after it is merged); the stock-count and par-level plans of this wave may also add a chip to the inventory group; they add, never rewrite.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/waste-entry.schema.ts
shared/schemas/entities/index.ts
shared/schemas/waste/waste-input.schema.ts
server/constants/collections.js
server/db.js
server/routes/waste.js
server/app.js
server/test/waste.test.js
server/breadcrumbs.md
src/app/core/services/http-storage.adapter.ts
src/app/core/components/tab-chips/tab-chips.component.ts
src/app/core/components/tab-chips/tab-chips.component.spec.ts
src/app/pages/inventory/components/waste/waste.service.ts
src/app/pages/inventory/components/waste/waste.service.spec.ts
src/app/pages/inventory/components/waste/waste.component.ts
src/app/pages/inventory/components/waste/waste.component.html
src/app/pages/inventory/components/waste/waste.component.scss
src/app/pages/inventory/components/waste/waste.component.spec.ts
src/app/pages/breadcrumbs.md
src/app/app.routes.ts
public/assets/data/dictionary.json
docs/brain/component-families.md
docs/brain/inventory.md
e2e/ui/862-1.spec.ts
server/test/business-data.test.js
server/test/collections.test.js
server/test/cross-business.test.js
server/test/generic-lineage.test.js
server/test/helpers/app.js
server/test/menu-design-schema.test.js
server/test/restaurant-registry.test.js
src/app/core/guards/pending-changes-routes.spec.ts
src/app/core/services/async-storage.service.spec.ts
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

- INV-1: preserves — `server/routes/waste.js` authorises a new entry with `assertCan(req, res, 'create', { type: 'wasteEntries' })` (any member), a void with `assertCan(req, res, 'delete', { type: 'wasteEntries', doc })` (staff only their own, owner and consultant any), and reads with `scopeFilter(req)`; `permissions.js` is not edited; the report's money is drawn only when `PermissionService.isOwner_()` and is worked out in the browser, never stored.
- INV-2: preserves — every query goes through `scopeFilter` / `stampNew` of `server/utils/business-scope.js`; `wasteEntries` is not cloneable, so a new business starts with none; the business is the one in the signed token.
- INV-3: preserves — one request writes the entry and its ledger movement together (the entry first, the movement through 861's helper second, the entry removed again if the movement fails; a void sets `voidedAt` with a conditional filter first and appends the opposite movement second, putting `voidedAt` back on failure); the client never loops writes.
- INV-4: preserves — the entry shape and the request body are Zod schemas under `shared/schemas`; the router checks the body with `wasteInputSchema` and the stored document with `checkStoredDoc('wasteEntries', …)` before writing.

## Reuse Check

- `waste.component.ts` (the waste form and report, with its page-local `.wst-panel`, `.wst-tap`, `.wst-save`, `.wst-state`, `.wst-report`, `.wst-reasons` placement classes) — family: page-entry-loading — rung: 3 — why: it follows the stock count page next door (item picker `CustomSelectComponent`, amount `CounterComponent`, chips from the shared `c-chip` family, `app-empty-state`, `app-loader`); no existing screen logs waste, so the component is new while every piece in it is reused.
- `waste.service.ts` (the browser's one client of the waste routes, and the pure grouping and period functions) — family: entity-data-service — rung: 3 — why: it follows `StockCountService` (one `url_` helper over `API.*`, `firstValueFrom`); the grouping functions sit in the same file because only this page uses them, so no new util file is created.
The station choices reuse `StationRegistryService`, the unit choices for a product reuse `unitOptionsFor` from `src/app/core/utils/stock-count.util.ts`, and cost reuses `RecipeCostService`. The component's `wst-*` classes live in its `.scss`, so no new `.c-*` class is created.

## Adopt Check
- none — why: no npm package is added; ids come from `newId` (server), the base amount is the existing `toBase`, and the grouping is plain array code.

## Defaults

- unsaved-changes-on-leave — exception — why: the form holds one half-typed line at most and saves in one tap; leaving drops it, as on the quick forms elsewhere, and nothing already saved is lost.
- confirm-destructive-action — applies — how: «ביטול» of an entry asks with the shared confirm modal before it voids the entry and puts the stock back.
- empty-state-on-list — applies — how: an empty today list and an empty report period each show `app-empty-state` with the messages `waste_empty_today` and `waste_empty_period`.
- loading-and-error-states — applies — how: the report panel shows `app-loader` until the entries load, and `app-empty-state` with `alert-triangle`, the message `waste_load_failed` and a `retry` button when loading fails.
- loader-centered — applies — how: the loader is the shared `app-loader`, centred in the report panel.
- hints-in-tooltips — applies — how: the reason chips explain themselves with `[appTooltip]`, never as text on the page.
- house-tooltip — applies — how: every hint uses `[appTooltip]` / `[appDisabledWhy]`, never a browser `title`.
- tooltip-tap-dismiss — applies — how: the tooltips come from the shared directives, which already handle tap and dismiss.
- disabled-explains-why — applies — how: "שמור פסולת" uses `[appDisabledWhy]` with `waste_save_blocked`.
- unit-dropdown-add — exception — why: no unit dropdown with an add option is added; a product's units come from its own list and a recipe's unit is fixed.
- leave-and-return — exception — why: the page holds no work that another page must return to.
- app-list-container — exception — why: today's entries and the report are short panels of rows, not a list page.
- house-column-carousel — exception — why: no table with columns is added; the report groups are lists of rows.
- house-sideways-row — exception — why: no row of chips wider than the screen is added; the reason and station chips wrap.
- one-breakpoint-set — applies — how: the component `.scss` uses the app's breakpoint variables only, if it needs a media query at all.
- anchored-popup — exception — why: no small box beside a control is added other than the shared tooltip and the picker's own list.
- modal-centered — applies — how: the cancel-entry question is the shared confirm modal, which opens centred.
- modal-scrollable — exception — why: no popup with long content is added.
- house-keyboard-focus — applies — how: every chip and button is a native control with the app's focus ring; the shared modal returns the focus to what opened it.
- row-action-icons — applies — how: the cancel action on an entry row is an icon button with `[appTooltip]` using the registered `trash-2` icon.
- live-summary — applies — how: the report's totals and groups are `computed()` over the loaded entries and the chosen period.
- dropdown-opens-down — applies — how: the item picker is the shared `CustomSelectComponent`, which opens downward.
- house-scroll — applies — how: the page scrolls as a whole page and the component `.scss` sets no `overflow: auto`.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: plan 861's movements collection name, its Zod schema, its movement `type` values (this plan needs `waste`), the server helper that appends one movement (name, arguments, and the sign convention: whether a removal is a negative `baseQuantity` or a positive one with a type), how a movement names its source (this plan passes the waste entry's id), and whether the helper can run inside the caller's try/catch so the entry can be removed when it throws; `StockCountService`, `convertLines` and `readInput` in `server/routes/stock.js`; `toBase` and `loadUnitRates`; `unitOptionsFor` in `src/app/core/utils/stock-count.util.ts`; `RecipeCostService.getCostForIngredient`; `StationRegistryService.stations_`; `KitchenStateService.productsById_` and `recipesById_` (which holds both preps and dishes); `CHIPS_BY_GROUP.inventory` in `tab-chips.component.ts`; `API` in `src/app/core/services/http-storage.adapter.ts`. If a name in 861 differs from this plan, use 861's name in the files of this plan and write one line in Execution Notes. If 861 has no appending helper (only a router), add the movement by a direct insert into 861's collection with 861's schema and note it in Execution Notes.

## User Stories
- As a cook at the walk-in, I want to log a wasted tray in a few taps on my phone, so that I do it at once instead of never.
- As a sous chef, I want to say why it was thrown away (expired, overproduction, dropped, staff meal), so that the same mistake is not repeated.
- As a chef, I want the waste of a product to take it off the stock, so that the stock number is closer to what is on the shelf.
- As a cook who tapped the wrong item, I want to cancel my entry, so that the numbers stay honest.
- As an owner, I want to see what we waste by reason, station and item for a week or a month, and what it costs, so that I know where the money leaks.
- As an owner, I want staff meals and comps kept apart from real waste by their reason, so that they do not look like spoilage.

## Functional Requirements

### Must Have (P0)
- [ ] The page is `/inventory/waste` (child of `inventory`, `authGuard`), reached by a new chip «פסולת» in the inventory chip group (icon `trash-2`). It has three parts, top to bottom: the form, today's entries, the report.
- [ ] The form has: kind chips «מוצר» / «הכנה» / «מנה» (default product); the item picker (products, preps or dishes of the business according to the kind; type to search); the amount (`CounterComponent`) with the unit (for a product, its units from `unitOptionsFor`; for a prep or dish, the recipe's `yieldUnit`); reason chips (the nine reasons below, none chosen at the start); station chips from `StationRegistryService` plus «כללי» (picking a prep or dish fills its `defaultStation`, the person may change it); an optional short note (up to 200 characters); the button «שמור פסולת».
- [ ] The reasons are the fixed list `WASTE_REASONS`: `expired` «פג תוקף», `spoiled` «התקלקל», `overproduction` «ייצור עודף», `prep_trim` «גזרים והסרות בהכנה», `dropped` «נפל או נשפך», `returned` «הוחזר על ידי אורח», `staff_meal` «ארוחת צוות», `comp` «על חשבון הבית», `other` «אחר». The list lives in the shared input schema file so the server and the page use the same one.
- [ ] Saving is blocked, with the reason shown in a tooltip, until an item, an amount above 0 and a reason are chosen.
- [ ] `POST /api/v1/waste` takes `{ kind, itemId, quantity, unit, reason, station?, note?, wastedAt? }`. The server checks the item exists in the business (`products`, or `recipes` for a prep, `dishes` for a dish, not deleted), works out `baseQuantity` for a product with `toBase` and `loadUnitRates` (a unit that does not convert answers 400 `UNIT_NOT_CONVERTIBLE`), takes `itemName` from the stored item (the client's name is never trusted) and `wastedAt` defaults to now (a `wastedAt` in the future by more than a day or older than 30 days answers 400). Any member of the business may create.
- [ ] When the kind is `product`, the same request appends one `waste` movement through the stock ledger of plan 861 with the entry's `_id` as its source and `baseQuantity` as its amount; the entry is stored first and removed again if the append throws, and the answer is then 500 with nothing left behind. Preps and dishes append no movement (the ledger counts products only).
- [ ] `POST /api/v1/waste/:id/void` marks an entry as cancelled (`voidedAt`, `voidedBy`) and, for a product entry, appends the opposite movement through the ledger. Allowed for the entry's creator, and for the owner and consultant on any entry (`assertCan('delete', { type, doc })`); a second void answers 409 `ALREADY_VOIDED`; an unknown id or one of another business answers 404.
- [ ] `GET /api/v1/waste?from=<ms>&to=<ms>` returns the business's entries in the range, newest first, without voided ones, at most 2000; a range longer than 92 days or a missing bound answers 400. Every member may read.
- [ ] Today's entries (Israel calendar day) show under the form as rows: time, item name, amount and unit, reason, station, who logged it, and a «ביטול» icon button that asks for confirmation. A staff member sees the button only on his own rows.
- [ ] The report has period chips «היום» (default), «7 ימים», «30 יום». For the period it shows the number of entries, then three groups: by reason (every reason with entries, most first), by station («כללי» for none), and the ten items with the most entries (name and count). For the owner and consultant each row also shows its cost, and the top shows the total, with the line «לפי מחירים של היום»; entries whose item was deleted or has no price are counted in a line «{n} רשומות ללא מחיר». Staff see counts only.
- [ ] Cost of an entry is worked out in the browser with `RecipeCostService.getCostForIngredient` (`type: 'product'` for a product, `'recipe'` for a prep or dish, `referenceId` the item id, the entry's amount and unit). Nothing money is stored on the entry, and `MONEY_FIELDS` is not changed.
- [ ] After a save the form clears the item and amount but keeps the kind, the reason and the station, so a run of similar entries is quick; the saved message «הפסולת נשמרה» shows and today's list updates without a reload.
- [ ] A failed save keeps what was typed and shows the usual error message; a failed load of the report shows the error state with a retry.
- [ ] The new collection `wasteEntries` is `routerWrites: true`, not cloneable and not soft-deleted: the generic data API reads it and every write answers 405.

### Should Have (P1)
- [ ] The kind and station of the last entry are remembered for the session (a signal in the component), so a cook working one station does not tap them again after a reload of the report.
- [ ] A row in the top-items group links to nothing yet but shows the item's most common reason in small text.

### Nice to Have (P2)
- [ ] A photo of the wasted food — follow-up (see Out of Scope).

## UI/UX Notes
- Page recipe: a quick-entry page like the stock count next door — an `app-page-header` with the title «פסולת», then panels as `<section class="c-glass-panel">` with an `h2`: the form («רישום פסולת»), «היום», «דוח». Chips use the shared `c-chip`. The save action is `.c-btn-primary`; the cancel icon on a row is the shared icon-button. Loading, empty and error states as listed in Defaults. RTL; logical properties only; no new `.c-*` class; a few component-scoped `wst-*` rules in `waste.component.scss` for tap targets (min 44px high chips and buttons) and the report rows.
- On a phone the form is one column and the save button is full width at the end of the form; the reason chips wrap into rows of three.
- New dictionary keys (append only, section `general`, prefix `waste_`): `waste_chip` «פסולת»; `waste_title` «פסולת»; `waste_form` «רישום פסולת»; `waste_kind_product` «מוצר»; `waste_kind_prep` «הכנה»; `waste_kind_dish` «מנה»; `waste_item` «מה נזרק»; `waste_amount` «כמות»; `waste_reason` «סיבה»; `waste_station` «עמדה»; `waste_station_none` «כללי»; `waste_note` «הערה»; `waste_save` «שמור פסולת»; `waste_saved` «הפסולת נשמרה»; `waste_save_failed` «לא ניתן לשמור את הפסולת»; `waste_save_blocked` «בחרו מה נזרק, כמות וסיבה»; `waste_reason_expired` «פג תוקף»; `waste_reason_spoiled` «התקלקל»; `waste_reason_overproduction` «ייצור עודף»; `waste_reason_prep_trim` «גזרים והסרות בהכנה»; `waste_reason_dropped` «נפל או נשפך»; `waste_reason_returned` «הוחזר על ידי אורח»; `waste_reason_staff_meal` «ארוחת צוות»; `waste_reason_comp` «על חשבון הבית»; `waste_reason_other` «אחר»; `waste_reason_hint_staff_meal` «ארוחת צוות ועל חשבון הבית נספרות בנפרד מקלקול אמיתי»; `waste_today` «היום»; `waste_empty_today` «לא נרשמה פסולת היום»; `waste_empty_period` «אין פסולת בתקופה הזו»; `waste_load_failed` «לא ניתן לטעון את הפסולת»; `waste_cancel` «ביטול»; `waste_cancel_confirm` «לבטל את הרשומה? הכמות תחזור למלאי.»; `waste_cancelled` «הרשומה בוטלה»; `waste_report` «דוח פסולת»; `waste_period_today` «היום»; `waste_period_7` «7 ימים»; `waste_period_30` «30 יום»; `waste_entries_count` «{n} רשומות»; `waste_by_reason` «לפי סיבה»; `waste_by_station` «לפי עמדה»; `waste_top_items` «הנזרקים ביותר»; `waste_cost_total` «עלות כוללת»; `waste_cost_note` «לפי מחירים של היום»; `waste_unpriced` «{n} רשומות ללא מחיר»; `waste_logged_by` «נרשם על ידי {name}»; `waste_most_common_reason` «הסיבה הנפוצה: {reason}».

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Define what a waste entry is and what the form may send — a Zod `wasteEntrySchema` (kind of `product | prep | dish`, `itemId`, `itemName`, `quantity`, `unit`, optional `baseQuantity`, `reason`, optional `station`, optional `note`, `wastedAt`, `createdByName`, optional `voidedAt` and `voidedBy`), registered as `wasteEntries` in the entity index; in `waste-input.schema.ts` write `wasteInputSchema` (the POST body, strict, bounded: amount above 0 up to 100000, text up to 80 and notes up to 200), the `WASTE_REASONS` list and the `WasteKind` type, used by the server and the page — shared/schemas/entities/waste-entry.schema.ts, shared/schemas/entities/index.ts, shared/schemas/waste/waste-input.schema.ts
- [x] A2: Register the collection and index it — add the `wasteEntries` entry to `COLLECTIONS` with `userData: true`, `cloneable: false`, `backup: true`, `softDelete: false`, `routerWrites: true`, and the index `waste_business_wasted` on `{ businessId: 1, wastedAt: -1 }` (non-unique) to `server/db.js` — server/constants/collections.js, server/db.js
- [x] A3: Build the waste router — `server/routes/waste.js` with `POST /` (body checked by `wasteInputSchema`; `assertCan('create')`; item loaded with `scopeFilter` and `LIVE`; `baseQuantity` through `toBase` and `loadUnitRates` for a product; entry built with `stampNew`, `newId`, `actorOf` and checked with `checkStoredDoc`; entry inserted first, then the `waste` movement appended through plan 861's helper for a product, the entry removed again and a 500 answered when the append throws; log keys `waste.created`, `waste.failed`), `POST /:id/void` (as in Must Have, with the conditional filter on `voidedAt` not set and the opposite movement; `voidedAt` put back when the append fails) and `GET /` (range, newest first, voided left out, limit 2000, 400 on a bad range); the router uses `dataWriteLimiter` and `verifyToken` like `stock.js`; mount it at `/api/v1/waste` — server/routes/waste.js, server/app.js
- [x] A4: Test the server door — write `server/test/waste.test.js` with the cases listed in Done-when, in the style of the stock-count server test (owner, staff and outsider tokens; products, a prep and a dish inserted directly into the test database; the ledger collection emptied before each test and read back to check the movement); add the router to `server/breadcrumbs.md` — server/test/waste.test.js, server/breadcrumbs.md
- [x] A5: Add the browser's client and the report maths — `API.waste(path)` in the API adapter and `WasteService` with `create(input)`, `void(id)` and `load(from, to)` in the style of `StockCountService`, plus the exported plain functions `periodBounds(period, now)` (Israel calendar days), `groupEntries(entries)` (by reason, by station, top ten items with their most common reason) and `costOfEntries(entries, costOne)` (total, per group, and the count of entries that could not be priced); spec for the URLs, the grouping, the cost sums and the period bounds — src/app/core/services/http-storage.adapter.ts, src/app/pages/inventory/components/waste/waste.service.ts, src/app/pages/inventory/components/waste/waste.service.spec.ts
- [x] A6: Build the page — standalone `WasteComponent` (`OnPush`; signals only; `inject()`; the class layout of the angularComponentStructure skill) with the form, today's list with the cancel button and the shared confirm, the period chips and the report; money only when `PermissionService.isOwner_()`; cost through `RecipeCostService.getCostForIngredient`; the item picker built from `KitchenStateService.productsById_` for a product and from `recipes_` filtered by `recipeType` for a prep or a dish; station chips from `StationRegistryService`; styles in the component `.scss` with logical properties; spec with the cases listed in Done-when — src/app/pages/inventory/components/waste/waste.component.ts, src/app/pages/inventory/components/waste/waste.component.html, src/app/pages/inventory/components/waste/waste.component.scss, src/app/pages/inventory/components/waste/waste.component.spec.ts
- [x] A7: Reach the page — append the route `waste` under `inventory` in `app.routes.ts` (`authGuard`), and the chip `{ id: 'waste', labelKey: 'waste_chip', icon: 'trash-2', path: '/inventory/waste' }` at the end of the inventory group in `tab-chips.component.ts`, with the spec case that the chip shows — src/app/app.routes.ts, src/app/core/components/tab-chips/tab-chips.component.ts, src/app/core/components/tab-chips/tab-chips.component.spec.ts
- [x] A8: Add the Hebrew texts — append the dictionary keys listed in UI/UX Notes — public/assets/data/dictionary.json
- [x] A9: Register the new pieces — one line each for `WasteComponent` and `WasteService` in `docs/brain/component-families.md` and `docs/brain/inventory.md` (append), and a line for the new folder in `src/app/pages/breadcrumbs.md` — docs/brain/component-families.md, docs/brain/inventory.md, src/app/pages/breadcrumbs.md
- [x] A10: One browser check — write `e2e/ui/862-1.spec.ts` as in the Done-when: sign in with `signInQa`, open `/inventory/waste`, pick the first product, type 2, press "שמור פסולת", save a screenshot, then cancel the entry through the UI so the QA data stays clean; run it with `pnpm exec playwright test e2e/ui/862-1.spec.ts` against the slot seeded with `pnpm run seed:qa` — e2e/ui/862-1.spec.ts

## Technical Considerations
- Dependencies: plan 861 (the ledger, its `waste` movement type and its append helper); `toBase`, `loadUnitRates`, `checkStoredDoc`, `scopeFilter`, `stampNew`, `assertCan`, `actorOf`, `newId`, `dataWriteLimiter`, `LIVE`; `PermissionService`, `UserMsgService`, `KitchenStateService`, `StationRegistryService`, `RecipeCostService`, `unitOptionsFor`.
- Backend / API: three routes under `/api/v1/waste` (bodies in A3); a new router-written collection `wasteEntries`; one movement appended per product entry and one opposite movement per void, both through 861's helper.
- Auth and validation: `verifyToken`; any member creates and reads; void follows the delete rule (own entry for staff, any for owner and consultant); body checked by `wasteInputSchema` and the stored document by `checkStoredDoc`; amounts bounded; text trimmed, length-limited and shown only through Angular text binding.
- Security surface: a new write route on a new router covered by the data write limiter; free text (the note) is shown only to members of the same business; no secret and no outside call. No money is stored; the owner's cost is computed in the browser, and the products' prices stay as readable by staff as they are today until wave 3 (P-01).
- Data / migration: none — a new collection and no change to an existing document. The first entries start the ledger movements; goods wasted before 861 shipped are not back-filled.
- Project checks: signals only and `inject()`; no `any`; single quotes and no semicolons in `.ts`; double quotes in `.html`; Hebrew through `translatePipe` + `dictionary.json`; logical CSS only; the Lucide icons `trash-2` and `alert-triangle` must be registered in `src/app/app.config.ts` (verify before use; `trash-2` is already used by the dashboard chips; if `alert-triangle` is missing, use a registered icon or STOP and offer `approved: src/app/app.config.ts`); folder maps updated (`server/breadcrumbs.md`, `src/app/pages/breadcrumbs.md`).

## Out of Scope
- Theoretical versus actual stock and food-cost variance — wave 4 (R-08); the waste entries and movements are its input.
- Taking the ingredients of a wasted prep or dish off the stock (explosion into products) — follow-up; today only a product entry moves the ledger.
- Waste by shift, photo of the waste, a daily waste target or an alert when waste rises — follow-up.
- Editing an entry after saving — a mistake is cancelled and entered again.
- Daily sales and POS import (R-07), the cook home screen with a waste shortcut (R-10, waits for P-01) — not here.
- Hiding product prices from staff on every read — wave 3 (P-01); this screen only does not draw them.
- The dish return reasons on the monthly sales page and the baseline `wastePct` — untouched.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 3. Source: audit-R.md R-05. Decisions: Human 2026-12-01 / 2026-12-03.
- Drafted against `origin/orch/pilot-1b`; plan 861 was not saved when this was written, so its names are pinned in Step 0.
- Chosen without asking (behaviour): waste cost is not stored; it is worked out in the browser at today's prices for the owner and consultant. Simplest option and keeps `MONEY_FIELDS` unchanged; the Human can ask for a stored cost snapshot later.
- Chosen without asking (behaviour): only a product entry moves the stock ledger; a prep or dish entry is a record and a report row only.
- Chosen without asking (behaviour): an entry cannot be edited; it can be cancelled (void) by its creator or by the owner and consultant, which puts the stock back.
- Chosen without asking (behaviour): staff meals and comps are reasons in the same list, shown as their own rows in the report, rather than a second screen.
- Chosen without asking (behaviour): reports group by entry count, never by adding quantities of different units; money is the only total.
- Chosen without asking (behaviour): entries older than 30 days cannot be logged, and the report reads at most 92 days.

### Build (2026-12-07)
- Step 0 not needed (`REALITY: clean`). 861's names: collection `stockMovements`, helper `recordMovements(req, bodies)` in `server/utils/stock-ledger.js`, `kind: 'waste'`, signed `quantity` (minus takes out), source fields `sourceId` + `sourceLine`. 861's `sourceType` list has no waste value and its schema is outside this scope, so the movement carries `sourceId` (the entry) and no `sourceType`; line 0 is the waste, line 1 the cancel. Both movements are dated at the entry's `wastedAt`, so they cancel out on either side of a stock count.
- A product amount over 1,000,000 base units answers 400 `BAD_QUANTITY` (the ledger's own limit).
- "A repeated body key": the waste route has its own JSON parser, mounted before the global one in `server/app.js`, that notes a repeated top-level key.
- The page loads the last 30 days once; today's list and every period are cut from it.
- `docs/brain/inventory.md` is generated: it was rewritten by `node scripts/inventory.mjs` (which also repaired three stacked "+N more" lines), not edited by hand.
- behaviour: the note field is cleared after a save, with the item and amount.
- behaviour: the tooltip is on the two chips that have a hint text (staff meal, comp).
- behaviour: the item picker has no "add new" row.
- behaviour: the confirm button of the cancel question reads «אשר» (a second «ביטול» would sit beside the modal's own cancel).
- behaviour: a failed cancel shows the same message as a failed save.
- A10: `e2e/ui/862-1.spec.ts` is written, not run (no running app or QA login in the build folder). It also taps a reason, which saving needs.

Evidence:
- `pnpm run build` → exit 0
- `pnpm run lint` → exit 0 (0 errors)
- `pnpm run test:ci` → first run 1 failure in `qr-code.component.spec.ts` (timing, untouched file); rerun exit 0, 4879 SUCCESS
- `pnpm run test:server waste.test …` → exit 0, 207 passed
- `kit-checks.mjs --base origin/orch/pilot-w3` → `KIT_CHECKS: ok (6 checks)`, after the page moved onto the engine classes (`c-page`, `c-stack`, `c-list`, `c-note`)
- `scope-check`: run with this folder's `scripts/scope-check.mjs` (the main folder's copy reads the main folder's HEAD)
