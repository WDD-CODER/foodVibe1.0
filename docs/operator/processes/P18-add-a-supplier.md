---
id: "P18"
title: "Add a supplier"
area: "C Suppliers, ordering, purchase orders, receiving"
actions: ["C1"]
entities: ["suppliers"]
routes: ["/suppliers/add","POST /api/v1/data/suppliers"]
risk: "S"
skill: "suppliers"
---
# P18 Add a supplier
- UI: `/suppliers/add` (SupplierFormComponent; save button `save`); quick-add flow from pickers (`AddSupplierFlowService`, creates with empty schedule). Data: `POST /api/v1/data/suppliers`. Owner/consultant only (staff 403 `OWNER_ONLY_TYPE`).
- Fields: see `field-gaps-1008.md` §2 (all fields, with the 1008 gap). **Required by the schema**: `nameHebrew`, `deliveryDays` (number[]; 0=Sun…6=Sat), `minOrderMov` (number ≥0, shekels, label "מינימום הזמנה" `min_order`), `leadTimeDays` (number ≥0, "זמן אספקה" `lead_time`). Optional: `contactPerson` ("איש קשר"), `phone` ("טלפון"), `phone2`, `email` ("אימייל"; regex), `orderCutoffTime` ("שעה אחרונה להזמנה" `supplier_order_cutoff`, `HH:MM`; hint: after it the supplier takes no orders for the next day), `taxId` (9 digits), `supplierLogoUrl`.
- Rules: duplicate-name validator in the form (case/space-normalised); plan-1008 assistant check = lower-cased trimmed equality (`operator-write-tools.js:18,46`); the form payload sends `undefined` for empty optional text (`supplier-form.component.ts:226-234`).
- Undo: P20. Risk `S`. Skill: the supplier "schedule block" — ask days (Hebrew letters א–ש → 0–6), cutoff hour, lead time, minimum order, e-mail for ordering; write them all, since an order planner reads them (`supplier-schedule.util.ts:62-`).
