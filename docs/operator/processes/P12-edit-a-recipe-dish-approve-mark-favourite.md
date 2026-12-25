---
id: "P12"
title: "Edit a recipe/dish; approve; mark favourite"
area: "B Recipes and dishes"
actions: ["B2.recipes","B2.dishes"]
entities: ["recipes"]
routes: ["/recipe-builder/:id","PUT /data/:type/:id","GET /data/recipes/count?filter=unapproved"]
risk: "S"
skill: null
---
# P12 Edit a recipe/dish; approve; mark favourite
- UI: `/recipe-builder/:id`; approve with "שמור מאושר" (`save_approve`) / "בטל אישור" (`unapprove_recipe`); star. Data: `PUT /data/:type/:id` (merge; send whole `ingredients`/`steps` arrays when changing them). `GET /data/recipes/count?filter=unapproved` feeds the dashboard. Risk `S`. Skill: arrays replace; show a diff of ingredient lines.
