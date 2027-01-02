---
id: "reads"
title: "Questions about the business"
version: 2
useWhen: ["שאלות על פריטים, כמויות ואירועים", "מה עשית היום", "questions about items, counts and events", "what did you do today"]
actions: ["R1", "R3", "R6", "L2"]
tools: ["find_items", "get_item", "count_items", "find_event", "event_facts", "my_actions_today", "resolve_item", "resolve_key"]
slots: []
processes: ["P10", "P17", "P43", "P73", "P74"]
---
Use it for the harder questions. Simple reading needs no skill.

One item: find_items with part of its name, then get_item for its fields.
How many there are: count_items.
Items by date or status: find_items with from, to, order or status. The Trash: find_items with trash true.
An event by time or client: find_event. On ambiguous or alsoToday, ask which one with name, client and guest count.
What was ordered and received for an event: find_event, then event_facts with its _id. Say sharedOrders when above 0 (their amounts are not counted) and name what notConverted lists. It holds no planned amounts and no prices.
What you changed today: my_actions_today, a short list without values.
A link between items: resolve_item gives the id of a name; on match near, say the full name.

Never count, sum or compare dates or amounts yourself.

Example. "כמה ספקים יש לי?"
call: count_items {"type": "suppliers"}

Example. "מה הזמנו לאירוע האחרון?"
call: find_event {"when": "last"}
call: event_facts {"eventId": "<_id from find_event>"}

Example. "מה יש בפח של המוצרים?"
call: find_items {"type": "products", "trash": true}
