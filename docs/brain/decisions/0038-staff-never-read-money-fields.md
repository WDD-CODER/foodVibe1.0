---
status: accepted
date: 2026-12-17
review-by: 2027-06-17
supersedes: 0023-business-is-the-tenant (the "members read all of their business's items" clause of INV-1, only for money fields)
---

# 0038. Staff never read money fields

## Context

Dandan's rule of 2026-12-16 (readiness question Q-006): staff see everything except money. The screens already hid most
amounts, but the server sent every price, cost, pay rate, deposit and credit to a staff token, and the browser showed
them wherever no screen hid them (readiness run 01, findings F-062, F-110, F-111, F-096): the product list price column,
the recipe book costs, the supplier-order totals, the event deposit chip, the event workbook prices, and every amount in
the network tab. INV-1 said "members read all of their business's items"; only staff WRITES of money were refused
(`editMoney`, `stripMoneyFields`).

Sources: readiness run 01 `FINAL/01-bugs.md` C-11; Dandan's `approve arch change INV-1`, 2026-12-17 (plan 917).

## Decision

A staff read never carries a money field. `STAFF_HIDDEN_MONEY_FIELDS` in `shared/schemas/money-fields.ts` lists them per
type (product prices, recipe and dish line costs, event prices, extras, pay rates, deposit, payments, pricing and plan
caches, closing amounts, supplier-order, goods-receipt, stock-count and invoice amounts, version-history snapshots, the
business settings and baseline). `hideMoneyFromStaff` in `server/utils/permissions.js` removes them from every answer of
the generic data routes, the event routes and the supplier-order email route; `GET /api/v1/business` gives staff the
default settings without month targets and no baseline. The owner and a consultant get the stored document unchanged.

The list is narrower than `MONEY_FIELDS` (what staff may not change) where a field is not money to read: the crew roster
and the role counts and hours of `labour` stay readable (only `labour[].rate` is hidden), and a recipe line's supplier
choice is not money.

A staff save of a document he may edit gets the hidden values back from the stored document (`restoreHiddenMoney`, rows
matched by supplier, unit, role or `_id`), before the money check: the save keeps the owner's prices and caches and is
not refused as a money change. Screens hide the empty price columns, boxes, totals and the deposit chip from staff
(`PermissionService.isStaff_()`), and the browser-built event workbook drops its price columns and total row for him.

Rejected:

- Hiding the amounts in the browser only: the data still reaches the client (the network tab shows it).
- Reusing `MONEY_FIELDS` for reads: it would hide the crew roster and the role counts the team block needs.
- A Mongo projection per type: it cannot remove fields inside list rows (`sources[].price`) without an aggregation per
  route, and the write answers would still need a filter.

## Consequences

- Every new route that returns a stored document must pass it through `hideMoneyFromStaff`; a new money field is added
  to `STAFF_HIDDEN_MONEY_FIELDS` as well as `MONEY_FIELDS`.
- Staff no longer see "unpriced" flags or price-based saving hints; caches a staff save would compute without prices
  (`pricing`, `planSnapshot`, `performanceTags.foodCostPct`) keep the stored values.
- Tested by `server/test/staff-reads-no-money.test.js` and the plan 917 cases of `server/test/permissions.test.js`.

## Review

Check that no route, export or live notice returns a money field to a staff token, and whether staff ask for any amount
back (for example a supplier's price when they order by phone).
