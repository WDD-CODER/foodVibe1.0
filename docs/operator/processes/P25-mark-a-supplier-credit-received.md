---
id: "P25"
title: "Mark a supplier credit received"
area: "C Suppliers, ordering, purchase orders, receiving"
actions: ["C7"]
entities: ["goodsReceipts"]
routes: ["POST /api/v1/receiving/:id/credit-received"]
risk: "N"
skill: null
---
# P25 Mark a supplier credit received
- `POST /api/v1/receiving/:id/credit-received` (`receiving.js:176`), `editMoney`, one way. Risk `N`.
