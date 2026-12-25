---
id: "P03"
title: "Delete / restore a product"
area: "A Inventory and products"
actions: ["A5.trash","A5.restore"]
entities: ["products"]
routes: ["/trash","DELETE /data/products/:id","PUT /data/products/:id/restore","DELETE /data/products/trash"]
risk: "D"
skill: "products"
---
# P03 Delete / restore a product
- UI: the delete action of the product list/edit page; `/trash` → "שחזר מהאשפה" (`trash_recover`) or "שחזר הכל" (`trash_recover_all`). Data: `DELETE /data/products/:id` (soft), `PUT /data/products/:id/restore`, `DELETE …?permanent=true`, `DELETE /data/products/trash` (empty).
- Rules: a live product used by any live recipe/dish is **409 "Product is used in one or more recipes"** with `referencedBy` unless `?removeFromRecipes=true`, which unlinks the lines (keeps name/amount/unit/note, drops link, supplier and cost) and remembers them in `removedFromRecipes` so a restore re-links them (`generic.js:1575-1590`, `delete-links.js:30-58`; max 2000 lines else 409); restore refused 409 if a live product has the name (`:557-560`). Auto-purge after 30 days. Master-clone products shrink to a stub when purged.
- Undo: restore from Trash within 30 days; permanent delete/empty = none. Risk: `D` (soft only). Skill: if 409 tell the chef which recipe uses it and ask before `removeFromRecipes`; never `permanent`.
