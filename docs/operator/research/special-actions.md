# Special (non-CRUD) actions — every route a user triggers besides plain `/api/v1/data/:type` create/read/update/delete

Branch `orch/run-1006` (`C:\coding projects\Cursor\foodVibe1.0-wt-1`). Mount points: `server/app.js:225-295`. Route lines come from `server/routes/*.js`. "Rev." = reversible by the user in the app. **Assistant risk class** (used everywhere in this folder): `R` read · `S` safe-write (reversible, confirm card) · `D` soft-delete (goes to Trash, restorable ≤30 days) · `N` never (irreversible, sends something outside, spends money/AI quota, or platform-admin).

Limits worth knowing: all `/data` writes share `dataWriteLimiter` = 300 writes / 15 min (`server/routes/product-import.js:2-3` comment, `server/middleware/write-limit.js`); AI routes have `aiLimiter` (shared) and the operator has its own 60 / 15 min (`server/routes/ai/operator.js:36-41`).

## 1. The generic data API's own special routes (`server/routes/generic.js`, mounted `/api/v1/data`)

| Method + path | What it does | Who / gate | Rev.? | Class |
|---|---|---|---|---|
| `GET /:type` (`:321`) | list of the caller's live docs (master ∪ own for `taxonomyTerms`; anonymous caller reads `__master__`); `?limit` ≤20000, `?skip`, `filterEntityType/Id` | any signed-in member; staff get `STAFF_READ_FIELDS` projection + money hidden (`:176-183`) | n/a | R |
| `GET /:type/search?q=&limit=` (`:393`) | prefix match on `nameHebrew`, only `products, recipes, dishes` (`SEARCHABLE_ENTITY_TYPES`), ≤50 rows | member | n/a | R |
| `GET /:type/count?filter=lowStock\|unapproved` (`:427`) | counts; `lowStock` only products with `minStockLevel>0`; `unapproved` only recipes/dishes with `isApproved≠true` | member | n/a | R |
| `GET /:type/trash` (`:473`) | caller's trash (also runs the 30-day purge first) | soft-delete types only (`requireSoftDelete`, `:120`); staff see only items they created and no owner-only type (`trashOwnerFilter`, `:240-246`) | n/a | R |
| `PUT /:type/:id/restore` (`:551`) | un-trash one doc (unsets `deletedAt/deletedBy`). Products: 409 `PRODUCT_NAME_TAKEN` if a live product has the name; clients: 409 `PHONE_TAKEN`, 409 `CLIENT_MERGED`; events: refresh client counters; product restore re-links recipe lines (`relinkProductLines`), supplier restore re-links prices (`relinkSupplier`) (`:578-587`) | same `delete` right as the original delete (`authorizeDelete`, `:556`) | n/a (it IS the undo) | S |
| `PUT /:type/trash/restore-all` (`:488`) | restores every item of the caller's trash for a type; products/clients with a clash stay in Trash and are returned in `skipped` | owner/consultant: all; staff: own items | yes (delete again) | S |
| `DELETE /:type/:id` (`:1554`) | **soft** delete for the 12 soft-delete types (stamps `deletedAt/deletedBy`); hard delete for the others. Products: 409 "used in recipes" unless `?removeFromRecipes=true` (then lines are unlinked and remembered, `delete-links.js`); clients: 409 `CLIENT_IN_USE` while live events use them; suppliers: prices are pulled from products and remembered (`:1600-1602`); taxonomy terms: 409 while any doc still uses the key (`:1605-1609`); closed `dishSalesMonths`: 409 `MONTH_CLOSED` | `assertCan delete` (`:1567`) | soft types yes (Trash); hard types NO | D for soft types, **N for hard types** (`eventTemplates, frontDeskProfiles, purchaseOrders, menuDishes, dishSalesMonths, dishSalesAliases, stockAreas, taxonomyTerms, VERSION_HISTORY…`) |
| `DELETE /:type/:id?permanent=true` (`:1558,1614`) | removes for good (also from Trash): master clones shrink to a stub so sync never re-clones them (`purge-deleted.js:44-52`), everything else is `deleteOne` | same delete right | **NO** | N |
| `DELETE /:type/trash` (`:1532`) | "empty the trash" — disposes every trashed doc of the type | owner/consultant: all; staff: own | **NO** | N |
| `DELETE /:type/bulk` body `{ids}` (`:1483`) | **hard `deleteMany`** of the ids, even for soft-delete types (no Trash); for `suppliers` also unlinks product prices WITHOUT memory (`:1512-1515`); taxonomy terms blocked while used (`:1501-1507`) | every doc must pass `authorizeDelete` or nothing is deleted | **NO** | N |
| `PUT /:type/:id/convert` (`:791`) | preparation ⇄ dish: moves the doc to the other collection with the same `_id`; events that use it follow in the same request (`utils/recipe-convert.js`); only `recipes`/`dishes`; no-op `{converted:false}` if already converted | needs `delete` on the source and `create` on the target (`:802-803`) | yes, convert back | S |
| `PUT /:type/:id/push-to-master` (`:1150`) | publishes the caller's copy to the shared `__master__` catalogue for EVERY business (recipes, dishes, products, suppliers, equipment, recursive through ingredients and supplier ids) | `requirePlatformAdmin` | no | N |
| `PUT /:type/:id/delete-from-master` (`:1255`) | soft-deletes the master copy and (suppliers) purges it everywhere | platform admin | no | N |
| `PUT /:type/:id/purge-ingredient-everywhere` (`:1313`) | strips a product's ingredient line out of every other business's recipes/dishes | platform admin | no | N |
| `PUT /:type` (whole collection) (`:1421`) | only `VERSION_HISTORY`; needs `X-Confirm-Replace: true`; owner only (`editSettings`) | owner | no | N |
| `GET/PUT /DICTIONARY_OVERRIDES/global` (`:458,766`) | the shared Hebrew-label override layer; PUT is platform admin | admin | no | N |
| `POST /:type` for `requests, bookings, invoices, diagnoses, stockCounts, goodsReceipts, stockMovements, wasteEntries, floorPlans, waitlistEntries` | answers **405 `USE_ROUTER`** (`generic.js:88-93`, `ROUTER_WRITE_TYPES` from `collections.js`) — these have their own routers below | — | — | — |

