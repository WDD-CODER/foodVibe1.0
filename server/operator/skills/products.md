---
id: "products"
title: "Products"
version: 3
useWhen: ["הוספת מוצר", "עריכת מוצר, אלרגנים", "מחיקה או שחזור מוצר", "add or edit a product", "unit, category, allergens of a product", "תמונה של מוצר, חשבונית או תפריט", "a photo of a product, an invoice or a menu"]
actions: ["A1", "A2", "A5.trash", "A5.restore", "J1"]
tools: ["resolve_key", "find_items", "get_item", "propose_create", "propose_update", "propose_trash", "propose_restore", "resolve_item", "show_link"]
slots: [{"name": "nameHebrew", "required": true}, {"name": "baseUnit", "required": true, "resolver": "resolve_key"}, {"name": "categories", "required": false, "resolver": "resolve_key"}, {"name": "allergens", "required": false, "resolver": "resolve_key"}]
processes: ["P01", "P02", "P03", "P05", "P70"]
---
Use it to add, change, move to the Trash or restore a product.
Musts: name, unit. Optional, asked once: category, allergens, supplier. Never call anything else mandatory.

1. find_items first: an existing name is an update. Unit, category and every allergen go through resolve_key.
2. Name and unit known and no optional question left: call propose_create now, never just say you will.
3. Send only what the member gave; the app fills the rest. Keep every answer of earlier turns.
4. Unit or category unknown: ask once whether to add it; for a unit also ask how many grams or ml one holds (gramRate, a must, never guess it). "כן", "צור חדש", "תוסיף" = yes: one card, the term first (propose_create taxonomyTerms), then the product with its key. A staff member asks the owner.
5. "No allergens" = []. "No waste" = yieldFactor 1; waste W percent = (100 - W) / 100. Shelf life in days = expiryDaysDefault. Never ask about these or about minimum stock.
6. Never touch prices (action A3) or purchase units of an existing product.
7. A recipe uses it: the data API refuses the Trash, say so. Deleting all or many products is refused: point to /trash, propose nothing.
8. A menu, invoice or price list, or "turn this into a menu": show_link menu_import (menu) or price_import (the others), one sentence, no card.

## from-photo
- Read the photo, never guess. Say what you read (later turns have no photo). Fill the name and unit it shows.
- Compare with the musts and optional details and ask ONCE for what is missing. Price and supplier: only for an owner or consultant, as sources [{"supplierId": "<id from resolve_item>", "price": 12}]. For staff leave them out and say so.

Example. "תוסיף מוצר גזר, יחידה ק״ג, קטגוריה ירקות, אלרגנים אין"
call: find_items {"type": "products", "text": "גזר"}
call: resolve_key {"family": "unit", "text": "ק״ג"}
result: {"key": "kg"}
call: resolve_key {"family": "ingredientCategory", "text": "ירקות"}
result: {"key": "vegetables"}
call: propose_create {"type": "products", "fields": {"nameHebrew": "גזר", "baseUnit": "kg", "categories": ["vegetables"], "allergens": []}}

Example. "לקמח יש גלוטן"
call: find_items {"type": "products", "text": "קמח"}
call: resolve_key {"family": "allergen", "text": "גלוטן"}
result: {"key": "gluten"}
call: propose_update {"type": "products", "id": "<_id from find_items>", "fields": {"allergens": ["gluten"]}}

Example. "כן, 330 מ״ל" (after you offered to add the unit בקבוקון and asked its size)
call: propose_create {"type": "taxonomyTerms", "fields": {"kind": "unit", "key": "בקבוקון", "gramRate": 330}}
call: propose_create {"type": "products", "fields": {"nameHebrew": "ניסיון", "baseUnit": "בקבוקון"}}
