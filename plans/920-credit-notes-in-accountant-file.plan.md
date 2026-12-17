# Plan 920 — The accountant file books a supplier credit note as a credit, and keeps negative amounts as numbers

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-28 (findings F-120)

## Problem Statement

The owner hands the accountant the file "ייצוא לרואה החשבון" (invoices page). Two faults, both in the file the accountant adds up
([F-120](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-120.md)):

1. A supplier credit note is booked like a purchase. `buildJournalRows` in `src/app/core/utils/accounting-export.util.ts` never
   reads `isCreditNote`, so a credit note of 118 incl. 18% VAT (stored with the signs removed: line total 59, VAT 9) is written as
   debit purchases 50.00, debit VAT 9.00, credit supplier 59.00 — the opposite of what happened.
2. A credit note stored with its negative numbers (line total -118) writes `'-100.00`, `'-18.00`, `'-118.00`: the CSV writer
   (`FORMULA_START = /^[=+\-@]/` in `src/app/core/utils/csv.util.ts`) puts an apostrophe in front of every cell that starts with
   `-`, real numbers included, so Excel keeps them as text and any total skips them. The same guard hits every negative number
   written by the other CSV exports (usage report, price and supplier lists, front-desk data export).

Plan 881 added credit notes (`isCreditNote` on the invoice, minus signs removed by the scan route `withoutSigns` in
`server/routes/ai/invoices.js`); plan 865 wrote the export. The export code never learned about credit notes.

## Goals & Success Criteria

Goal: a credit note from a supplier reduces purchases and the supplier balance in the accountant's file, and no amount in any CSV the app writes is turned into text.

