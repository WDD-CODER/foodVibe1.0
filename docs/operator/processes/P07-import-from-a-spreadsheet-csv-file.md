---
id: "P07"
title: "Import from a spreadsheet/CSV file"
area: "A Inventory and products"
actions: []
entities: ["products","suppliers","clients"]
routes: ["/inventory/import-file","POST /customer-import/suppliers|clients"]
risk: "S"
skill: null
---
# P07 Import from a spreadsheet/CSV file
- UI: `/inventory/import-file` (FileImportComponent; the browser reads the file, rows are sent). Data: same `product-import/apply`; suppliers/clients files use `POST /customer-import/suppliers|clients` (P21, P50). Risk `S`-money. Skill: same as P06; the file itself is not available to the assistant today.
