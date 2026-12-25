---
id: "P04"
title: "Set or change a supplier's price on a product"
area: "A Inventory and products"
actions: ["A3"]
entities: ["products"]
routes: ["PUT /data/products/:id"]
risk: "S"
skill: null
---
# P04 Set or change a supplier's price on a product (money)
- UI: product form "ספקים" rows (supplier + price [+ pack size/unit, SKU, supplier's product name]). Data: part of `PUT /data/products/:id` → `sources[]` (`{supplierId, price>0 number, addedBy?, addedAt?, sku?, supplierProductName?}`); a product can have several suppliers; the cheapest above 0 is used for costs/valuation (`stock.js:87-93`).
- Rules: `editMoney` only; staff edits are refused/stripped; every change writes `priceHistory` (kind `manual`) and can raise a notification when ≥ `settings.priceRiseAlertPct` (default 5, `business.schema.ts:41-60`); `supplierId` must be a supplier of the business (else the push-to-master check / UI).
- Undo: set the old price (history keeps rows). Risk: `S`-money. Skill: confirm supplier by name via `find_items suppliers`, price in shekels per BASE unit (or per purchase unit via `purchaseOptions`), whether VAT is included (the app stores net-of-VAT for `murshe`; the import takes VAT off when `invoice.vatIncluded`, `product-import.js:20-24`).
