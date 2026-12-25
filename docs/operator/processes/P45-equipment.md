---
id: "P45"
title: "Equipment"
area: "E Events, quotes, logistics, tables"
actions: ["E9.venues.create","E9.venues.update","E9.equipment.create","E9.equipment.update"]
entities: ["equipment"]
routes: ["/inventory/equipment","/inventory/equipment/add|edit/:id","/equipment/*","POST|PUT|DELETE /data/equipment"]
risk: "S"
skill: null
---
# P45 Equipment
- UI: `/inventory/equipment`, `/inventory/equipment/add|edit/:id` (old `/equipment/*` redirects). Data: `POST|PUT|DELETE /data/equipment` (soft delete; any member). Fields: **required** `nameHebrew`, `category` (`heat_source|tool|container|packaging|infrastructure|consumable`), `ownedQuantity`, `isConsumable`; optional `scalingRule {perGuests, minQuantity, maxQuantity?}`, `tags`, `notes`. Custom categories exist as `equipmentCategory` terms but "equipment `category` is a fixed enum" (`taxonomy-term.schema.ts` TERM_REFERENCES comment). Label `owned_quantity` "כמות בבעלות". Risk `S`/`D`.
