---
id: "P31"
title: "Edit an event"
area: "E Events, quotes, logistics, tables"
actions: ["E2"]
entities: ["menuEvents"]
routes: ["/menu-intelligence/:id","PUT /data/menuEvents/:id"]
risk: "S"
skill: "events-intake"
---
# P31 Edit an event (menu, guests, date, price)
- UI: `/menu-intelligence/:id` (the event workspace: sections, dish rows, pricing meter, stage bar, notes, payments, crew, timeline, dietary, logistics, loading list, shopping trip, supplier orders, prep sheets, quote panel, export). Data: `PUT /data/menuEvents/:id` (merge; client-owned fields only; frozen `planSnapshot` survives, `generic.js:879`). `finished` events are locked for the special routes (409 `EVENT_FINISHED`). Money paths need `editMoney`. Risk `S`. Skill: edits of `sections` replace the whole array — read the event first (`get_item`), modify, send.
