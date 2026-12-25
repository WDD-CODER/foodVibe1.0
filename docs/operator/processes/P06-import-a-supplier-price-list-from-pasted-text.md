---
id: "P06"
title: "Import a supplier price list from pasted text"
area: "A Inventory and products"
actions: ["A4"]
entities: ["products","suppliers","priceHistory"]
routes: ["/inventory/import","POST /api/v1/ai/parse-price-list","POST /ai/match-product-names","POST /api/v1/files","POST /api/v1/product-import/apply"]
risk: "S"
skill: null
---
# P06 Import a supplier price list from pasted text
- UI: `/inventory/import` (ProductImportComponent): paste text → preview rows → choose supplier → apply. Data: four calls in order — `POST /api/v1/ai/parse-price-list` (AI, `editMoney`, `ai.js:631`), `POST /ai/match-product-names` (`:819`), `POST /api/v1/files` (keep the text → `sourceFileId`), `POST /api/v1/product-import/apply` (`product-import.js:90`, the write; documented at `:1-30`).
- Rules: owner/consultant only, limit 10 applies / 15 min; matching by normalised name, unit-family mismatch writes nothing (`unit_mismatch`), unknown unit parked in `pendingUnits` (`unit_pending`), same price skipped; each applied price writes `priceHistory`; a pasted list may also create new products and suppliers. Returns `{created, updated, skipped, skippedRows[]}`.
- Undo: none as a batch (edit prices back; trash created products). Risk: `S`-money bulk — preview card with counts. Skill: needs the supplier, the VAT flag, and a human check of every unmatched/new row.
