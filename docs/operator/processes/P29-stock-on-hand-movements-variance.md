---
id: "P29"
title: "Stock on hand, movements, variance"
area: "D Stock counts, movements, storage areas, waste"
actions: ["R2"]
entities: ["stockMovements"]
routes: ["/inventory/variance","GET /stock/on-hand","GET /stock/movements","GET /stock/counts"]
risk: "R"
skill: "stock-and-prices"
---
# P29 Stock on hand, movements, variance (read)
- UI: `/inventory/variance` (StockVarianceComponent), on-hand badges. Data: `GET /stock/on-hand`, `GET /stock/movements`, `GET /stock/counts`. Ledger kinds: `receipt, count_adjustment, waste, usage` (`stock-movement.schema.ts`); `quantity` signed in base units. Risk `R`.
- Assistant (plan 1056): tool `stock_status` (row R2) over `GET /stock/on-hand` and `/stock/movements`: one product (on hand, last count, minimum, 10 movements; `never_counted` is not zero), or the products under their minimum.
