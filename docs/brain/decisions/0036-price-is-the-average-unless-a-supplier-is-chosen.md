---
status: accepted
date: 2026-12-02
review-by: 2027-06-02
supersedes: none (changes the price rule of plan 536 «cheapest priced supplier» for costing only)
---

# 0036. A product's price is the average of its suppliers unless a supplier is chosen

## Context

One function, `chooseSupplier()`, priced every product: the line's chosen supplier, else the cheapest priced supplier,
else the general price. Dandan (2026-12-02): the cheapest price is misleading, because the order often goes elsewhere,
so a cost can be far from what is paid.

## Decision

- Costing (recipe cost, the recipe row, quick edit, product list and form, the event plan) uses the one rule in
  `chooseSupplier(product, chosen?)`: chosen priced supplier(s) → their price (the average when several); none chosen,
  or none of them priced → the simple average of all positively priced named suppliers; none priced → the general
  price. It returns `basis: 'supplier' | 'average' | 'general' | 'none'`; the screen shows «ממוצע» beside an average.
- Orders keep ordering from the cheapest supplier (`cheapestSupplier()`, `supplier-orders.util.ts`) for now; a better
  ordering rule is plan 806. In the event plan a line's cost is the rule's price while its order supplier stays the
  chosen one, else the cheapest.
- Event planning can choose per product: «ממוצע» (the default, no entry) or one supplier's price. It is stored on the
  event as an entry of `supplierMoves` whose `fromSupplierId` is `average` (`PRICE_CHOICE_FROM`); no schema change, and
  old events read as «ממוצע».

## Consequences

Recipe costs of products with several suppliers go up (average ≥ cheapest). The event cost and the supplier order total
can differ unless the planner picks a supplier. Reverse: make `chooseSupplier` take the cheapest again in the
unchosen case.
