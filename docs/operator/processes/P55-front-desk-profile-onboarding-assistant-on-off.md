---
id: "P55"
title: "Front-desk profile, onboarding, assistant on/off"
area: "F Clients, requests, front desk"
actions: []
entities: ["frontDeskProfiles"]
routes: ["/frontdesk/settings","/frontdesk/onboarding","/frontdesk/assistant","/frontdesk/simulator","PUT /business/front-desk/assistant-level","/front-desk/status","POST /business/front-desk-intake","POST|PUT /data/frontDeskProfiles"]
risk: "N"
skill: null
---
# P55 Front-desk profile, onboarding, assistant on/off
- UI: `/frontdesk/settings`, `/frontdesk/onboarding`, `/frontdesk/assistant`, `/frontdesk/simulator`; `PUT /business/front-desk/assistant-level`, `/front-desk/status`, `POST /business/front-desk-intake`, `POST|PUT /data/frontDeskProfiles` (one per business; owner; hard delete; a POST always starts as `draft`, only the platform admin raises the assistant level beyond what the owner switch sets, `generic.js:643-646`). Risk `N` (turns a customer-facing bot / public page on).
