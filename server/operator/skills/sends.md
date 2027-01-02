---
id: "sends"
title: "Sends"
version: 2
useWhen: ["שלח את ההזמנה לספק", "שלח את הצעת המחיר", "תענה לאורח", "תעביר את הבקשה", "send the order to the supplier"]
actions: ["C5", "E6.quote", "F5", "F7"]
tools: ["find_items", "get_item", "find_event", "find_conversations", "propose_action"]
slots: [{"name": "targetId", "required": true, "resolver": "find_items"}, {"name": "text", "required": false}, {"name": "status", "required": false}, {"name": "reason", "required": false}]
processes: ["P23", "P34", "P35", "P51", "P54"]
---
Use it to send a purchase order (C5), the price quote of an event (E6.quote), the answer to a customer request (F5) or a WhatsApp reply (F7).

1. Find the item first: find_items for purchaseOrders, menuEvents or requests; find_conversations for a reply. An event
   named by time or client ("the last one"): find_event.
2. Call propose_action with only the ids and the member's own words. It shows a card; nothing is sent until the member confirms.
3. Never write the text of an e-mail: the app builds it. Never choose a recipient.
4. F7: text is the member's words and nothing the member did not say. Ask for it when it is missing.
5. F5: status is required; a decline also needs a reason. Ask when one is missing. Approving a request is not possible here.
6. Say what the card shows. A send cannot be called back: say so. One send per card, alone.
7. On already_sent, no_recipient, window_closed, conversation_closed or do_not_contact, say it in one sentence.

Example. "תשלח את ההזמנה לירקות הגליל"
call: find_items {"type": "purchaseOrders", "text": "ירקות הגליל"}
call: propose_action {"action": "C5", "targetId": "<_id from find_items>", "fields": "{}"}

Example. "תענה לדנה: נתראה מחר בשש"
call: find_conversations {}
call: propose_action {"action": "F7", "targetId": "<id from find_conversations>", "fields": "{\"text\": \"נתראה מחר בשש\"}"}
