---
id: "P58"
title: "AI menu design"
area: "G Menus, menu design, menu import"
actions: ["G2"]
entities: ["menuDesigns"]
routes: ["POST /ai/menu-design/refine|from-image|from-words","PUT /admin/users/:userId/image-ai"]
risk: "N"
skill: null
---
# P58 AI menu design — `POST /ai/menu-design/refine|from-image|from-words` (`from-words` generates menu pictures: **image-generation cost**; gated by the platform admin's image-AI switch `PUT /admin/users/:userId/image-ai`). Risk `N`/AI cost.
