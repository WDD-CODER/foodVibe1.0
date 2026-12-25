---
id: "P15"
title: "Import recipes"
area: "B Recipes and dishes"
actions: []
entities: ["recipes"]
routes: ["/recipe-book/import","POST /data/recipes|dishes","POST /api/v1/files"]
risk: "S"
skill: null
---
# P15 Import recipes (book import)
- UI: `/recipe-book/import`. Data: the AI generation routes above + `POST /data/recipes|dishes`; photos via `POST /api/v1/files` (`purpose` recipe-photo). Risk `S`.
