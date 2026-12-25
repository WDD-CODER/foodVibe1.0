---
id: "P52"
title: "Table bookings, walk-ins, waitlist"
area: "F Clients, requests, front desk"
actions: ["F6"]
entities: ["bookings"]
routes: ["/bookings","/frontdesk/floor-plan","POST /bookings {clientId | guest:{name,phone}, date, time, partySize, areaKey?, tableKeys?, notes?}","/bookings/walk-in","PUT /bookings/:id/status|when|tables","GET /bookings/availability|day","POST /waitlist","PUT /waitlist/:id/notify|left|seat"]
risk: "S"
skill: null
---
# P52 Table bookings, walk-ins, waitlist (module `tables`)
- UI: `/bookings`, `/frontdesk/floor-plan`. Data: `POST /bookings {clientId | guest:{name,phone}, date, time, partySize, areaKey?, tableKeys?, notes?}`, `/bookings/walk-in`, `PUT /bookings/:id/status|when|tables`, `GET /bookings/availability|day`; waitlist `POST /waitlist`, `PUT /waitlist/:id/notify|left|seat`. Booking statuses `confirmed, seated, finished, no_show, cancelled`; sources `request, phone, walk_in, whatsapp, google, ai`. Table engine refuses with 409 `NO_TABLE` + alternatives. Cancel/no-show are statuses (no delete). Risk `S`.
