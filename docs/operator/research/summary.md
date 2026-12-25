# Summary — operator assistant research (branch `orch/run-1006`)

## Counts (from code, measured with `_count.js` in this folder)
- **Processes catalogued: 74** (`catalog.md`, IDs P01–P74, grouped A inventory/products, B recipes & dishes, C suppliers/ordering/receiving, D stock counts/areas/waste, E events/quotes/logistics/venues/equipment, F clients/requests/front desk/tables/conversations, G menus & menu design & menu import, H prep/month plan/dish analysis/diagnosis, J settings/team/taxonomy, K trash/restore, L the assistant itself).
- **Collections: 52** in `server/constants/collections.js:26-110`; **33** reachable through the generic `/api/v1/data/:type` API (`userData`, `ALL_USER_ENTITY_TYPES`); **46** have a Zod schema (`SCHEMA_BY_COLLECTION`, `shared/schemas/entities/index.ts:99-157`; the 53 files of `shared/schemas/entities/` also hold shared pieces: common, event-stage/logistics/dietary, business, ai-draft…) → `fields-reference.md`; plus the `businesses` document and `users`.
  - 12 soft-delete types (Trash): `suppliers, products, recipes, dishes, equipment, venues, menuEvents, menuDesigns, productionUnits, clients, knowledgeItems, menuImports`; the `/trash` page shows 9 of them.
  - 10 router-write types (the generic API answers 405 `USE_ROUTER`): `requests, bookings, invoices, diagnoses, stockCounts, goodsReceipts, stockMovements, wasteEntries, floorPlans, waitlistEntries`.
  - 11 writable types with **hard delete and no Trash**: `eventTemplates, taxonomyTerms, frontDeskProfiles, menuDishes, dishSalesMonths, dishSalesAliases, purchaseOrders, stockAreas, VERSION_HISTORY, activity_log, DICTIONARY_OVERRIDES`.
  - 7 cloneable (master-catalogue) types: `suppliers, products, recipes, dishes, equipment, venues, menuEvents`.
  - 15 owner-only types (`permissions.js:28`); 9 modules (`modules-pure.ts:7`); money paths listed for 13 types (`money-fields.ts`).
- **Route registrations in `server/routes/**`: 242**, of which 19 are the generic data API itself and ≈28 are platform-admin-only (admin, admin-learning, ai models, grants, engine settings, support admin, pdf-smoke), 14 auth, 7 public guest routes, ≈9 system (log, live, monitor, sim). That leaves ≈165 business routes; the ones a member triggers beyond plain CRUD are tabulated in `special-actions.md` (grouped in 10 sections, §1–§10).
- **Operator today:** 3 read tools (8 readable types) + 2 propose tools (2 writable types: suppliers, clients) + 1 confirm route (`ai-operator.schema.ts:5-7,98`).

## The answer to the user's example (details in `field-gaps-1008.md`)
The assistant "saved name and phone only" because: the strict write shape has five supplier fields (`ai-operator.schema.ts:104-110`) and the model is only told about those (`operator-write-tools.js:94-106`); `deliveryDays` (array of weekday numbers, **0 = Sunday … 6 = Saturday**, `supplier.schema.ts:15`) cannot even be expressed because proposals are `string → string` (`ai-operator.schema.ts:47`); and the confirm step forces `deliveryDays: []`, `minOrderMov: 0`, `leadTimeDays: 0` and spreads those defaults **after** the member's values (`operator-confirm.js:14-17,43`).

## Top 15 processes to automate first (chef / caterer value × safety), with what is missing
| # | Process (catalog ID) | Why it matters | Class | Missing today |
|---|---|---|---|---|
| 1 | Add / edit a supplier with its schedule (P18, P19) | the user's own failed example; ordering depends on days, lead time, cutoff, e-mail | S | list/number fields in proposal, 4 more fields, day resolver |
| 2 | Add a client and find a client by phone/name (P46, P47) | every event starts with a client; phone = identity | S | `clientType, companyName, tags` |
| 3 | Create an event (inquiry) from a phone call (P30) | the caterer's core intake | S | new write type, event schema skill, client link |
| 4 | Move an event through the stages + add a note (P32, P33 notes) | daily pipeline hygiene; one small route with clear rules | S | route wrapper + stage rules in skill |
| 5 | Edit an event's menu: guests, date, add/remove dishes (P31) | most frequent edit; needs real dish ids | S | read-modify-write of `sections`; confirm diff card |
| 6 | Add a product with unit, category, allergens, minimum stock (P01, P02) | catalogue upkeep; the Hebrew→key resolution is the hard part | S | taxonomy read tool + unit/category/allergen resolver |
| 7 | Update a supplier's price on a product / apply a price list (P04, P06) | prices drive every cost and quote | S-money (owner/consultant) | `editMoney` gate, preview table, VAT flag |
| 8 | Draft a recipe or dish from words (P11, P13) | saves the most typing; AI draft routes already exist | S | ingredient resolution to product ids, `nameSnapshot` |
| 9 | Prepare a purchase order for an event or low stock (P22) | turns menu into shopping; sending stays human (P23 = N) | S (draft) | `purchaseOrders` writes + supplier schedule check |
| 10 | Log waste (P28) | 10-second action, reversible by void, feeds stock | S | resolve item + unit + one of 9 reasons |
| 11 | Stock count draft from voice/text (P26 draft only) | long manual task; the AI extract route exists; finalize stays manual | S (draft) / N (finalize) | count write set; `areaId` |
| 12 | Receive goods against an open order (P24) | closes the loop order→stock; line-by-line confirm | N-ish (irreversible) | per-line confirm card |
| 13 | Answer "what do I have / owe / when is X" (reads: P29, P71, P43, P09) | zero-risk, high usage | R | on-hand/low-stock/stock read tools, event list by date |
| 14 | Client price quote draft (P35 create, not send) | quote ready in seconds; sending/e-mail stays human | S | owner-only; quote input schema |
| 15 | Prep sheets: tick done / set on-hand (P61, P62) | kitchen-floor use, tiny atomic writes | S | route wrappers |
Not on the list on purpose (class N): sending e-mail/WhatsApp (P23, P35 e-mail, P54), finalizing counts (P26), finishing events (P34), merging clients (P49), emptying Trash / permanent delete (P73), month close (P65), team and platform admin (P69, P72).

