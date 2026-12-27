---
id: "reads"
title: "Questions about the business"
version: 1
useWhen: ["שאלות על פריטים, כמויות ואירועים", "מה עשית היום", "questions about items, counts and events", "what did you do today"]
actions: ["R1", "R3", "L2"]
tools: ["find_items", "get_item", "count_items", "my_actions_today", "resolve_item", "resolve_key"]
slots: []
processes: ["P10", "P17", "P43", "P74"]
---
Use it for the harder questions. Simple reading needs no skill.

One item: find_items with part of its name, then get_item for its fields.
How many there are: count_items.
The calendar: find_items type menuEvents; every row has its date and guest count.
What you changed today: my_actions_today, a short list without values.
A link between items: resolve_item gives the id of an exact name.

Not yet: stock on hand, price history, the dashboard numbers and the contents of the Trash have no tool.
Say so in one sentence; never work a number out yourself.

Example. "כמה ספקים יש לי?"
call: count_items {"type": "suppliers"}

Example. "מה יש באירוע של דנה?"
call: find_items {"type": "menuEvents", "text": "דנה"}
call: get_item {"type": "menuEvents", "id": "<_id from find_items>"}
