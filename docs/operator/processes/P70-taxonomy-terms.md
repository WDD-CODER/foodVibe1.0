---
id: "P70"
title: "Taxonomy terms"
area: "J Settings, business, team, taxonomy"
actions: ["J1"]
entities: ["taxonomyTerms"]
routes: ["POST|PUT|DELETE /data/taxonomyTerms"]
risk: "S"
skill: "products"
---
# P70 Taxonomy terms: units, categories, allergens, labels, courses, stations, event types, serving types, section categories, preparation categories, logistics questions…
- UI: settings/metadata screens (`metadata_serving_types_title` "סוגי הגשה"), "add" rows in every picker (add-option rule, `standards-domain.md`). Data: `POST|PUT|DELETE /data/taxonomyTerms` — **owner only for every kind** (`editTaxonomy`, `generic.js:217`, `permissions.js:20`). Term fields: `kind`, `key` (≥1), `sortOrder` (≥0 int) plus per kind: label `color #rrggbb` + `autoTriggers[]`; course `color?`; unit `gramRate>0`; preparation `categoryKey?`; eventType `coefficient?` (portions multiplier >0, ≤2 decimals); menuType `fields[]` (subset of `sell_price, food_cost_money, food_cost_pct, serving_portions, serving_portions_pct`) + `coefficient?`; logisticsItem `phase, section, answerType, environments?, hint?, removedAt?`.
- Rules: a business term whose key equals a shared one is 409 "already exists for everyone" (`generic.js:706-708`); **re-keying a term renames the key in every document that used it** (`renameTermEverywhere`, `:277-294`, `:960-965`); **deleting a used term is 409 `referencedBy`** (`:1604-1608`); a term's kind cannot change. Terms are hard-deleted. Dictionary label per key: `DICTIONARY_OVERRIDES` personal doc + platform admin's global layer (`generic.js:458,766`). Risk `S` (create); re-key `N`; delete `N`.
- Skill (plan 1022): a unit, category or allergen the member's product needs and the list does not have is offered in the one question; after a yes it is a step of its own (J1, owner only) on the product's card, before the product. The key is the member's word; a new unit weighs 1 gram until the owner sets its weight.
