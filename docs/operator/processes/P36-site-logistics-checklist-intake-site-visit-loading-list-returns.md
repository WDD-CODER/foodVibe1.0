---
id: "P36"
title: "Site logistics checklist (intake / site visit), loading list, returns"
area: "E Events, quotes, logistics, tables"
actions: ["E7"]
entities: ["menuEvents"]
routes: ["PUT /events/:id/logistics","PUT /events/:id/loading","PUT /events/:id/returns","POST /ai/logistics/extract"]
risk: "S"
skill: null
---
# P36 Site logistics checklist (intake / site visit), loading list, returns
- UI: logistics panel, loading list, returns dialog; data: `PUT /events/:id/logistics` (owner, module `event_logistics`), `PUT /events/:id/loading`, `PUT /events/:id/returns`; AI: `POST /ai/logistics/extract` (notes → draft). Vocabulary (`event-logistics.ts`): phases `intake|site_visit`; sections `infrastructure, space, service, rentals, access, staff, weather, food, other` (+ the business's own `logisticsSection` terms); answer status `unchecked|needed|not_needed|client_provides`; payer `client|quoted|chef|ours`; questions are `taxonomyTerms` kind `logisticsItem` (key = the Hebrew question). Returns: per row `planned, returned, missing, broken, lossCost (money)` with `returned+missing+broken ≤ planned`. Risk `S`.
