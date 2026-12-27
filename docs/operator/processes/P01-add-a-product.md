---
id: "P01"
title: "Add a product"
area: "A Inventory and products"
actions: ["A1"]
entities: ["products"]
routes: ["/inventory/add","POST /api/v1/data/products"]
risk: "S"
skill: "products"
---
# P01 Add a product
- UI: `/inventory/add` (ProductFormComponent, `app.routes.ts:84-90`) or the quick-add modal from any ingredient picker (`QuickAddProductModalService`, prefilled name). Save button (`save`).
- Data: entity `products` — `POST /api/v1/data/products`. Master copy flow: new businesses already hold the shared catalogue; "add" creates the business's own item (`_masterId = _id`).
- Fields (`fields-reference.md` §products): **required** `nameHebrew` (≤200, label `name_hebrew`), `baseUnit` (unit key, label "יחידת בסיס" `base_unit`), `sources` (array, may be `[]`), `purchaseOptions` (array, may be `[]`), `categories` (array of ingredientCategory keys), `yieldFactor` (number; UI field "אחוז פחת" `waste_percent` ↔ `yieldFactor = (100 − waste%)/100`, `conversion.service.ts:30-42`; 1 = no waste, label "מקדם ניצולת" `yield_factor`), `allergens` (array of allergen keys), `minStockLevel` (UI default 0, "רמת מלאי מינימלית" `min_stock_level`; >0 puts it in "low stock" counts), `expiryDaysDefault` (default 0, "ימי תוקף ברירת מחדל"). Optional: `nameEnglish`, `par` (`{base?, byWeekday?[7]}`, plan 858), `nutritionPer100g`, `allergenSource` (`off|llm`), `sourceFileId` (server-linked).
- Rules: one live product per **normalised** name per business — 409 `PRODUCT_NAME_TAKEN` with `nameHebrew` (`generic.js:710-713`, `utils/product-name-guard.js`); a staff creator's price rows are stripped and a source without a price is dropped (`generic.js:654-660`); a hand-typed supplier price writes a `priceHistory` row (`recordManualPrices`, `generic.js:730`). Strict object: `sources[]` items allow only `supplierId, price, addedBy, addedAt, packSize, packUnit, packPrice, sku, supplierProductName` (`product.schema.ts:5-16`). Server-written, never send: `removedFromRecipes, pendingUnits, nameHebrewNormalized, seeded`.
- Undo: soft delete (P03). Risk: `S` (name, unit, categories, allergens); `S`-money when `sources[].price` given.
- Skill: (1) `find_items products` for the name — a near name exists? (2) resolve unit Hebrew → key through `units` dictionary or the business's `unit` terms; if unknown, an owner is offered to add it (P70, a step on the same card), anyone else picks another (do not invent); (3) category → one or more `ingredientCategory` keys, allergens → allergen keys ("אין" = `[]`); (4) ask once, and only for what is missing of category, allergens, supplier + price (money, owner/consultant); never for minimum stock, waste % or shelf life, but keep them when the chef says them; (5) send only what the chef gave: name and unit are the musts, the confirm step adds the form's defaults (`sources:[]`, `purchaseOptions:[]`, `yieldFactor:1`, `minStockLevel:0`, `expiryDaysDefault:0`, `allergens:[]`, `categories:[]`).
