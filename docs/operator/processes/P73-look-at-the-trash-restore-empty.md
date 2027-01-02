---
id: "P73"
title: "Look at the Trash, restore, empty"
area: "K Trash and restore"
actions: ["R6"]
entities: ["products","recipes","dishes","suppliers","equipment","venues","menuEvents","clients","menuDesigns"]
routes: ["/trash","GET /data/:type/trash","PUT /data/:type/:id/restore","PUT /data/:type/trash/restore-all","DELETE /data/:type/:id?permanent=true","DELETE /data/:type/trash"]
risk: "S"
skill: "reads"
---
# P73 Look at the Trash, restore, empty
- UI: `/trash` (9 types, see §0.2). Data per type: `GET /data/:type/trash`, `PUT /data/:type/:id/restore`, `PUT /data/:type/trash/restore-all`, `DELETE /data/:type/:id?permanent=true`, `DELETE /data/:type/trash` (empty). Retention 30 days then automatic disposal. Restore conflicts: products 409 name taken; clients 409 phone taken or merged; supplier/product restore re-links remembered prices/lines. Staff see and restore only their own items and no owner-only type. Risk: list/restore `S`; permanent/empty `N`.
- Hard-delete matrix (no Trash, no undo): `eventTemplates, frontDeskProfiles, purchaseOrders, menuDishes, dishSalesMonths, dishSalesAliases, stockAreas, taxonomyTerms, VERSION_HISTORY, activity_log, DICTIONARY_OVERRIDES` (via generic DELETE), prep sheets / daily prep sheets / event notes (their own routes). No delete route at all: `requests, bookings, invoices, diagnoses, stockCounts, goodsReceipts, stockMovements, floorPlans` (status changes instead; waste is voided).
- Assistant (plan 1056): reads the Trash with `find_items` and `trash: true` (row R6). Restore and empty stay as above.
