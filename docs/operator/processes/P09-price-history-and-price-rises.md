---
id: "P09"
title: "Price history and price rises"
area: "A Inventory and products"
actions: ["R4"]
entities: ["priceHistory"]
routes: ["/inventory/price-history/:id","GET /api/v1/price-history?productId=","GET /product-import/price-rises","GET /api/v1/notifications"]
risk: "R"
skill: "stock-and-prices"
---
# P09 Price history and price rises (read)
- UI: `/inventory/price-history/:id` (PriceHistoryComponent) and notification bell. Data: `GET /api/v1/price-history?productId=` (`price-history.js:19`, `editMoney`), `GET /product-import/price-rises` (`product-import.js:459`), `GET /api/v1/notifications` (kinds `price_change`, `menu_cost_changed`). Risk `R` (owner/consultant). Skill: needs a product id; never show to staff.
- Assistant (plan 1056): tool `price_info` (row R4) reads the product's sources and `GET /price-history`; a staff member gets `money_forbidden`. The id comes from `resolve_item` or the open page.
