# Plan 849 — Import an existing customer's data from their files

Status: draft
Depends-on: 827
Snapshot: 8ba74b49

## Problem Statement
A new customer (a caterer, a private chef or a restaurant) arrives with a life's worth of data in spreadsheets: a supplier price list per supplier, a list of suppliers with phone numbers, a client list. Today the only way in is the price-list import, which takes pasted text or a photo and cannot read a file, and suppliers and clients can only be typed one by one. The audit (P-08) found no Excel or CSV import at all and no way to download the catalog back out. A pilot customer judges the app in its first hour; if setting up means retyping fifty suppliers and two hundred products, they leave. This plan adds one "import from a file" screen that reads a CSV or Excel file, guesses which column is which, shows what will happen before anything is saved, and then saves products with their prices, suppliers, or clients. It also lets the owner download the current price list and supplier list as CSV, which doubles as the template for the next import. The recipes-from-a-menu-photo import is plan 841 and is not part of this plan; the "what is still missing" list after an import is the data-quality screen of plan 827.

## Goals & Success Criteria
**Primary:** an owner can pick a CSV or Excel file of products and prices, suppliers, or clients; see, before saving, how many rows are new, will change a price, or have a problem; save them in one step; and download the same data back as a CSV.

- [auto] `pnpm run test:server` → exit 0, including the new `server/test/customer-import.test.js`: suppliers — new names created, a name already in the business skipped as `duplicate`, an empty name `invalid`, a phone or tax id that fails the schema `invalid`, more than 200 rows → 400 `TOO_MANY_ROWS`, staff → 403, the limiter answers 429 after its budget; clients — a new phone creates one client, a phone already held by a live client is reported `existing` and its name is not overwritten, a bad phone is `invalid`, a business without the events and front-desk modules → 403, staff → 403; no row of another business is ever read or written.
- [auto] `pnpm run test:ci` → exit 0, including the new `src/app/core/utils/import-file.util.spec.ts` (CSV with a BOM, comma, semicolon and tab; quoted cells with commas and line breaks; Hebrew headers and English headers guessed to the right fields; a unit word like `ק"ג` and `לק"ג` read as `kg`; a price per pack divided by the pack quantity; a leading `'` that the app's own CSV export adds before a formula character removed on read; the export builder round-trips through the reader) and `src/app/pages/inventory/components/file-import/file-import.component.spec.ts`.
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] Page `/inventory/import-file`, signed in as the QA user: choose a small CSV (created in the spec, three product rows) with the file input; the preview heading "נמצאו 3 שורות" is visible and the button "ייבוא לרשימה" is enabled; screenshot `screens/849-1.png`. The spec does not press the save button, so the QA data stays as it is.
- [human] Card — a real file: take a price list you really have (Excel or CSV), open `/inventory/import-file`, pick it, check that the columns were guessed right (fix any that were not), read the preview, save, and then open `/inventory/quality` (plan 827): the products without a price or without a unit are listed there.
- [human] Card — suppliers and clients: import a CSV with three suppliers and a CSV with three clients; the summary line says how many were created and how many were skipped because they already exist, and the new rows show in the suppliers and clients lists.
- [human] Card — export: press "הורדת רשימת מחירים" and open the file in Excel; Hebrew shows correctly and each row is one product at one supplier; import that same file again and the preview says every row is unchanged.
- [human] the list's page with no items · open the page · a message says the list is empty (check `/inventory/import-file` before choosing a file: "עוד לא נבחר קובץ" and the "הורדת תבנית" button)
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (check `/inventory/import-file` with the server stopped, then press save on a chosen file)
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (check the price-per-pack switch on `/inventory/import-file`)
- [human] any form with a dropdown on a field near the bottom of the screen, and any popup with a dropdown · open the dropdown · the page or the popup scrolls down a little and the whole list shows right under the field, as wide as the field, long names wrapping; it shows at most 5 rows and scrolls inside; in a popup it floats over the content below and nothing hangs outside the popup; nothing opens above the field or to its side (check the column dropdowns on `/inventory/import-file`)
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (check the disabled "ייבוא לרשימה" button on `/inventory/import-file` before a file is chosen)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (check the column-mapping hints on `/inventory/import-file`)
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own (check the save step on `/inventory/import-file`)

