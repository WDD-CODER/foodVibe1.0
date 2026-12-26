---
id: "P34"
title: "Close the event: closing, finish, reopen"
area: "E Events, quotes, logistics, tables"
actions: ["E6.quote","E6.finish"]
entities: ["menuEvents"]
routes: ["PUT /events/:id/closing","POST /events/:id/finish","POST /events/:id/reopen","POST /events/:id/refresh-plan"]
risk: "S"
skill: "sends"
---
# P34 Close the event: closing, finish, reopen
- UI: closing dialog (`event-closing-dialog`), "סיים אירוע". Data: `PUT /events/:id/closing` (supplier rows planned vs paid, arrival ticks, invoice photos (Cloudinary https URLs ≤10), purchases, actual extra/labour/revenue), `POST /events/:id/finish` (owner), `POST /events/:id/reopen` (owner), `POST /events/:id/refresh-plan`. Finish locks the event (`EVENT_FINISHED`). Risk: closing `S`-money; finish `N` (owner decision, locks edits).