## 2. Inventory, prices, invoices

| Method + path | What it does | Role / module | Rev.? | Class |
|---|---|---|---|---|
| `POST /api/v1/product-import/apply` (`product-import.js:90`) | applies a supplier price list or invoice in ONE request: creates missing products, adds/updates the supplier's price (`sources[]`) of matched ones, writes `priceHistory` rows and an `invoices` doc; reasons `same_price/no_price/invalid/duplicate/unit_mismatch/unit_pending`; VAT taken off when `invoice.vatIncluded` (plan 950); credit notes write no price | `editMoney` = owner/consultant (`:90-92`); limit 10 / 15 min (`:71`) | partly: product prices can be edited back, history rows stay; created products can be trashed | S (but money) — needs a preview card |
| `POST /api/v1/product-import/resolve` (`:436`) | resolves printed names to products/units for the import preview (no write) | `editMoney` | n/a | R |
| `GET /api/v1/product-import/price-rises` (`:459`) | price rises ≥ `priceRiseAlertPct` since last invoice | `editMoney` | n/a | R |
| `GET /api/v1/price-history?productId=` (`price-history.js:19`) | the price history of one product (plan 856) | `editMoney` | n/a | R |
| `POST /api/v1/customer-import/suppliers` (`customer-import.js:59`) | bulk-creates suppliers from a customer's file rows `{name, contactPerson?, phone?, taxId?, minOrderMov?, leadTimeDays?}`; skips duplicates by normalised name; `deliveryDays` always `[]` (`:84`) | `editMoney` (`:42`), owner/consultant | created suppliers can be trashed | S |
| `POST /api/v1/customer-import/clients` (`:107`) | bulk-creates clients from file rows | `editMoney` + module `events` or `frontdesk` | trashable | S |
| `POST /api/v1/ai/parse-price-list` (`ai.js:631`) | pasted price list text → rows (Gemini) | `editMoney` (owner/consultant); AI quota | n/a (reads only) | R/AI |
| `POST /api/v1/ai/parse-receipt-photo` (`ai.js:703`) | receipt photo → rows | `editMoney` (`:704`); AI quota | n/a | R/AI |
| `POST /api/v1/ai/match-product-names` (`ai.js:819`) | printed names → candidate products | member; `aiLimiter` | n/a | R/AI |
| `POST /api/v1/ai/invoices/read` (`ai/invoices.js:41`) | one invoice image/PDF → header, supplier suggestion, checked rows; counts against the monthly **invoice-scan** allowance (`aiMonthlyScans`, `business.schema.ts`) | member; AI + scan quota | n/a (reads only; `aiDrafts` row written) | R/AI (costs a scan) |
| `POST /api/v1/files` (`files.js:31`) | keeps an uploaded source file (price list, menu photo, product/recipe photo, voice) in Cloudinary, returns `{fileId}`; never blocks | member; upload limiter | no | S (storage) |
| `GET /api/v1/files/:id`, `/:id/access` (`files.js:56,67`) | opens/previews a stored file; money files need `editMoney` (`:77`) | member | n/a | R |

