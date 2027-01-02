---
id: "P10"
title: "Inventory quality"
area: "A Inventory and products"
actions: ["R1"]
entities: ["products"]
routes: ["/inventory/quality"]
risk: "R"
skill: "reads"
---
# P10 Inventory quality (read)
- UI: `/inventory/quality` (DataQualityComponent). Read-only page over the loaded kitchen data (no API of its own). Risk `R`.
- Assistant (plan 1056): `find_items` also takes `from`, `to`, `order`, `status` and `trash`, for the types that have them.
