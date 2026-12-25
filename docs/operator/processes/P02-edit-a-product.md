---
id: "P02"
title: "Edit a product"
area: "A Inventory and products"
actions: ["A2"]
entities: ["products"]
routes: ["/inventory/edit/:id","/inventory/list","PUT /api/v1/data/products/:id"]
risk: "S"
skill: "products"
---
# P02 Edit a product (name, unit, categories, allergens, thresholds)
- UI: `/inventory/edit/:id` (`app.routes.ts:116-127`); list `/inventory/list` with filters and inline cells. Data: `PUT /api/v1/data/products/:id` (merge: send only changed keys; arrays are replaced whole).
- Rules: renaming to another live product's name = 409 `PRODUCT_NAME_TAKEN` (keeping the saved name is always allowed, `generic.js:915-920`); changing `baseUnit` after purchase units/prices exist changes every conversion (`optionRateInBase`) — confirm; a price change writes `priceHistory` (`:957`); staff may edit only products they created and cannot change money paths (`permissions.js:65-67`, 403 `no_permission`); master clones become `_userModified` (`:836`).
- Undo: edit back; version history exists for products/recipes/dishes (`VERSION_HISTORY` type, `trash.service.ts:39-41` `historyType`). Risk: `S`. Skill: resolve ids with `find_items`, show before/after, never touch `sources`/`purchaseOptions` without the money rules of P04.