## 3. Stock counts, movements, waste

| Method + path | What it does | Role / module | Rev.? | Class |
|---|---|---|---|---|
| `POST /api/v1/stock/counts` (`stock.js:149`) | creates a **draft** count `{countedAt, source?, draftIds?, note?, areaId?, lines:[{productId, quantity, unit}]}`; server converts each line to the product's base unit (`baseQuantity`, `toBase`), checks the area's products (`areaOf`) | `create` on `stockCounts` (any member); no module | yes (edit while draft) — but a draft cannot be deleted (no delete route) | S |
| `PUT /api/v1/stock/counts/:id` (`:180`) | replaces a **draft**'s lines/date/note/area; 409 `COUNT_FINAL` once final | `edit` | yes while draft | S |
| `POST /api/v1/stock/counts/:id/finalize` (`:227`) | **one-way**: status `final`, `finalAt/finalBy`, values each line at the cheapest supplier price (`totalValue`, `unpricedLines`, owner-visible), and writes **stock-movement adjustments** (kind `count_adjustment`) = counted − expected (`adjustmentsForCount`, `stock-ledger.js`); confirms the AI drafts it came from; 400 `EMPTY_COUNT` | `edit` | **NO** (no un-finalize, no delete) | N for an assistant without an explicit "close the count" confirm; S-with-strong-confirm at most |
| `GET /api/v1/stock/counts?status=&limit=` (`:270`), `GET /stock/on-hand` (`:294`), `GET /stock/movements?productId=&limit=` (`:304`) | list counts; on-hand per product from the ledger; ledger rows newest first | member (money hidden unless `editMoney`, `seenBy`, `:114`) | n/a | R |
| `POST /api/v1/ai/stock/extract` (`ai/stock.js:27`) | spoken/typed count text → draft lines; never writes a count | member; AI quota | n/a | R/AI |
| `POST /api/v1/ai/voice/transcribe` (`ai/voice.js:30`) | one short recording → text; keeps the recording (retention 730 d, `jobs/retention.js:12`) | member; AI quota | n/a | R/AI |
| `POST /api/v1/waste` (`waste.js:71`) | logs waste `{kind: product\|prep\|dish, itemId, quantity>0 ≤100000, unit, reason, station?, note?, wastedAt?}`; a PRODUCT entry also writes a negative `stockMovements` row (kind `waste`) | any member (`create`); no module | yes — `void` | S |
| `POST /api/v1/waste/:id/void` (`:125`) | cancels a waste entry and puts the amount back into the ledger (positive movement) | creator, owner, consultant | one-way (a voided entry stays voided) | S |
| `GET /api/v1/waste?from=&to=` (`:156`) | entries in a time range | member | n/a | R |

## 4. Suppliers' orders, receiving

