---
id: "P41"
title: "Event templates"
area: "E Events, quotes, logistics, tables"
actions: []
entities: ["eventTemplates"]
routes: ["POST|PUT|DELETE /data/eventTemplates"]
risk: "S"
skill: null
---
# P41 Event templates ("תפריט שמור")
- UI: the event workspace "שמור כתבנית" (`event_save_as_template`) and a start-from-template action in the menu library. Data: `POST|PUT|DELETE /data/eventTemplates` (owner only, module `events`, **hard delete**, `collections.js:35`). Fields: `name`, `eventType`, `servingType`, `guestCount`, `sections`, optional `pricePerGuest, extraCosts, targetsOverride, cuisineTags, designId, subtitle, bottomNote, logistics, sourceEventId`. Risk `S`; delete `N`.
