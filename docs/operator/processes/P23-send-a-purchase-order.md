---
id: "P23"
title: "Send a purchase order"
area: "C Suppliers, ordering, purchase orders, receiving"
actions: ["C5"]
entities: ["purchaseOrders"]
routes: ["POST /api/v1/purchase-orders/:id/send-email"]
risk: "N"
skill: "sends"
---
# P23 Send a purchase order
- UI: order card buttons: WhatsApp / share / e-mail. Data: e-mail = `POST /api/v1/purchase-orders/:id/send-email` (`purchase-orders.js:88`: mails the supplier's saved address, no prices, status→`sent`); WhatsApp/share = the browser opens a link and the app then PUTs `status:'sent', sentVia, sentAt, sentLines, sendCount` through the generic API. Rules: 422 `SUPPLIER_NO_EMAIL`, 429 `TOO_SOON`, 10 mails/15 min. **External send, irreversible.** Risk `N`. Skill: prepare the draft, then tell the member to press send.