| Method + path | What it does | Role / module | Rev.? | Class |
|---|---|---|---|---|
| `POST /api/v1/data/purchaseOrders` / `PUT /…/:id` | the saved order to a supplier: plain generic CRUD (owner and staff; money fields `expectedTotal`, `lines[].expectedPrice` hidden from staff) — **hard delete** (`collections.js:77-78`) | member | delete: no | S create/update, N delete |
| `POST /api/v1/purchase-orders/:id/send-email` (`purchase-orders.js:88`) | **mails the order to the supplier's saved e-mail** (never an address from the request), marks it `sent`, `sentAt`, `sentVia:'email'`, `sentLines` snapshot, `sendCount+1`; mail carries no prices; 422 `SUPPLIER_NO_EMAIL`, 429 `TOO_SOON` (same order gap), 10 sends / 15 min per user | `edit` on the order | **NO — an e-mail leaves the system** | N (needs an explicit send confirm, even then) |
| `POST /api/v1/receiving` (`receiving.js:59`) | "goods arrived": body `{orderId, lines:[{lineIndex, receivedQty, rejectedQty?, substituteName?, note?, paidPrice?}], note?, closeOrder?}`; server derives each line's `outcome` (`ok/short/not_delivered/over/damaged/substitute`), order status (`partially_received` or `received`), the owner-only credit `creditDue`, and **adds stock** (`stockMovements` kind `receipt`) | any member may save quantities; prices/credit need `editMoney` (`:67-69`); order must be `sent` or `partially_received` (`RECEIVABLE`, `:25`) | **NO** (no edit/delete of a receipt; the receipt is rolled back only if the stock write fails, `:114-125`) | N for an assistant w/o per-line confirm |
| `GET /api/v1/receiving/orders/:orderId` (`:160`) | order + its receipts | member (money stripped for non-owners) | n/a | R |
| `POST /api/v1/receiving/:id/credit-received` (`:176`) | marks the supplier's credit as received; one way; 409 `NO_OPEN_CREDIT` | `editMoney` | NO | N |

## 5. Events, quotes, prep, logistics

| Method + path | What it does | Role / module | Rev.? | Class |
|---|---|---|---|---|
| `PUT /api/v1/events/:id/stage` `{stage, reason?, reasonText?, planSnapshot?}` (`events.js:64`) | the only way to move an event's pipeline stage (`inquiry → quote_sent → deposit_paid → ordering → execution → post_production`, `not_closed` only from `inquiry`/`quote_sent` with a reason `price|date_taken|no_reply|other`); `deposit_paid`+ needs `eventDate` (400 `DATE_REQUIRED`); `finished` only through `/finish` (400 `USE_FINISH`); entering `ordering` stores and `execution` freezes the plan snapshot (`event-stage.ts` `snapshotActionOnStage`); history row stamped | `changeStage` = owner/consultant or the event's creator (`permissions.js:70`); module `events` | stage can be moved again (except out of `finished`) | S |
| `POST /api/v1/events/:id/notes`, `PUT/DELETE /:id/notes/:noteId` (`:97,137,161`) | event note log; edit/delete by the author only | module `events`; `addNote` any member | delete is hard | S add, N delete |
| `PUT /api/v1/events/:id/closing` `{closing}` (`:199`) | supplier rows (planned/actualPaid/arrived/hasInvoice/photos), purchases, actual costs and revenue | amounts: `editMoney`; arrival ticks/photos: `markArrival` (staff too) | editable until finished | S (money) |
| `POST /api/v1/events/:id/finish` (`:227`) | closes the event for good → stage `finished`, locks edits (409 `EVENT_FINISHED`) | owner (`editMoney`) | only owner can `reopen` | N for an assistant (owner decision) |
| `POST /api/v1/events/:id/reopen` (`:250`) | finished → back (owner) | `editMoney` | n/a | S |
| `POST /api/v1/events/:id/refresh-plan` `{planSnapshot}` (`:278`) | replaces the planning snapshot (keeps `frozenAt`) | `editMoney` | yes | S |
| `PUT /api/v1/events/:id/logistics` (`:303`) | answers of the intake / site-visit checklist, hidden questions, `environmentType`, `meetingAt/With`, `phaseDone` | `editLogistics` = owner; module `event_logistics` | editable | S |
| `PUT /api/v1/events/:id/loading` `{key, loaded}` (`:361`) | tick a loading-list row (atomic) | any member; module `event_logistics`; not on a finished event | yes | S |
| `PUT /api/v1/events/:id/returns` `{key,label,planned,returned,missing,broken,lossCost?}` (`:402`) | what came back; all-zero removes the row; a `lossCost` change needs `editMoney` | any member | yes | S |
| `PUT /api/v1/events/:id/shopping` (`:457`) | shopping-trip ticks / manual items | any member | yes | S |
| `PUT /api/v1/events/:id/dietary` `{needs:[…]}` (`:536`) | replaces guests' dietary needs (health data; log keeps counts only) | `edit` on the event; not a consultant | yes | S |
| `GET/POST /api/v1/events/:id/quotes` (`event-quotes.js:92,109`) | list / create a numbered, immutable **client price quote** snapshot with its own 32-char link token | owner only (`editMoney`) | a quote can be withdrawn, not deleted | S |
| `POST /api/v1/events/:id/quotes/:qid/email` `{to}` (`:127`) | **e-mails the quote to a client**; first send moves an inquiry to `quote_sent` (`:71`) | owner | **NO** (external send) | N |
| `POST /api/v1/events/:id/quotes/:qid/sent` `{via:'whatsapp'\|'link'}` (`:155`) | records that the owner sent it by WhatsApp/link himself | owner | n/a | S |
| `POST /api/v1/events/:id/quotes/:qid/withdraw` (`:172`) | invalidates the link | owner | no | S |
| `GET /q/:token` (+ PDF) (`event-quotes.js` pageRouter, `app.js:291`) | the client's public quote page; guarded only by the token | public | n/a | — |
| `PUT /api/v1/prep-sheets/event/:eventId` (`prep-sheets.js:146`) | saves the live prep sheet snapshot of an event (lines by station); returns `{changed, removed, added}` against the previous | module `events`; `create` | yes | S |
| `PUT /api/v1/prep-sheets/:id/lines/done` `{key, done}` (`:201`); `DELETE /prep-sheets/:id` (`:236`) | tick a line; delete a sheet (owner, consultant or its creator; hard) | module `events` | delete no | S / N |
| `GET /api/v1/prep-sheets`, `/event/:eventId` | read | | | R |
| `PUT /api/v1/daily-prep/:date` `{lines}` (`daily-prep.js:164`); `PUT /:id/lines/on-hand` (`:228`); `PUT /:id/lines/done` (`:263`); `DELETE /:id` (`:289`); `GET /?date=` (`:134`) | the restaurant's daily prep sheet built from the pars; set on-hand per line (recomputes `make`); tick done | module `dish_analysis` | delete no | S / N |
| `POST /api/v1/ai/logistics/extract` (`ai/logistics.js:58`), `POST /extract/:draftId/confirm` (`:169`) | site-visit notes → checklist draft; never writes the event; confirm only scores the draft | `event_logistics`; AI quota | n/a | R/AI |

