---
id: "P05"
title: "Par levels"
area: "A Inventory and products"
actions: ["A1","A2"]
entities: ["products"]
routes: ["/inventory/par","PUT /data/products/:id"]
risk: "S"
skill: "products"
---
# P05 Par levels (daily target quantities)
- UI: `/inventory/par` (ParLevelsComponent; tabs products / preparations; chip "כמויות יעד" `par_chip`; "כל הימים" `par_day_all`). Data: `PUT /data/products/:id` or `recipes/:id` / `dishes/:id` with `par: { base?: number 0..1,000,000, byWeekday?: 7 × (number|null) }` (Sunday first; `null` = same as base; `common.schema.ts` `parLevelSchema`).
- Rules: product par is in the product's base unit, recipe par in the yield unit (plan 858 comments); drives the daily prep sheet (P62) and reorder (P22). Staff may edit only their own items. Risk: `S`. Skill: ask unit-aware quantity per weekday; "every day 5 kg" = `{base: 5}`.
