---
id: "P74"
title: "Ask the assistant (read) and confirm a change"
area: "L The assistant's own process"
actions: ["L1","L2"]
entities: ["products","recipes","dishes","suppliers","equipment","venues","clients","menuEvents"]
routes: ["/assistant","POST /ai/operator/turn","POST /ai/operator/confirm","GET /api/v1/data/:type"]
risk: "R"
skill: "reads"
---
# P74 Ask the assistant (read) and confirm a change
- UI: today a page `/assistant` (plan 1007), moving to the floating-button widget (plan 1009). Data: `POST /ai/operator/turn`, `POST /ai/operator/confirm` (`special-actions.md` §10). Read types: products, recipes, dishes, suppliers, equipment, venues, clients, menuEvents (`ai-operator.schema.ts:5-7`); results capped at 6000 chars and 20 rows (`:12-13`); the reads go through `GET /api/v1/data/:type` as the caller, so staff/money/module rules apply (`operator-api.js:1-6`). Write set: suppliers, clients, create + update, text only (`field-gaps-1008.md`).
