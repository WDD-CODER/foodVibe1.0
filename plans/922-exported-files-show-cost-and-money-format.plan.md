# Plan 922 — Exported files show what the dish costs, money as money, one date style, and the accountant file gets a preview with totals

Status: draft
Track: fix
Depends-on: 917, 920, 921, 923
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-34 (findings F-081, F-094, F-123, F-144)

## Problem Statement

A chef, a caterer or an accountant opens a file the app made and does not find the numbers the screen showed. Findings, one file each in
`C:\Users\danwe\Documents\foodvibe-readiness\findings\`: `F-081.md`, `F-094.md`, `F-123.md`, `F-144.md`.

- F-094: the recipe Excel for "פסטה ברוטב עגבניות" holds four ingredient rows with a unit price each and no line total, no total cost, no cost per portion
  (the builder header says ₪5.26). The event workbook sheet "מנות עיקריות" holds `חזה עוף ברוטב עגבניות | 330 | 0` (selling price 0) with no cost and no cost
  per portion; the screen says ₪4,728.90 and ₪14.33 per portion.
- F-081: the dialog "ייצוא לרואה החשבון" says only "4 חשבוניות בקובץ · 0 הושמטו · 1 לבדיקה": no list of the invoices, no totals (the file's purchases ₪1,855.00,
  input VAT ₪333.90, supplier credit ₪2,188.90 can be read only from the file), "1 לבדיקה" does not name the invoice or the reason (a VAT mode or a date was
  assumed), after the download only counts come back, and the dates open on last month ("0 חשבוניות בקובץ") in December. The column `SupplierTaxId` is empty on
  every row because no screen asks for a supplier's tax id.
- F-123: money in the Excel and CSV files is a bare number (`43.2`, `1680.4`, `15609` where the screen says ₪43.20, ₪1,680.40, ₪15,609.00; the waste file `2.5`,
  `27.5`, `36.25`); the event workbook writes the date as `2026-12-13` on the cover sheet and `13.12.2026` on the prep and shopping sheets; the front-desk clients file
  holds the raw words `manual` and `public_form` in "מקור", the bookings file `request`.
- F-144: with a hidden test-tagged client, the front-desk clients file leaves her out while the requests and bookings files keep her request and her booking.

## Goals & Success Criteria

Goal: every file the app exports carries the dish cost and cost per portion where the screen shows them, writes money as money with one date style and Hebrew words, and the accountant export shows the invoices, the totals and the reason of each "לבדיקה" before and after the download; the front-desk files agree with each other. Findings: [F-081](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-081.md), [F-094](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-094.md), [F-123](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-123.md), [F-144](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-144.md).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/recipe-export.service.spec.ts` → passes with new cases: the recipe-info workbook of a dish of four ingredients (ספגטי יבש 0.12 ק"ג at 12, רוטב עגבניות הבית 0.2 ק"ג at 11.6, גבינת פרמזן 0.01 ק"ג at 120, שמן זית 0.01 ליטר at 30) for 1 portion has line totals 1.44, 2.32, 1.20, 0.30, a total-cost row `5.26` and a cost-per-portion row `5.26`; for 4 portions the total is `21.04` and the cost per portion `5.26`; every money cell carries the number format `"₪"#,##0.00`; the preview payload of the same recipe has the same two figures in its `summary`; for a caller who cannot see money (staff) the sheet and the preview have no line-total column, no total-cost row and no cost-per-portion row.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/menu-export.service.spec.ts` → passes with new cases: a dish of 330 portions whose planned cost is 4728.90 is written on its section sheet as `330 | 4728.9 | 14.33 | <sell price>` under the headers "מנות", "עלות מזון (₪)", "עלות למנה", "מחיר מכירה"; the shopping-list sheet's "סה״כ שורה" cells (43.2, 1680.4, 15609) carry the number format `"₪"#,##0.00`; the cover sheet, the section sheets and the prep sheets all write the event date as `13.12.2026` for an event dated 2026-12-13 (no `2026-12-13` anywhere in the workbook); built for staff, the section sheets keep `מנות` and carry no cost, cost-per-portion or sell-price column (the "without money" option of plan 917).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/waste-export.service.spec.ts` → passes with a new case: the cost cells 2.5, 27.5 and 36.25 carry the number format `"₪"#,##0.00`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/export.util.spec.ts` → passes: `exportDateStr` for the moment 2026-12-16T22:30:00Z gives `2026-12-17` (the Israel day, not the UTC day).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/accounting-export.util.spec.ts` → passes with new cases: four invoices (purchases 90.00, 315.00, 990.00, 460.00 with 18% VAT) give a preview of four rows with VAT 16.20, 56.70, 178.20, 82.80 and supplier credit 106.20, 371.70, 1,168.20, 542.80 and totals 1,855.00 / 333.90 / 2,188.90; an invoice with no `vatIncluded` is listed under "לבדיקה" with the reason `vat` and one with no `invoiceDate` with the reason `date`; both reasons on one invoice are both listed; the journal rows are unchanged.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/invoices-list/invoices-list.component.spec.ts` → passes with new cases: with an invoice dated in the current Israel month the dialog opens on that month, with none it opens on last month; the dialog lists each invoice of the period with its three amounts and the totals row `1,855.00 · 333.90 · 2,188.90`; the "לבדיקה" invoice is named with its reason in words; after the download the done line carries the three totals.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/frontdesk/frontdesk-settings/components/data-export-card/data-export-card.component.spec.ts` → passes with new cases: the clients file writes "ידני" / "טופס באתר" and not `manual` / `public_form` in "מקור", the bookings file writes "בקשה" and not `request`; a client tagged `test` whose request is in the requests file also has her row in the clients file, and a test client with no exported request or booking stays out; the budget cell of a request with 250 is `250.00`.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Invoices page, "ייצוא לרואה החשבון" with invoices in the period · open the dialog · the invoices are listed with their purchases, VAT and supplier credit, the totals row is under them, and each "לבדיקה" invoice says in words why.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (the export dialog: the mark beside a "לבדיקה" invoice).
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (the export dialog's reason mark).
- [human] Recipe builder, header "ייצוא" > "צ׳קליסט והדפסות" > row "מתכון" > "תצוגה" · look at the preview and open the downloaded Excel · both show the total cost and the cost per portion that the header shows.

Proved later by (Phase 3, run by the loop, not the builder): kept script pc-d14 (truth rows PC-D14-21 to -25: per invoice purchases / input VAT / supplier credit 90.00 / 16.20 / 106.20; 315.00 / 56.70 / 371.70; 990.00 / 178.20 / 1,168.20; 460.00 / 82.80 / 542.80 and the totals 1,855.00 / 333.90 / 2,188.90 on screen and in the file), kept script rs-d14 (truth row RS-D14-34 recipe file states ₪5.26 for 1 portion; RS-D14-28 to -31 the restaurant's three invoices and totals 1,650.10 / 297.02 / 1,947.12 on screen), kept script ct-d14 (truth row CT-D14-18 the event file shows ₪4,728.90 and ₪14.33 per portion for the chicken dish). New check row F-123: export "הכל" of the event "ארוחת אירוסין - משפחת מזרחי" → sheet "רשימת קניות" shows ₪1,680.40 in the cell that held `1680.4`, and every sheet writes the date as 13.12.2026; front-desk clients file → "מקור" reads "ידני" or "טופס באתר", bookings file → "בקשה". New check row F-144: front-desk "ייצוא נתונים" on a business whose request-attached client is tagged `test` → the clients file has a row for her, like the requests and bookings files.

## Execution Mode
- Parallel: yes
- Concurrent plans: none known to write the same lines (see Execution Notes).
- Isolated DB: no
- Stored data: no hold. Files are built in the browser; nothing stored changes.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/export.util.ts
src/app/core/utils/export.util.spec.ts
src/app/core/services/excel-workbook.util.ts
src/app/core/services/recipe-export.service.ts
src/app/core/services/recipe-export.service.spec.ts
src/app/core/services/menu-export.service.ts
src/app/core/services/menu-export.service.spec.ts
src/app/core/services/waste-export.service.ts
src/app/core/services/waste-export.service.spec.ts
src/app/core/utils/accounting-export.util.ts
src/app/core/utils/accounting-export.util.spec.ts
src/app/pages/inventory/components/invoices-list/invoices-list.component.ts
src/app/pages/inventory/components/invoices-list/invoices-list.component.html
src/app/pages/inventory/components/invoices-list/invoices-list.component.scss
src/app/pages/inventory/components/invoices-list/invoices-list.component.spec.ts
src/app/pages/frontdesk/frontdesk-settings/components/data-export-card/data-export-card.component.ts
src/app/pages/frontdesk/frontdesk-settings/components/data-export-card/data-export-card.component.spec.ts
src/app/core/services/export.service.spec.ts
src/app/pages/cook-view/services/cook-view-export.service.spec.ts
src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.spec.ts
src/app/pages/recipe-builder/services/recipe-builder-export.service.spec.ts
docs/workflow-kit/manifest.json
docs/brain/component-families.md
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — no scope file is in any invariant's `Touches` list: the files are built in the browser from data the app already loads, no server route, permission, schema or business scope changes.

## Reuse Check

- `moneyColumns` option and `MONEY_FORMAT` constant — family: helpers — rung: 3 — why: one more option on the existing `addStyledTableSheet` in `src/app/core/services/excel-workbook.util.ts` (the one house style for every Excel table sheet, plan 471), so no export builds its own number format.
- the preview rows and totals of the journal — family: helpers — rung: 3 — why: extra return values of the existing `buildJournalRows` in `src/app/core/utils/accounting-export.util.ts`, read by the existing invoices-list dialog; no new component.
- the date text of the files — family: helpers — rung: 1 — why: the existing `formatDate` of `src/app/core/utils/supplier-orders.util.ts` (`13.12.2026`), the style the prep sheets already use.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: the export dialog is not an editable form that saves; its codes are remembered in the browser
- confirm-destructive-action — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: the dialog already says "אין חשבוניות בתקופה שנבחרה" when the period is empty, unchanged
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — applies — how: the reason of a "לבדיקה" invoice sits in the shared appTooltip on its name, as the existing hint of the dialog does
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: a small read-only table inside a dialog, not a list page
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — applies — how: the invoice table scrolls inside the existing c-modal-body of the export dialog (app-modal-shell), no new overflow rule on the card
- disabled-explains-why — exception — why: the download button already uses appDisabledWhy and this plan does not change it
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — applies — how: appTooltip on the reason mark of an invoice row
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: this plan does not change that behaviour
- show-source-file — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want the recipe file to state what the dish costs so that I do not multiply four rows by hand.
- As a caterer, I want the event file to show each dish's cost and cost per portion so that I can send it to my partner as it is.
- As an owner sending the accountant's file, I want to see the invoices and the totals before I download, and to know which invoice needs a look and why.
- As an owner, I want money to read as money in Excel, and the three front-desk files to agree with each other.

## Functional Requirements

### Must Have (P0)
- [ ] The recipe-info Excel and its preview show a line total per ingredient, the total cost and the cost per portion.
- [ ] The event workbook's section sheets show the dish's food cost and cost per portion next to its portions.
- [ ] Money cells of the recipe, event and waste workbooks carry the shekel number format `"₪"#,##0.00`.
- [ ] One date style (`13.12.2026`) in every sheet of a workbook; `exportDateStr()` is the Israel day.
- [ ] The accountant export dialog lists the invoices of the period with purchases, VAT, supplier credit and the totals; each "לבדיקה" invoice names its reason; the done line carries the totals; the dialog opens on the current month when it has invoices.
- [ ] The front-desk clients file and bookings file write Hebrew words in "מקור"; the clients file includes every client an exported request or booking points to; the budget cell has two decimals.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — the export dialog is an existing popup; its body gets a short read-only table and a totals row, no new frame.
- New dictionary keys (append to `public/assets/data/dictionary.json`):
  `export_total_cost` = `עלות כוללת`, `export_cost_per_portion` = `עלות למנה`;
  `accounting_export_col_invoice` = `חשבונית`, `accounting_export_col_purchases` = `קניות`, `accounting_export_col_vat` = `מע״מ תשומות`, `accounting_export_col_supplier` = `זכות ספק`, `accounting_export_total` = `סה״כ`,
  `accounting_export_check_vat` = `לא ידוע אם המחיר כולל מע״מ`, `accounting_export_check_date` = `אין תאריך בחשבונית, נלקח יום השמירה`,
  `accounting_export_done_totals` = `הקובץ ירד: {entries} פקודות יומן · קניות {purchases} · מע״מ {vat} · זכות ספק {credit} · {check} חשבוניות לבדיקה`;
  `fd_source_manual` = `ידני`, `fd_source_public_form` = `טופס באתר`, `fd_source_whatsapp` = `וואטסאפ`, `fd_source_event_migration` = `מאירועים קיימים`;
  `fd_booking_source_request` = `בקשה`, `fd_booking_source_phone` = `טלפון`, `fd_booking_source_walk_in` = `הגיעו בלי הזמנה`, `fd_booking_source_whatsapp` = `וואטסאפ`, `fd_booking_source_google` = `גוגל`, `fd_booking_source_ai` = `העוזר`.
  The existing keys (`accounting_export_counts`, `accounting_export_done`, …) stay as they are.
- The invoice table in the dialog is read-only and may scroll inside the dialog body; a reason sits in the shared tooltip beside the invoice name and is also written in the row for people who cannot hover.
- Security surface: none (no server change); the files stay built in the browser and never stored.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Make the export date the Israel day and give the files one date style — `exportDateStr()` uses `israelTodayIso()` from plan 923's `date-input.util.ts`; spec for 2026-12-16T22:30:00Z — src/app/core/utils/export.util.ts, src/app/core/utils/export.util.spec.ts
- [x] A2: Let every house-style Excel sheet mark its money columns as shekels — new optional `moneyColumns` (1-based) on the sheet spec and a `MONEY_FORMAT` constant applied to the data cells and the total row of those columns (formula cells too) — src/app/core/services/excel-workbook.util.ts
- [x] A3: Put the dish cost in the recipe file and its preview — recipe-info sheet gets a "סה״כ שורה" column, a total-cost row and a cost-per-portion row (total divided by the quantity), money cells formatted; the shopping sheets and the by-supplier sheets pass `moneyColumns`; the preview payload's `summary` carries the two figures; the recipe date cell uses `formatDate`; the line-total column, total-cost row and cost-per-portion row are left out when `PermissionService.can('editMoney', …)` is false — src/app/core/services/excel-workbook.util.ts, src/app/core/services/recipe-export.service.ts, src/app/core/services/recipe-export.service.spec.ts
- [x] A4: Put each dish's cost and cost per portion in the event workbook, with money formatted and one date style — section sheets and the menu-info preview use the planned `dishCosts` the "all" preview already reads (cost per portion = cost / portions, whole cost when under one portion; none of them for a caller who cannot see money, through the "without money" option plan 917 adds); shopping-list sheet passes `moneyColumns: [6]`; cover date, meta line and "exported at" use `formatDate` — src/app/core/services/menu-export.service.ts, src/app/core/services/menu-export.service.spec.ts
- [x] A5: Format the money of the waste file — `moneyColumns` on the cost sheets — src/app/core/services/waste-export.service.ts, src/app/core/services/waste-export.service.spec.ts
- [x] A6: Give the accountant export a preview, totals and a reason for every "to check" invoice — `buildJournalRows` also returns `invoices` (day, document number, supplier, purchases, VAT, credit in agorot, `reasons` of `vat` / `date`) and `totals`; counts stay as they are; spec with the four invoices of the Done-when — src/app/core/utils/accounting-export.util.ts, src/app/core/utils/accounting-export.util.spec.ts
- [x] A7: Show that preview in the export dialog and open it on the right month — read-only table (invoice, purchases, VAT, supplier credit) with the totals row and the reason in words (and in a tooltip); the done line uses `accounting_export_done_totals`; the period opens on the current Israel month when an invoice is dated in it, else last month; dictionary keys; spec — src/app/pages/inventory/components/invoices-list/invoices-list.component.ts, src/app/pages/inventory/components/invoices-list/invoices-list.component.html, src/app/pages/inventory/components/invoices-list/invoices-list.component.scss, src/app/pages/inventory/components/invoices-list/invoices-list.component.spec.ts, public/assets/data/dictionary.json
- [x] A8: Make the three front-desk files agree and read in Hebrew — "מקור" through `fd_source_*` / `fd_booking_source_*` keys (the raw value when a key is missing), the clients file = real clients plus every client (even tagged `test`) that an exported request or booking points to by `clientId`, budget with two decimals; spec; dictionary keys — src/app/pages/frontdesk/frontdesk-settings/components/data-export-card/data-export-card.component.ts, src/app/pages/frontdesk/frontdesk-settings/components/data-export-card/data-export-card.component.spec.ts, public/assets/data/dictionary.json

## Technical Considerations
- Data flow of the recipe cost: `RecipeCostService.computeRecipeCost(scaledRecipe)` (the same call the builder header uses) → total; cost per portion = total / `quantity` (the yield quantity the export was asked for). The per-ingredient total is `getCostForIngredient(ing)` already used for the unit price.
- Data flow of the event cost: `EventPlanService.planFor(menu).dishCosts` is keyed `<sectionId>|<index>` (see `getMenuAllViewPreviewPayload`); the section sheets read the same map.
- The cell number format is set on the cell (`cell.numFmt`), the value stays a number so a spreadsheet can still sum it.
- The CSV files keep plain numbers (machine-readable) except the budget cell, which gets two decimals; they keep the UTF-8 BOM and CRLF they have now.
- A client tagged `test` is still hidden from the clients screen (`isTestClient`); only the front-desk export includes her when its own files point to her.

## Out of Scope
- A tax-id field on a supplier screen (`SupplierTaxId` stays empty when the invoice has none); the file's columns do not change.
- The raw keys inside the requests file's "תשובות" column (finding F-021, another cause).
- Money format in the CSV accountant file (it stays plain two-decimal numbers for the accountant's software).
- Which test clients exist at all and how a real guest gets tied to a test client (plan 954).
- Staff seeing money in the event workbook (finding F-096, another cause).

## Critical Questions
- Q: Which one date style for the files? A: decided by Planner (recommended): `13.12.2026`, the style the prep sheets already print.
- Q: Does the accountant dialog open on this month or last month? A: decided by Planner (recommended): this month when it holds an invoice, else last month.
- Q: Are test clients in the front-desk files? A: decided by Planner (recommended): only the ones an exported request or booking points to, so the three files agree; her tag stays visible in the "תגיות" column.

## Execution Notes
- Size: 17 scope files (9 code, 7 specs, 1 stylesheet) plus the dictionary, over the usual 8, because four findings share one cause "exported files" and the same house-style helper. No spare plan number was given, so it stays one plan; A1-A5 (Excel), A6-A7 (accountant dialog) and A8 (front-desk CSV) can each be a commit.
- Depends-on 923: A1 uses `israelTodayIso` that plan 923 adds to `date-input.util.ts`.
- Depends-on 917: that plan takes money out of every file a staff user downloads and adds the "without money" option to the menu export and the shopping table; the cost columns this plan adds follow the same option, and the recipe file's new cost cells follow the same `editMoney` rule (staff never get a cost in a file).
- Depends-on 920 and 921: both change `buildJournalRows` in `accounting-export.util.ts` (credit notes on the opposite sides; each invoice's own VAT rate); the preview rows and totals of A6 are built from the same journal rows, so credit notes show as negative purchases and the stored rate is used.
- behaviour: a caller who cannot see money (staff) gets no new cost cell, row or column in any file (rule of plan 917).
- behaviour: the date style of every file is `13.12.2026`.
- behaviour: cost per portion for a yield quantity under 1 is the whole cost (same rule as the "all" preview).
- behaviour: the dialog opens on this month when an invoice is dated in it, else last month.
- behaviour: a test client appears in the clients file only when an exported request or booking points to her.
- behaviour: the CSV money stays a plain number with two decimals (no shekel sign) so an accountant's software can read it.
- behaviour: no tax-id input is added; the empty `SupplierTaxId` column stays and is named in Out of Scope.
- Open plans sharing files: 917 (menu-export.service.ts and spec), 920 and 921 (accounting-export.util.ts and spec), all three listed in `Depends-on`. 678 (the front-desk simulator names the data-export card for "clear test data"; a different part of that component, no Depends-on needed). 747, 758, 759 and 762 only match through their `src/app/**` globs. Closed plans 865 (accountant export) and 842 (usage report) were read: different work.

### Builder evidence (2026-12-18)
- `ng test --include=<spec>`, one file at a time, all exit with SUCCESS: recipe-export 25, menu-export 17, waste-export 7, export.util 1, accounting-export.util 22, invoices-list 17, data-export-card 8, export.service 14.
- The other focused specs (notification-bell, translation pipe and service, access, key-resolution, user-msg, auth-messages, event-stage-ui, ingredient-line-parser, product-form-errors, shopping-list-table, cook-view-export, assistant-flow.data, frontdesk-settings page) and the ten server test files: all pass.
- recipe-builder-export 16, inventory-product-list 26, waste 20, metadata-manager 56, month-close-bar 11, month-hints 4, monthly-plan 43, recipe-header 25, chat-thread 8, export-preview 1, unit-creator 8: all pass. Not run: e2e/ui/751-4, e2e/ui/896-1, e2e-qa/sweep (no running app in the builder folder).
- behaviour: the clients file now also loads requests and bookings, so it fails with the same message when either cannot load.
- behaviour: the export dialog picks its month on every open; dates typed earlier are not kept.
- behaviour: the reason of a "לבדיקה" invoice is written in its row and also sits in the tooltip (A7); the [human] tooltip card asks for no explanation text on the modal.
- Blocked on scope: kit-checks reports two reuse-registry-missing-piece findings; both need a line under "### helpers" in docs/brain/component-families.md (outside the scope block). The two lines, without backticks around the piece name:
  - "- Plan 922: moneyColumns option and MONEY_FORMAT constant — on addStyledTableSheet in src/app/core/services/excel-workbook.util.ts: the columns of a sheet that read as shekels."
  - "- Plan 922: the preview rows and totals of the journal — buildJournalRows in src/app/core/utils/accounting-export.util.ts also returns invoices and totals."
- Final commit: build, kit-manifest, scope-check, override-check, lint:icons, lint:no-native-select, plan-ledger, breadcrumbs, ci-scope (skipped itself), log-query pass; kit-checks fails on the two findings above only.
