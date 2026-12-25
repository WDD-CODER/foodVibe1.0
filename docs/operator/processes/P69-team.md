---
id: "P69"
title: "Team"
area: "J Settings, business, team, taxonomy"
actions: ["J2"]
entities: ["users"]
routes: ["/team/invites","DELETE /business/team/:userId","PUT /team/:userId/password"]
risk: "N"
skill: null
---
# P69 Team (owner only)
- `GET/POST /business/team` (create a staff login with a client-hashed password), invites (`/team/invites`, resend, delete), `DELETE /business/team/:userId`, `PUT /team/:userId/password`. Risk `N`.
