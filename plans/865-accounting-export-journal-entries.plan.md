# Plan 865 — Accounting export: the scanned invoices as journal entries in a file the bookkeeper can load

Status: draft
Depends-on: none
Snapshot: 055badcd

## Problem Statement
A restaurant owner scans every supplier invoice into FoodVibe, and then the bookkeeper types the same invoices again into Hashavshevet, Rivhit, Priority or Morning. The invoices are already saved (supplier, tax id, number, date, lines, whether prices include VAT), so the double typing is pure waste, and it is the one thing an accountant asks for before agreeing to the pilot. The four programs read different file layouts and the exact layouts are not confirmed, so this plan builds one generic, documented CSV of journal entries first: one balanced entry per invoice (purchases debit, input VAT debit, supplier credit), for a date range the owner picks, with account codes the owner types once. The accountant tells us which program and layout they need, and each named format is a follow-up that a human verifies against a real import.

## Goals & Success Criteria
**Primary:** the owner picks a period on the invoices page and downloads one CSV in which every invoice is a balanced journal entry the bookkeeper can map or import.

- [auto] `pnpm run test:ci` → exit 0, including the new cases in `src/app/core/utils/accounting-export.util.spec.ts`: a VAT-included invoice of 118 at 18 percent gives purchases 100, VAT 18, supplier credit 118; a VAT-excluded invoice of 100 gives the same three amounts; a dealer type `patur` gives purchases 118 and supplier credit 118 with no VAT row; every entry's debits equal its credits to the agora, also for awkward totals (such as 33.33 included at 17 percent); an invoice with no lines that carry an amount is left out and counted; an invoice that does not say whether VAT is included is exported as excluded and counted as "check"; a line with only quantity and unit price uses their product; an invoice with no date uses the day it was saved and is counted as "check"; a cell starting with `=` is written safely; the file starts with the UTF-8 BOM and uses `\r\n`; the entry numbers run 1, 2, 3 in date order.
- [auto] `pnpm run test:ci` → exit 0, including the new cases in `src/app/pages/inventory/components/invoices-list/invoices-list.component.spec.ts`: the export button shows for the owner only; the dialog lists the counts for the picked period; the export button is disabled with a reason when the period holds no invoice; the codes typed are remembered for the next time.
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `e2e/ui/865-1.spec.ts` — on `/inventory/invoices`, click "ייצוא לרואה החשבון" → the dialog shows the title "ייצוא לרואה החשבון".
- [human] Card — the file opens: on the invoices page with at least two saved invoices, click "ייצוא לרואה החשבון", keep the period that holds them, type three account codes, click "הורדת קובץ"; open the downloaded file in Excel: Hebrew names read correctly, each invoice is three rows (or two for an exempt dealer) with the same entry number, and for every entry the debit column adds up to the credit column.
- [human] Card — the accountant can use it: send the downloaded file and `docs/finance/accounting-export-format.md` to the bookkeeper and write down in Execution Notes (a) which accounting program they use, (b) whether the file loads or maps as it is, (c) the column order or fields their program needs. That answer decides which named format is built next.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (check the note about invoices that hold only the lines that were saved: it shows only as a tooltip)
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (check "הורדת קובץ" with a period that holds no invoice)
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (check the export dialog)
- [human] a screen with a summary box · change one typed number without saving · the summary box shows the new result at once (check the counts line when the period changes)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (check the note in the export dialog)

## Execution Mode
- Parallel: no — the plan edits the invoices list component that plan 826 (centred loader) and the house-style round 747 also touch; the runner builds it after them.
- Concurrent plans: 858, 866, 868 — and 826 and 747 (share `invoices-list.component.html` / `.ts`); 844 and 856 (invoice price update and price-history screen; they touch the import preview and the price history, not this list); wave 3 siblings 857–869 (append-only `dictionary.json`, breadcrumbs, `component-families.md`, `inventory.md`).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/accounting-export.util.ts
src/app/core/utils/accounting-export.util.spec.ts
src/app/pages/inventory/components/invoices-list/invoices-list.component.ts
src/app/pages/inventory/components/invoices-list/invoices-list.component.html
src/app/pages/inventory/components/invoices-list/invoices-list.component.spec.ts
e2e/ui/865-1.spec.ts
public/assets/data/dictionary.json
src/app/core/breadcrumbs.md
docs/finance/accounting-export-format.md
docs/brain/component-families.md
docs/brain/inventory.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the export is owner only (the same `editMoney` check that already hides the other money columns of the invoices list); a staff or cook account sees neither the button nor the file, and the server already trims a staff read of invoices.
- INV-2: preserves — the file is built from the invoices the signed-in user's business already loaded through the generic read; no new route, no cross-business read.
- INV-3: preserves — nothing is written to the server; the file is built in the browser and never stored.
- INV-4: preserves — no new persisted entity or field; the invoice schema is read as it is.

