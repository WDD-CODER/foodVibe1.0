---
id: "P72"
title: "Consultant access"
area: "J Settings, business, team, taxonomy"
actions: ["J2"]
entities: ["businessAccess"]
routes: ["POST /access/grants","DELETE /access/grants/:id","POST /auth/switch-business"]
risk: "N"
skill: null
---
# P72 Consultant access
- A platform admin grants (`POST /access/grants`); the owner or admin revokes (`DELETE /access/grants/:id`); a consultant switches business (`POST /auth/switch-business`). Risk `N`.