## Execution Mode
- Parallel: yes
- Concurrent plans: 844, 845, 848, 851, 852, 853 — and 841 (menu photo import; also appends to `src/app/app.routes.ts`, `public/assets/data/dictionary.json`, `src/app/pages/breadcrumbs.md`, `docs/brain/component-families.md`, `docs/brain/inventory.md`) and the sibling wave 2 plans 843–854. Every shared file is append-only here.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/routes/customer-import.js
server/app.js
server/test/customer-import.test.js
server/breadcrumbs.md
src/app/core/utils/import-file.util.ts
src/app/core/utils/import-file.util.spec.ts
src/app/core/services/http-storage.adapter.ts
src/app/pages/inventory/services/customer-import.service.ts
src/app/pages/inventory/components/file-import/**
src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.ts
src/app/app.routes.ts
public/assets/data/dictionary.json
src/app/pages/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
e2e/ui/849-1.spec.ts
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

- INV-none: preserves — the plan adds one server route and one screen; the products still go through the existing `/api/v1/product-import/apply` route, suppliers and clients are written by one request each with the business taken from the token, and no entity schema changes.

## Reuse Check

- `customer-import.js` (server route: suppliers and clients in bulk) — family: server-auth — rung: 3 — why: sits beside `product-import.js` and uses the same permission check, rate limiter, business scope and `upsertClientByPhone`; no second way to find a client by phone.
- `import-file.util.ts` (read a CSV or Excel file, guess columns, clean rows, build the export) — family: helpers — rung: 3 — why: the read side of `csv.util.ts`, which today only writes; reuses `toCsv` for the export and the unit words of the server's `price-list-import.js`.
- `customer-import.service.ts` (HTTP calls of the two new routes) — family: http — rung: 3 — why: same shape as `ProductImportService`; the product save itself keeps using `ProductImportService.apply`.
- `FileImportComponent` (the screen) — family: empty-state — rung: 3 — why: built from `app-page-header`, `app-empty-state`, `app-loader`, `app-custom-select` and `app-form-field` as they are; no new `.c-*` class.
- `file-import` (the component folder) and its page-scoped classes `.file-import`, `.file-import__panel`, `.file-import__title`, `.file-import__columns`, `.file-import__head`, `.file-import__supplier`, `.file-import__fieldset`, `.file-import__table-wrap`, `.file-import__found`, `.file-import__reason` — family: empty-state — rung: 3 — why: only the page padding, the column grid and the table scroll are local; layout uses `c-stack`, `c-cluster`, `c-note` and the chips of the chip family.

## Adopt Check
- File reading — verdict: skip — why: CSV is read by a small pure function in `import-file.util.ts` and Excel files are read with `exceljs`, which is already a dependency of the app (it writes the recipe and menu exports); no package is added.

## Defaults

- empty-state-on-list — applies — how: `app-empty-state` with the message "עוד לא נבחר קובץ" before a file is chosen and "לא נמצאו שורות בקובץ" when the file holds none.
- loading-and-error-states — applies — how: `app-loader` while a file is read and while a save runs; `app-empty-state` with the `alert-triangle` icon and a retry button when reading or saving fails.
- loader-centered — applies — how: the default `app-loader` variant, centred in the panel it replaces.
- hints-in-tooltips — applies — how: each column-mapping hint and the "price is per pack" hint use `[appTooltip]`.
- disabled-explains-why — applies — how: the save button uses `[appDisabledWhy]` and says why it is off (no file, no name column, nothing to save).
- tooltip-tap-dismiss — applies — how: the shared tooltip directive [appTooltip] and appDisabledWhy (src/app/shared/tooltip/, family tooltip; reaches main with orch/biz-house, plan 762)
- dropdown-opens-down — applies — how: the column and supplier dropdowns are app-custom-select, which opens its list through app-scrollable-dropdown (revealBelow in src/app/core/utils/viewport-placement.util.ts, plan 781), capped at 5 rows (plan 811)
- leave-and-return — exception — why: the screen opens from the inventory list and leaves with the plain back arrow and the leave warning; it has no create-and-come-back flow.
- house-tooltip — applies — how: no browser `title` anywhere on the screen.
- app-list-container — exception — why: the preview is a short capped table inside a panel, not a searchable list of records.
- unit-dropdown-add — exception — why: the screen has no free unit dropdown; units come from the file and unrecognised ones are flagged for review.
- one-breakpoint-set — applies — how: media queries, if any, use `$break-phone-max` and `$break-tablet-max`.
- anchored-popup — exception — why: the screen adds no popup.
- row-action-icons — exception — why: preview rows have no edit or delete actions.
- live-summary — exception — why: the counts line is a computed over the mapped rows and follows a column choice or the price-per-pack switch at once; the screen has no typed number that feeds a summary.
- house-column-carousel — exception — why: the preview shows at most six columns and is a read-only check, not a data table.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a caterer joining the app, I want to upload the Excel price list my supplier sent me so that my products and prices are in the app without retyping them.
- As a private chef, I want to see what the file will do (new products, changed prices, rows with a problem) before I save so that I never overwrite a good price by mistake.
- As an owner moving from another tool, I want to import my supplier list and my client list from a file so that I start with my real contacts.
- As an owner, I want to download my products, prices and suppliers as a file so that I can check them in Excel and fix many at once.
- As an owner, I want a rule that a file never changes anything until I press save, so that a wrong column choice costs nothing.
- As a staff member, I do not see the import (prices and contacts are the owner's); a consultant sees it as the owner does.

## Functional Requirements

### Must Have (P0)
- [ ] A screen at `/inventory/import-file` with three kinds: "מוצרים ומחירים", "ספקים", "לקוחות". Owner and consultant only (the same permission as the price-list import, `editMoney` on products). Staff are sent back to the inventory list with the existing no-permission message.
- [ ] The file picker accepts `.csv`, `.txt`, `.tsv` and `.xlsx` up to 2 MB and 5,000 rows. A larger file or another type is refused with a message before anything is read. An Excel file is read with the first sheet only; a file that cannot be read (`.xls` of the old format, a password-protected file) says so.
- [ ] CSV reading: UTF-8 with or without a BOM, then a Windows-1255 retry when the text holds the replacement character; the separator is guessed from the first line (comma, semicolon or tab); quoted cells may hold separators and line breaks; empty lines are ignored; a leading `'` added by the app's own export is removed.
- [ ] Column mapping: the first row is the header. Each column gets a guessed field from a list of Hebrew and English header words (for products: name, unit, price, category, pack unit, pack quantity, supplier; for suppliers: name, contact person, phone, tax id, minimum order, lead days; for clients: name, phone, email, company, notes). The owner can change any column's field in a dropdown or set it to "ללא". The name field is required; a clients file also needs the phone field. The guess runs again whenever a new file is chosen.
- [ ] Products: a price column may be "per base unit" (default) or "per pack" (a switch, with a hint). Per pack divides by the pack quantity; a row with no pack quantity and "per pack" on keeps its name and gets no price and a "needs review" mark. The unit word is read with the same words as the server (`ק"ג`, `קילו`, `גרם`, `ליטר`, `מ"ל`, `יח'`, `kg`, `gram`, `ml`, `liter`, `unit`, with a leading `ל` dropped); an empty or unknown unit becomes `unit` and the row is marked "needs review" (plan 827 then lists it).
- [ ] Products with a supplier: either one supplier chosen on the screen for the whole file, or a supplier column. With a supplier column, rows are grouped by supplier name (compared without case and extra spaces); a name that matches an existing supplier of the business uses it, and a name that does not is listed in the preview as "ספק חדש" and created, name only, by the suppliers step of the save. A file with no supplier at all saves the products with no price source, as the existing import does.
- [ ] Preview before saving: a counts line ("נמצאו N שורות · X חדשים · Y שינוי מחיר · Z ללא שינוי · W דורשות בדיקה"), and a table of the first 50 rows with the cleaned values and a status chip per row. New versus existing uses the same name rule as the server (`normalizeProductName`: trimmed, spaces collapsed, lower case) against the products already loaded. Rows with a problem (empty name, no price when a price column is mapped, unit not understood, duplicate name in the file, phone that fails the check) show the reason in plain Hebrew. Nothing is sent until the owner presses save.
- [ ] Save, products: rows are sent to `POST /api/v1/product-import/apply` (the existing route, unchanged) in batches of 200, one batch per supplier group, each batch after the previous one answered; suppliers that must be created are created first. The summary adds the batches up: created, updated, skipped, with the skipped reasons the route returns. A batch that fails stops the save, says how many rows were already saved, and the preview stays so the owner can press save again (rows already saved then come back as `same_price`, which is safe).
- [ ] Save, suppliers and clients: rows go to the new `POST /api/v1/customer-import/suppliers` and `/clients` in batches of 200. Suppliers: a name that already exists in the business (same name rule) is skipped as `duplicate`, never changed; a new one is created with `deliveryDays: []`, `minOrderMov: 0`, `leadTimeDays: 0` unless the file gives values. Clients: found or created by phone through `upsertClientByPhone` (source `manual`); a phone already held by a live client is reported `existing` and that client is not changed; email, company and notes from the file are set only on a client the request created.
- [ ] The new routes are owner or consultant only (`editMoney` on products), have their own rate limiter (10 requests per 15 minutes, `CUSTOMER_IMPORT_LIMIT_MAX` for tests), cap a request at 200 rows (`400 TOO_MANY_ROWS`), validate every row against the stored schema before writing it (`checkStoredDoc`), log counts only (never a name, phone or price), and take the business from the token. The clients route also needs the events or front-desk module, as the clients routes do.
- [ ] After a successful save the summary shows what was created, updated and skipped, and a link to `/inventory/quality` (plan 827) labelled "מה עוד חסר? בדיקת נתונים" so the owner sees what still lacks a price, unit or supplier.
- [ ] Export: buttons "הורדת רשימת מחירים" (one row per product at one supplier, columns name, unit, category, supplier, price per unit, pack unit, pack quantity; a product with no supplier is one row with an empty supplier and price) and "הורדת ספקים" (name, contact person, phone, tax id, minimum order, lead days), through the existing `toCsv` and `downloadCsv`. The column headers are the same words the column guess knows, so a downloaded file imports straight back with every row unchanged. A button "הורדת תבנית" gives an empty file with the headers of the chosen kind and one example row.
- [ ] A way in: the inventory list's page actions menu gets "ייבוא מקובץ" next to "ייבוא מוצרים", shown to the same people, opening `/inventory/import-file`.
- [ ] Leaving the page with a previewed file that was not saved asks first (the existing leave warning).

### Should Have (P1)
- [ ] The chosen kind and the mapping of the last file are remembered in the session, so a failed save can be retried after a reload of the page. The file itself is not stored.
- [ ] Clients import skips a row whose phone cannot be normalised and lists those rows at the end so they can be fixed in the file.

### Nice to Have (P2)
- [ ] Choosing which sheet of an Excel file to read.

## UI/UX Notes
- Page recipe: recipe-detail — `/inventory/import-file` (header with the back button to `/inventory/list`, then titled `.c-glass-panel` sections: "1 · קובץ", "2 · עמודות", "3 · בדיקה לפני שמירה").
- RTL; the preview table keeps the same column order as the file; on a phone the table scrolls sideways inside its panel and the save button stays reachable under it.
- The kind selector is a row of three chips at the top; changing the kind clears the file after a confirmation if a preview is open.
- States: before a file — `app-empty-state` with the template button; reading — `app-loader`; read failed — `app-empty-state` with `alert-triangle`, the reason and a retry; file with no rows — `app-empty-state`; saving — `app-loader` in the preview panel with the save button disabled; saved — the summary line and the link to the data-quality screen.
- New keys in `public/assets/data/dictionary.json` (near the existing `import_*` keys, prefix `file_import_`): `file_import_title` "ייבוא מקובץ", `file_import_open` "ייבוא מקובץ", `file_import_kind_products` "מוצרים ומחירים", `file_import_kind_suppliers` "ספקים", `file_import_kind_clients` "לקוחות", `file_import_panel_file` "1 · קובץ", `file_import_panel_columns` "2 · עמודות", `file_import_panel_preview` "3 · בדיקה לפני שמירה", `file_import_choose` "בחירת קובץ", `file_import_empty` "עוד לא נבחר קובץ", `file_import_no_rows` "לא נמצאו שורות בקובץ", `file_import_too_big` "הקובץ גדול מדי (עד 2 מגה ו-5,000 שורות)", `file_import_bad_type` "אפשר לבחור קובץ CSV או Excel (xlsx) בלבד", `file_import_unreadable` "לא הצלחנו לקרוא את הקובץ", `file_import_field_none` "ללא", `file_import_name_required` "חסרה עמודת שם", `file_import_phone_required` "חסרה עמודת טלפון", `file_import_price_per_pack` "המחיר בקובץ הוא למארז", `file_import_price_per_pack_hint` "מחלקים את המחיר בכמות במארז כדי לקבל מחיר ליחידה", `file_import_one_supplier` "ספק לכל הקובץ", `file_import_new_supplier` "ספק חדש", `file_import_found` "נמצאו {n} שורות", `file_import_counts` "{new} חדשים · {changed} שינוי מחיר · {same} ללא שינוי · {problems} דורשות בדיקה", `file_import_status_new|update|same|problem`, `file_import_reason_*` (one per problem), `file_import_save` "ייבוא לרשימה", `file_import_saved_summary` "נשמרו: {created} חדשים, {updated} עודכנו, {skipped} דולגו", `file_import_partial_failed` "השמירה נעצרה אחרי {n} שורות — אפשר ללחוץ שוב", `file_import_missing_link` "מה עוד חסר? בדיקת נתונים", `file_import_export_prices` "הורדת רשימת מחירים", `file_import_export_suppliers` "הורדת ספקים", `file_import_template` "הורדת תבנית".
- The existing `import_products`, `import_back_to_inventory`, `back`, `retry` and `load_failed` keys are reused.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let the server add many suppliers and clients from one request, safely — new route with a supplier step and a client step, rate limit, 200-row cap, schema check per row, counts-only logging, mounted in the app — `server/routes/customer-import.js`, `server/app.js`. Suppliers: skip an existing name (`normalizeProductName` on `nameHebrew` against live suppliers of the business, first one wins), build each doc with the same stamping as `product-import.js` (`stampNew`, `newId`, schemaVersion 2, `deliveryDays: []`, `minOrderMov` and `leadTimeDays` from the row when numbers ≥ 0 else 0), check with `checkStoredDoc('suppliers', doc)`, insert in one `insertMany` with `ordered: false`. A tax id that is not nine digits is dropped from that row and the row gets reason `bad_tax_id` in the answer but is still created. Clients: for each row call `upsertClientByPhone(db, businessId, { name, phone, source: 'manual', actor: actorOf(req) })`; `created: false` → `existing`; a thrown `BAD_CLIENT` → `invalid`; when created and the row has email, companyName or notes, one `updateOne` `$set` of those fields after `checkStoredDoc('clients', merged)` passes (a failing check leaves the created client as is). Answers `{ created, skipped, skippedRows: [{ name, reason: 'duplicate' | 'invalid' | 'existing' | 'bad_tax_id' }] }`. Errors: not an array → 400 `rows is required`; too many → 400 `TOO_MANY_ROWS` with `max`; permission → 403 through `assertCan`; clients without the modules → 403 through `requireModule(['events', 'frontdesk'])`; anything thrown → 500 `Server error` after `req.log.error`.
- [x] A2: Prove the server rules with tests so a bad import can never touch another business — new test file covering every case in the first Done-when item, using the same test setup as the existing product-import apply server test — `server/test/customer-import.test.js`.
- [x] A3: Teach the app to read a customer's CSV or Excel file and to guess what each column means — pure functions: `readImportFile(file)` (size, type and row-cap checks, CSV with separator guess and a Windows-1255 retry, Excel through a dynamic `import('exceljs')`, first sheet, cell values as text), `guessColumns(kind, header)`, `cleanProductRows(rows, mapping, options)` (unit word map equal to the server's `HEBREW_UNIT_MAP`, price per pack division, duplicate marking, needs-review reasons), `cleanSupplierRows`, `cleanClientRows` (phone allowed characters as `clientSchema`), `groupBySupplier`, and the export builders `priceListCsv(products, suppliers)`, `suppliersCsv(suppliers)`, `templateCsv(kind)` on top of `toCsv`; also strips a leading `'` that `csv.util.ts` adds to formula-looking cells — `src/app/core/utils/import-file.util.ts`, `src/app/core/utils/import-file.util.spec.ts`.
- [x] A4: Give the screen a small service for the two new routes — `applySuppliers(rows)` and `applyClients(rows)` returning the server's answer; the product save keeps using `ProductImportService.apply`; new `API.customerImport(path)` entry beside `API.productImport` — `src/app/pages/inventory/services/customer-import.service.ts`, `src/app/core/services/http-storage.adapter.ts`.
- [x] A5: Build the import-from-file screen with the three steps (file, columns, check before saving) and the export buttons — standalone OnPush component with signals, kind chips, file input, column dropdowns (`app-custom-select`), price-per-pack switch with a tooltip hint, one-supplier picker (`app-custom-select` over `KitchenStateService.suppliers_()`), preview computed from the cleaned rows and the loaded products, save that runs supplier creation first and then one product batch per supplier group in order, the summary and the link to `/inventory/quality`, the leave warning through `warnBeforeUnload`, owner/consultant check through `PermissionService.can('editMoney', { type: 'products' })`; every error and empty state as listed under UI/UX Notes; the spec covers guessing, preview counts, save order (suppliers before products), a failing batch (summary says how many were saved, preview stays), and that staff see the no-permission state — `src/app/pages/inventory/components/file-import/file-import.component.ts`, `.html`, `.scss`, `.spec.ts`.
- [x] A6: Add the screen to the app and a way in from the inventory list — lazy route `import-file` under the inventory children with `authGuard` and `pendingChangesGuard`, appended after the `import` route; one more page action `ייבוא מקובץ` (`file-up` icon only if already registered, else `clipboard-list`) in the owner-only block — `src/app/app.routes.ts`, `src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.ts`.
- [x] A7: Add the Hebrew texts and the folder maps — append the keys under UI/UX Notes to `public/assets/data/dictionary.json`; one line each for the new route file in `server/breadcrumbs.md` and the new component folder in `src/app/pages/breadcrumbs.md`; the new component in `docs/brain/component-families.md` (family empty-state, as a user of it) and `docs/brain/inventory.md` — `public/assets/data/dictionary.json`, `server/breadcrumbs.md`, `src/app/pages/breadcrumbs.md`, `docs/brain/component-families.md`, `docs/brain/inventory.md`.
- [x] A8: Write the one UI check — signs in with `signInQa`, opens `/inventory/import-file`, sets a three-row CSV on the file input with `setInputFiles` from a buffer, asserts "נמצאו 3 שורות" and that "ייבוא לרשימה" is enabled, saves `screens/849-1.png`; does not press save — `e2e/ui/849-1.spec.ts`.

## Technical Considerations
- Dependencies: `ProductImportService.apply` and the route `server/routes/product-import.js` (not changed); `server/utils/price-list-import.js` (`normalizeProductName`, `BASE_UNITS`, `HEBREW_UNIT_MAP` read only); `server/utils/client-upsert.js` (`upsertClientByPhone`); `csv.util.ts` (`toCsv`, `downloadCsv`); `KitchenStateService`; `PermissionService`; `exceljs` (existing dependency, loaded only when an `.xlsx` file is chosen so the app's first load does not grow); plan 827's `/inventory/quality` page and its unit-recognised rule (this plan only links to it and marks unknown units `unit` for review).
- New files needed: `server/routes/customer-import.js`, `server/test/customer-import.test.js`, `src/app/core/utils/import-file.util.ts` (+ spec), `src/app/pages/inventory/services/customer-import.service.ts`, `src/app/pages/inventory/components/file-import/**`, `e2e/ui/849-1.spec.ts`.
- Model changes: none. No schema file changes; suppliers and clients are written in the shape the schemas already define.
- Backend / API: new `POST /api/v1/customer-import/suppliers` and `POST /api/v1/customer-import/clients` (request `{ rows }`, answer `{ created, skipped, skippedRows }`). The price-list import route keeps its answer. A product's price per pack versus per base unit is decided in the browser before the rows are sent (the route only ever takes a price per base unit), so this plan does not touch the carton-versus-kilo overwrite rule of the supplier-packaging plan; it lists the case in Out of Scope.
- Auth and validation: owner or consultant (`editMoney` on products) for both routes, staff refused; the clients route also needs the events or front-desk module; every row is checked against the stored schema; the business comes from the token; row text is trimmed and capped by the schemas (`nameField`, phone pattern).
- Security surface: a user-supplied file is parsed in the browser only (no file is uploaded to the server, no file is stored); cell text that looks like a formula is never executed, only stored as text; the export keeps the formula-guard of `toCsv`; the new routes have their own limiter and a 200-row cap; logs hold counts only, never names, phones or prices. The clients export is deliberately not offered (personal data; the privacy plans decide that).
- Data / migration: none. A re-run of the same file is safe: products match by name and report `same_price`, suppliers by name (`duplicate`), clients by phone (`existing`).
- Project checks: reuse check done; breadcrumbs listed; dictionary append-only; `[ui]` spec listed in scope; no `.claude/` path in scope; every written test file is in the scope block.

## Out of Scope
- Recipes from a menu photo and the approval queue: plan 841. Recipes from a spreadsheet: follow-up.
- Reading prices from supplier invoices in bulk: the existing invoice import and a follow-up plan.
- A supplier's pack size, pack price and SKU per product (plan wave 2 packaging) and the rule that stops a carton price overwriting a per-kg price: this plan sends only a price per base unit, as the existing route requires; it converts a per-pack price in the browser, so it never writes a pack price as a unit price.
- Updating the details of an existing supplier or client from a file (this plan only adds new ones and reports the rest as already there).
- Importing stock levels, events, menus or staff.
- Exporting clients, the whole catalog with recipes, or a full business backup (privacy and backup plans).
- A saved "import batch" that survives a reload; only the kind and mapping are remembered (P1).
- Old `.xls` files and sheets other than the first (P2).
- Any paid service or paid parsing library: none is used.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 2 (catering). Source: audit-P.md P-08. Decisions: Human 2026-12-01 / 2026-12-03.
- Wave 2 builds on `orch/pilot-w2cat` (cut from the tip of `orch/pilot-1c`); the data-quality screen and the unit rule come from plan 827.
- behaviour: an existing supplier or client found in the file is skipped and never updated (the simplest safe choice); the Human grades it.
- behaviour: a row whose unit the app does not know is saved with unit `unit` and marked for review, not refused (plan 827 lists it afterwards).
- behaviour: suppliers named in a products file but not yet in the business are created with the name only.
- behaviour: the clients kind is offered to every owner; a business without the events or front-desk module gets a plain "not available" message from the server's 403 instead of a hidden option.
- behaviour: files are read in the browser only; nothing is uploaded or stored.
- Evidence: `pnpm run build` → exit 0; `pnpm run lint` → exit 0 (0 errors); `lint:icons`, `lint:no-native-select`, `override-check`, `breadcrumbs-check`, `plan-ledger-check` → exit 0.
- Evidence: `vitest run test/customer-import.test.js` (server) → 14 passed; Karma `import-file.util.spec.ts` + `file-import.component.spec.ts` → 27 passed.
- Not built: P1 "remember kind and mapping in the session" and P2 sheet choice (the plan lists them as Should/Nice).
- behaviour: a row with only a "needs review" reason (unknown unit, no price) is still saved; only an empty name, a repeated name or a bad client phone stops a row — reverse: add the reason to `BLOCKING_REASONS` in `import-file.util.ts`.
- behaviour: with no supplier chosen and no supplier column, a product that already exists counts as a price change (it would get a price source with no supplier), as the existing route does.
- The limiter's 429 test lives in `server/test/customer-import.test.js` (a separate test file was outside the scope block): budget 40, own user.