## Reuse Check

- `accounting-export.util.ts` — family: helpers — rung: 3 — why: a pure function that turns invoices into journal rows; it feeds the existing `toCsv` / `downloadCsv` of `src/app/core/utils/csv.util.ts` (plan 557), which already adds the BOM, quotes cells and defuses a leading `=`, so no second CSV writer is written.
- none — the dialog reuses the existing `app-modal-shell`, `app-date-field` and the shared tooltip as they are (no new component and no new `.c-*` class); the new util is the one piece listed above.

## Adopt Check
- none — why: no npm package is added; the CSV helper and Node/browser built-ins do the job.

## Defaults

- hints-in-tooltips — applies — how: the note that an invoice holds only the lines that were saved uses `[appTooltip]`, not text on the dialog.
- house-tooltip — applies — how: `[appTooltip]` / `[appDisabledWhy]` only, never a browser `title`.
- disabled-explains-why — applies — how: the download button is disabled with `[appDisabledWhy]` ("אין חשבוניות בתקופה שנבחרה") when the period holds no invoice.
- modal-centered — applies — how: the dialog is an `app-modal-shell`, title then `.c-modal-body` then `.c-modal-actions`.
- modal-scrollable — applies — how: the fields sit inside `.c-modal-body`, so the body scrolls and the title and actions stay.
- house-keyboard-focus — applies — how: the dialog is an `app-modal-shell` (Escape, the Tab trap and the return of focus are the shell's); fields and buttons use the one focus ring in `src/styles.scss`.
- house-scroll — applies — how: the body scrolls through the shell's `app-scroll-area`.
- tooltip-tap-dismiss — exception — why: the plan adds one tooltip on a small note and no blocked-button popup beyond the shared directive.
- empty-state-on-list — exception — why: the list already has its empty state; this plan adds no list.
- loading-and-error-states — exception — why: the list keeps its load states; the export reads what is already loaded and the button is only shown when the list is ready.
- loader-centered — exception — why: the plan adds no loader.
- app-list-container — exception — why: the list is unchanged in kind.
- unsaved-changes-on-leave — exception — why: the dialog holds three codes and a period, nothing the owner would lose by leaving.
- unit-dropdown-add — exception — why: no unit dropdown.
- anchored-popup — exception — why: the plan adds no anchored popup; the tooltip uses the shared directive.
- row-action-icons — exception — why: no row actions are added; one header button is.
- live-summary — applies — how: the dialog shows the counts for the picked period as the period changes (invoices, entries, invoices left out, invoices to check).
- dropdown-opens-down — exception — why: the plan adds no dropdown.
- one-breakpoint-set — exception — why: no media query is added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `toCsv`, `downloadCsv` and `CsvColumn` in `src/app/core/utils/csv.util.ts`; `invoiceSchema` fields `vatIncluded`, `supplierTaxId`, `invoiceDate`, `lines[].lineTotal` in `shared/schemas/entities/invoice.schema.ts`; `isOwner_` and `allInvoices_` use in `invoices-list.component.ts`; `BUSINESS_SETTINGS_DEFAULTS` (`vatRatePct`, `dealerType`) in `shared/schemas/entities/business.schema.ts`.

## User Stories
- As an owner, I want to download my scanned invoices as accounting entries for a month so that my bookkeeper stops typing them again.
- As an owner, I want to type my account codes once and have them remembered so that next month's export is two clicks.
- As an owner, I want to see before downloading how many invoices are in the file, how many were left out and why, so that I do not send my accountant a file with silent holes.
- As a bookkeeper, I want one clear, documented layout with one balanced entry per invoice so that I can map it into my program, or tell the owner which layout my program needs.

## Functional Requirements

### Must Have (P0)
- [ ] `buildJournalRows(invoices, { fromDate, toDate, vatRatePct, dealerType, codes })` (pure, in `accounting-export.util.ts`) returns `{ rows, counts }`. It takes the invoices whose date (the invoice date, else the day it was saved, in Israel time) falls in the period, oldest first, numbers the entries 1, 2, 3 and writes one entry per invoice.
- [ ] The invoice amount is the sum of its lines: a line's `lineTotal`, else `quantity × unitPrice`, else nothing. An invoice with no line that has an amount is left out and counted as "left out". When the invoice says `vatIncluded` is true the sum is the gross total; when false the sum is the net total; when it does not say, the sum is treated as net (VAT added) and the invoice is counted as "to check".
- [ ] Entry legs, for a business with dealer type `murshe`: purchases debit = net; input VAT debit = gross − net (no row when it is 0); supplier credit = gross. With VAT included, net is gross ÷ (1 + rate ÷ 100) rounded to 2 decimals and VAT is the difference; with VAT excluded, VAT is net × rate ÷ 100 rounded to 2 decimals and gross is net + VAT. For dealer type `patur` the business cannot reclaim VAT: purchases debit = gross, supplier credit = gross, no VAT row. Every entry's debit total equals its credit total to the agora. The rate and dealer type are the business settings (`vatRatePct` 18 and `murshe` when absent).
- [ ] The file columns, in this order, with a plain English header row (documented in `docs/finance/accounting-export-format.md`): `EntryNo`, `Date` (`YYYY-MM-DD`), `DocumentNo` (the invoice number), `SupplierName`, `SupplierTaxId`, `AccountRole` (`purchases` / `input_vat` / `supplier`), `AccountCode`, `Debit`, `Credit`, `Description` (`<supplier> <invoice number>`). Amounts use a dot and two decimals, no thousands separator; the empty side of a row is `0.00`. The file is the UTF-8 BOM file `toCsv` writes, named `accounting-export-<from>-<to>.csv`.
- [ ] The dialog on the invoices page: header button "ייצוא לרואה החשבון" (owner only, icon `download`), opening an `app-modal-shell` with a period (two `app-date-field`s, from the first day of last month to its last day by default), three optional account codes (purchases, input VAT, supplier), the live counts of the period (invoices in the file, entries, left out, to check) and the actions "הורדת קובץ" and "ביטול". The note that an invoice holds only the lines that were saved with it, so a total may be below the printed total, sits behind a tooltip. The codes are kept in the browser's local storage for the next time (reads and writes in try/catch; the dialog works without them). Download with the period holding no invoice is disabled with the reason.
- [ ] `docs/finance/accounting-export-format.md` (new): the columns, one worked example (a VAT-included invoice of 118 as three rows), the VAT and rounding rules, what "left out" and "to check" mean, the caveat about saved lines, and a section "Named formats" listing Hashavshevet, Rivhit, Priority and Morning as not yet built and waiting for the bookkeeper's answer.

### Should Have (P1)
- [ ] After a download the dialog stays open and shows one plain line with the counts of the file, so the owner can read the "to check" number; closing it is the owner's act.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no new page and no page frame change; the invoices list gains one header button and one dialog.
- The button sits in `shell-actions` beside "סרוק חשבונית" as a secondary button (`c-btn-secondary` or the closest existing class of that list), with the `download` icon already registered in `src/app/app.config.ts`; no new icon and no new `.c-*` class, so `styles.scss` is not touched. Amounts in the counts line keep `dir="ltr"` spans.
- New keys in `public/assets/data/dictionary.json`: `accounting_export` "ייצוא לרואה החשבון", `accounting_export_period_from` "מתאריך", `accounting_export_period_to` "עד תאריך", `accounting_export_code_purchases` "חשבון קניות", `accounting_export_code_vat` "חשבון מע״מ תשומות", `accounting_export_code_supplier` "חשבון ספק", `accounting_export_codes_optional` "אפשר להשאיר ריק ולמפות אצל הנהלת החשבונות", `accounting_export_counts` "{invoices} חשבוניות בקובץ · {left} הושמטו · {check} לבדיקה", `accounting_export_saved_lines_hint` "בכל חשבונית נשמרות רק השורות שאושרו בסריקה, לכן הסכום יכול להיות נמוך מהסכום המודפס.", `accounting_export_download` "הורדת קובץ", `accounting_export_none_in_period` "אין חשבוניות בתקופה שנבחרה", `accounting_export_done` "הקובץ ירד: {entries} פקודות יומן, {check} חשבוניות לבדיקה". Reuse the existing `cancel` key if present.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Build the journal from saved invoices — `buildJournalRows` and the column list as a `CsvColumn` array, with the rules of Functional Requirements (period by invoice date else saved day in Israel time, amount from lines, VAT included / excluded / unstated, dealer type, balanced to the agora, left-out and to-check counts, entry numbers in date order); `exportToFile(rows, fromDate, toDate)` calls `toCsv` and `downloadCsv` from `csv.util.ts` — src/app/core/utils/accounting-export.util.ts
- [x] A2: Test the journal rules — one spec with every case in the first Done-when item, including a leading `=` in a supplier name and the BOM and line ends — src/app/core/utils/accounting-export.util.spec.ts
- [x] A3: Add the export dialog to the invoices page — owner-only header button, `app-modal-shell` with period, three codes, live counts and the two actions; read `vatRatePct` and `dealerType` from the business settings (`BusinessService`) with `BUSINESS_SETTINGS_DEFAULTS` as the fallback; remember the codes in local storage in try/catch; download disabled with `[appDisabledWhy]` when the period holds no invoice; on error from the download step show the shared error message and keep the dialog open; staff and cook never see the button — src/app/pages/inventory/components/invoices-list/invoices-list.component.ts, src/app/pages/inventory/components/invoices-list/invoices-list.component.html
- [x] A4: Test the dialog and the one-page UI check — spec cases of the second Done-when item; the `[ui]` spec signs in with `signInQa`, mocks the exact URL `**/api/v1/data/invoices*` as the 628 spec does, opens the page and the dialog — src/app/pages/inventory/components/invoices-list/invoices-list.component.spec.ts, e2e/ui/865-1.spec.ts
- [x] A5: Add the texts, the format document and the maps — the dictionary keys of UI/UX Notes; the format document; the new util in `src/app/core/breadcrumbs.md`, in the `helpers` family of `docs/brain/component-families.md` and in `docs/brain/inventory.md` — public/assets/data/dictionary.json, docs/finance/accounting-export-format.md, src/app/core/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md

## Technical Considerations
- Dependencies: `csv.util.ts` (`toCsv`, `downloadCsv`, plan 557); `InvoiceDataService.allInvoices_`; `BusinessService` settings; `PermissionService.can('editMoney', { type: 'products' })` as the list already uses it; `app-modal-shell`, `app-date-field`.
- New files needed: `src/app/core/utils/accounting-export.util.ts`, `src/app/core/utils/accounting-export.util.spec.ts`, `e2e/ui/865-1.spec.ts`, `docs/finance/accounting-export-format.md`.
- Backend / API: none — the file is built in the browser from the invoices the list already loaded.
- Auth and validation: owner only in the UI through the existing `editMoney` check; the server already trims a staff read of invoices, so a staff account holds no amounts to export. Account codes are free text up to 40 characters, written into the file as plain cells through `toCsv` (a leading `=`, `+`, `-` or `@` is defused there).
- Security surface: no new secret and no network call; no supplier name, tax id or amount is logged.
- Data / migration: none. No stored field is added; the three codes live in the browser only (per-device). Storing them in the business settings is a follow-up.
- Project checks: signals only and `inject()`; no `any`; single quotes and no semicolons in `.ts`; double quotes in `.html`; logical CSS only; Hebrew through `translatePipe` + `dictionary.json`; `pnpm run lint:icons` safe (the `download` icon is already registered).

## Out of Scope
- The named layouts for Hashavshevet, Rivhit, Priority and Morning: each is a follow-up plan that starts from the bookkeeper's answer to the `[human]` card, and its Done-when has a `[human]` check that the real program loaded a real file. Nothing here claims those layouts.
- Sending the file to a program through an API or a direct integration.
- Storing the account codes in the business settings, a code per supplier, or a chart-of-accounts picker.
- Exporting events, payments, sales or payroll; this plan exports supplier invoices only.
- The invoice header total (saving the printed total with the invoice so the file matches it exactly) and per-line VAT; today an invoice holds the lines that were saved, which the dialog says behind its tooltip.
- Credit notes and foreign-currency invoices (an invoice is read as a purchase in shekels).
- Marking invoices as already exported, or blocking a second export of the same period.

## Critical Questions
- Q: Which accounting program should the first named format target? (a) the one the pilot restaurant's bookkeeper uses, found out through the `[human]` card on the generic file (recommended) (b) Hashavshevet first as the most common (c) Morning first as the cheapest to try A: (a) — Planner 2026-12-04 overnight, on the recommendation (Dandan asked for the waves to run unattended; he may reverse it at validation)

## Execution Notes
- Program: pilot-readiness wave 3. Source: program-plan.md A12 (market addition) with audit-R.md R-09. Decisions: Human 2026-12-01 / 2026-12-03.
- behaviour: an invoice that does not say whether VAT is included is exported as VAT-excluded and counted as "to check", because supplier invoices to a business normally print prices before VAT.
- behaviour: an invoice with no date uses the day it was saved and is counted as "to check"; an invoice with no amount at all is left out and counted.
- behaviour: account codes may be left empty (the bookkeeper maps by the `AccountRole` and supplier tax id columns); they are remembered in the browser, not in the business settings.
- behaviour: the default period is last calendar month, the usual bookkeeping close.
- behaviour: a business with dealer type `patur` gets no VAT row, the whole amount goes to purchases (same rule as plan 844).
- behaviour: the header button uses `c-btn-ghost` (no `c-btn-secondary` class exists in the styles) — reverse: swap the class.
- behaviour: a failed download shows the existing `save_failed` message — reverse: use another key.
- ui: `e2e/ui/865-1.spec.ts` written, not run.
- A5 inventory: `docs/brain/inventory.md` is generated and lists families only (no utils); `node scripts/inventory.mjs` leaves it unchanged, so the util is recorded in the `helpers` family of `component-families.md` and `breadcrumbs.md`.
- Evidence: pnpm run build → 0; pnpm run lint → 0 (0 errors); pnpm run test:ci → 0, 4560 SUCCESS.
