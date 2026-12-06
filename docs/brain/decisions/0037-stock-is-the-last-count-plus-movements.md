---
status: accepted
date: 2026-12-06
review-by: 2027-06-06
---

# 0037. Stock is the last count plus the movements after it

## Context

The stock figure was only the last finished count, so a received delivery changed nothing and the below-minimum list and the supplier order (plan 854) were wrong the day after a count. Options: a stored running total per product, or a ledger of movements read together with the last count.

## Decision

Every change to stock is one row in `stockMovements` (kinds `receipt`, `count_adjustment`, `waste`, `usage`; signed base-unit quantity). Stock in hand = the base quantity of the newest finished count of the product + the sum of its movements dated after that count, never counting `count_adjustment` rows. It is computed when read, not stored.

- A stored running total was rejected: it can drift when a write fails half way, and nothing could repair it. With the ledger a new count always wins, so one honest count puts every mistake right.
- A product with no finished count has no figure: the shelf quantity before the delivery is unknown. Its movements are still stored.
- `count_adjustment` rows only record how far a count was from what the ledger expected; they do not change the figure.
- `waste` and `usage` are reserved for the waste log (R-05) and theoretical usage (R-08); this plan writes only `receipt` and `count_adjustment`.
- A unique index over business, source type, source id and source line stops one receipt or count line from producing two movements.

## Consequences

Receiving writes its movements in the request; if that fails the receipt is removed and the status put back, so a retry never doubles the stock. The figure can go negative once usage rows exist. Receipts saved before this plan are not back-filled.

## Review

Check the read cost of `onHandRows` on a large ledger; if it is slow, add a per-product cache or a periodic snapshot at each count.
