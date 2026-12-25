---
id: "products"
title: "Products"
version: 1
useWhen: ["הוספת מוצר", "עריכת מוצר, אלרגנים", "מחיקה או שחזור מוצר", "add or edit a product", "unit, category, allergens of a product"]
actions: ["A1", "A2", "A5.trash", "A5.restore"]
tools: ["resolve_key", "find_items", "get_item", "propose_create", "propose_update", "propose_trash", "propose_restore"]
slots: [{"name": "nameHebrew", "required": true}, {"name": "baseUnit", "required": true, "resolver": "resolve_key"}, {"name": "categories", "required": false, "resolver": "resolve_key"}, {"name": "allergens", "required": false, "resolver": "resolve_key"}, {"name": "minStockLevel", "required": false}, {"name": "yieldFactor", "required": false}]
processes: ["P01", "P02", "P03", "P05"]
---
Use it to add, change, move to the Trash or restore a product.

1. find_items first: a name that exists is an update, not a new product.
2. Unit, category and every allergen go through resolve_key. On unknown or ambiguous, ask; make no card.
3. "No allergens" is the empty list.
4. Ask only what a chef cares about: unit, category, allergens, minimum stock, waste percent.
5. Waste percent W is stored as yieldFactor (100 - W) / 100.
6. Never touch prices or purchase units. A new product has sources [] and purchaseOptions [].
7. A new product the member said nothing more about: categories [], allergens [], yieldFactor 1, minStockLevel 0, expiryDaysDefault 0.
8. The data API refuses the Trash while a recipe uses the product: say so, never force it.

Example. "תוסיף מוצר גזר, יחידה ק״ג, קטגוריה ירקות, אלרגנים אין"
call: find_items {"type": "products", "text": "גזר"}
call: resolve_key {"family": "unit", "text": "ק״ג"}
result: {"key": "kg"}
call: resolve_key {"family": "ingredientCategory", "text": "ירקות"}
result: {"key": "vegetables"}
call: propose_create {"type": "products", "fields": {"nameHebrew": "גזר", "baseUnit": "kg", "categories": ["vegetables"], "allergens": [], "sources": [], "purchaseOptions": [], "yieldFactor": 1, "minStockLevel": 0, "expiryDaysDefault": 0}}

Example. "לקמח יש גלוטן"
call: find_items {"type": "products", "text": "קמח"}
call: resolve_key {"family": "allergen", "text": "גלוטן"}
result: {"key": "gluten"}
call: propose_update {"type": "products", "id": "<_id from find_items>", "fields": {"allergens": ["gluten"]}}