## 6. Front desk, requests, bookings, tables, conversations

| Method + path | What it does | Role / module | Rev.? | Class |
|---|---|---|---|---|
| `POST /api/v1/requests` `{kind, clientId? \| guestName+guestPhone, wanted, answers?}` (`requests.js:374`) | a member types a phone request; 409 `NO_PROFILE` without a front-desk profile | `manageRequests` (any member); module `frontdesk` | statuses can move | S |
| `PUT /api/v1/requests/:id/status` `{status, note?}` (`:410`), `PUT /:id/wanted` (`:435`) | move along `MOVES` (`new→qualified/needs_info/cancelled…`); edit what the guest wants while open | any member | partly (decided statuses are final: `BAD_STATUS`/`ALREADY_DECIDED`) | S |
| `POST /api/v1/requests/:id/approve` `{wanted?, note?}` (`:213`) | ONE call: claims the request, **creates a booking (table/tasting/consultation) or a `menuEvents` inquiry**, updates the client, writes the decision log; 409 `NO_TABLE` with alternatives | any member | **NO** (a booking can be cancelled; the event trashed) | S-with-confirm |
| `POST /api/v1/requests/:id/decline` `{reason, text?}` (`:343`) | declines (`full|out_of_area|below_minimum|date_taken|other`) | any member | NO (decided is final) | N/S-strong |
| `POST /api/v1/bookings` (`bookings.js:86`), `POST /bookings/walk-in` (`:128`), `PUT /:id/tables` (`:149`), `PUT /:id/when` (`:194`), `PUT /:id/status` (`:260`), `GET /availability` (`:68`), `GET /day` (`:230`) | table bookings through the table engine (checks tables, areas, turn times, holds); statuses `confirmed → seated → finished`, `no_show`, `cancelled` | `manageRequests`; picking tables needs `editFrontDesk` (owner); modules `frontdesk` + `tables` (except `/when` and `/status`) | cancel is a status, no delete | S |
| `GET/PUT /api/v1/floor-plan` (`floor-plan.js:49,60`), `PUT /confirm-mode` (`:110`) | the one floor plan (areas, tables, joins) replaced whole; 409 `TABLE_IN_USE` if bookings hold removed tables; `confirmMode auto|manual` | read: `manageRequests`; write: `editFrontDesk` (owner); module `tables` | replace again | S |
| `GET/POST /api/v1/waitlist` (`waitlist.js:90,103`), `PUT /:id/notify` `/left` `/seat` (`:125,154,168`) | waiting list; `seat` claims the entry then creates a walk-in booking | `manageRequests`; modules | statuses one-way | S |
| `GET /api/v1/conversations`, `/:id/messages` (`conversations.js:59,78`) | read guests' chats | `manageConversations` (any member), module `frontdesk` | n/a | R |
| `POST /api/v1/conversations/:id/messages` (`:125`) | **sends a real message to the guest** (WhatsApp text or template) through `sendOut`; takes the chat over from the bot | any member | **NO (external send)** | N |
| `PUT /api/v1/conversations/:id/takeover` `/release` `/close` (`:186-197`) | bot ⇄ human, close | any member | close is final | S/N |
| `POST /api/v1/ai/frontdesk/suggest` (`ai/frontdesk.js:99`), `POST /fix` (`:131`) | AI reply suggestion / fix for the inbox; drafts only | module `frontdesk`; AI quota | n/a | R/AI |
| `PUT /api/v1/knowledge/approve` `{ids}` (`knowledge.js:19`) | bulk-approves draft knowledge items (`status: draft → approved`) | `edit`, module `frontdesk` | edit back | S |
| `POST /api/v1/ai/knowledge-import` (`ai.js:1807`) | pasted/uploaded text → draft knowledge items | module `frontdesk`; AI quota | n/a | R/AI |
| `POST /api/v1/clients/:id/merge` `{intoId}` (`clients.js:77`) | folds a duplicate client into another: re-keys every collection that points at it, sums counters, stamps `mergedInto` | `edit` both clients | **NO** — "a merged client never comes back" (`generic.js:514,564`) | N |
| `PUT /api/v1/clients/:id/do-not-contact` `{on, reason?}` (`clients.js:124`) | sets/clears the R-02 flag (the assistant must stop contacting him) | `manageRequests` to set; `edit` to clear | yes | S |
| `PUT /api/v1/business/front-desk/assistant-level` `{level:0\|1}` (`business.js:249`), `PUT /front-desk/status` `{status:'active'\|'draft'}` (`:285`), `POST /front-desk-intake` (`:319`) | owner switches the front-desk bot and the public booking page on/off; the whole onboarding form in one save | `editFrontDesk` (owner) | switchable | N for the assistant (turns a customer-facing bot on) |
| Public: `GET /api/v1/public/:slug`, `/availability`, `POST /:slug/requests`, `GET/POST /:slug/requests/:token[/cancel\|/confirm]` (`public.js:188-413`) | the guest's booking page (no login) | public | — | — (guests' door, not a member action) |
| `POST /api/v1/sim/inbound`, `/clock`, `DELETE /sim/test-data` (`sim.js:40,66,97`) | simulator for the front-desk assistant (test data only) | owner or platform admin | test data | N |

