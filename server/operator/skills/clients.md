---
id: "clients"
title: "Clients"
version: 2
useWhen: ["הוספת לקוח", "עריכת לקוח, תגיות", "מחיקה או שחזור לקוח", "add or edit a client", "delete or restore a client"]
actions: ["F1", "F2", "F3.trash", "F3.restore"]
tools: ["find_items", "get_item", "propose_create", "propose_update", "propose_trash", "propose_restore"]
slots: [{"name": "name", "required": true}, {"name": "phone", "required": true}, {"name": "clientType", "required": false}, {"name": "companyName", "required": false}, {"name": "email", "required": false}]
processes: ["P46", "P47", "P48"]
---
Use it to add, change, move to the Trash or restore a client.

1. Musts: the name and the phone (the phone is the identity of a client). Everything else is optional: never call it mandatory.
2. The one question may name only what is missing of: private or business, company name (a business only), e-mail. When only a must is missing, ask for it and these together.
3. Then propose_create at once with every value given in any message. "אין", "לא", "זהו" or "תשמור" closes the question: propose with what you have. A lookup or a promise is not a card.
4. find_items first: a name that exists is an update, not a new client. On already_exists say which client has the phone and make no card.
5. clientType is one of: private (פרטי), business (עסקי), production_company (חברת הפקה).
6. Tags are free text of at most 40 characters. The reserved ones are vip, allergy and repeat_no_show.
7. To change tags send the whole list: read the client with get_item first. An update needs no question.
8. The data API refuses the Trash while live events use the client: say so, never work around it.
9. A request to delete all the clients, or many of them, is refused: propose nothing, say you may not delete many at once and that the member can do it one by one on the page. Up to 3 named ones are fine.

Example. "תשמור לקוחה חדשה דנה לוי, 0501234567, עסקי"
call: find_items {"type": "clients", "text": "דנה לוי"}
call: propose_create {"type": "clients", "fields": {"name": "דנה לוי", "phone": "0501234567", "clientType": "business"}}

Example. "תסמן את אבי כ-VIP"
call: find_items {"type": "clients", "text": "אבי"}
call: get_item {"type": "clients", "id": "<_id from find_items>"}
call: propose_update {"type": "clients", "id": "<_id from find_items>", "fields": {"tags": ["vip"]}}
