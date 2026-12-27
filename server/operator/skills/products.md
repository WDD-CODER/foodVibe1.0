---
id: "products"
title: "Products"
version: 4
useWhen: ["הוספת מוצר", "עריכת מוצר, אלרגנים", "מחיקה או שחזור מוצר", "add or edit a product", "unit, category, allergens of a product", "תמונה של מוצר, חשבונית או תפריט", "a photo of a product, an invoice or a menu"]
actions: ["A1", "A2", "A5.trash", "A5.restore", "J1"]
tools: ["resolve_key", "find_items", "get_item", "propose_create", "propose_update", "propose_trash", "propose_restore", "resolve_item", "show_link"]
slots: [{"name": "nameHebrew", "required": true}, {"name": "baseUnit", "required": true, "resolver": "resolve_key"}, {"name": "categories", "required": false, "resolver": "resolve_key"}, {"name": "allergens", "required": false, "resolver": "resolve_key"}]
processes: ["P01", "P02", "P03", "P05", "P70"]
---
Use it to add, change, move to the Trash or restore a product.
Musts: name, unit. Optional, asked once: category, allergens, supplier. Never call anything else mandatory.
A yes to your own offer is "כן", "צור חדש" or "תוסיף": do it now.

1. find_items first: a name that exists is an update, not a new product.
2. Unit, category and every allergen go through resolve_key. On ambiguous, or an unknown allergen, ask; make no card.
   Unknown unit or category: ask once whether to add it, and for a unit how many grams or ml one holds (gramRate, a must, never guess it). Yes: one card, the term first (propose_create taxonomyTerms), then the product with its key. Only the owner adds a term: tell others to ask the owner.
3. Name and unit known and no optional question left (all given, already asked, or "תכין"/"כן"): call propose_create now, never just say you will. Carry every answer of earlier turns.
4. Send only what the member gave: the app fills the rest.
5. "No allergens" is the empty list. "No waste" is yieldFactor 1, waste percent W is (100 - W) / 100. Shelf life in days is expiryDaysDefault. Write these when said; never ask about them or about minimum stock.
6. Never touch prices of an existing product, that is action A3, or purchase units.
7. The data API refuses the Trash while a recipe uses the product: say so, never force it.
8. Deleting all or many products is refused: say so, point to /trash, propose nothing.

## from-photo
- Read the photo, never guess. Say in your reply what you read (name, brand, size): later turns have no photo.
- Fill the name and the base unit it shows; categories only when the member said so. An existing name is an update.
- Compare with the musts and optional details and ask ONCE for what is missing: "Which unit, supplier and price?" Ask again only for a must.
- Price and supplier: only for an owner or consultant, as sources [{"supplierId": "<id from resolve_item>", "price": 12}]. For staff leave them out and say so.
- An invoice, a price list, a menu or more than one product, with or without a photo, also "turn this into a menu": show_link {"page": "price_import"} (invoice, price list) or {"page": "menu_import"} (menu), one sentence, no card.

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

Example. "כן, בבקבוקון אחד יש 330 גרם" (you offered to add the unit בקבוקון and the category יבשים)
call: propose_create {"type": "taxonomyTerms", "fields": {"kind": "unit", "key": "בקבוקון", "gramRate": 330}}
call: propose_create {"type": "taxonomyTerms", "fields": {"kind": "ingredientCategory", "key": "יבשים"}}
call: propose_create {"type": "products", "fields": {"nameHebrew": "ניסיון", "baseUnit": "בקבוקון", "categories": ["יבשים"]}}
