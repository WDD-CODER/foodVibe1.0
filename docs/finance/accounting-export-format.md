# Accounting export — the generic journal-entries file (plan 865)

On the invoices page the owner picks a period and downloads one CSV. Every scanned supplier invoice in the period is one
balanced journal entry. The file is generic: a bookkeeper can map it into Hashavshevet, Rivhit, Priority or Morning, or
tell us which layout their program needs.

## Columns

The file is UTF-8 with a BOM (Excel reads Hebrew), lines end with `\r\n`, named `accounting-export-<from>-<to>.csv`.

| Column | Meaning |
| --- | --- |
| `EntryNo` | 1, 2, 3 … in date order; every row of one invoice shares it |
| `Date` | `YYYY-MM-DD`: the invoice date, else the day it was saved (Israel time) |
| `DocumentNo` | the invoice number |
| `SupplierName` | the supplier as printed |
| `SupplierTaxId` | the supplier's 9-digit tax id, empty when unknown |
| `AccountRole` | `purchases`, `input_vat` or `supplier` |
| `AccountCode` | the code the owner typed for that role (may be empty) |
| `Debit` | amount, dot and two decimals, no thousands separator; `0.00` when empty |
| `Credit` | same |
| `Description` | `<supplier> <invoice number>` |

## Example

A VAT-included invoice of 118 at 18 percent, supplier "ספק לדוגמה", number 77:

```
EntryNo,Date,DocumentNo,SupplierName,SupplierTaxId,AccountRole,AccountCode,Debit,Credit,Description
1,2026-11-10,77,ספק לדוגמה,123456789,purchases,5000,100.00,0.00,ספק לדוגמה 77
1,2026-11-10,77,ספק לדוגמה,123456789,input_vat,1500,18.00,0.00,ספק לדוגמה 77
1,2026-11-10,77,ספק לדוגמה,123456789,supplier,2000,0.00,118.00,ספק לדוגמה 77
```

## VAT and rounding

- The invoice amount is the sum of its lines: a line's total, else quantity × unit price, else nothing.
- VAT included: gross = the sum; net = gross ÷ (1 + rate ÷ 100) rounded to the agora; VAT = gross − net.
- VAT excluded: net = the sum; VAT = net × rate ÷ 100 rounded to the agora; gross = net + VAT.
- Goods with no VAT: a line stored with `vatZeroRated: true` (fresh fruit, vegetables and herbs) is counted as it is,
  with VAT 0; the two rules above apply to the other lines only. A line with no such mark carries VAT.
- A line-level discount (a negative line, or one named "הנחה") with no mark follows the rate of the goods; on a mixed
  invoice it is split by their share.
- A printed VAT amount (`vatAmount`) wins over the marks when the printed total fits the lines (within 1 shekel); with no
  printed total it is used only when it is lower. A printed VAT of 0 means no VAT, unless a line is marked as carrying it
  or the printed total is the lines plus the VAT.
- When the invoice does not say if its prices include VAT and the printed total equals the lines, a printed VAT above 0
  shows that they do.
- The month's purchases (`server/services/month-purchases.js`) use the same rule, `shared/schemas/dish-analysis/purchase-vat.ts`.
- An exempt dealer (`patur`) cannot reclaim VAT: purchases = gross, supplier = gross, no `input_vat` row.
- The rate is the one stored on each invoice (the business rate when it was made). An invoice with no stored rate
  uses the business setting (18 percent when absent). The dealer type is the business setting (`murshe` when absent).
- Every entry's debits equal its credits to the agora.

## Credit notes

A supplier credit note (`isCreditNote`) is written on the opposite sides of an ordinary invoice, whichever sign its
stored lines carry (the amounts are the absolute value of the line sum). Amounts in the file are always positive numbers.

Example, a credit note of 118.00 with VAT included at 18 percent:

- purchases: Credit 100.00
- input_vat: Credit 18.00
- supplier: Debit 118.00

A `patur` dealer's credit note has no `input_vat` row: purchases Credit 118.00, supplier Debit 118.00.

## Left out and to check

- **Left out**: the invoice has no line with an amount. It is not in the file and is counted in the dialog.
- **To check**: the invoice is in the file, but the file assumed something: it did not say whether prices include VAT
  (treated as excluded), it prints no VAT and its total equals the sum of its lines though some lines carry VAT (the
  lines decide), it prints a VAT of 0 over lines with no mark, it is an older invoice that counts VAT on fresh produce
  (the numbers stay), or it has no date (the saved day was used).

## Caveat: saved lines

An invoice keeps only the lines the owner approved at scan time, so its total can be lower than the printed total.

## Named formats

Not yet built, waiting for the bookkeeper's answer on which program and layout they use:

- Hashavshevet
- Rivhit
- Priority
- Morning
