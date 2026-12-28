---
id: "P62"
title: "Daily prep sheet for a restaurant"
area: "H Prep sheets, production, month plan, dish analysis"
actions: ["G3"]
entities: ["dailyPrepSheets"]
routes: ["/daily-prep","GET /daily-prep?date","PUT /daily-prep/:date {lines}","PUT /daily-prep/:id/lines/on-hand {key,onHand}","PUT /daily-prep/:id/lines/done"]
risk: "S"
skill: null
---
# P62 Daily prep sheet for a restaurant (module `dish_analysis`)
- UI: `/daily-prep`. Data: `GET /daily-prep?date`, `PUT /daily-prep/:date {lines}` (built from the pars of P05), `PUT /daily-prep/:id/lines/on-hand {key,onHand}` (recomputes `make` for the line), `PUT /daily-prep/:id/lines/done`, `DELETE`. Risk `S`.
