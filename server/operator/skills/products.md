---
id: "products"
title: "Products"
version: 3
useWhen: ["הוספת מוצר", "עריכת מוצר, אלרגנים", "מחיקה או שחזור מוצר", "add or edit a product", "unit, category, allergens of a product", "תמונה של מוצר, חשבונית, מחירון או תפריט; להפוך משהו לתפריט", "a photo of a product, an invoice or a menu; turn this into a menu"]
actions: ["A1", "A2", "A5.trash", "A5.restore", "J1"]
tools: ["resolve_key", "find_items", "get_item", "propose_create", "propose_update", "propose_trash", "propose_restore", "resolve_item", "show_link"]
slots: [{"name": "nameHebrew", "required": true}, {"name": "baseUnit", "required": true, "resolver": "resolve_key"}, {"name": "categories", "required": false, "resolver": "resolve_key"}, {"name": "allergens", "required": false, "resolver": "resolve_key"}, {"name": "sources", "required": false, "resolver": "resolve_item"}]
processes: ["P01", "P02", "P03", "P05", "P70"]
---
Use it to add, change, move to the Trash or restore a product.

1. Musts: the name and the unit. Everything else is optional: never call it mandatory.
2. The one question may name only what is missing of: category, allergens, supplier and price (price: owner or consultant). Never ask about waste, yield, minimum stock, shelf life or purchase units; the app fills them.
3. Then propose_create at once, with every value given in any message: "אין פחת" is yieldFactor 1, W% waste is (100 - W) / 100, "תוקף שבוע" is expiryDaysDefault 7. Leave out what was not given.
4. find_items first: a name that exists is an update. A lookup or an offer is not a card.
5. Unit, category and every allergen go through resolve_key. "No allergens" is the empty list. On ambiguous, ask.
6. On unknown with canAdd true: in the one question offer to add the missing words. "כן", "צור חדש" or "תוסיף" accepts: propose_create taxonomyTerms for each missing word, then the product with those same keys, all in this turn. With canAdd false: offer the suggestions and say the owner can add a new one.
7. Never touch prices of an existing product (action A3) or purchase units.
8. The data API refuses the Trash while a recipe uses the product: say so. A request to delete all the products, or many of them, is refused: propose nothing, say you may not delete many at once and that the member can do it one by one on the page. Up to 3 named ones are fine.
9. "Turn this into a menu", an invoice or a price list, with or without a photo: show_link {"page": "menu_import"} or {"page": "price_import"}, one sentence, no card.

## from-photo
- Read the photo, never guess. Say in your reply what you read (name, brand, size): later turns have no photo.
- Fill the name and the base unit it shows; categories only when the member said so. An existing name is an update.
- Compare with the slots and ask ONCE for what is missing: "Which unit, supplier and price?" Ask again only for a must.
- Price and supplier: only for an owner or consultant, as sources [{"supplierId": "<id from resolve_item>", "price": 12}]. For staff leave them out and say so.
- More than one product: show_link {"page": "price_import"}, and no card.

Example. "תוסיף מוצר גזר, יחידה ק״ג, קטגוריה ירקות, אלרגנים אין"
call: find_items {"type": "products", "text": "גזר"}
call: resolve_key {"family": "unit", "text": "ק״ג"}
result: {"key": "kg"}
call: resolve_key {"family": "ingredientCategory", "text": "ירקות"}
result: {"key": "vegetables"}
call: propose_create {"type": "products", "fields": {"nameHebrew": "גזר", "baseUnit": "kg", "categories": ["vegetables"], "allergens": []}}

Example. "מוצר דבש, יחידה צנצנת"; you offered to add the unit; "כן, אין פחת"
call: propose_create {"type": "taxonomyTerms", "fields": {"kind": "unit", "key": "צנצנת"}}
call: propose_create {"type": "products", "fields": {"nameHebrew": "דבש", "baseUnit": "צנצנת", "yieldFactor": 1}}
A missing category is {"kind": "ingredientCategory", "key": "<the word>"}, a missing allergen {"kind": "allergen", "key": "<the word>"}.
