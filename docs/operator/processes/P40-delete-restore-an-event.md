---
id: "P40"
title: "Delete / restore an event"
area: "E Events, quotes, logistics, tables"
actions: ["E8.trash","E8.restore"]
entities: ["menuEvents"]
routes: ["/trash"]
risk: "D"
skill: null
---
# P40 Delete / restore an event
- Soft delete via event actions → Trash (`trash_menu_events`); client counters refreshed (`generic.js:1630`, restore `:588`); staff delete only own events. Risk `D`.
