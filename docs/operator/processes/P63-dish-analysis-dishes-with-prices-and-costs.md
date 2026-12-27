---
id: "P63"
title: "Dish analysis: dishes with prices and costs"
area: "H Prep sheets, production, month plan, dish analysis"
actions: []
entities: ["menuDishes"]
routes: ["/restaurant-menu","/restaurant-menu/sales","/restaurant-menu/sales/import","/menu-intelligence","POST|PUT|DELETE /data/menuDishes"]
risk: "S"
skill: null
---
# P63 Dish analysis: dishes with prices and costs (restaurant; module `dish_analysis`)
- UI: `/restaurant-menu` (menu dishes), `/restaurant-menu/sales`, `/restaurant-menu/sales/import`, `/menu-intelligence`-like reports. Data: `POST|PUT|DELETE /data/menuDishes` (owner/consultant; hard delete). Fields (§menuDishes): `name` (1..200), `costSource` (`recipe|product|typed|units|components`) with matching `recipeId | productId+productAmount+productUnit | typedCost | components[1..30]`, `priceWithVat` (money, 0..100000), `course` (course key), `active` (default true), `note`. Staff read `name, course, active, note` only. Changing the source replaces the other source fields (`generic.js:887-891`). Risk `S`-money.
