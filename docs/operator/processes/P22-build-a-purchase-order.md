---
id: "P22"
title: "Build a purchase order"
area: "C Suppliers, ordering, purchase orders, receiving"
actions: ["C4"]
entities: ["purchaseOrders"]
routes: ["/menu-intelligence/:id","/inventory/reorder","POST /data/purchaseOrders","PUT /data/purchaseOrders/:id"]
risk: "S"
skill: null
---
# P22 Build a purchase order (saved order to a supplier)
- UI: `/menu-intelligence/:id` → "supplier-orders" tab of an event (plan 845; quantities from the event's shopping list per supplier, honouring `supplierMoves`) and `/inventory/reorder` (ReorderComponent, from par/low stock; `reorder.component.ts` and `supplier-orders.component.ts` are the two files that touch `purchaseOrders`); production units (P42) buy for several events. Data: `POST /data/purchaseOrders` (generic, any member), `PUT /data/purchaseOrders/:id`; hard delete.
- Fields (`fields-reference.md` §purchaseOrders): `supplierId*`, `supplierName*`, `eventIds[]` (≤20), `source*` (`event|manual|stock`), `status*` (`draft|sent|partially_received|received|cancelled`), `deliveryDate` (YYYY-MM-DD), `lines[1..500]` of `{productId|null, name, unit, buyQty>0, purchase?{unit,count}, expectedPrice? (money)}`, `expectedTotal` (money), `sentAt`, `sentVia` (`whatsapp|share|email`), `sentLines`, `sendCount*`, `note`.
- Rules: `expectedPrice`/`expectedTotal` hidden from staff; delivery date should respect the supplier's `deliveryDays`, `leadTimeDays`, `orderCutoffTime`; a draft can be edited freely. Risk `S` for drafts; delete `N` (hard).
- Skill: pick supplier, then lines from the event or from low stock; check unit vs the product's purchase options; state delivery date vs the supplier schedule.
