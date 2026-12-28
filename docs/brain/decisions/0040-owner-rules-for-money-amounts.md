---
status: accepted
date: 2026-12-27
review-by: 2027-06-27
---

# 0040. The owner's rules for reading an amount: VAT, a counted unit, a till total, held stock

## Context

Nine cases of wrong money were fixed together. Four of them had two defensible readings, and the code had picked
different ones on different screens (the same salmon dish cost 350 on the recipe page and 667 in the event). The owner
chose each reading on 2026-12-27.

## Decision

- **VAT on what is bought.** Whole fresh fruit, vegetables and herbs are bought at 0% VAT. Any work done on them (cut,
  peeled, washed, cooked, frozen, canned) carries VAT, also when only the invoice line says so. The owner's own mark on
  a product or an invoice line always wins. One place: `shared/schemas/dish-analysis/purchase-vat.ts`.
- **A recipe amount.** A weight, a volume or a spoon is what is left after trimming, so buying it takes amount ÷ yield.
  Anything counted (1 fish, 1 box, 3 onions) is taken as it is bought and is never divided by the yield. One place:
  `src/app/core/utils/product-line-cost.util.ts`.
- **A till file.** A plain total is what customers paid, so it includes VAT and the VAT is taken off, unless the header
  or the file's own VAT column says otherwise. The owner can switch it off for the file (`amountIncludesVat`).
- **Stock.** Only an event the client approved (stage `deposit_paid` or later) holds stock. A menu made to try and a
  quote that was sent hold nothing (`stockTakenByOthers`).

Rejected: trimming every unit alike (one fish then orders two); holding stock for every open inquiry (drafts nobody uses
make every other event over-order); treating cut produce as fresh.

## Consequences

- A new screen that prices, orders or counts must call the functions above, never divide by `yieldFactor` or multiply by
  the VAT rate itself. `cost-parity.spec.ts` holds the recipe page and the event to the same numbers.
- Not for goods on a shelf: a stock count or waste amount is as bought in every unit (`boughtCost`).
- Produce is recognised by the words of its name and category. A name that does not say the goods were cut needs the
  owner's mark.
- Prices saved before this change are not rewritten; they correct themselves at the next invoice.
- Staff read no prices (ADR 0038), only the order of the suppliers by price per unit. So where whole packs make another
  supplier cheaper for the quantity, a staff member's list can name a different supplier than the owner's.
