---
id: "P35"
title: "Client price quote"
area: "E Events, quotes, logistics, tables"
actions: ["E5","E6.quote","E6.finish"]
entities: ["menuEvents"]
routes: ["/q/:token","POST /events/:id/quotes"]
risk: "S"
skill: "sends"
---
# P35 Client price quote
- UI: quote panel (`event-quote-panel`); client sees `/q/:token`. Data: `POST /events/:id/quotes` (immutable numbered snapshot: client-visible fields only — no costs, margins, suppliers), `…/email {to}` (external e-mail; first send moves `inquiry` → `quote_sent`), `…/sent {via}`, `…/withdraw`. Owner only. Risk: create `S`; email `N`.
