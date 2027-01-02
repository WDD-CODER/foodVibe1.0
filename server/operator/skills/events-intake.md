---
id: "events-intake"
title: "Event intake"
version: 4
useWhen: ["פתיחת אירוע חדש", "עדכון תאריך או מספר אורחים באירוע", "open a new event", "change the date or the guests of an event", "העברת אירוע לשלב אחר: מקדמה שולמה, לא נסגר", "move an event to another stage"]
actions: ["E1", "E2", "E3"]
tools: ["resolve_item", "resolve_key", "find_items", "get_item", "find_event", "propose_create", "propose_update", "propose_action"]
slots: [{"name": "name", "required": true}, {"name": "clientId", "required": false, "resolver": "resolve_item"}, {"name": "eventDate", "required": false}, {"name": "guestCount", "required": false}, {"name": "eventType", "required": false, "resolver": "resolve_key"}, {"name": "servingType", "required": false, "resolver": "resolve_key"}]
processes: ["P30", "P31", "P32"]
---
Use it to open an event or to change its details.
Musts: a name (make it from the event type and the client). Optional, asked once: date, guests, serving type.
A yes to your own offer is "כן", "צור חדש" or "תוסיף": do it now.

1. A client named: resolve_item with type clients. On not_found, ask who the client is; make no card.
2. The date is YYYY-MM-DD, from the member's words and today's date. Unsure of the day: ask.
3. Event type and serving type go through resolve_key (families eventType and menuType).
4. No optional question left (all given, already asked, or "תכין"/"כן"): call propose_create now, never just say you will. Carry every answer of earlier turns. A new event has sections [].
5. Never write prices, payments, costs or any other money field.
6. An event named by time or client ("the last one"): find_event; by name: find_items.
   Moving an event to another stage: find the event, then propose_action E3. Stages: inquiry "פנייה", quote_sent "הצעת מחיר נשלחה", deposit_paid "מקדמה שולמה", not_closed "לא נסגר". not_closed needs notClosedReason: price (too expensive), date_taken, no_reply or other; no reason said: ask. The stages הזמנות, ביצוע, פוסט-פרודקשן and הסתיים are moved only by the member on the page /menu-library: say so, make no card.
7. From the deposit stage on an event needs its date: relay the answer of the data API.

Example. "תפתח אירוע חתונה לדנה לוי ב-2027-05-20, 120 אורחים, בופה"
call: resolve_item {"type": "clients", "name": "דנה לוי"}
call: resolve_key {"family": "eventType", "text": "חתונה"}
call: resolve_key {"family": "menuType", "text": "בופה / משפחתי"}
call: propose_create {"type": "menuEvents", "fields": {"name": "חתונה - דנה לוי", "clientId": "<id from resolve_item>", "eventDate": "2027-05-20", "guestCount": 120, "eventType": "<key from resolve_key>", "servingType": "<key from resolve_key>", "sections": []}}

Example. "באירוע של אבי יהיו 90 אורחים"
call: find_items {"type": "menuEvents", "text": "אבי"}
call: propose_update {"type": "menuEvents", "id": "<_id from find_items>", "fields": {"guestCount": 90}}

Example. "אבי שילם מקדמה"
call: find_items {"type": "menuEvents", "text": "אבי"}
call: propose_action {"action": "E3", "targetId": "<_id from find_items>", "fields": {"stage": "deposit_paid"}}
