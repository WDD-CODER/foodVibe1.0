---
id: "P56"
title: "Knowledge items"
area: "F Clients, requests, front desk"
actions: []
entities: ["knowledgeItems"]
routes: ["/frontdesk/knowledge","POST|PUT|DELETE /data/knowledgeItems","PUT /knowledge/approve {ids}","POST /ai/knowledge-import"]
risk: "S"
skill: null
---
# P56 Knowledge items (what the guest bot may say)
- UI: `/frontdesk/knowledge`; `POST|PUT|DELETE /data/knowledgeItems` (owner, soft delete), `PUT /knowledge/approve {ids}`, `POST /ai/knowledge-import`. Fields: `topic` (`hours|location|menu|prices|policy|dietary|events|faq|other`), `question` (≤200), `answer` (≤1200), `status` (`draft|approved`), `source`, `visibility` (`public|internal`), `variations[≤5]`. Risk `S`.
