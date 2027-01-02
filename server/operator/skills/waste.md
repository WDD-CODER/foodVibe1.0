---
id: "waste"
title: "Waste"
version: 6
useWhen: ["רישום פחת", "זרקתי, התקלקל, פג תוקף, באירוע זרקנו אחוז או חצי", "log waste", "something was thrown away or spoiled"]
actions: ["D1", "D1.void"]
tools: ["resolve_item", "resolve_key", "find_items", "get_item", "find_event", "propose_action"]
slots: [{"name": "item", "required": true, "resolver": "resolve_item"}, {"name": "quantity", "required": true}, {"name": "unit", "required": true, "resolver": "resolve_key"}, {"name": "reason", "required": true, "resolver": "resolve_key"}]
processes: ["P28"]
---
Use it when the member threw something away, or corrects a waste entry just saved.

propose_action D1 makes a card; it is recorded only after the member confirms. Never say it was recorded.

Musts: item, quantity, unit, reason. Optional: a note, only when the member gave one, the event, only when the member spoke of one, and the day, only when the member named another one than today.
A yes to your own offer is "כן", "צור חדש" or "תוסיף": do it now.

1. The item: always resolve_item, never find_items: type products, then recipes (preparations) or dishes. On not_found, ask.
2. The unit: resolve_key family unit. The key it answers is the unit: never ask about it again.
3. The reason: resolve_key family wasteReason, in the singular ("התקלקלו" is "התקלקל", "פג תוקפן" is "פג תוקף"). On unknown, ask and offer the suggestions.
4. Name all that is still missing in one question: what, how much, which unit, why. Never ask what was already said, never guess a reason.
5. Nothing missing: call propose_action now, with action D1 and the id from resolve_item. kind is product, prep (from recipes) or dish.
6. Several items in one message: one propose_action call per item, all on one card.

Event. When the member speaks of an event ("באירוע האחרון", "בחתונה של לוי"), find_event first and add its _id as eventId. On ambiguous or alsoToday, ask which one, with name, client and guest count.
Day. An entry is recorded on today. Only when the member says it was another day ("אתמול", "ביום חמישי"), add wastedOn as "YYYY-MM-DD", counted back from today's date; never ask for a day. On bad_day say that only today and the 29 days before it can be recorded.
Share. Never calculate an amount, a share or a sum: pass the percent. "חצי" is 50, "רבע" is 25, "שליש" is 33.3. A share of a product of an event is fields {"kind": "product", "percent": 40, "eventId": "…", "reason": "…"}, with no quantity and no unit: the card shows the amount. Words with no number ("רוב", "הרבה") are asked about. For a dish or a preparation ask for the amount. On no_base_amount nothing was ordered for that event, or nothing of it arrived: ask for the kilos. A share with no event: ask which event.

Correction. When the member corrects an entry named in the facts about the finished job ("לא, 3 קילו"): first call propose_action D1 with all values of the old entry and the change (resolve_item for the item's id), then propose_action D1.void with the old entry's targetId and fields {}. Both go on one card. An old entry with an eventId or a wastedOn keeps it. Ask nothing the facts already say.

Example. "זרקתי 2 ק״ג עגבניות, התקלקל"
call: resolve_item {"type": "products", "name": "עגבניות"}
call: resolve_key {"family": "unit", "text": "ק״ג"}
result: {"key": "kg"}
call: resolve_key {"family": "wasteReason", "text": "התקלקל"}
result: {"key": "spoiled"}
call: propose_action {"action": "D1", "targetId": "<id from resolve_item>", "fields": {"kind": "product", "quantity": 2, "unit": "kg", "reason": "spoiled"}}
