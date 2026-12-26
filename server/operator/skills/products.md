---
id: "products"
title: "Products"
version: 2
useWhen: ["הוספת מוצר", "עריכת מוצר, אלרגנים", "מחיקה או שחזור מוצר", "add or edit a product", "unit, category, allergens of a product", "תמונה של מוצר, חשבונית או תפריט", "a photo of a product, an invoice or a menu"]
actions: ["A1", "A2", "A5.trash", "A5.restore"]
tools: ["resolve_key", "find_items", "get_item", "propose_create", "propose_update", "propose_trash", "propose_restore", "resolve_item", "show_link"]
slots: [{"name": "nameHebrew", "required": true}, {"name": "baseUnit", "required": true, "resolver": "resolve_key"}, {"name": "categories", "required": false, "resolver": "resolve_key"}, {"name": "allergens", "required": false, "resolver": "resolve_key"}, {"name": "minStockLevel", "required": false}, {"name": "yieldFactor", "required": false}]
processes: ["P01", "P02", "P03", "P05"]
---
Use it to add, change, move to the Trash or restore a product.

1. find_items first: a name that exists is an update, not a new product.
2. Unit, category and every allergen go through resolve_key. On unknown or ambiguous, ask; make no card.
3. "No allergens" is the empty list.
4. Ask only what a chef cares about: unit, category, allergens, minimum stock, waste percent.
5. Waste percent W is stored as yieldFactor (100 - W) / 100.
6. Never touch prices of an existing product, that is action A3, or purchase units. A new product has sources [] and purchaseOptions [], unless from-photo adds a source.
7. A new product the member said nothing more about: categories [], allergens [], yieldFactor 1, minStockLevel 0, expiryDaysDefault 0.
8. The data API refuses the Trash while a recipe uses the product: say so, never force it.

## from-photo
- Read the photo, never guess. Say in your reply what you read (name, brand, size): later turns have no photo.
- Fill the name and the base unit it shows; categories only when the member said so. An existing name is an update.
- Compare with the slots and ask ONCE for everything missing, required and optional together: "Which unit and quantity, supplier and price?" Ask again only for a required slot.
- Price and supplier: only for an owner or consultant, as sources [{"supplierId": "<id from resolve_item>", "price": 12}]. For staff leave them out and say so.
- An invoice, a price list, a menu or more than one product: show_link {"page": "price_import"} (invoice, price list) or {"page": "menu_import"} (menu), and no card.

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
