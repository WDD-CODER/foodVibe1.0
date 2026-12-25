---
id: "P11"
title: "Create a recipe or dish"
area: "B Recipes and dishes"
actions: ["B1.recipes","B1.dishes"]
entities: ["recipes","dishes"]
routes: ["/recipe-builder","/recipe-book","POST /data/recipes","/data/dishes"]
risk: "S"
skill: null
---
# P11 Create a recipe or dish
- UI: `/recipe-builder` (ingredients, steps, yield, labels, course, station, equipment, photo; "שמור"; optional approval = `isApproved`, button `save_approve` "שמור מאושר"); `/recipe-book` lists. Data: `POST /data/recipes` or `/data/dishes`.
- Fields (`fields-reference.md` §recipes/§dishes): **required** `nameHebrew`, `ingredients[]` (may be `[]`), `steps[]` (may be `[]`), `yieldAmount`, `yieldUnit` (unit key), `defaultStation` (station key, `''` = general), `isApproved` (boolean). Ingredient line: `{_id, referenceId?, type: 'product'|'recipe', amount, unit, note?, nameSnapshot?, supplierId? (money), calculatedCost?}`; **a linked line (`referenceId` set) must carry `nameSnapshot`** or the PUT is 400 (`generic.js:815-827` — the check is on PUT; always send it on POST too). Step: `{order, instruction, laborTimeMinutes, cookingTimeSecs?, videoUrl?}`. Optional: `course` (course key), `labels[]` (label keys), `prepItems`, `prepCategories`, `yieldConversions`, `par`, `shelfLifeDays` (0..365), `logistics.baseline[]` (equipment per phase), `imageUrl`, `favorite`, `rating`.
- Rules: no uniqueness check on create (the master push checks `nameHebrew`); `calculatedCost` is hidden from staff reads; `ingredients[].supplierId` is a money path (staff cannot change it); costs are computed client-side from `products[].sources` and the unit registry.
- Undo: soft delete (P16). Risk `S`. Skill: resolve every ingredient to a product id via `find_items products` (and sub-recipes via `recipes`); unit keys per P01; ask yield and station; refuse to invent ingredients not in the catalogue — offer to create the product first (P01).
