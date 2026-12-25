---
id: "P46"
title: "Add a client"
area: "F Clients, requests, front desk"
actions: ["F1"]
entities: ["clients"]
routes: ["/clients","POST /data/clients"]
risk: "S"
skill: "clients"
---
# P46 Add a client (owner)
- UI: `/clients` ("לקוח חדש", `shared/client-form`: name, phone, type, company, e-mail, source, notes). Data: `POST /data/clients`. Fields and gaps: `field-gaps-1008.md` §3. Rules: **same phone = same client** — returns the existing client with 200 and writes nothing (`generic.js:716-718`); server sets `source:'manual'` if empty, `firstSeenAt`, zero counters, `phoneNormalized`, `phoneKey` (last 9 digits), `liveKey` (`:688-695`). Labels: `client_name` "שם לקוח", `client_type_private` פרטי / `_business` עסקי / `_production_company` חברת הפקה, `client_company_name`, `client_notes`. Risk `S`. Skill: phone is mandatory (`^[0-9+\-\s()]{7,20}$`); check existing first (`find_items clients`).
