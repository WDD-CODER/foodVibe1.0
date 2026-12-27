---
id: "clients"
title: "Clients"
version: 2
useWhen: ["הוספת לקוח", "עריכת לקוח, תגיות", "מחיקה או שחזור לקוח", "add or edit a client", "delete or restore a client"]
actions: ["F1", "F2", "F3.trash", "F3.restore"]
tools: ["find_items", "get_item", "propose_create", "propose_update", "propose_trash", "propose_restore"]
slots: [{"name": "name", "required": true}, {"name": "phone", "required": true}, {"name": "clientType", "required": false}, {"name": "companyName", "required": false}, {"name": "email", "required": false}, {"name": "tags", "required": false}]
processes: ["P46", "P47", "P48"]
---
Use it to add, change, move to the Trash or restore a client.
Musts: name, phone (the phone is the identity of a client). Optional, asked once: client type, e-mail, company.
A yes to your own offer is "כן", "צור חדש" or "תוסיף": do it now.

1. find_items first: a name that exists is an update, not a new client. No phone: ask for it.
2. Name and phone known and no optional question left (already asked, or "תכין"/"כן"): call propose_create now, never just say you will. Carry every answer of earlier turns.
3. clientType is one of: private (פרטי), business (עסקי), production_company (חברת הפקה).
4. Tags are free text of at most 40 characters. The reserved ones are vip, allergy and repeat_no_show.
5. To change tags send the whole list: read the client with get_item first.
6. The data API refuses the Trash while live events use the client: say so, never work around it.
7. Deleting all or many clients is refused: say so, point to /trash, propose nothing.

Example. "תשמור לקוחה חדשה דנה לוי, 0501234567, עסקי"
call: find_items {"type": "clients", "text": "דנה לוי"}
call: propose_create {"type": "clients", "fields": {"name": "דנה לוי", "phone": "0501234567", "clientType": "business"}}

Example. "תסמן את אבי כ-VIP"
call: find_items {"type": "clients", "text": "אבי"}
call: get_item {"type": "clients", "id": "<_id from find_items>"}
call: propose_update {"type": "clients", "id": "<_id from find_items>", "fields": {"tags": ["vip"]}}
