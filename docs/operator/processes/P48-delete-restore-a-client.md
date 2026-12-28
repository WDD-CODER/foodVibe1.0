---
id: "P48"
title: "Delete / restore a client"
area: "F Clients, requests, front desk"
actions: ["F3.trash","F3.restore"]
entities: ["clients"]
routes: ["/trash"]
risk: "D"
skill: "clients"
---
# P48 Delete / restore a client
- Soft delete (`trash_clients`); **409 `CLIENT_IN_USE`** while live events use it (`generic.js:1593-1597`); restore 409 `PHONE_TAKEN`/`CLIENT_MERGED`. Risk `D`.