## Findings worth a ticket (found while reading, not asked)
1. `operator-confirm.js:43` — `{ ...fields, ...CREATE_DEFAULTS[type]() }`: defaults win over the member's values; harmless today (the three defaults are never member-given), a silent reset the day the write set grows.
2. `DELETE /api/v1/data/:type/bulk` does a **hard `deleteMany` for soft-delete types too** (`generic.js:1512`) — no Trash, and for suppliers it unlinks product prices without the memory a normal delete keeps (`:1515` vs `:1600-1602`). The UI adapter exposes `deleteBulk` (`src/app/core/services/http-storage.adapter.ts:105,210`). Check who calls it.
3. Client `notes`: schema 2000, assistant write cap 500 (`ai-operator.schema.ts:116` vs `client.schema.ts:86`).
4. A POST of a client whose phone exists answers **200 with the existing client** and writes nothing (`generic.js:716-718`); `confirm` maps it to `already_exists` (`operator-confirm.js:46`) — fine, but the same is not true for suppliers (no phone key; duplicate = name only).
5. `generic.js:815-827` demands `nameSnapshot` on linked ingredient lines only in PUT; a POST of a recipe passes the Zod schema without it (`nameSnapshot` optional, `common.schema.ts` `ingredientSchema`) — the later first edit then fails with 400. A skill must always send it.

## Open questions for the product owner
1. **Money**: may the assistant propose price changes (P04, P06, P22 prices, payments)? It needs `editMoney`, a preview and probably a bigger card; staff must never see money in a card (`hideMoneyFromStaff`).
2. **Proposal format**: widen `fields`/`before` from `string → string` to JSON values (numbers, arrays, nested rows such as `ingredients[]`, `sections[]`)? Needed for almost everything beyond suppliers/clients.
3. **One change per turn** (plan 1008 decision) — is a batch ("add these 12 products") wanted? The import routes (`product-import/apply`, `customer-import/*`) already take batches with their own previews.
4. **Taxonomy**: when the chef names a unit/category/allergen that has no key, may the assistant create the term (owner-only `editTaxonomy`), or must it stop? Units derive a key automatically (plan 930); the others ask for an English key in the UI.
5. **External sends** (purchase-order e-mail, quote e-mail, WhatsApp reply): never, or "prepare, then the member presses send"? Both exist in the UI; the assistant can only reach the second.
6. **Irreversible actions**: stock count finalize, goods receipt, event finish, month close, client merge, hard-delete types (11 listed above): excluded forever, or allowed with typed confirmation? (plan 1008 mentions "the typed-confirm rule" for deletes without defining it here.)
7. **Delete**: allow soft delete (12 types) by the assistant? Restore is one call; products/suppliers/clients have link rules.
8. **Staff**: owner-only types (15) can never be written by a staff member; should the assistant explain and offer to leave a note for the owner instead?
9. **Modules/pricing**: the switch is the env var `AI_OPERATOR` only (`operator.js:30-34`); does the assistant need a module key (`MODULE_KEYS`) and does an operator turn count against `aiMonthlyCalls` (default 300)? The usage row is `feature: 'operator_turn'` (`operator.js:47`); I did not trace whether it consumes the allowance.
10. **RAG corpus**: one document per process P-ID (this catalog is already cut that way), plus three shared documents — §0 rules, the dictionary/taxonomy tables, the route table. The business's own data (names, taxonomy terms, units) must come from tools at run time, not from the corpus. Do you want the corpus generated from code at build time (the field tables are already generated by `_gen-fields.js`) so it cannot drift from the schemas?
11. **Logging/audit**: plan 1008 has no activity-log entry for assistant writes ("the default `activity-log-on-write` is not on"); with many more write types, is "who changed this — the assistant on behalf of X" needed (the data API stamps `createdBy` = the member only)?
12. **Language**: the assistant answers in the user's language but must write stored text exactly as typed and keys in canonical form; Arabic/Russian/English users (client `language` enum `he|en|ar|ru`) are possible — is Hebrew-only enough for the first skills?

## What I did NOT read in depth (be careful before relying on it)
`server/routes/auth.js`, `admin.js`, `public.js`, `support.js`, `diag.js` bodies, `server/services/frontdesk-*.js` (the guest bot), `src/app` forms for recipes, events and venues (field behaviour was taken from the shared Zod schemas, route code and dictionary, not from templates), `docs/brain/*` except the invariants header, and the menu-design/PDF services. Button texts quoted in `catalog.md` are only those found in `dictionary.json`; other UI labels are described, not quoted. Status of unit tests/builds: nothing was run (read-only research).

## Files
- `catalog.md` — 74 processes + the shared rules (§0).
- `special-actions.md` — every non-CRUD route with method/path, effect, role/module, reversibility, risk class.
- `field-gaps-1008.md` — suppliers and clients: every schema field vs plan 1008, how delivery days are stored, the smallest change.
- `fields-reference.md` — generated field tables of 46 collections (also `_gen-fields.js` to regenerate, `_fields.md` the raw output).
- `summary.md` — this file. Scratch helpers: `_routes.txt`, `_count.js`, `_dict.js`, `_dict2.js`, `_hdr.md`, `_patch.js`.
