---
id: "P28"
title: "Log waste"
area: "D Stock counts, movements, storage areas, waste"
actions: ["D1"]
entities: ["wasteEntries","stockMovements"]
routes: ["/inventory/waste","POST /api/v1/waste","POST /waste/:id/void","GET /waste?from=&to="]
risk: "S"
skill: "waste"
---
# P28 Log waste
- UI: `/inventory/waste` (WasteComponent). Data: `POST /api/v1/waste` (`waste.js:71`), `POST /waste/:id/void`, `GET /waste?from=&to=`. Fields (`waste-input.schema.ts`): `kind` (`product|prep|dish`), `itemId`, `quantity` (>0, ≤100000), `unit`, `reason` ∈ `expired, spoiled, overproduction, prep_trim, dropped, returned, staff_meal, comp, other` (Hebrew `waste_reason_*`: פג תוקף, התקלקל, ייצור עודף, גזרים והסרות בהכנה, נפל או נשפך, הוחזר על ידי אורח, ארוחת צוות, על חשבון הבית, אחר), `station?`, `note?≤200`, `wastedAt?`. A product entry subtracts stock (kind `waste`); void adds it back. A repeated JSON key in the body is refused (`waste.js:40-60`). Risk `S`. Skill: resolve the item (product/prep/dish), unit, reason from the nine keys. Assistant (plan 1027): `propose_action` D1 makes the card, one step per item; the confirm calls `POST /api/v1/waste` once per step. There is no undo from the chat: the entry is cancelled on the page.
