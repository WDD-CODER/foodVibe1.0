---
id: "P44"
title: "Venues"
area: "E Events, quotes, logistics, tables"
actions: ["E9.venues.create","E9.venues.update","E9.equipment.create","E9.equipment.update"]
entities: ["venues"]
routes: ["/venues/list|add|view/:id|edit/:id","POST|PUT|DELETE /data/venues","GET /api/v1/geocode/reverse"]
risk: "S"
skill: null
---
# P44 Venues (places of events) — module `events`, owner/consultant write
- UI: `/venues/list|add|view/:id|edit/:id`. Data: `POST|PUT|DELETE /data/venues` (soft delete; staff read only). Fields: **required** `nameHebrew`, `environmentType` (`professional_kitchen|outdoor_field|client_home|popup_venue`), `availableInfrastructure[]` (`{equipmentId, availableQuantity}`; may be `[]`); optional `address` (geocoded from a saved spot via `GET /api/v1/geocode/reverse`), `capacity` (label `capacity` "תפוסה"), `contactName`, `contactPhone`, `contacts[]`, `operatingHours[]` (`{days, time, dayIndexes?, open?, close?}`), `active`, `photoUrl`, `videos[]`, `location {lat,lng,accuracy}|null`, `notes`. Duplicate name refused in the UI (`duplicate_venue_name`). Risk `S`/`D`. Skill: venue vs address; equipment ids via `find_items equipment`.
