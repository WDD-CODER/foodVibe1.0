---
id: "P37"
title: "Dietary needs of the guests"
area: "E Events, quotes, logistics, tables"
actions: ["E7"]
entities: ["menuEvents"]
routes: ["PUT /events/:id/dietary {needs[≤30]}"]
risk: "S"
skill: null
---
# P37 Dietary needs of the guests
- `PUT /events/:id/dietary {needs[≤30]}`: `{_id, kind ∈ allergy|vegetarian|vegan|kosher|other, allergenKey (required for allergy; an allergen key), label, guests 1..100000, note?}`; replaces the whole list; health data (log has counts only). Risk `S`. Skill: allergen Hebrew → key.
