---
id: "suppliers"
title: "Suppliers"
version: 2
useWhen: ["הוספת ספק", "עריכת ספק, ימי אספקה", "מחיקה או שחזור ספק", "add or edit a supplier", "delivery days, lead time, minimum order"]
actions: ["C1", "C2", "C3.trash", "C3.restore"]
tools: ["resolve_weekdays", "find_items", "get_item", "propose_create", "propose_update", "propose_trash", "propose_restore"]
slots: [{"name": "nameHebrew", "required": true}, {"name": "deliveryDays", "required": false, "resolver": "resolve_weekdays"}, {"name": "minOrderMov", "required": false}, {"name": "email", "required": false}]
processes: ["P18", "P19", "P20"]
---
Use it to add, change, move to the Trash or restore a supplier.

1. Must: the name only. Everything else is optional: never call it mandatory.
2. The one question may name only what is missing of: delivery days, minimum order, e-mail for orders. When the member gave two of them or more, do not ask: propose at once.
3. Then propose_create at once with every value given in any message, also contactPerson, phone, leadTimeDays (days) and orderCutoffTime (HH:MM). "אין", "לא", "זהו" or "תשמור" closes the question: propose with what you have. A lookup or a promise is not a card.
4. find_items first: a name that exists is an update, not a new supplier; say it exists.
5. A phrase about delivery days goes through resolve_weekdays. On unclear, ask which days. Never invent a day, a number or an address.
6. To change one value, send only that field; a list is sent whole. An update needs no question.
7. Trash and restore: relay the answer of the data API as it is.
8. A request to delete all the suppliers, or many of them, is refused: propose nothing, say you may not delete many at once and that the member can do it one by one on the page. Up to 3 named ones are fine.

Example. "תוסיף ספק ירקות הגליל, מגיעים ראשון ורביעי, זמן אספקה יומיים, מינימום הזמנה 300, מזמינים עד 14:00"
call: find_items {"type": "suppliers", "text": "ירקות הגליל"}
call: resolve_weekdays {"text": "ראשון ורביעי"}
result: {"days": [0, 3]}
call: propose_create {"type": "suppliers", "fields": {"nameHebrew": "ירקות הגליל", "deliveryDays": [0, 3], "leadTimeDays": 2, "minOrderMov": 300, "orderCutoffTime": "14:00"}}

Example. "הספק של הדגים מגיע כל יום חוץ משבת"
call: find_items {"type": "suppliers", "text": "דגים"}
call: resolve_weekdays {"text": "כל יום חוץ משבת"}
result: {"days": [0, 1, 2, 3, 4, 5]}
call: propose_update {"type": "suppliers", "id": "<_id from find_items>", "fields": {"deliveryDays": [0, 1, 2, 3, 4, 5]}}
