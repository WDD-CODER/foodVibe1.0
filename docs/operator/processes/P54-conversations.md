---
id: "P54"
title: "Conversations"
area: "F Clients, requests, front desk"
actions: ["F7"]
entities: ["conversations","messages"]
routes: ["/inbox/:id","GET /conversations","/:id/messages","POST /:id/messages","PUT /:id/takeover|release|close"]
risk: "R"
skill: "sends"
---
# P54 Conversations (guest chats)
- UI: `/inbox/:id`; Data: `GET /conversations`, `/:id/messages`, **`POST /:id/messages` (sends a WhatsApp message)**, `PUT /:id/takeover|release|close`. Risk: read `R`; reply `N`.
