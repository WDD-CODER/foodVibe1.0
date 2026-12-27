---
id: "P26"
title: "Count the stock"
area: "D Stock counts, movements, storage areas, waste"
actions: ["D2","D3"]
entities: ["stockCounts","stockMovements"]
routes: ["/inventory/count","POST /api/v1/stock/counts","PUT /stock/counts/:id","POST /stock/counts/:id/finalize","POST /ai/stock/extract","POST /ai/voice/transcribe"]
risk: "S"
skill: null
---
# P26 Count the stock (draft → final)
- UI: `/inventory/count` (StockCountComponent; area picker; typed, voice or text input; the finalize button). Data: `POST /api/v1/stock/counts` (draft), `PUT /stock/counts/:id` (draft only), `POST /stock/counts/:id/finalize` — see `special-actions.md` §3. AI helpers: `POST /ai/stock/extract` (text→lines), `POST /ai/voice/transcribe`.
- Fields (`stock-count-input.schema.ts`): `countedAt` (ms), `source` (`manual|voice|text`), `draftIds?`, `note?≤500`, `areaId?`, `lines[≤2000]` of `{productId, quantity 0..1,000,000, unit}`; the server computes `baseQuantity` through `toBase` (units must convert to the product's base unit, else 400) and `value`/`totalValue` (money, owner only) on finalize.
- Rules: finalize writes adjustment movements = counted − expected on-hand (`count_adjustment`) and cannot be undone; a final count cannot be edited or deleted (no delete route). Risk: draft `S`; finalize `N`. Skill: build the draft from the chef's words, resolve each product/unit, read the lines back, never finalize without the member explicitly asking to close the count.
