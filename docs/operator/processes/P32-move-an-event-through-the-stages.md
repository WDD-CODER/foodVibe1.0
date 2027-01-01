---
id: "P32"
title: "Move an event through the stages"
area: "E Events, quotes, logistics, tables"
actions: ["E3"]
entities: ["menuEvents"]
routes: ["PUT /api/v1/events/:id/stage"]
risk: "S"
skill: "events-intake"
---
# P32 Move an event through the stages
- UI: stage bar (labels `event_stage_inquiry` פנייה, `_quote_sent` הצעת מחיר נשלחה, `_deposit_paid` מקדמה שולמה, `_ordering` הזמנות, `_execution` ביצוע, `_post_production` פוסט-פרודקשן, `_finished` הסתיים, `_not_closed` לא נסגר). Data: `PUT /api/v1/events/:id/stage` (`special-actions.md` §5). Rules: needs `eventDate` from `deposit_paid` on; `not_closed` only from `inquiry|quote_sent` with reason (`price`=מחיר, `date_taken`, `no_reply`, `other`); `finished` only via P34; only owner/consultant or the event's creator may change stage (`permissions.js:70`). Entering `ordering` stores and `execution` freezes the plan snapshot. Undo: move again (not out of `finished`). Risk `S`. Assistant (plan 1027): `propose_action` E3 moves between פנייה, הצעת מחיר נשלחה, מקדמה שולמה and לא נסגר; for a later stage it names the page `/menu-library`, because the planning snapshot is computed in the browser. There is no undo from the chat.
