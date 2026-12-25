---
id: "P60"
title: "Import a menu from a photo/text"
area: "G Menus, menu design, menu import"
actions: []
entities: ["menuImports"]
routes: ["/recipe-book/import","POST /ai/menu-import/dishes","POST|PUT|DELETE /data/menuImports","/ai/generate","POST /files"]
risk: "S"
skill: null
---
# P60 Import a menu from a photo/text (restaurant dishes)
- UI: `/recipe-book/import` / menu import wizard; Data: `POST /ai/menu-import/dishes` (≤40 rows, no save), `POST|PUT|DELETE /data/menuImports` (kept until done; soft delete; row states `idle|ready|failed|saved|skipped`), then each dish is drafted through `/ai/generate` and saved as a recipe/dish (P11) and/or a dish-analysis dish (P63). Photo kept via `POST /files` with `purpose: 'menu'`. Risk `S` + AI quota.
