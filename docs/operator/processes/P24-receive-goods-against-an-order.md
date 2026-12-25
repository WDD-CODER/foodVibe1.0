---
id: "P24"
title: "Receive goods against an order"
area: "C Suppliers, ordering, purchase orders, receiving"
actions: ["C6"]
entities: ["goodsReceipts","purchaseOrders","stockMovements"]
routes: ["/receiving/:orderId","POST /api/v1/receiving"]
risk: "N"
skill: null
---
# P24 Receive goods against an order
- UI: `/receiving/:orderId` (plan 846). Data: `POST /api/v1/receiving` `{orderId, lines[{lineIndex, receivedQty, rejectedQty?, substituteName?, note?, paidPrice?}], note?, closeOrder?}` (`receiving.js:59`). Server: outcome per line, order status `partially_received|received`, credit, and stock-in movements (`stockMovements` kind `receipt`, `utils/stock-ledger.js`). Order must be `sent` or `partially_received` (`:25`).
- Rules: any member saves quantities; `paidPrice` needs `editMoney`; receipts cannot be edited or deleted. Risk `N` (changes stock and order state irreversibly). Skill: list orders open for receiving with `find` on `purchaseOrders` (status), confirm quantities line by line.
