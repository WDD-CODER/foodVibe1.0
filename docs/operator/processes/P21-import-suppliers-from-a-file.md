---
id: "P21"
title: "Import suppliers from a file"
area: "C Suppliers, ordering, purchase orders, receiving"
actions: []
entities: ["suppliers"]
routes: ["POST /api/v1/customer-import/suppliers"]
risk: "S"
skill: null
---
# P21 Import suppliers from a file
- UI: import flow with a customer's spreadsheet; Data: `POST /api/v1/customer-import/suppliers` (`customer-import.js:59`, `editMoney`, rate-limited). Row = `{name, contactPerson?, phone?, taxId?, minOrderMov?, leadTimeDays?}`; skips duplicate/invalid names; `deliveryDays: []`. Risk `S`.