Finding file: [F-120](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-120.md).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/accounting-export.util.spec.ts` passes with new cases that use the finding's own numbers: a credit note stored negative (line total -118, VAT included, 18%) gives purchases credit 100.00, input_vat credit 18.00, supplier debit 118.00; a credit note stored with the signs removed (line total 59, VAT included) gives purchases credit 50.00, input_vat credit 9.00, supplier debit 59.00; the ordinary invoice of 118 still gives purchases debit 100.00, input_vat debit 18.00, supplier credit 118.00; every entry's debits equal its credits to the agora; a `patur` dealer's credit note has no `input_vat` row.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/csv.util.spec.ts` passes with new cases: the number `-100.00` (as a number and as the text `-100.00`) is written without an apostrophe; the texts `=SUM(A1)`, `+1`, `@x`, `-1+2` and `-abc` still get the apostrophe.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/import-file.util.spec.ts` still passes (it asserts the guard on `=1+1`).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Invoices page with one ordinary invoice of ₪118.00 and one credit note of ₪118.00 (both VAT included) · "ייצוא לרואה החשבון", period of both, "הורדת קובץ", open the CSV in Excel · every Debit and Credit cell is a number (right-aligned, no apostrophe), the credit note rows read purchases Credit 100.00, input_vat Credit 18.00, supplier Debit 118.00, and the Debit column total equals the Credit column total.

Proved later by (Phase 3, run by the loop, not the builder): no kept script covers this cause (the finding names none). New check row F-120: invoices page > "ייצוא לרואה החשבון" > "הורדת קובץ" with the credit notes D12-CR-1 (stored -118 / VAT -18) and D12-CR-2 (stored 59 / VAT 9) → expected `purchases,6000,0.00,100.00`, `input_vat,1300,0.00,18.00`, `supplier,2000,118.00,0.00` and `purchases,6000,0.00,50.00`, `input_vat,1300,0.00,9.00`, `supplier,2000,59.00,0.00`, and no cell of the file starting with an apostrophe.

## Execution Mode
- Parallel: yes — touches only the two export utils and one doc; plan 921 changes the same journal function and waits for this plan.
- Concurrent plans: none that share a file (921 depends on this one).
- Isolated DB: no
- Hold: none — code-only; no stored invoice changes (a credit note is told apart by its stored `isCreditNote`, with the sign of its amounts ignored).

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/csv.util.ts
src/app/core/utils/csv.util.spec.ts
src/app/core/utils/accounting-export.util.ts
src/app/core/utils/accounting-export.util.spec.ts
src/app/core/utils/import-file.util.spec.ts
docs/finance/accounting-export-format.md
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the plan touches two pure client utils and one doc; no ownership, tenancy, validation, taxonomy, AI or table-engine rule is reached.

## Reuse Check

- none — the fix changes the existing journal builder and the existing CSV cell writer; no new component, util, pipe, service or `.c-*` class.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: this plan does not change that behaviour
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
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
- As an owner, I want a supplier's credit note to reduce what I owe in the accountant's file, so that my accountant does not book it as a purchase.
- As an accountant, I want every amount in the CSV to be a number, so that I can add the columns.

## Functional Requirements

### Must Have (P0)
- [ ] An invoice with `isCreditNote === true` is written with the three entry rows on the opposite sides: purchases (or purchases + VAT for a `patur` dealer's gross) in Credit, `input_vat` in Credit, supplier in Debit. Amounts are the absolute value of the invoice's line sum, so a credit note stored negative and one stored with the signs removed give the same rows.
- [ ] Every entry still balances to the agora (debits = credits).
- [ ] The CSV writer does not put an apostrophe in front of a real number: a JavaScript number, or a text that is only an optional `-` and digits with an optional decimal part. Every other text starting with `=`, `+`, `-` or `@` keeps the apostrophe.
- [ ] `docs/finance/accounting-export-format.md` says how a credit note is written.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen change; the file the owner downloads changes, the dialog and the invoices page stay as they are.
- No new dictionary key.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Stop the CSV writer from turning real negative numbers into text — a cell that is a number, or text of the form `-` digits with an optional `.` digits, is written as is; every other `=`, `+`, `-`, `@` start keeps the apostrophe; replace the old `'-1'` case in the spec by the `-100.00` cases above — src/app/core/utils/csv.util.ts, src/app/core/utils/csv.util.spec.ts
- [x] A2: Book a supplier credit note on the opposite sides of the journal — in `buildJournalRows` read `invoice.isCreditNote`, take the absolute value of the line sum, compute net, VAT and gross as today, then write purchases and `input_vat` in the Credit column and the supplier row in the Debit column; ordinary invoices stay as they are — src/app/core/utils/accounting-export.util.ts
- [x] A3: Prove both credit-note shapes of the finding and the balance in the journal spec — cases for stored -118 / VAT included, stored 59 / VAT included, a `patur` credit note, an ordinary 118 unchanged, balanced entries, and no apostrophe in `journalCsv` text for these rows — src/app/core/utils/accounting-export.util.spec.ts
- [x] A4: Tell the accountant how a credit note appears in the file — add a "Credit notes" section with the 118 example (purchases Credit 100.00, input_vat Credit 18.00, supplier Debit 118.00) and the "amounts are always positive numbers" rule — docs/finance/accounting-export-format.md

## Technical Considerations
- Client only. `server/routes/ai/invoices.js` `withoutSigns` stays: a credit note's rows are for the record and the minus signs must not flag them unreadable (plan 881). The export reads `isCreditNote`, never the sign.
- A credit note whose lines mix signs is booked by the absolute value of their sum.
- Backend / API impact: none. Auth and validation: none. Security surface: the apostrophe guard against spreadsheet formulas stays for every text that is not a plain number. Data / migration impact: none.

## Out of Scope
- The monthly plan's purchases (`server/services/month-purchases.js`) and the invoices list totals: they are not part of this cause; the findings do not show them wrong for credit notes.
- Named accounting-program layouts (Hashavshevet, Rivhit, Priority).
- The VAT rate each invoice uses — plan 921.

## Critical Questions
- Q: Negative numbers (`-100.00`) or swapped debit/credit sides for a credit note? A: decided by Planner (recommended): swapped sides with positive amounts. The finding accepts either; swapped sides need no negative cells at all, so the file is also right for a spreadsheet that sums the columns.
- Q: Which spreadsheet-formula starts stay guarded? A: decided by Planner (recommended): all of `=`, `+`, `-`, `@` except a plain number (`-` digits, optional decimals), because Excel reads that as a number and never as a formula.

## Execution Notes
- behaviour: a credit note is booked on the opposite sides with positive amounts (Credit purchases and VAT, Debit supplier), whichever sign the stored lines carry.
- behaviour: only a plain number escapes the apostrophe guard; any other text starting with `=`, `+`, `-` or `@` keeps it.
- Size: 6 files in scope, 3 code files.
- Overlap: plan 921 changes `buildJournalRows` and this plan's spec file too; 921 lists this plan in its Depends-on.
- Evidence: ng test csv + accounting-export + import-file specs -> exit 0, 47 of 47 SUCCESS; pnpm run build -> 0; pnpm run lint -> 0 (0 errors).
- [human] Done-when item (Excel check) not ticked.
