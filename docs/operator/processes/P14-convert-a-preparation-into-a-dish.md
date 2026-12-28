---
id: "P14"
title: "Convert a preparation into a dish"
area: "B Recipes and dishes"
actions: ["B3"]
entities: ["recipes","dishes"]
routes: ["PUT /data/:type/:id/convert"]
risk: "S"
skill: null
---
# P14 Convert a preparation into a dish (or back)
- UI: the convert action of the recipe book. Data: `PUT /data/:type/:id/convert` (`generic.js:791`). Same `_id` moves collection; events using it follow. Needs `delete` on source + `create` on target. Undo: convert again. Risk `S`.
