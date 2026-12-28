---
id: "P53"
title: "Floor plan"
area: "F Clients, requests, front desk"
actions: []
entities: ["floorPlans"]
routes: ["PUT /floor-plan {grid, areas[1..10], tables[≤200], joins[≤60]}"]
risk: "S"
skill: null
---
# P53 Floor plan
- `PUT /floor-plan {grid, areas[1..10], tables[≤200], joins[≤60]}` (replaces whole; owner; 409 `TABLE_IN_USE`); keys are 6–12 char `[a-z0-9]`; table `shape` `round|square|rect`, `minSeats/maxSeats` 1..30. Risk `S`-strong (replace whole).
