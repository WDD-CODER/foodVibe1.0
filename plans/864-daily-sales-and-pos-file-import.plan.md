# Plan 864 — Daily sales and a POS file import

Status: draft
Depends-on: 849
Snapshot: 0b95c3d4

## Problem Statement
A restaurant's sales exist today only as one typed number per dish per month (`/restaurant-menu/sales`, plan 726). The owner has to add up a month of till slips by hand, there is no daily figure, and nothing downstream (dish analysis, theoretical stock, menu engineering) can see a single day. The audit (R-07) found that the schema already allows a sales source `import` and a table of "name printed on the sales file = this dish" aliases (`dishSalesAliases`), but there is no import screen, no route and no day level. No real POS export file from the pilot restaurant exists yet, so this plan does not guess one vendor's format: it reads any CSV or Excel file, lets the owner pick which column is the date, the item name, the quantity and (optionally) the net amount, links each printed item name to a dish once (with a portion factor) and remembers it, shows what will be saved and what is still unlinked, and saves the numbers per day. The month page can then be filled from the days with one button. A real file from the pilot restaurant is a `[human]` step at the end. Typing a day by hand, forecasting and the theoretical-stock maths are separate follow-ups.

## Goals & Success Criteria
**Primary:** an owner picks a POS sales file, chooses its columns, links the item names to dishes once, sees the totals before saving, and saves a daily record per dish; the monthly sales page can then be filled from those days.

