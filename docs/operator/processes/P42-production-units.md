---
id: "P42"
title: "Production units"
area: "E Events, quotes, logistics, tables"
actions: []
entities: ["productionUnits"]
routes: ["/production-units","/production-units/:id","POST|PUT|DELETE /data/productionUnits"]
risk: "S"
skill: null
---
# P42 Production units (events bought and prepped together)
- UI: `/production-units`, `/production-units/:id`. Data: `POST|PUT|DELETE /data/productionUnits` (any member, module `events`, soft delete). Fields: `name` (1..100), `eventIds[1..30]`, `dateFrom?`, `dateTo?`, `sent{supplierId → {at, name, lines[≤500]}}` (what was already ordered). Risk `S`/`D`.
