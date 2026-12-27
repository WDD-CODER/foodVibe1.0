---
id: "P49"
title: "Merge two clients; do-not-contact"
area: "F Clients, requests, front desk"
actions: ["F4.merge","F4.dnc"]
entities: ["clients"]
routes: ["POST /clients/:id/merge {intoId}","PUT /clients/:id/do-not-contact {on, reason?}"]
risk: "N"
skill: null
---
# P49 Merge two clients; do-not-contact
- `POST /clients/:id/merge {intoId}` (irreversible, `N`); `PUT /clients/:id/do-not-contact {on, reason?}` (`S`). `special-actions.md` §6.