- [auto] `pnpm run test:server` → exit 0, including the new `server/test/sales-days.test.js`: a valid import writes one day document per date with only the dishes of the caller's business; the same file sent twice gives the same totals (replace, never add); a dish id of another business → 400 `UNKNOWN_DISH`, nothing written; a date in the future or before 2020 → 400; a date inside a month that is closed (`dishSalesMonths.closedAt`) → 409 `MONTH_CLOSED` and no day of that request is written; more than 3,100 lines → 400 `TOO_MANY_ROWS`; staff → 403; a business without the `dish_analysis` module → 403; the limiter answers 429 after its budget; `GET /api/v1/sales-days?month=2026-11` returns that month's days only, owner or consultant only (staff 403), and `GET /api/v1/sales-days/month-totals?month=2026-11` returns per-dish sums; no log line holds a dish name or an amount.
- [auto] `pnpm run test:ci` → exit 0, including the new `src/app/core/utils/sales-import.util.spec.ts` (column guess from Hebrew and English headers; dates `31/10/2026`, `31.10.26`, `2026-10-31`, `2026-10-31 19:42` and an Excel serial number all read as `2026-10-31`; a quantity `1,200` and `3.5` and `-2` (a refund line, counts against the dish); names compared with the server's name rule; a portion factor of 0.5 turns 10 lines into 5; lines of the same dish and day are summed; a name linked to "skip" is left out; the unlinked list counts lines and units per name) and `src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.spec.ts` (steps, a failing save keeps the preview, staff see the no-permission state).
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Card — a real file: take the sales-by-item export you really get from the pilot restaurant's POS for one week, open `/restaurant-menu/sales/import`, pick it, choose the date, item, quantity and amount columns, link the item names to dishes, save, and compare one day's total of one dish with the POS report; the numbers match.
- [human] Card — the second file: pick the same file again; the preview says every day is "ללא שינוי" and nothing is doubled; pick a file with a new item name; it shows in the "לא מקושרים" list and the save is still possible for the linked ones.
- [human] Card — the month: open `/restaurant-menu/sales` for the month of the file, press "מילוי מהמכירות היומיות"; the sold boxes fill with the monthly totals and nothing is saved until you press save.
- [human] the list's page with no items · open the page · a message says the list is empty (check `/restaurant-menu/sales/import` before choosing a file: "עוד לא נבחר קובץ")
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (check `/restaurant-menu/sales/import` with the server stopped, then press save on a chosen file)
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (check the portion-factor box on `/restaurant-menu/sales/import`)
- [human] any form with a dropdown on a field near the bottom of the screen, and any popup with a dropdown · open the dropdown · the page or the popup scrolls down a little and the whole list shows right under the field, as wide as the field, long names wrapping; it shows at most 5 rows and scrolls inside; in a popup it floats over the content below and nothing hangs outside the popup; nothing opens above the field or to its side (check the column dropdowns and the dish dropdowns on `/restaurant-menu/sales/import`)
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (check the disabled "שמירת המכירות" button on `/restaurant-menu/sales/import` before a file is chosen)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (check the column hints on `/restaurant-menu/sales/import`)
- [human] a screen with a summary box · change one typed number without saving · the summary box shows the new result at once (change a portion-factor box on `/restaurant-menu/sales/import` and watch the units in the counts line)
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (check `/restaurant-menu/sales/import`, including a column dropdown)
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own (check the save step on `/restaurant-menu/sales/import`)

## Execution Mode
- Parallel: no with plan 849 (this plan reads its file reader, so 849 is built first) and no with any plan that appends a collection to `server/constants/collections.js`, `server/db.js` or `shared/schemas/entities/index.ts`; yes with the other wave 3 plans, whose shared files are append-only.
- Concurrent plans: 869, 857 (same wave-3 run). 857–869 (wave 3 siblings; shared files are append-only: `public/assets/data/dictionary.json`, `src/app/app.routes.ts`, `src/app/pages/breadcrumbs.md`, `server/breadcrumbs.md`).
- Isolated DB: no — one new collection, no existing document changes.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/dish-sales-day.schema.ts
shared/schemas/entities/index.ts
shared/schemas/money-fields.ts
server/constants/collections.js
server/db.js
server/utils/permissions.js
server/routes/sales-days.js
server/app.js
server/breadcrumbs.md
server/test/sales-days.test.js
server/test/collections.test.js
src/app/core/utils/sales-import.util.ts
src/app/core/utils/sales-import.util.spec.ts
src/app/pages/restaurant-menu/dish-sales/dish-sales-day.service.ts
src/app/pages/restaurant-menu/dish-sales/import/**
src/app/pages/restaurant-menu/dish-sales/dish-sales.page.ts
src/app/pages/restaurant-menu/dish-sales/dish-sales.page.html
src/app/app.routes.ts
public/assets/data/dictionary.json
src/app/pages/breadcrumbs.md
server/test/business-data.test.js
server/test/cross-business.test.js
server/test/generic-lineage.test.js
server/test/helpers/app.js
server/test/menu-design-schema.test.js
server/test/permissions.test.js
server/test/restaurant-registry.test.js
src/app/core/guards/pending-changes-routes.spec.ts
src/app/pages/frontdesk/assistant/assistant-settings.data.spec.ts
docs/workflow-kit/manifest.json
docs/brain/component-families.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

Filled from `node scripts/scope-check.mjs --arch --plan=<this file>`; each line below is one invariant the scope reaches.

- INV-1: preserves — the new type `dishSalesDays` joins `OWNER_ONLY_TYPES` in `server/utils/permissions.js`; its `rows[].netSales` is listed in `MONEY_FIELDS`; every route of the new router refuses staff (reads too), like `monthPlans`.
- INV-4: preserves — the new type has one Zod schema in `shared/schemas/entities/` and every write of the router is checked with `checkStoredDoc` before it is stored; the business always comes from the token.

## Reuse Check

- `sales-days.js` (server route: import days, list days, month totals) — family: server-auth — rung: 3 — why: same shape as `month-plans.js` (module gate, `assertCan`, scope filter, write limiter) and `product-import.js` (own limiter, row cap, counts-only logs); no second way to scope a business.
- `sales-import.util.ts` (guess columns, read dates and quantities, link names, sum per day) — family: helpers — rung: 3 — why: sits on `readImportFile` of plan 849 (`src/app/core/utils/import-file.util.ts`), which already reads CSV and Excel, caps size and rows and returns text cells; this file adds only the sales-specific rules.
- `SalesImportComponent` (the screen) — family: empty-state — rung: 3 — why: built from `app-page-header`, `app-empty-state`, `app-loader`, `app-custom-select` and `app-form-field` as they are, like the file-import screen of plan 849; no new `.c-*` class.
- `dish-sales-day.service.ts` (HTTP calls of the new router plus the alias list and alias create through the existing generic `dishSalesAliases` type) — family: http — rung: 3 — why: same shape as `DishSalesMonthDataService`.

- `.sales-import`, `.sales-import__panel`, `.sales-import__title`, `.sales-import__columns`, `.sales-import__sample`, `.sales-import__link`, `.sales-import__name`, `.sales-import__dish`, `.sales-import__factor`, `.sales-import__problems`, `.sales-import__table-wrap`, `.sales-import__found` (page-local layout classes of the import screen) — family: empty-state — rung: 2 — why: they only place shared pieces (`.c-page`, `.c-glass-panel`, `.c-stack`, `.c-cluster`, `.c-chip`); no new engine class

## Adopt Check
- none — why: files are read by plan 849's `readImportFile` (CSV by hand, `.xlsx` through the `exceljs` already in the app); no package is added.

## Defaults

- empty-state-on-list — applies — how: `app-empty-state` with "עוד לא נבחר קובץ" before a file, "לא נמצאו שורות בקובץ" for an empty file.
- loading-and-error-states — applies — how: `app-loader` while a file is read and while a save runs; `app-empty-state` with the `alert-triangle` icon and a retry button when reading, loading dishes or saving fails.
- loader-centered — applies — how: the default `app-loader` variant, centred in the panel it replaces.
- hints-in-tooltips — applies — how: each column hint and the portion-factor hint use `[appTooltip]`.
- disabled-explains-why — applies — how: the save button uses `[appDisabledWhy]` (no file, a required column missing, nothing linked yet).
- tooltip-tap-dismiss — applies — how: the shared tooltip directive [appTooltip] and appDisabledWhy (src/app/shared/tooltip/, family tooltip; reaches main with orch/biz-house, plan 762)
- dropdown-opens-down — applies — how: the column and dish dropdowns are app-custom-select, which opens its list through app-scrollable-dropdown (revealBelow in src/app/core/utils/viewport-placement.util.ts, plan 781), capped at 5 rows (plan 811)
- leave-and-return — exception — why: the screen opens from the sales page and leaves with the plain back arrow and the leave warning; it has no create-and-come-back flow.
- house-tooltip — applies — how: no browser `title` anywhere on the screen.
- app-list-container — exception — why: the preview is a capped table inside a panel, not a searchable list of records.
- unit-dropdown-add — exception — why: the screen has no unit dropdown.
- one-breakpoint-set — applies — how: media queries, if any, use `$break-phone-max` and `$break-tablet-max`.
- modal-centered — exception — why: the screen is a page and adds no modal; the only dialog is the existing confirm modal for overwriting typed numbers.
- modal-scrollable — exception — why: no new modal; the existing confirm modal holds one short sentence.
- house-keyboard-focus — applies — how: the shared focus ring of src/styles.scss on every control; the dropdowns are app-custom-select, which already handles the keyboard; no custom focus style.
- house-scroll — exception — why: the screen adds no scrolling box of its own except the preview table, which scrolls sideways inside its panel with the plain browser scroll.
- anchored-popup — exception — why: the screen adds no popup.
- row-action-icons — exception — why: preview rows have no edit or delete actions.
- live-summary — applies — how: the totals line (days, lines, units, unlinked names) is a computed over the mapped rows and follows a column choice, a link or a portion factor at once.
- house-column-carousel — exception — why: the preview shows at most six columns and is a read-only check, not a data table.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a restaurant owner, I want to upload the sales-by-item file my till gives me so that I do not add up slips by hand.
- As an owner, I want to link each item name on the till file to a dish once, with a portion factor ("half portion" = 0.5), so that the next file links by itself.
- As an owner, I want to see before saving which names are still unlinked and how many units they hold, so that I do not lose sales without knowing.
- As an owner, I want sales kept per day, so that I can see a busy Friday and, later, plan prep and compare with stock.
- As an owner, I want to fill the monthly sales page from the days with one button so that I type nothing twice.
- As an owner, I want a closed month to stay closed, so that an import never changes a month I already froze.
- As a staff member or cook I do not see sales at all (money data); a consultant sees it as the owner does.

## Functional Requirements

### Must Have (P0)
- [ ] A screen at `/restaurant-menu/sales/import` (module `dish_analysis`), reached from a button "ייבוא מקובץ קופה" on the sales page. Owner and consultant only (`editMoney` on `dishSalesMonths`, the same permission as the sales page); staff get the no-permission state.
- [ ] The file is read in the browser by `readImportFile` of plan 849 (CSV with a BOM, comma, semicolon or tab, a Windows-1255 retry, `.xlsx` first sheet; 2 MB, 5,000 rows). Nothing is uploaded or stored.
- [ ] Step "עמודות": the first row is the header; a dropdown per field picks a column: date (required), item name (required), quantity (required), net amount (optional, without VAT as the POS prints it). Columns are guessed from Hebrew and English header words (`תאריך`, `date`, `פריט`, `שם פריט`, `מוצר`, `item`, `name`, `כמות`, `qty`, `quantity`, `סכום`, `סה"כ`, `total`, `amount`) and can be changed. A file laid out with one column per day is not supported and says so (P2).
- [ ] Dates: `dd/mm/yyyy`, `dd.mm.yy`, `dd-mm-yyyy`, `yyyy-mm-dd`, the same with a time, and an Excel serial number; day first when ambiguous (Israel). A date that cannot be read, is in the future or is before 2020 marks that line "דורשת בדיקה" and leaves it out of the save. Quantities accept a thousands comma and a decimal point; a negative quantity (refund) is kept and subtracts; a day-dish total below 0 is saved as 0 and flagged.
- [ ] Step "קישור לפריטים": every distinct item name in the file is looked up by the same name rule as the server (`normalizeProductName`: trimmed, spaces collapsed, lower case) in the business's `dishSalesAliases`. A known alias links to its dish with its portion factor (or to "skip"); an unknown name is listed in a queue "לא מקושרים" with its line count and units, a dish dropdown (`app-custom-select` over the active menu dishes), a portion-factor box (default 1, 0.01–20, at most 2 decimals, with a tooltip hint) and a "דלג על פריט זה" choice (drinks, delivery fee, tips). A name that matches a dish name exactly (same rule) is offered pre-selected but needs the owner's tap on "אישור" — never linked silently.
- [ ] A link or skip the owner confirms is saved as a `dishSalesAliases` document through the existing generic API (the server writes `nameKey` and `hits`); a name already stored is updated, not duplicated; a failed alias save is shown on that row and does not block the day save (the link applies to this save only).
- [ ] Preview before saving: a counts line ("נמצאו N שורות · D ימים · U יחידות · X לא מקושרים · W דורשות בדיקה"), a table of the days with units per linked dish (first 31 days, first 6 dishes, rest summarised), and a chip per day: new, changed, unchanged (compared with the stored day), or in a closed month ("חודש סגור — לא יישמר"). Nothing is sent until the owner presses "שמירת המכירות".
- [ ] Save: `POST /api/v1/sales-days/import` in batches of at most 31 days, one batch after the previous one answered. Body `{ days: [{ date: 'YYYY-MM-DD', rows: [{ menuDishId, sold, netSales? }] }] }` (sold = sum of quantity × portion factor, up to 2 decimals; netSales = sum of the amount column per dish and day, when mapped). The server replaces the listed dishes on that date (never adds to them), keeps dishes it was not told about on that day, and stamps rows `source: 'import'`. A batch that fails stops the save, says how many days were already saved, and keeps the preview so the owner can press save again (safe: replace, not add).
- [ ] New collection `dishSalesDays`: one document per business and date (`date` `YYYY-MM-DD`, `month` `YYYY-MM`, `rows[]` of `{ menuDishId, nameSnapshot, sold, netSales?, source: 'typed' | 'import' }`, at most 300 rows), unique index `{ businessId, date }`. Written only by the new router; the generic API does not serve it (like `monthPlans`). `sold` allows 2 decimals (a half portion). Money field: `rows[].netSales`.
- [ ] The router `/api/v1/sales-days` (module gate `dish_analysis`, `assertCan editMoney`, business from the token): `POST /import` as above (own limiter `SALES_IMPORT_LIMIT_MAX`, default 20 per 15 minutes; at most 3,100 lines per request — `400 TOO_MANY_ROWS`; every dish id must belong to the business and be not deleted — else `400 UNKNOWN_DISH`; date between 2020-01-01 and today in Asia/Jerusalem; a date inside a month whose `dishSalesMonths` document has `closedAt` → `409 MONTH_CLOSED` for the whole request, nothing written; each document checked with `checkStoredDoc` before writing); `GET /?month=YYYY-MM` → `{ days }` (at most 31); `GET /month-totals?month=YYYY-MM` → `{ month, dishes: [{ menuDishId, sold, netSales }] }`. Logs hold counts and the month key only.
- [ ] Monthly feed: the sales page gets a button "מילוי מהמכירות היומיות" (shown when the month has day data and is not closed) that calls month-totals and fills the "sold" boxes of the dishes from the totals, rounded to whole units, as unsaved typed values; a box the owner already typed in is not overwritten without a confirm (the existing confirm modal). The owner then saves the month as today. A dish deleted since is listed in a one-line note.
- [ ] Leaving the page with a previewed file that was not saved asks first (the existing leave warning).

### Should Have (P1)
- [ ] The last chosen column names are remembered in the session so a failed save can be retried after a reload; the file is not stored.
- [ ] The sales page shows a small "ימים מיובאים: N" line for the month, linking to the import.

### Nice to Have (P2)
- [ ] A "one column per day" layout, a vendor-specific preset, and the file's own "category" column to skip drinks in one tap.

## UI/UX Notes
- Page recipe: recipe-detail — `/restaurant-menu/sales/import` (header with the back button to `/restaurant-menu/sales`, then titled `.c-glass-panel` sections: "1 · קובץ", "2 · עמודות", "3 · קישור לפריטים", "4 · בדיקה לפני שמירה").
- RTL; the preview table scrolls sideways inside its panel on a phone and the save button stays reachable under it.
- States: before a file — `app-empty-state`; reading — `app-loader`; read failed — `app-empty-state` with `alert-triangle`, the reason and a retry; empty file — `app-empty-state`; dishes or aliases failed to load — `app-empty-state` with retry; saving — `app-loader` in the preview panel with the save button disabled; saved — the summary "נשמרו {days} ימים" and a link back to the sales page.
- Roles: owner and consultant see and use it; staff see the existing no-permission message.
- New keys in `public/assets/data/dictionary.json` (prefix `sales_import_`): `sales_import_title` "ייבוא מכירות מקובץ קופה", `sales_import_open` "ייבוא מקובץ קופה", `sales_import_panel_file` "1 · קובץ", `sales_import_panel_columns` "2 · עמודות", `sales_import_panel_link` "3 · קישור לפריטים", `sales_import_panel_preview` "4 · בדיקה לפני שמירה", `sales_import_empty` "עוד לא נבחר קובץ", `sales_import_no_rows` "לא נמצאו שורות בקובץ", `sales_import_field_date|item|qty|amount`, `sales_import_field_none` "ללא", `sales_import_column_required`, `sales_import_unlinked` "לא מקושרים", `sales_import_skip_item` "דלג על פריט זה", `sales_import_factor` "מקדם מנה", `sales_import_factor_hint` "חצי מנה = 0.5, מנה כפולה = 2", `sales_import_confirm_link` "אישור", `sales_import_found` "נמצאו {n} שורות", `sales_import_counts`, `sales_import_chip_new|changed|same|closed`, `sales_import_reason_*` (one per problem), `sales_import_save` "שמירת המכירות", `sales_import_saved` "נשמרו {days} ימים", `sales_import_partial_failed` "השמירה נעצרה אחרי {n} ימים — אפשר ללחוץ שוב", `sales_import_fill_month` "מילוי מהמכירות היומיות", `sales_import_fill_overwrite` "יש כבר מספרים שהקלדת. להחליף אותם בסכומים מהקובץ?", `sales_import_days_line`. Reused keys: `back`, `retry`, `load_failed`.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Define the stored daily sales record and register it as a server-only, owner-only type — new schema with `date`, `month`, `rows` and a day-matches-month check, listed in the entity index, `rows[].netSales` as money, the collection entry (not served by the generic API, like the monthly plans), the unique business-and-date index, owner-only permission — `shared/schemas/entities/dish-sales-day.schema.ts`, `shared/schemas/entities/index.ts`, `shared/schemas/money-fields.ts`, `server/constants/collections.js`, `server/db.js`, `server/utils/permissions.js`, `server/test/collections.test.js`. Mirror the `monthPlans` entries; the collection tests get a line saying the new type is server-only and not in `ALL_USER_ENTITY_TYPES`.
- [x] A2: Let the server save, list and total daily sales safely — new router with the import, the month list and the month totals, mounted in the app — `server/routes/sales-days.js`, `server/app.js`. Import: validate the body (zod from the schema file: at most 31 days, at most 300 rows a day, `sold` ≥ 0 with 2 decimals, optional `netSales` ≥ 0), reject unknown or other-business dishes before any write, reject any day in a closed month with `MONTH_CLOSED`, then per day read the stored day, merge by `menuDishId`, check with `checkStoredDoc('dishSalesDays', doc)` and write with an upsert by `{ businessId, date }` (stamped with `stampNew` on insert); the unique-index race (E11000) retries once as an update. Answers `{ saved, unchanged }` day counts. Errors: not an array → 400; too many → 400 `TOO_MANY_ROWS` with `max`; permission → 403 through `assertCan`; no module → 403 through `requireModule('dish_analysis')`; anything thrown → 500 `Server error` after `req.log.error`. Month totals sum `sold` and `netSales` per dish over the month's days.
- [x] A3: Prove the server rules with tests so an import can never touch another business or a closed month — new test file covering every case of the first Done-when item, using the same setup as the existing month-plans server test — `server/test/sales-days.test.js`.
- [x] A4: Teach the app to read a sales file's columns, dates and quantities and to total them per day and dish — pure functions: `guessSalesColumns(header)`, `parseSalesDate(text)`, `parseSalesNumber(text)`, `nameKeyOf(name)` (same rule as the server's `normalizeProductName`), `buildSalesLines(rows, mapping)`, `applyLinks(lines, aliases, dishes)` (linked, skipped, unlinked with counts, factor applied), `buildDays(lines)` (sum per date and dish, negative floor with a flag), `splitIntoBatches(days, 31)` — on top of `readImportFile` from `src/app/core/utils/import-file.util.ts` (plan 849) — `src/app/core/utils/sales-import.util.ts`, `src/app/core/utils/sales-import.util.spec.ts`.
- [x] A5: Give the screens one small service for the new router and the aliases — `importDays(days)`, `loadMonth(month)`, `monthTotals(month)`, `loadAliases()` and `saveAlias(name, action, dishId?, factor?)` through the existing generic `dishSalesAliases` type, with the same error logging as `DishSalesMonthDataService` — `src/app/pages/restaurant-menu/dish-sales/dish-sales-day.service.ts`.
- [x] A6: Build the import screen with its four steps — standalone OnPush component with signals: file input, column dropdowns (`app-custom-select`), the unlinked queue (dish dropdown, factor box, skip, confirm), the preview computed from the lines, the aliases and the stored days, the save in batches of 31 days with the partial-failure message, the leave warning through `warnBeforeUnload`, the permission check through `PermissionService`, every empty and error state under UI/UX Notes; the spec covers the steps, a link saved before the day save, a failing batch (preview stays, message says how many days were saved) and the staff state — `src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.ts`, `.html`, `.scss`, `.spec.ts`.
- [x] A7: Add the way in and the monthly feed on the sales page — button "ייבוא מקובץ קופה" and, when the month has day data and is open, "מילוי מהמכירות היומיות" that fills the sold drafts from the month totals (rounded) after a confirm when boxes already hold numbers; the lazy route `restaurant-menu/sales/import` with `authGuard`, `moduleGuard(['dish_analysis'])` and `pendingChangesGuard`, appended after the sales route — `src/app/pages/restaurant-menu/dish-sales/dish-sales.page.ts`, `src/app/pages/restaurant-menu/dish-sales/dish-sales.page.html`, `src/app/app.routes.ts`.
- [x] A8: Add the Hebrew texts and the folder maps — append the keys under UI/UX Notes to the dictionary; one line for the new router in `server/breadcrumbs.md`; one line for the new folder in `src/app/pages/breadcrumbs.md` — `public/assets/data/dictionary.json`, `server/breadcrumbs.md`, `src/app/pages/breadcrumbs.md`.

## Technical Considerations
- Dependencies: plan 849's `readImportFile` (`src/app/core/utils/import-file.util.ts`, not changed); `DishSalesMonthDataService` and the sales page (plan 726, small additions only); `dishSalesAliases` (plan 724) through the generic API; `normalizeProductName` (`server/utils/price-list-import.js`, read only); `month-plans.js` as the pattern; `shared/schemas/month/month-rules.ts` for month keys.
- New files needed: `shared/schemas/entities/dish-sales-day.schema.ts`, `server/routes/sales-days.js`, `server/test/sales-days.test.js`, `src/app/core/utils/sales-import.util.ts` (+ spec), `src/app/pages/restaurant-menu/dish-sales/dish-sales-day.service.ts`, `src/app/pages/restaurant-menu/dish-sales/import/**`.
- Model changes: one new entity, `dishSalesDays`; no existing schema changes (the month schema already allows `source: 'import'`; this plan does not write month documents — the owner saves the month as today).
- Backend / API: `POST /api/v1/sales-days/import`, `GET /api/v1/sales-days?month=`, `GET /api/v1/sales-days/month-totals?month=`. The collection is not in the generic API, so the generic write limiter and `generic.js` are not touched.
- Auth and validation: owner or consultant (`editMoney`), module `dish_analysis`, staff refused on every route; dish ids checked against the business; dates checked; every document checked against the stored schema; the business comes from the token.
- Security surface: a user-supplied file is parsed in the browser only; formula-looking cell text is only ever shown or sent as a name string and never executed; the route has its own limiter and row cap; logs hold counts and the month key, never a dish name or an amount.
- Data / migration: new collection, new index created in `server/db.js` at startup; no migration. Not in the backup list in this plan (like `monthPlans`); adding it to backups belongs to the backup plan's list — listed in Out of Scope.
- Project checks: reuse check done; breadcrumbs listed; dictionary append-only; every written test file is in the scope block; no `.claude/` path in scope; no new package. No `[ui]` spec: the demo business of `seed:qa` (plan 823) has no restaurant dishes or `dish_analysis` module, so the screen is checked by `[human]` cards.

## Out of Scope
- A vendor-specific POS format or API connection: no real file exists yet; the real file is the `[human]` card.
- Typing a day by hand (fast end-of-day entry), shifts, and a sales forecast for prep: follow-ups.
- Theoretical versus actual stock (R-08), menu engineering (R-11) and the month close (R-09) — they read `dishSalesDays` later.
- Writing month documents from the import, and any change to a closed month.
- Backup and restore coverage of `dishSalesDays` (plan 793's list) and the owner export of sales.
- Delivery-platform sales and commission (market addition A13).
- Updating or deleting a stored day from the screen (re-importing replaces dishes; removing a day is a follow-up).
- Any paid service or new package.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 3. Source: audit-R.md R-07. Decisions: Human 2026-12-01 / 2026-12-03.
- Builds on `orch/pilot-w3` (cut from the tip of wave 2); needs plan 849's `readImportFile`. If 849's function is named or shaped differently there, use its real name and say so in the build report.
- behaviour: daily sales live in a new server-only collection `dishSalesDays`, not inside the monthly document, because the month document is typed, frozen at close and capped at 300 rows; the month page is fed by a button, not automatically.
- behaviour: a re-import replaces the dishes in the file for that date (set, not add); two different files for the same day (lunch and dinner exports) overwrite each other — the owner should import one file per period. The Human grades it.
- behaviour: a name that equals a dish name is pre-selected but needs one tap to confirm; nothing links silently.
- behaviour: portion-factor results keep 2 decimals in the day record and are rounded to whole units only when the month page is filled.
- behaviour: dates are read day-first; an unreadable or future date leaves that line out and flags it, it never stops the whole file.
- behaviour: no `[ui]` spec because the QA seed lacks restaurant data; the screen is validated by cards.
- Build notes: 849's real names used as planned (`readImportFile`, `normalizeName` from `import-file.util.ts`). `dish-sales.page.spec.ts` (beside a scoped file) got a stub of the new service. The page's "fill" and "days line" read the month through `loadMonth`; a failure only hides them.
- Evidence: `cd server && npx vitest run test/sales-days.test.js test/collections.test.js` → exit 0, 28 passed. `ng test --include sales-import.util.spec, dish-sales/**, pending-changes-routes.spec` → 58 SUCCESS. `pnpm run lint` → 0 errors.
- Round 1 fix: `pnpm run test:server` → exit 0 (full run, incl. sales-days tests); `pnpm run test:ci` → exit 0, TOTAL 4767 SUCCESS; `node scripts/log-query.mjs --since=plan-start --level=error` → exit 0, no error entries (SKIP: no database configured); build, lint, lint:icons, lint:no-native-select, override/ledger/breadcrumbs/ci-scope/kit-manifest checks → exit 0.
