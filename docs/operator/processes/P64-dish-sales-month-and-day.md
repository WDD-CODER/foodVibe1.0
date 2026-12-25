---
id: "P64"
title: "Dish sales: month and day"
area: "H Prep sheets, production, month plan, dish analysis"
actions: ["G4"]
entities: ["dishSalesMonths","dishSalesAliases"]
routes: ["POST|PUT /data/dishSalesMonths","POST|PUT|DELETE /data/dishSalesAliases","POST /api/v1/sales-days/import","GET /sales-days","/sales-days/month-totals"]
risk: "S"
skill: null
---
# P64 Dish sales: month and day (money)
- UI: sales page/import. Data: `POST|PUT /data/dishSalesMonths` (`{month YYYY-MM, rows[≤300]{menuDishId, nameSnapshot, sold, returned, returnReasons, netSales}, note}`; 409 `MONTH_EXISTS` for a second month; a closed month is frozen: 409 `MONTH_CLOSED`, `generic.js:872`), `POST|PUT|DELETE /data/dishSalesAliases` (POS name → dish or skip, `portionFactor`), `POST /api/v1/sales-days/import` (POS file; `editMoney`), `GET /sales-days`, `/sales-days/month-totals`. Risk `S`-money.
