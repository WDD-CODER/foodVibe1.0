---
id: "waste"
title: "Waste"
version: 2
useWhen: ["רישום פחת", "זרקתי, התקלקל, פג תוקף", "log waste", "something was thrown away or spoiled"]
actions: ["D1"]
tools: ["resolve_item", "resolve_key", "find_items", "get_item"]
slots: [{"name": "item", "required": true, "resolver": "resolve_item"}, {"name": "quantity", "required": true}, {"name": "unit", "required": true, "resolver": "resolve_key"}, {"name": "reason", "required": true, "resolver": "resolve_key"}]
processes: ["P28"]
---
Use it when the member threw something away.

There is no tool that records waste yet. Check the words, then say in one sentence that you cannot record it yet and that the member records it on the page /inventory/waste. Never say it was recorded.

Musts: item, quantity, unit, reason. Optional: none.
A yes to your own offer is "כן", "צור חדש" or "תוסיף": do it now.

1. The item: resolve_item with type products, then recipes (preparations) or dishes. On not_found, ask.
2. The unit: resolve_key family unit.
3. The reason: resolve_key family wasteReason. On unknown, ask and offer the suggestions.
4. Name what is still missing in one question: what, how much, which unit, why. Never ask what was already said.

Example. "זרקתי 2 ק״ג עגבניות, התקלקל"
call: resolve_item {"type": "products", "name": "עגבניות"}
call: resolve_key {"family": "unit", "text": "ק״ג"}
result: {"key": "kg"}
call: resolve_key {"family": "wasteReason", "text": "התקלקל"}
result: {"key": "spoiled"}
