---
id: "waste"
title: "Waste"
version: 3
useWhen: ["רישום פחת", "זרקתי, התקלקל, פג תוקף", "log waste", "something was thrown away or spoiled"]
actions: ["D1"]
tools: ["resolve_item", "resolve_key", "find_items", "get_item", "propose_action"]
slots: [{"name": "item", "required": true, "resolver": "resolve_item"}, {"name": "quantity", "required": true}, {"name": "unit", "required": true, "resolver": "resolve_key"}, {"name": "reason", "required": true, "resolver": "resolve_key"}]
processes: ["P28"]
---
Use it when the member threw something away.

propose_action D1 makes a card; it is recorded only after the member confirms. Never say it was recorded.

Musts: item, quantity, unit, reason. Optional: a note, only when the member gave one.
A yes to your own offer is "כן", "צור חדש" or "תוסיף": do it now.

1. The item: always resolve_item, never find_items: type products, then recipes (preparations) or dishes. On not_found, ask.
2. The unit: resolve_key family unit. The key it answers is the unit: never ask about it again.
3. The reason: resolve_key family wasteReason, in the singular ("התקלקלו" is "התקלקל", "פג תוקפן" is "פג תוקף"). On unknown, ask and offer the suggestions.
4. Name all that is still missing in one question: what, how much, which unit, why. Never ask what was already said, never guess a reason.
5. Nothing missing: call propose_action now, with action D1 and the id from resolve_item. kind is product, prep (from recipes) or dish.
6. Several items in one message: one propose_action call per item, all on one card.

Example. "זרקתי 2 ק״ג עגבניות, התקלקל"
call: resolve_item {"type": "products", "name": "עגבניות"}
call: resolve_key {"family": "unit", "text": "ק״ג"}
result: {"key": "kg"}
call: resolve_key {"family": "wasteReason", "text": "התקלקל"}
result: {"key": "spoiled"}
call: propose_action {"action": "D1", "targetId": "<id from resolve_item>", "fields": {"kind": "product", "quantity": 2, "unit": "kg", "reason": "spoiled"}}