## 7. Recipes, menus, AI creation

| Method + path | What it does | Role / module | Rev.? | Class |
|---|---|---|---|---|
| `POST /api/v1/ai/generate` `{prompt}` (`ai.js:478`) | text → recipe draft; saves nothing | `ai_create`; AI quota | n/a | R/AI |
| `POST /ai/parse-text` (`:560`), `/ai/generate-from-image` (`:1540`), `/ai/generate-from-url` (`:1689`; fetches the URL server-side with an SSRF guard, `:43-127`) | recipe from text/photo/URL | `ai_create` | n/a | R/AI |
| `POST /ai/patch-recipe` (`:929`), `/ai/generate-menu` (`:1162`), `/ai/patch-menu` (`:1265`), `/ai/generate-product` (`:1393`), `/ai/patch-product` (`:1483`), `/ai/generate-product-from-image` (`:1589`) | sparse patches / drafts for a recipe, a menu, a product; nothing is saved | `ai_create` | n/a | R/AI |
| `POST /ai/shots` (`:1889`), `/ai/shots/confirm` (`:1927`), `/ai/save-menu-shot` (`:1959`) | stores accepted examples for few-shot prompts (learning data; plan 600/618) | `ai_create` | n/a | S (silent bookkeeping) |
| `POST /api/v1/ai/menu-import/dishes` (`ai/menu-import.js:44`) | menu photo or text → the dishes printed on it (≤40 rows); never saves; the page drafts each chosen dish through `/ai/generate` | `ai_create` | n/a | R/AI |
| `POST /api/v1/ai/menu-design/refine` (`ai/menu-design.js:65`), `/from-image` (`:120`), `/from-words` (`:144`) | menu designer AI (design JSON; `from-words` can make up to two empty menu pictures — **image generation cost**) | module `menu_design`; AI quota | n/a (nothing stored but usage rows) | R/AI (picture routes = cost) |
| `PUT /api/v1/business/menu-design-default` `{designId}` (`business.js:178`) | which design menus wear by default (id or `'base'`) | `editSettings` (owner), module `menu_design` | yes | S |
| `GET /api/v1/menu-design/pdf-smoke` (`menu-design.js:17`) | PDF engine smoke test | platform admin | — | N |

