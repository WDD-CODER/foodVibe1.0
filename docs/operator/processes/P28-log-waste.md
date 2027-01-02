---
id: "P28"
title: "Log waste"
area: "D Stock counts, movements, storage areas, waste"
actions: ["D1","D1.void"]
entities: ["wasteEntries","stockMovements"]
routes: ["/inventory/waste","POST /api/v1/waste","POST /waste/:id/void","GET /waste?from=&to=","GET /waste?eventId="]
risk: "S"
skill: "waste"
---
# P28 Log waste
- UI: `/inventory/waste` (WasteComponent). Data: `POST /api/v1/waste` (`waste.js:71`), `POST /waste/:id/void`, `GET /waste?from=&to=`. Fields (`waste-input.schema.ts`): `kind` (`product|prep|dish`), `itemId`, `quantity` (>0, ≤100000), `unit`, `reason` ∈ `expired, spoiled, overproduction, prep_trim, dropped, returned, staff_meal, comp, other` (Hebrew `waste_reason_*`: פג תוקף, התקלקל, ייצור עודף, גזרים והסרות בהכנה, נפל או נשפך, הוחזר על ידי אורח, ארוחת צוות, על חשבון הבית, אחר), `station?`, `note?≤200`, `wastedAt?`. A product entry subtracts stock (kind `waste`); void adds it back. A repeated JSON key in the body is refused (`waste.js:40-60`). Risk `S`. Skill: resolve the item (product/prep/dish), unit, reason from the nine keys. Assistant (plan 1027): `propose_action` D1 makes the card, one step per item; the confirm calls `POST /api/v1/waste` once per step. Plan 1055: "undo" takes the entry back through `POST /waste/:id/void`, by words and by the button on the result line. A correction right after saving is one card with two steps, in this order: the new entry (D1), then the cancelling of the old one (D1.void); if the new one is refused, the old one stays. Plan 1057: an entry may hold `eventId` (a live event of the business, else `UNKNOWN_EVENT`) with a copy of its name as `eventName`; `GET /waste?eventId=` lists one event's entries in place of the dates. The assistant never calculates: for "40% of the chicken" it finds the event and passes `percent` with `eventId`; the server takes what was received for that event only (else what was ordered, never a shared order), rounds to 3 decimals in the base unit, shows the calculation on the card, calculates again at the confirm (`changed_since` if it differs) and stores the amount only. No base: `no_base_amount`, the assistant asks for the kilos. Dishes and preparations take an amount only.
