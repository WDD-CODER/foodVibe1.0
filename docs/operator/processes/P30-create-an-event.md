---
id: "P30"
title: "Create an event"
area: "E Events, quotes, logistics, tables"
actions: ["E1"]
entities: ["menuEvents"]
routes: ["/menu-library","POST /data/menuEvents"]
risk: "S"
skill: "events-intake"
---
# P30 Create an event (an inquiry)
- UI: `/menu-library` (the new-inquiry dialog; its name field is `new_inquiry_event_name` "שם האירוע"), "from template" (P41), from an approved request (P51). Data: `POST /data/menuEvents` → the server builds the doc with stage `inquiry`, a first `stageHistory` row and `notes: []` (`utils/event-create.js:36-55`); server fields `stage, stageHistory, closedAt, notClosedAt/Reason/Text, notes, legacy, closing, siteLogistics, shopping, dietaryNeeds, latestExport` are dropped from the body (`EVENT_SERVER_FIELDS`, `event-stage.ts:19`). It refreshes the client's event counter (`generic.js:731`).
- Fields (§menuEvents): **required** `name`, `eventType` (eventType term key), `servingType` (menuType term key), `guestCount` ("מספר אורחים"), `sections[]` (may be `[]`; `{_id, name = sectionCategory key, sortOrder, items[{recipeId, recipeType, derivedPortions, portionsPerDiner?, sellPrice? (money), unlinkedName?}]}`). Optional: `eventDate` (YYYY-MM-DD), `startTime`/`serveTime` (HH:MM or `''`), `clientId` (+ `clientName`, `clientPhone` snapshots), `pricePerGuest` (money), `designId`, `subtitle`, `bottomNote`, `cuisineTags`, `timeline[≤20]`, `deposit`, `payments[]`, `labour[]`, `crew[]`, `extraCosts`, `targetsOverride`.
- Rules: `eventTypeSnapshot`/`servingTypeSnapshot` copy name + `coefficient` (multiplies portions) at selection; a staff creator's money is stripped; staff can create. `pricing`, `performanceTags`, `planSnapshot` are client-computed caches — never hand-write.
- Undo: P40 (trash). Risk `S`. Skill: client first (P46: `find_items clients` by phone/name), then one question for what is missing of date, guests and type (left open they are saved as the new-inquiry dialog saves them: no date, 0 guests, no type); serving when it is said; sections/dishes only from `find_items dishes|recipes`.
