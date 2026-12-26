---
id: "P51"
title: "Handle a customer request"
area: "F Clients, requests, front desk"
actions: ["F5"]
entities: ["requests"]
routes: ["/requests","/inbox","/inbox/:id","/bookings","POST /requests","PUT /requests/:id/status","PUT /requests/:id/wanted","POST /requests/:id/approve","POST /requests/:id/decline"]
risk: "R"
skill: "sends"
---
# P51 Handle a customer request (the inbox)
- UI: `/requests` and `/inbox`, `/inbox/:id` (requests + conversations), `/bookings`. Data: `POST /requests` (phone request typed by a member), `PUT /requests/:id/status`, `PUT /requests/:id/wanted`, `POST /requests/:id/approve` (creates booking or event), `POST /requests/:id/decline`. Fields (§requests): `kind` (`table|event|tasting|consultation`), `status` (`new, qualified, needs_info, approved, declined, cancelled, expired`), `channel` (`manual|public_form|whatsapp|sim`), `guestName`, `guestPhone`, `wanted {date, time, partySize, eventTypeKey, budgetPerGuest, location}`, `answers[]`; decline reasons `full, out_of_area, below_minimum, date_taken, other`. Any member (module `frontdesk`); decisions are final. Risk: read `R`; approve `S`-strong; decline `N`.
