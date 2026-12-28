---
id: "P68"
title: "Business name, kind, staff-visible stages, hidden logistics questions, baseline"
area: "J Settings, business, team, taxonomy"
actions: ["J2"]
entities: ["businesses"]
routes: ["PUT /business/name {name 1..200}","/kind {kind private_chef|catering|restaurant|combined}","/staff-visible-stages {stages[]}","/logistics-hidden {keys[≤300]}","/baseline"]
risk: "S"
skill: null
---
# P68 Business name, kind, staff-visible stages, hidden logistics questions, baseline
- `PUT /business/name {name 1..200}`, `/kind {kind private_chef|catering|restaurant|combined}` (stored only; modules are set by the platform admin), `/staff-visible-stages {stages[]}` (the EVENT_STAGES staff may see), `/logistics-hidden {keys[≤300]}`, `/baseline` (opening estimates, whole replace). Owner. Risk `S`.
