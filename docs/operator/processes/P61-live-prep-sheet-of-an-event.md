---
id: "P61"
title: "Live prep sheet of an event"
area: "H Prep sheets, production, month plan, dish analysis"
actions: ["G3"]
entities: ["prepSheets"]
routes: ["/prep-sheets","GET /prep-sheets?from&to","GET /prep-sheets/event/:eventId","PUT /prep-sheets/event/:eventId","PUT /prep-sheets/:id/lines/done {key, done}","DELETE /prep-sheets/:id"]
risk: "S"
skill: null
---
# P61 Live prep sheet of an event (module `events`)
- UI: `/prep-sheets` (PrepDayPage) and the event's prep tab. Data: `GET /prep-sheets?from&to`, `GET /prep-sheets/event/:eventId`, `PUT /prep-sheets/event/:eventId` (snapshot of the event's prep lines by station, returns what changed vs the last sheet), `PUT /prep-sheets/:id/lines/done {key, done}`, `DELETE /prep-sheets/:id` (creator/owner/consultant, hard). Risk `S`.
