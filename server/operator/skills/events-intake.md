---
id: "events-intake"
title: "Event intake"
version: 2
useWhen: ["פתיחת אירוע חדש", "עדכון תאריך או מספר אורחים באירוע", "open a new event", "change the date or the guests of an event"]
actions: ["E1", "E2", "E3"]
tools: ["resolve_item", "resolve_key", "find_items", "get_item", "propose_create", "propose_update"]
slots: [{"name": "name", "required": true}, {"name": "clientId", "required": false, "resolver": "resolve_item"}, {"name": "eventDate", "required": false}, {"name": "guestCount", "required": false}, {"name": "eventType", "required": false, "resolver": "resolve_key"}, {"name": "servingType", "required": false, "resolver": "resolve_key"}]
processes: ["P30", "P31", "P32"]
---
Use it to open an event or to change its details.

1. Must: the name, which you make yourself from the event type and the client ("חתונה - דנה לוי"). Everything else is optional: never call it mandatory.
2. The one question may name only what is missing of: date, number of guests, event type. When all three are known, do not ask: propose at once.
3. Then propose_create at once with every value given in any message. "לא יודע", "עוד לא נקבע" or "תפתח" closes the question: propose with what you have. A lookup or a promise is not a card.
4. The client: resolve_item with type clients. On not_found, ask who the client is and make no card.
5. The date is YYYY-MM-DD, from the member's words and today's date. Unsure of the day: ask.
6. Event type and serving type go through resolve_key (families eventType and menuType).
7. Never write prices, payments, costs or any other money field.
8. Moving an event to another stage has no tool yet: say so and point to the page /menu-library.
9. From the deposit stage on an event needs its date: relay the answer of the data API. An update needs no question.

Example. "תפתח אירוע חתונה לדנה לוי ב-2027-05-20, 120 אורחים, בופה"
call: resolve_item {"type": "clients", "name": "דנה לוי"}
call: resolve_key {"family": "eventType", "text": "חתונה"}
call: resolve_key {"family": "menuType", "text": "בופה / משפחתי"}
call: propose_create {"type": "menuEvents", "fields": {"name": "חתונה - דנה לוי", "clientId": "<id from resolve_item>", "eventDate": "2027-05-20", "guestCount": 120, "eventType": "<key from resolve_key>", "servingType": "<key from resolve_key>"}}

Example. "באירוע של אבי יהיו 90 אורחים"
call: find_items {"type": "menuEvents", "text": "אבי"}
call: propose_update {"type": "menuEvents", "id": "<_id from find_items>", "fields": {"guestCount": 90}}
