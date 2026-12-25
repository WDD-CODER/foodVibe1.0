---
id: "P19"
title: "Edit a supplier / bulk-change delivery days"
area: "C Suppliers, ordering, purchase orders, receiving"
actions: ["C2"]
entities: ["suppliers"]
routes: ["/suppliers/edit/:id","PUT /data/suppliers/:id"]
risk: "S"
skill: "suppliers"
---
# P19 Edit a supplier / bulk-change delivery days
- UI: `/suppliers/edit/:id`; list bulk actions on `deliveryDays` and `leadTimeDays` (`supplier-list.component.ts:52,338-343`). Data: `PUT /data/suppliers/:id` (merge). Rules: `changed_since` guard in the assistant (`baseUpdatedAt`, `operator-confirm.js:57`). Risk `S`.
