---
id: "P66"
title: "Consultant diagnosis"
area: "H Prep sheets, production, month plan, dish analysis"
actions: []
entities: ["diagnoses"]
routes: ["/diagnosis","/diagnosis/:id","POST /diag","PUT /diag/:id/menu|invoices|status","GET /diag/:id/data","POST /ai/diag/menu"]
risk: "S"
skill: null
---
# P66 Consultant diagnosis (module `consultant_diag` on the consultant's home business)
- UI: `/diagnosis`, `/diagnosis/:id`. Data: `POST /diag`, `PUT /diag/:id/menu|invoices|status`, `GET /diag/:id/data`, `POST /ai/diag/menu`. Fields: `name`, `periodDays` (30..365, default 60), `menu[≤300]{name, sellPrice, dishId?}`, `pricesIncludeVat` (default true), `vatPct` (default 18), `invoiceIds`, `homeBusinessId`, `status` (`open|done`). Risk `S`.
