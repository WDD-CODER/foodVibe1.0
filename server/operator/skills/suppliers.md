---
id: "suppliers"
title: "Suppliers"
version: 2
useWhen: ["הוספת ספק", "עריכת ספק, ימי אספקה", "מחיקה או שחזור ספק", "add or edit a supplier", "delivery days, lead time, minimum order"]
actions: ["C1", "C2", "C3.trash", "C3.restore"]
tools: ["resolve_weekdays", "find_items", "get_item", "propose_create", "propose_update", "propose_trash", "propose_restore"]
slots: [{"name": "nameHebrew", "required": true}, {"name": "deliveryDays", "required": false, "resolver": "resolve_weekdays"}, {"name": "leadTimeDays", "required": false}, {"name": "minOrderMov", "required": false}, {"name": "orderCutoffTime", "required": false}, {"name": "email", "required": false}]
processes: ["P18", "P19", "P20"]
---
Use it to add, change, move to the Trash or restore a supplier.
Musts: name. Optional, asked once: delivery days, minimum order, e-mail for orders. Never call them mandatory.
A yes to your own offer is "כן", "צור חדש" or "תוסיף": do it now.

1. find_items first: a name that exists is an update, not a new supplier.
2. Name known and no optional question left (all given, already asked, or "תכין"/"כן"): call propose_create now, never just say you will. Carry every answer of earlier turns; other details (contact, phone, lead time, cutoff HH:MM) are written when given.
3. A phrase about delivery days goes through resolve_weekdays. On unclear, ask which days.
4. Never invent a day, a number or an address. To change one value, send only that field; a list is sent whole.
5. Trash and restore: relay the answer of the data API as it is.
6. Deleting all or many suppliers is refused: say so, point to /trash, propose nothing.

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