## 8. Dish analysis, monthly plan, reports (money, owner/consultant)

| Method + path | What it does | Role / module | Rev.? | Class |
|---|---|---|---|---|
| `POST /api/v1/sales-days/import` (`sales-days.js:95`) | POS sales file rows → `dishSalesDays` (+ `dishSalesAliases` hits, `skipped` names) | `editMoney`, module `dish_analysis`, `importLimiter` | rows can be overwritten for that date | S (money, preview) |
| `GET /sales-days/usage` (`:52`), `GET /sales-days?month=` (`:197`), `GET /sales-days/month-totals?month=` (`:209`) | read | module `dish_analysis` | | R |
| `POST /api/v1/month-plans` `{month}` (`month-plans.js:70`) | opens a month (targets + VAT copied from business settings) | `editMoney`, module `monthly_plan` | no delete route | S |
| `PUT /api/v1/month-plans/:month` (`:110`) | sets only the named paths (targets, revenue, fixed costs, labour, purchases) | same | yes while open | S |
| `GET /month-plans`, `/:month`, `/:month/invoice-purchases` (`:47,57,154`) | read | same | | R |
| `POST /api/v1/month-plans/:month/invoice-lines/close` (`:172`) | the owner confirms the price of ONE flagged invoice line `{invoiceId, line}` so the month counts it (plan 924) | same | edit later | S |
| `POST /api/v1/month-plans/:month/close` `{dishes?}` (`:225`) | **freezes** the month AND its dish-sales month (`closedAt`, `frozen` snapshot of prices/costs); a closed month rejects edits (409 `MONTH_CLOSED`) | same | reopen with a reason | S-strong |
| `POST /api/v1/month-plans/:month/reopen` `{reason}` (`:293`) | thaws it, reason kept in `history` | same | — | S |
| `POST /api/v1/notifications/menu-cost` (`notifications.js:54`), `POST /read-all`, `/:id/read`, `GET /` | dish-cost notifications | `editMoney` + `dish_analysis` for the first | | S |
| `GET /api/v1/stats/business`, `/stats/report`, `/stats/frontdesk` (`stats.js:25,55,74`) | dashboard numbers; report page | member (frontdesk module for the last) | | R |
| `POST /api/v1/diag` (`diag.js:53`), `PUT /:id/menu` `/invoices` `/status` (`:107,137,157`), `GET /:id/data` (`:172`), `POST /api/v1/ai/diag/menu` (`ai/diag.js:35`) | the consultant's diagnosis of a client's menu (module `consultant_diag` on the consultant's HOME business) | consultant | | S |

## 9. Settings, team, access, platform

| Method + path | What it does | Role | Rev.? | Class |
|---|---|---|---|---|
| `GET /api/v1/business` (`business.js:50`) | the business doc with settings defaults filled in | any member | | R |
| `PUT /api/v1/business/settings` (`:69`) | profit target, safety margin, overrun threshold, price-rise alert %, VAT rate, dealer type, month targets, delivery commissions, labour role rates | `editSettings` (owner only; consultant denied) | yes | S-strong (changes every cost/price calc) |
| `PUT /business/name` (`:101`), `/kind` (`:120`), `/staff-visible-stages` (`:140`), `/logistics-hidden` (`:159`), `/baseline` (`:204`) | rename; business kind; which stages staff may see; hidden logistics questions; opening baseline | owner | yes | S |
| `GET /business/setup-status` (`:407`), `GET /business/usage-report` (`:612`) | read | owner | | R |
| `GET /business/team` (`:447`), `POST /team` (`:462`), `PUT /team/:userId/password` (`:510`), `GET/POST /team/invites` (`:538,547`), `POST /team/invites/:id/resend` (`:563`), `DELETE /team/invites/:id` (`:577`), `DELETE /team/:userId` (`:589`) | create a staff account with a (client-hashed) password, set a staff password, invite by link, remove a member | owner (`manageTeam`; consultant denied) | removing a member: no | N |
| `POST /api/v1/auth/*` (`auth.js`): signup, login, refresh, logout, forgot/reset password, accept-terms, change-own-password, switch-business, invite accept, guest | account/session management | public or own | | N |
| `GET/POST/DELETE /api/v1/access/grants` (`access.js:47,84,102`), `GET /access/businesses` (`:32`) | give / withdraw a consultant's access to a business (grant is platform-admin-only: `requirePlatformAdmin`) | platform admin grants; the owner (`manageTeam`) or a platform admin revokes (`access.js:84-92`) | | N |
| `/api/v1/admin/*` (`admin.js`, `admin-learning.js`) | users, AI allowance, image-AI switch, reset links, delete user, business modules/plan/internal/front-desk/platform, taxonomy, AI usage, AI shots promote/delete | **platform admin only** | no | N |
| `GET/PUT/DELETE /api/v1/ai/models` (`ai.js:211-227`), `PUT /api/v1/assistant-runs/engine-settings` (`assistant-runs.js:92`) | model list / assistant engine settings | platform admin | | N |
| `GET /api/v1/ai/usage` (`ai.js:155`) | the member's AI allowance | member | | R |
| `GET /api/v1/geocode/reverse` (`geocode.js:57`) | lat/lng → address via OpenStreetMap (venue "use my location") | member | | R |
| `POST /api/v1/support/reports` (`support.js:60`) | sends a support/bug report | member | | S |
| `POST /api/v1/log` (`log.js:32`), `POST /api/v1/live/ticket`, `GET /api/v1/live` (`live.js:19,26`), `GET /api/v1/monitor/errors` (`monitor.js:41`) | client log ingest, server-sent-events stream of writes, error monitor | system | | — |

## 10. The operator assistant's own routes (`server/routes/ai/operator.js`)

| Method + path | What it does | Notes |
|---|---|---|
| `POST /api/v1/ai/operator/turn` (`:52`) | one chat turn: up to 4 tool rounds (`OPERATOR_TOOL_ROUNDS`, `ai-operator.schema.ts:11`), tools `find_items`, `get_item`, `count_items` (read, via the app's own API as the caller, `operator-api.js:1-5`) and `propose_create_item`, `propose_update_item` (prepare only) | enabled only if `AI_OPERATOR=1` in production (`operator.js:30-34`); needs `GEMINI_API_KEY`; its own limiter 60/15 min; usage logged as feature `operator_turn` |
| `POST /api/v1/ai/operator/confirm` (`:86`) | writes one confirmed proposal through `POST|PUT /api/v1/data/:type` as the caller (`operator-write-api.js`), no model call; errors `module_off, forbidden, not_found, changed_since, already_exists, invalid, unavailable` (`ai-operator.schema.ts:75-77`) | only suppliers and clients today (`OPERATOR_WRITE_TYPES`, `:98`) |
