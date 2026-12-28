---
id: "P13"
title: "Draft a recipe/product/menu with AI"
area: "B Recipes and dishes"
actions: ["B1.recipes","B1.dishes"]
entities: ["recipes","dishes","products","aiDrafts"]
routes: ["POST /ai/generate","/ai/parse-text","/ai/generate-from-image","/ai/generate-from-url","/ai/patch-recipe","/ai/generate-product","/ai/patch-product","/ai/generate-product-from-image","/ai/shots/confirm"]
risk: "R"
skill: null
---
# P13 Draft a recipe/product/menu with AI (text, photo, URL)
- UI: AI buttons in the builder and menu library. Data (no save): `POST /ai/generate` (`ai.js:478`), `/ai/parse-text` (`:560`), `/ai/generate-from-image` (`:1540`), `/ai/generate-from-url` (`:1689`), `/ai/patch-recipe` (`:929`), `/ai/generate-product` (`:1393`), `/ai/patch-product` (`:1483`), `/ai/generate-product-from-image` (`:1589`). Module `ai_create`; monthly call allowance `aiMonthlyCalls` (default 300, `business.schema.ts` doc comment). The saved recipe then goes through P11, and `/ai/shots/confirm` records it (`ai.js:1927`). Risk: `R` (AI quota). Skill: a nested AI call is wasted if the operator itself can draft — decide ownership of drafting.
