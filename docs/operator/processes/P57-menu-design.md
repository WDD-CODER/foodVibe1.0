---
id: "P57"
title: "Menu design"
area: "G Menus, menu design, menu import"
actions: ["G1.create","G1.update"]
entities: ["menuDesigns"]
routes: ["/menu-design","/menu-design/new","/menu-design/:id","POST|PUT|DELETE /data/menuDesigns","PUT /business/menu-design-default {designId}"]
risk: "S"
skill: null
---
# P57 Menu design (the look of a printed menu) — module `menu_design`
- UI: `/menu-design`, `/menu-design/new`, `/menu-design/:id`. Data: `POST|PUT|DELETE /data/menuDesigns` (soft delete; any member of a business with the module, staff edit only their own; `trash_menu_designs`), `PUT /business/menu-design-default {designId}`, per event `designId` (`'base'` = plain look). Fields (§menuDesigns): `name` (1..60), `baseTemplate` (`classic|modern|rustic|minimal`), `fonts`, `colors` (six `#rrggbb`), `background` (`color|texture|image`; image must be a Cloudinary https URL), `frame`, `divider`, `logo`, `layout`, `fixedTexts`, `origin` (`manual|ai`). Risk `S`/`D`.
