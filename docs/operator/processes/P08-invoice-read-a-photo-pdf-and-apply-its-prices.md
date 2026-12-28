---
id: "P08"
title: "Invoice: read a photo/PDF and apply its prices"
area: "A Inventory and products"
actions: []
entities: ["invoices","products","priceHistory"]
routes: ["/inventory/invoices","POST /api/v1/ai/invoices/read","POST /product-import/apply"]
risk: "N"
skill: null
---
# P08 Invoice: read a photo/PDF and apply its prices
- UI: `/inventory/invoices` (list; InvoicesListComponent) and the scan flow. Data: `POST /api/v1/ai/invoices/read` (`ai/invoices.js:41`, counts one **invoice scan** of the monthly allowance `aiMonthlyScans`), then `POST /product-import/apply` with `invoice` (creates the `invoices` document — router-write type, `collections.js:69`). Invoices are owner-only to write; staff see header only (`staff-fields.ts:8`).
- Fields of an invoice (`fields-reference.md` §invoices): `supplierName*`, `supplierTaxId`(9 digits), `invoiceNumber`, `invoiceDate`(YYYY-MM-DD), `vatIncluded`, `isCreditNote`, `total`, `vatAmount`, `source` `photo|pdf|text`, `lines[]{printedName, quantity, unit, unitPrice, lineTotal, price, needsReview, productId, supplierId, result}`; line `result` ∈ `created, updated, same_price, no_price, invalid, duplicate, unit_mismatch, unit_pending`.
- Rules: learning tables `invoiceAliases`/`supplierProfiles` (server-only) remember printed-name → product matches; a credit note writes no price/product. Undo: none for an invoice; prices editable. Risk: `N` (costs a scan, writes money) — assistant can only open the page. Skill: hand off to the page.
