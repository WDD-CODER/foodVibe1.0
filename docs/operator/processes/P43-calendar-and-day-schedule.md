---
id: "P43"
title: "Calendar and day schedule"
area: "E Events, quotes, logistics, tables"
actions: ["R3"]
entities: ["menuEvents"]
routes: ["/events-calendar","/day-schedule"]
risk: "R"
skill: "reads"
---
# P43 Calendar and day schedule (read)
- `/events-calendar`, `/day-schedule`: read `menuEvents`. Risk `R`.
- Assistant (plan 1056): tool `find_event` (`last`, `next`, `today`, a date or a client; "last" and "next" are never today; `not_closed` left out; two on one day is `ambiguous`) and `event_facts` (ordered and received per product, in the base unit, from the orders of that one event; no money).
