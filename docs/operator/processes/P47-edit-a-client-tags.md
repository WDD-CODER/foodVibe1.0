---
id: "P47"
title: "Edit a client; tags"
area: "F Clients, requests, front desk"
actions: ["F2"]
entities: ["clients"]
routes: ["/clients/:id","PUT /data/clients/:id"]
risk: "S"
skill: "clients"
---
# P47 Edit a client; tags
- UI: `/clients/:id` (profile; tags editor `client-profile.component.ts:158-177`). `PUT /data/clients/:id` (merge; server-owned fields stay). A changed phone that another live client has = 409 `PHONE_TAKEN`. Reserved tags: `vip, allergy, repeat_no_show`. Risk `S`.
