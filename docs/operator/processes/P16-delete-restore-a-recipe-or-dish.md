---
id: "P16"
title: "Delete / restore a recipe or dish"
area: "B Recipes and dishes"
actions: ["B4.recipes.trash","B4.recipes.restore","B4.dishes.trash","B4.dishes.restore"]
entities: ["recipes","dishes"]
routes: ["/trash"]
risk: "D"
skill: null
---
# P16 Delete / restore a recipe or dish
- As P03 without the "used by" block (no check against events: the event keeps `recipeId`; `nameSnapshot` keeps lines readable). Trash page + 30-day purge. Risk `D`. Skill: warn if events use it (`menuEvents.sections[].items[].recipeId`).
