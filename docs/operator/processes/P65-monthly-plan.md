---
id: "P65"
title: "Monthly plan"
area: "H Prep sheets, production, month plan, dish analysis"
actions: ["G4"]
entities: ["monthPlans"]
routes: ["/monthly-plan","POST /month-plans {month}","PUT /month-plans/:month","POST /:month/invoice-lines/close","POST /:month/close","POST /:month/reopen {reason}"]
risk: "S"
skill: null
---
# P65 Monthly plan (module `monthly_plan`, money)
- UI: `/monthly-plan`. Data: `POST /month-plans {month}`, `PUT /month-plans/:month` (sets only the named paths), `POST /:month/invoice-lines/close`, `POST /:month/close` (freezes the month and its dish-sales month), `POST /:month/reopen {reason}`. Fields (§monthPlans): `targets {foodPct, labourPct, primePct, fixedPct, profitPct}`, `vatRatePct`, `dealerType` (`murshe|patur|company`), `revenue {plan, actual}`, `fixed {mode lines|rough, lines[≤40]}`, `labour {mode employer|gross, factor 1..2}`, `purchases {actual, source typed|invoices}`, `status` (`open|closed`). Close = `S`-strong (freezes); everything owner/consultant. Risk `S`.
