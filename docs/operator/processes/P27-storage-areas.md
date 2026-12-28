---
id: "P27"
title: "Storage areas"
area: "D Stock counts, movements, storage areas, waste"
actions: ["D4.create","D4.update"]
entities: ["stockAreas"]
routes: ["POST/PUT/DELETE /data/stockAreas"]
risk: "S"
skill: null
---
# P27 Storage areas ("אזורי אחסון")
- UI: stock-count page area chips (`stock-area.service.ts`). Data: `POST/PUT/DELETE /data/stockAreas` (owner/consultant; hard delete, no module). Fields: `name` (1..40, required), `productIds[≤2000]` (order = shelf order), `cadence` (`weekly|monthly`, absent = "when needed"; send `cadence: null` on PUT to clear, `generic.js:860-865`). Risk `S`; delete `N` (hard but no data depends on it except `stockCounts.areaId` which keeps `areaName`).
