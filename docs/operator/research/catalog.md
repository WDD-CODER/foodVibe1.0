# Process catalog of FoodVibe — what a user does, how the data and API work, what an assistant skill must resolve

Source of truth: branch `orch/run-1006` at `C:\coding projects\Cursor\foodVibe1.0-wt-1`. Every claim has a `file:line`. Companion files in this folder: `special-actions.md` (every non-CRUD route), `field-gaps-1008.md` (suppliers/clients vs plan 1008), `fields-reference.md` (field tables of all 46 collections, generated from the real Zod schemas — the "Fields" lines below point into it), `summary.md`.
A process ID (`P01`…) is stable; one process = one candidate skill (one playbook). Skills for the RAG corpus should be cut along these sections.

## 0. Rules that apply to every process (read once; the processes only list what differs)

### 0.1 Who may do what
- Roles come from the token: `owner`, `staff`, `consultant` (`server/utils/permissions.js:48-72`). **Owner** may everything in the business. **Consultant** (a platform-granted advisor in a client's business) = owner minus `manageTeam` and `editSettings` (`:22,56`). **Staff**: `create` anything not owner-only; `edit`/`delete` only documents they created (`:65-67`); never `editMoney`, `manageTeam`, `editSettings`, `editTaxonomy`, `editLogistics`, `editFrontDesk` (`:20,59`); may `manageRequests`, `manageConversations`, `addNote`, `markArrival`.
- **Owner-only types** (staff cannot create/edit/delete): `clients, frontDeskProfiles, knowledgeItems, invoices, diagnoses, floorPlans, menuDishes, dishSalesMonths, dishSalesAliases, monthPlans, dishSalesDays, eventTemplates, stockAreas, suppliers, venues` (`permissions.js:28`). Staff only READ them through a trimmed projection (`STAFF_READ_FIELDS`, `shared/schemas/staff-fields.ts:5-18`: clients → `name, phone, tags, kinds`; invoices → header only; menuDishes → `name, course, active, note`; dishSalesMonths/Aliases/eventTemplates → nothing).
- **Money**: `shared/schemas/money-fields.ts:6-50` lists the money paths per type (products `sources[].price` and `purchaseOptions[].priceOverride`; menuEvents `pricePerGuest, extraCosts, labour, crew, targetsOverride, deposit, payments, closing.*, supplierMoves`; invoices lines prices; menuDishes `priceWithVat, typedCost`; dishSalesMonths/Days `rows[].netSales`; monthPlans targets/revenue/VAT/fixed/labour/purchases; purchaseOrders `expectedTotal, lines[].expectedPrice`; goodsReceipts prices and `creditDue`; stockCounts `totalValue, lines[].value`; businesses `settings, baseline`). Writing one needs `editMoney` = owner/consultant (`permissions.js:20,175-177`; the generic PUT checks `moneyFieldsChanged`, `generic.js:229-234`); a staff POST silently strips them (`generic.js:654-660`); staff READS never contain `STAFF_HIDDEN_MONEY_FIELDS` (`money-fields.ts:58-96`, applied by `hideMoneyFromStaff`, `generic.js:183`). `minOrderMov` of a supplier is NOT a money path.
- **Modules** (`shared/schemas/modules-pure.ts:7,12,57-72`): keys `events, event_logistics, frontdesk, ai_create, consultant_diag, dish_analysis, monthly_plan, menu_design, tables`; a business without a stored list has `events, event_logistics, frontdesk, ai_create`. The generic API gates by type (`MODULE_OF_TYPE`): `menuEvents, eventTemplates, venues` → `events`; `menuDesigns` → `menu_design`; `requests, bookings, frontDeskProfiles, knowledgeItems` → `frontdesk`; `clients` → `events` OR `frontdesk`; `floorPlans, waitlistEntries` → `tables`; `menuDishes, dishSalesMonths, dishSalesAliases` → `dish_analysis`. Refusal = 403 `{error:'MODULE_OFF', module}` (`server/middleware/require-module.js:34-40`). `tables` is dropped when `frontdesk` is off, `event_logistics` when `events` is off (`modules-pure.ts:25-30`). Products, recipes, dishes, suppliers, equipment, stock, waste, purchase orders, taxonomy need no module. Kinds of business start with: private_chef/catering/restaurant/combined (`modules-pure.ts:33-46`).

### 0.2 The generic data API (`/api/v1/data/:type`, `server/routes/generic.js`)
- Allowed types = `ALL_USER_ENTITY_TYPES` (`server/constants/collections.js:112`); anything else is 403 (`generic.js:79-84`). Router-write types answer **405 USE_ROUTER** on POST/PUT/DELETE: `requests, bookings, invoices, diagnoses, stockCounts, goodsReceipts, stockMovements, wasteEntries, floorPlans, waitlistEntries` (`generic.js:88-93`, flag `routerWrites`, `collections.js:57-58,69-71,79-81,94-95`).
- **Create** `POST /data/:type`: the server makes `_id`, stamps `businessId/userId/createdBy`, `schemaVersion:2`, `createdAt/updatedAt` (`generic.js:627-683`); the body is validated by the strict Zod schema (`checkStoredDoc`, `:696-697`) → 400 `Validation failed` + `issues`. A required field missing = 400. Cloneable types get `_masterId=_id, _userModified=false` (`:676`).
- **Update** `PUT /data/:type/:id`: MERGE of the sent keys over the stored document, then validate (`:892,901`); `createdAt`, `userId`, `businessId`, `createdBy`, `_masterId` cannot be sent (`:830-839`); a stored `null` that was not re-sent is dropped (`:884`). Staff are restored hidden money before the write (`:874`). An unknown key is a 400.
- **Delete** `DELETE /data/:type/:id`: soft (Trash) for the 12 `softDelete` types — `suppliers, products, recipes, dishes, equipment, venues, menuEvents, menuDesigns, productionUnits, clients, knowledgeItems, menuImports` (`collections.js:27-33,37,39,50,54,99`); hard for every other writable type. Restore `PUT /data/:type/:id/restore`; list `GET /data/:type/trash`. The **Trash page** (`/trash`, `src/app/pages/trash`, `trash.service.ts:39-47`) shows only 9 of them: dishes, recipes, products, equipment, venues, menuEvents, menuDesigns, suppliers, clients. Purge: items older than **30 days** are disposed automatically (`server/jobs/purge-deleted.js:12,64-76`; run on every Trash read, `generic.js:475`); a business's copy of a shared master item shrinks to a stub so sync never re-clones it (`purge-deleted.js:44-52`). Retention of other data: requests/bookings 730 d, messages/conversations 365 d, voice files 730 d (`server/jobs/retention.js:12`).
- **Master catalogue**: every new business gets a full copy of `__master__` products, recipes, dishes, suppliers, equipment, venues (`collections.js` `cloneable`; ADR in `docs/brain/invariants.md` INV-2). Copies carry `_masterId`; editing sets `_userModified:true` so sync never overwrites it (`generic.js:836`). `push-to-master` is platform-admin only (`generic.js:1150`).
- **Search/counts**: `GET /data/:type/search?q=` (prefix on `nameHebrew`, products/recipes/dishes only, `:393-417`); `GET /data/:type/count?filter=lowStock|unapproved` (`:427-450`).

### 0.3 The "Hebrew-canonical" rule (what an assistant must never guess)
Values stored as a **key** (unit, category, allergen, section category, preparation category, label, course, station, event type, serving type, equipment category…) are English-ish keys, shown through `public/assets/data/dictionary.json` (sections `units`, `categories`, `section_categories`, `preparation_categories`, `allergens`, plus `general`) and the `taxonomyTerms` collection (`docs/agent/standards-domain.md`, "Hebrew-Primary Canonical Values"). A chef says "ק״ג" or "ירקות"; the stored value must be the key `kg` / `vegetables`. The UI resolves with `resolveUnit/resolveCategory/resolveAllergen/…` and, if no key exists, asks for the English key (units are the exception: the key is derived, plan 930). **Dictionary values** (section → key=Hebrew):
- `units` (16): cup=כוס, dish=מנה, gram=גרם, kg=ק"ג, liter=ליטר, ml=מ"ל, pinch=קורט, portion=מנה, tablespoon=כף, tbsp=כף, teaspoon=כפית, tsp=כפית, unit=יחידה, milliliter=מיליליטר, bunch=צרור, leaf=עלה. System units with fixed rates: kg 1000, liter 1000, gram 1, ml 1, unit 1, dish 1, tablespoon 15, teaspoon 5, cup 240, pinch 1, portion 1 (`shared/schemas/units/to-base.ts` `SYSTEM_UNITS`). A business can add own units (`taxonomyTerms` kind `unit` with `gramRate>0`, `taxonomy-term.schema.ts` variant `unit`); a unit name that equals a shared one is refused (409 `unit_name_taken`, `generic.js:307-309`).
- `categories` (24 — ingredient categories): dairy=חלבי, dry=יבש, fish=דגים, meat=בשר, spices=תבלינים, vegetables=ירקות, other=אחר, fruits=פירות, herbs=עשבי תיבול, frozen=קפואים, bakery_confectionery=קונדיטוריה ואפייה, ready_baked_goods=דברי מאפה מוכנים, wine_alcohol=יין ואלכוהול, cleaning_disposables=חומרי ניקוי וכלים חד״פ, takeaway_packaging=כלים לאריזה ומשלוח, to_convert_to_recipe=להפוך למתכון, modern_cooking_powders=אבקות ומוצרי בישול מודרני, dried_fruits=פירות יבשים, nuts_and_seeds=אגוזים ופיצוחים, legumes_and_grains=קטניות ודגנים יבשים, poultry=בעלי כנף, pork=חזיר, charcuterie=שרקוטרי, seafood=פירות ים.
- `allergens` (10): eggs=ביצים, fish=דגים, gluten=גלוטן, milk_solids=לקטוז/חלב, nuts=אגוזים, peanuts=בוטנים, seafood=פירות ים, sesame=שומשום, shellfish=סרטניים, soy=סויה.
- `section_categories` (event menu section names): amuse-bouche=מרענן חך, appetizers=מנות פתיחה, soups=מרקים, salads=סלטים, main course=מנה עיקרית, sides=תוספות, desserts=קינוחים, beverages=משקאות.
- `preparation_categories` (19): compound_butter, dips, garnish, pastry, sauces, sides, spices, stocks, vegetables, cooking, butchery, sauce/stocks, roasting, pickling, patisserie, fry_mise, knife_work, cutting, frying (Hebrew: חמאת תיבול, מטבלים, קישוט, מאפה, רטבים, תוספות, תבלינים, ציר, ירקות, בישולים, קצבות, רטבים/צירים, צליות/חריכות, כבישה/החמצה, קונדיטוריה, הכנות תחנת טיגון, עבודת סכין, חיתוכים, טיגון).
- Taxonomy kinds (`TAXONOMY_KINDS`, `taxonomy-term.schema.ts:17-35`): ingredientCategory, allergen, label, course, protein, kosherType, unit, prepCategory, preparation, menuType (=serving type), eventType, sectionCategory, equipmentCategory, station, logisticsItem, logisticsSection, dishReturnReason. Where each key is used (and so what blocks deleting a term): `TERM_REFERENCES` (`:48-90`). The assistant has no read tool for `taxonomyTerms` yet (`OPERATOR_READ_TYPES`, `ai-operator.schema.ts:5-7`, has only products, recipes, dishes, suppliers, equipment, venues, clients, menuEvents); `GET /api/v1/data/taxonomyTerms` returns master ∪ own terms for any member (`generic.js:339` with `readScope`).
- Units conversion: a product has a `baseUnit` and `purchaseOptions[]` (pack units); `conversionRate` is how many base units one pack holds, typed relative to `uom` when given (`shared/schemas/units/to-base.ts` `optionRateInBase`, "1 jar = 500 : gram on a kg product reads as 0.5 kg"). A product holds one unit symbol only once (standards-domain "Units only").
- Day indexes everywhere: **0 = Sunday … 6 = Saturday** (`common.schema.ts` operatingHours `dayIndexes`; `parLevelSchema.byWeekday` 7 entries "0 = Sunday"; supplier `deliveryDays`, see `field-gaps-1008.md` §1). Dates are `YYYY-MM-DD` strings; times `HH:MM` 24h; timestamps epoch ms. Language of the app is Hebrew (RTL); names are stored as the user typed them.

### 0.4 Assistant risk classes
`R` read · `S` safe-write (reversible, confirm card) · `D` soft-delete (to Trash, restorable ≤30 days) · `N` never (irreversible, external send, AI/image cost, money-closing, platform-admin). Today's assistant: read tools on 8 types and confirmed create/update for suppliers and clients (plans 1006-1008, `server/services/operator-tools.js`, `operator-write-tools.js`, `operator-confirm.js`).

### 0.5 Reading every process block
`UI` = page route (`src/app/app.routes.ts`) + main buttons; `Data` = entity type and API; `Fields` = required / notable optional (full tables in `fields-reference.md`); `Rules` = gating, uniqueness, side effects; `Undo` = how it is reversed or why it cannot be; `Risk`; `Skill` = what the playbook must ask or resolve before acting.

---

## A. Inventory and products (route `/inventory`, `app.routes.ts:73-192`)

### P01 Add a product
- UI: `/inventory/add` (ProductFormComponent, `app.routes.ts:84-90`) or the quick-add modal from any ingredient picker (`QuickAddProductModalService`, prefilled name). Save button (`save`).
- Data: entity `products` — `POST /api/v1/data/products`. Master copy flow: new businesses already hold the shared catalogue; "add" creates the business's own item (`_masterId = _id`).
- Fields (`fields-reference.md` §products): **required** `nameHebrew` (≤200, label `name_hebrew`), `baseUnit` (unit key, label "יחידת בסיס" `base_unit`), `sources` (array, may be `[]`), `purchaseOptions` (array, may be `[]`), `categories` (array of ingredientCategory keys), `yieldFactor` (number; UI field "אחוז פחת" `waste_percent` ↔ `yieldFactor = (100 − waste%)/100`, `conversion.service.ts:30-42`; 1 = no waste, label "מקדם ניצולת" `yield_factor`), `allergens` (array of allergen keys), `minStockLevel` (UI default 0, "רמת מלאי מינימלית" `min_stock_level`; >0 puts it in "low stock" counts), `expiryDaysDefault` (default 0, "ימי תוקף ברירת מחדל"). Optional: `nameEnglish`, `par` (`{base?, byWeekday?[7]}`, plan 858), `nutritionPer100g`, `allergenSource` (`off|llm`), `sourceFileId` (server-linked).
- Rules: one live product per **normalised** name per business — 409 `PRODUCT_NAME_TAKEN` with `nameHebrew` (`generic.js:710-713`, `utils/product-name-guard.js`); a staff creator's price rows are stripped and a source without a price is dropped (`generic.js:654-660`); a hand-typed supplier price writes a `priceHistory` row (`recordManualPrices`, `generic.js:730`). Strict object: `sources[]` items allow only `supplierId, price, addedBy, addedAt, packSize, packUnit, packPrice, sku, supplierProductName` (`product.schema.ts:5-16`). Server-written, never send: `removedFromRecipes, pendingUnits, nameHebrewNormalized, seeded`.
- Undo: soft delete (P03). Risk: `S` (name, unit, categories, allergens); `S`-money when `sources[].price` given.
- Skill: (1) `find_items products` for the name — a near name exists? (2) resolve unit Hebrew → key through `units` dictionary or the business's `unit` terms; if unknown, ask (do not invent); (3) category → one or more `ingredientCategory` keys, allergens → allergen keys ("אין" = `[]`); (4) ask only what the chef cares about: price + supplier (money, owner/consultant), minimum stock, waste %; (5) send all nine required fields with explicit defaults (`sources:[]`, `purchaseOptions:[]`, `yieldFactor:1`, `minStockLevel:0`, `expiryDaysDefault:0`, `allergens:[]`, `categories:[]`).

### P02 Edit a product (name, unit, categories, allergens, thresholds)
- UI: `/inventory/edit/:id` (`app.routes.ts:116-127`); list `/inventory/list` with filters and inline cells. Data: `PUT /api/v1/data/products/:id` (merge: send only changed keys; arrays are replaced whole).
- Rules: renaming to another live product's name = 409 `PRODUCT_NAME_TAKEN` (keeping the saved name is always allowed, `generic.js:915-920`); changing `baseUnit` after purchase units/prices exist changes every conversion (`optionRateInBase`) — confirm; a price change writes `priceHistory` (`:957`); staff may edit only products they created and cannot change money paths (`permissions.js:65-67`, 403 `no_permission`); master clones become `_userModified` (`:836`).
- Undo: edit back; version history exists for products/recipes/dishes (`VERSION_HISTORY` type, `trash.service.ts:39-41` `historyType`). Risk: `S`. Skill: resolve ids with `find_items`, show before/after, never touch `sources`/`purchaseOptions` without the money rules of P04.

### P03 Delete / restore a product
- UI: the delete action of the product list/edit page; `/trash` → "שחזר מהאשפה" (`trash_recover`) or "שחזר הכל" (`trash_recover_all`). Data: `DELETE /data/products/:id` (soft), `PUT /data/products/:id/restore`, `DELETE …?permanent=true`, `DELETE /data/products/trash` (empty).
- Rules: a live product used by any live recipe/dish is **409 "Product is used in one or more recipes"** with `referencedBy` unless `?removeFromRecipes=true`, which unlinks the lines (keeps name/amount/unit/note, drops link, supplier and cost) and remembers them in `removedFromRecipes` so a restore re-links them (`generic.js:1575-1590`, `delete-links.js:30-58`; max 2000 lines else 409); restore refused 409 if a live product has the name (`:557-560`). Auto-purge after 30 days. Master-clone products shrink to a stub when purged.
- Undo: restore from Trash within 30 days; permanent delete/empty = none. Risk: `D` (soft only). Skill: if 409 tell the chef which recipe uses it and ask before `removeFromRecipes`; never `permanent`.

### P04 Set or change a supplier's price on a product (money)
- UI: product form "ספקים" rows (supplier + price [+ pack size/unit, SKU, supplier's product name]). Data: part of `PUT /data/products/:id` → `sources[]` (`{supplierId, price>0 number, addedBy?, addedAt?, sku?, supplierProductName?}`); a product can have several suppliers; the cheapest above 0 is used for costs/valuation (`stock.js:87-93`).
- Rules: `editMoney` only; staff edits are refused/stripped; every change writes `priceHistory` (kind `manual`) and can raise a notification when ≥ `settings.priceRiseAlertPct` (default 5, `business.schema.ts:41-60`); `supplierId` must be a supplier of the business (else the push-to-master check / UI).
- Undo: set the old price (history keeps rows). Risk: `S`-money. Skill: confirm supplier by name via `find_items suppliers`, price in shekels per BASE unit (or per purchase unit via `purchaseOptions`), whether VAT is included (the app stores net-of-VAT for `murshe`; the import takes VAT off when `invoice.vatIncluded`, `product-import.js:20-24`).

### P05 Par levels (daily target quantities)
- UI: `/inventory/par` (ParLevelsComponent; tabs products / preparations; chip "כמויות יעד" `par_chip`; "כל הימים" `par_day_all`). Data: `PUT /data/products/:id` or `recipes/:id` / `dishes/:id` with `par: { base?: number 0..1,000,000, byWeekday?: 7 × (number|null) }` (Sunday first; `null` = same as base; `common.schema.ts` `parLevelSchema`).
- Rules: product par is in the product's base unit, recipe par in the yield unit (plan 858 comments); drives the daily prep sheet (P62) and reorder (P22). Staff may edit only their own items. Risk: `S`. Skill: ask unit-aware quantity per weekday; "every day 5 kg" = `{base: 5}`.

### P06 Import a supplier price list from pasted text
- UI: `/inventory/import` (ProductImportComponent): paste text → preview rows → choose supplier → apply. Data: four calls in order — `POST /api/v1/ai/parse-price-list` (AI, `editMoney`, `ai.js:631`), `POST /ai/match-product-names` (`:819`), `POST /api/v1/files` (keep the text → `sourceFileId`), `POST /api/v1/product-import/apply` (`product-import.js:90`, the write; documented at `:1-30`).
- Rules: owner/consultant only, limit 10 applies / 15 min; matching by normalised name, unit-family mismatch writes nothing (`unit_mismatch`), unknown unit parked in `pendingUnits` (`unit_pending`), same price skipped; each applied price writes `priceHistory`; a pasted list may also create new products and suppliers. Returns `{created, updated, skipped, skippedRows[]}`.
- Undo: none as a batch (edit prices back; trash created products). Risk: `S`-money bulk — preview card with counts. Skill: needs the supplier, the VAT flag, and a human check of every unmatched/new row.

### P07 Import from a spreadsheet/CSV file
- UI: `/inventory/import-file` (FileImportComponent; the browser reads the file, rows are sent). Data: same `product-import/apply`; suppliers/clients files use `POST /customer-import/suppliers|clients` (P21, P50). Risk `S`-money. Skill: same as P06; the file itself is not available to the assistant today.

### P08 Invoice: read a photo/PDF and apply its prices
- UI: `/inventory/invoices` (list; InvoicesListComponent) and the scan flow. Data: `POST /api/v1/ai/invoices/read` (`ai/invoices.js:41`, counts one **invoice scan** of the monthly allowance `aiMonthlyScans`), then `POST /product-import/apply` with `invoice` (creates the `invoices` document — router-write type, `collections.js:69`). Invoices are owner-only to write; staff see header only (`staff-fields.ts:8`).
- Fields of an invoice (`fields-reference.md` §invoices): `supplierName*`, `supplierTaxId`(9 digits), `invoiceNumber`, `invoiceDate`(YYYY-MM-DD), `vatIncluded`, `isCreditNote`, `total`, `vatAmount`, `source` `photo|pdf|text`, `lines[]{printedName, quantity, unit, unitPrice, lineTotal, price, needsReview, productId, supplierId, result}`; line `result` ∈ `created, updated, same_price, no_price, invalid, duplicate, unit_mismatch, unit_pending`.
- Rules: learning tables `invoiceAliases`/`supplierProfiles` (server-only) remember printed-name → product matches; a credit note writes no price/product. Undo: none for an invoice; prices editable. Risk: `N` (costs a scan, writes money) — assistant can only open the page. Skill: hand off to the page.

### P09 Price history and price rises (read)
- UI: `/inventory/price-history/:id` (PriceHistoryComponent) and notification bell. Data: `GET /api/v1/price-history?productId=` (`price-history.js:19`, `editMoney`), `GET /product-import/price-rises` (`product-import.js:459`), `GET /api/v1/notifications` (kinds `price_change`, `menu_cost_changed`). Risk `R` (owner/consultant). Skill: needs a product id; never show to staff.

### P10 Inventory quality (read)
- UI: `/inventory/quality` (DataQualityComponent). Read-only page over the loaded kitchen data (no API of its own). Risk `R`.

---

## B. Recipes and dishes (`recipe-builder`, `recipe-book`)

`recipes` = **preparations** ("הכנות", sub-recipes used inside dishes) and `dishes` = **dishes** share ONE schema (`SCHEMA_BY_COLLECTION.dishes = recipeSchema`, `entities/index.ts:102`); the event menu references them as `recipeType: 'dish' | 'preparation'` (`menu-event.schema.ts` item). They share one name namespace for master pushes (`generic.js:1112`).

### P11 Create a recipe or dish
- UI: `/recipe-builder` (ingredients, steps, yield, labels, course, station, equipment, photo; "שמור"; optional approval = `isApproved`, button `save_approve` "שמור מאושר"); `/recipe-book` lists. Data: `POST /data/recipes` or `/data/dishes`.
- Fields (`fields-reference.md` §recipes/§dishes): **required** `nameHebrew`, `ingredients[]` (may be `[]`), `steps[]` (may be `[]`), `yieldAmount`, `yieldUnit` (unit key), `defaultStation` (station key, `''` = general), `isApproved` (boolean). Ingredient line: `{_id, referenceId?, type: 'product'|'recipe', amount, unit, note?, nameSnapshot?, supplierId? (money), calculatedCost?}`; **a linked line (`referenceId` set) must carry `nameSnapshot`** or the PUT is 400 (`generic.js:815-827` — the check is on PUT; always send it on POST too). Step: `{order, instruction, laborTimeMinutes, cookingTimeSecs?, videoUrl?}`. Optional: `course` (course key), `labels[]` (label keys), `prepItems`, `prepCategories`, `yieldConversions`, `par`, `shelfLifeDays` (0..365), `logistics.baseline[]` (equipment per phase), `imageUrl`, `favorite`, `rating`.
- Rules: no uniqueness check on create (the master push checks `nameHebrew`); `calculatedCost` is hidden from staff reads; `ingredients[].supplierId` is a money path (staff cannot change it); costs are computed client-side from `products[].sources` and the unit registry.
- Undo: soft delete (P16). Risk `S`. Skill: resolve every ingredient to a product id via `find_items products` (and sub-recipes via `recipes`); unit keys per P01; ask yield and station; refuse to invent ingredients not in the catalogue — offer to create the product first (P01).

### P12 Edit a recipe/dish; approve; mark favourite
- UI: `/recipe-builder/:id`; approve with "שמור מאושר" (`save_approve`) / "בטל אישור" (`unapprove_recipe`); star. Data: `PUT /data/:type/:id` (merge; send whole `ingredients`/`steps` arrays when changing them). `GET /data/recipes/count?filter=unapproved` feeds the dashboard. Risk `S`. Skill: arrays replace; show a diff of ingredient lines.

### P13 Draft a recipe/product/menu with AI (text, photo, URL)
- UI: AI buttons in the builder and menu library. Data (no save): `POST /ai/generate` (`ai.js:478`), `/ai/parse-text` (`:560`), `/ai/generate-from-image` (`:1540`), `/ai/generate-from-url` (`:1689`), `/ai/patch-recipe` (`:929`), `/ai/generate-product` (`:1393`), `/ai/patch-product` (`:1483`), `/ai/generate-product-from-image` (`:1589`). Module `ai_create`; monthly call allowance `aiMonthlyCalls` (default 300, `business.schema.ts` doc comment). The saved recipe then goes through P11, and `/ai/shots/confirm` records it (`ai.js:1927`). Risk: `R` (AI quota). Skill: a nested AI call is wasted if the operator itself can draft — decide ownership of drafting.

### P14 Convert a preparation into a dish (or back)
- UI: the convert action of the recipe book. Data: `PUT /data/:type/:id/convert` (`generic.js:791`). Same `_id` moves collection; events using it follow. Needs `delete` on source + `create` on target. Undo: convert again. Risk `S`.

### P15 Import recipes (book import)
- UI: `/recipe-book/import`. Data: the AI generation routes above + `POST /data/recipes|dishes`; photos via `POST /api/v1/files` (`purpose` recipe-photo). Risk `S`.

### P16 Delete / restore a recipe or dish
- As P03 without the "used by" block (no check against events: the event keeps `recipeId`; `nameSnapshot` keeps lines readable). Trash page + 30-day purge. Risk `D`. Skill: warn if events use it (`menuEvents.sections[].items[].recipeId`).

### P17 Cook mode (read)
- UI: `/cook`, `/cook/:id` — read-only steps view. Risk `R`.

---

## C. Suppliers, ordering, purchase orders, receiving

### P18 Add a supplier
- UI: `/suppliers/add` (SupplierFormComponent; save button `save`); quick-add flow from pickers (`AddSupplierFlowService`, creates with empty schedule). Data: `POST /api/v1/data/suppliers`. Owner/consultant only (staff 403 `OWNER_ONLY_TYPE`).
- Fields: see `field-gaps-1008.md` §2 (all fields, with the 1008 gap). **Required by the schema**: `nameHebrew`, `deliveryDays` (number[]; 0=Sun…6=Sat), `minOrderMov` (number ≥0, shekels, label "מינימום הזמנה" `min_order`), `leadTimeDays` (number ≥0, "זמן אספקה" `lead_time`). Optional: `contactPerson` ("איש קשר"), `phone` ("טלפון"), `phone2`, `email` ("אימייל"; regex), `orderCutoffTime` ("שעה אחרונה להזמנה" `supplier_order_cutoff`, `HH:MM`; hint: after it the supplier takes no orders for the next day), `taxId` (9 digits), `supplierLogoUrl`.
- Rules: duplicate-name validator in the form (case/space-normalised); plan-1008 assistant check = lower-cased trimmed equality (`operator-write-tools.js:18,46`); the form payload sends `undefined` for empty optional text (`supplier-form.component.ts:226-234`).
- Undo: P20. Risk `S`. Skill: the supplier "schedule block" — ask days (Hebrew letters א–ש → 0–6), cutoff hour, lead time, minimum order, e-mail for ordering; write them all, since an order planner reads them (`supplier-schedule.util.ts:62-`).

### P19 Edit a supplier / bulk-change delivery days
- UI: `/suppliers/edit/:id`; list bulk actions on `deliveryDays` and `leadTimeDays` (`supplier-list.component.ts:52,338-343`). Data: `PUT /data/suppliers/:id` (merge). Rules: `changed_since` guard in the assistant (`baseUpdatedAt`, `operator-confirm.js:57`). Risk `S`.

### P20 Delete / restore a supplier
- UI: the delete action of the list/edit page; `/trash` "שחזר מהאשפה". Data: soft `DELETE /data/suppliers/:id` pulls the supplier's price rows out of every product and stores them in `unlinkedFromProducts` (`generic.js:1600-1602`, `delete-links.js`); restore puts them back (`:583-587`). Bulk delete is hard (`:1483-1515`) and forgets. Existing purchase orders keep `supplierName`. Risk `D`. Skill: say how many product prices will detach.

### P21 Import suppliers from a file
- UI: import flow with a customer's spreadsheet; Data: `POST /api/v1/customer-import/suppliers` (`customer-import.js:59`, `editMoney`, rate-limited). Row = `{name, contactPerson?, phone?, taxId?, minOrderMov?, leadTimeDays?}`; skips duplicate/invalid names; `deliveryDays: []`. Risk `S`.

### P22 Build a purchase order (saved order to a supplier)
- UI: `/menu-intelligence/:id` → "supplier-orders" tab of an event (plan 845; quantities from the event's shopping list per supplier, honouring `supplierMoves`) and `/inventory/reorder` (ReorderComponent, from par/low stock; `reorder.component.ts` and `supplier-orders.component.ts` are the two files that touch `purchaseOrders`); production units (P42) buy for several events. Data: `POST /data/purchaseOrders` (generic, any member), `PUT /data/purchaseOrders/:id`; hard delete.
- Fields (`fields-reference.md` §purchaseOrders): `supplierId*`, `supplierName*`, `eventIds[]` (≤20), `source*` (`event|manual|stock`), `status*` (`draft|sent|partially_received|received|cancelled`), `deliveryDate` (YYYY-MM-DD), `lines[1..500]` of `{productId|null, name, unit, buyQty>0, purchase?{unit,count}, expectedPrice? (money)}`, `expectedTotal` (money), `sentAt`, `sentVia` (`whatsapp|share|email`), `sentLines`, `sendCount*`, `note`.
- Rules: `expectedPrice`/`expectedTotal` hidden from staff; delivery date should respect the supplier's `deliveryDays`, `leadTimeDays`, `orderCutoffTime`; a draft can be edited freely. Risk `S` for drafts; delete `N` (hard).
- Skill: pick supplier, then lines from the event or from low stock; check unit vs the product's purchase options; state delivery date vs the supplier schedule.

### P23 Send a purchase order
- UI: order card buttons: WhatsApp / share / e-mail. Data: e-mail = `POST /api/v1/purchase-orders/:id/send-email` (`purchase-orders.js:88`: mails the supplier's saved address, no prices, status→`sent`); WhatsApp/share = the browser opens a link and the app then PUTs `status:'sent', sentVia, sentAt, sentLines, sendCount` through the generic API. Rules: 422 `SUPPLIER_NO_EMAIL`, 429 `TOO_SOON`, 10 mails/15 min. **External send, irreversible.** Risk `N`. Skill: prepare the draft, then tell the member to press send.

### P24 Receive goods against an order
- UI: `/receiving/:orderId` (plan 846). Data: `POST /api/v1/receiving` `{orderId, lines[{lineIndex, receivedQty, rejectedQty?, substituteName?, note?, paidPrice?}], note?, closeOrder?}` (`receiving.js:59`). Server: outcome per line, order status `partially_received|received`, credit, and stock-in movements (`stockMovements` kind `receipt`, `utils/stock-ledger.js`). Order must be `sent` or `partially_received` (`:25`).
- Rules: any member saves quantities; `paidPrice` needs `editMoney`; receipts cannot be edited or deleted. Risk `N` (changes stock and order state irreversibly). Skill: list orders open for receiving with `find` on `purchaseOrders` (status), confirm quantities line by line.

### P25 Mark a supplier credit received
- `POST /api/v1/receiving/:id/credit-received` (`receiving.js:176`), `editMoney`, one way. Risk `N`.

---

## D. Stock counts, movements, storage areas, waste

### P26 Count the stock (draft → final)
- UI: `/inventory/count` (StockCountComponent; area picker; typed, voice or text input; the finalize button). Data: `POST /api/v1/stock/counts` (draft), `PUT /stock/counts/:id` (draft only), `POST /stock/counts/:id/finalize` — see `special-actions.md` §3. AI helpers: `POST /ai/stock/extract` (text→lines), `POST /ai/voice/transcribe`.
- Fields (`stock-count-input.schema.ts`): `countedAt` (ms), `source` (`manual|voice|text`), `draftIds?`, `note?≤500`, `areaId?`, `lines[≤2000]` of `{productId, quantity 0..1,000,000, unit}`; the server computes `baseQuantity` through `toBase` (units must convert to the product's base unit, else 400) and `value`/`totalValue` (money, owner only) on finalize.
- Rules: finalize writes adjustment movements = counted − expected on-hand (`count_adjustment`) and cannot be undone; a final count cannot be edited or deleted (no delete route). Risk: draft `S`; finalize `N`. Skill: build the draft from the chef's words, resolve each product/unit, read the lines back, never finalize without the member explicitly asking to close the count.

### P27 Storage areas ("אזורי אחסון")
- UI: stock-count page area chips (`stock-area.service.ts`). Data: `POST/PUT/DELETE /data/stockAreas` (owner/consultant; hard delete, no module). Fields: `name` (1..40, required), `productIds[≤2000]` (order = shelf order), `cadence` (`weekly|monthly`, absent = "when needed"; send `cadence: null` on PUT to clear, `generic.js:860-865`). Risk `S`; delete `N` (hard but no data depends on it except `stockCounts.areaId` which keeps `areaName`).

### P28 Log waste
- UI: `/inventory/waste` (WasteComponent). Data: `POST /api/v1/waste` (`waste.js:71`), `POST /waste/:id/void`, `GET /waste?from=&to=`. Fields (`waste-input.schema.ts`): `kind` (`product|prep|dish`), `itemId`, `quantity` (>0, ≤100000), `unit`, `reason` ∈ `expired, spoiled, overproduction, prep_trim, dropped, returned, staff_meal, comp, other` (Hebrew `waste_reason_*`: פג תוקף, התקלקל, ייצור עודף, גזרים והסרות בהכנה, נפל או נשפך, הוחזר על ידי אורח, ארוחת צוות, על חשבון הבית, אחר), `station?`, `note?≤200`, `wastedAt?`. A product entry subtracts stock (kind `waste`); void adds it back. A repeated JSON key in the body is refused (`waste.js:40-60`). Risk `S`. Skill: resolve the item (product/prep/dish), unit, reason from the nine keys.

### P29 Stock on hand, movements, variance (read)
- UI: `/inventory/variance` (StockVarianceComponent), on-hand badges. Data: `GET /stock/on-hand`, `GET /stock/movements`, `GET /stock/counts`. Ledger kinds: `receipt, count_adjustment, waste, usage` (`stock-movement.schema.ts`); `quantity` signed in base units. Risk `R`.

---

## E. Events, quotes, logistics, tables (module `events`)

An event is a `menuEvents` document: the menu (sections of dishes), guests, price, client, stage, money, logistics. Staff see events only in the stages the owner allowed plus their own (`staffVisibleStages`, `server/utils/event-visibility.js`, INV-1).

### P30 Create an event (an inquiry)
- UI: `/menu-library` (the new-inquiry dialog; its name field is `new_inquiry_event_name` "שם האירוע"), "from template" (P41), from an approved request (P51). Data: `POST /data/menuEvents` → the server builds the doc with stage `inquiry`, a first `stageHistory` row and `notes: []` (`utils/event-create.js:36-55`); server fields `stage, stageHistory, closedAt, notClosedAt/Reason/Text, notes, legacy, closing, siteLogistics, shopping, dietaryNeeds, latestExport` are dropped from the body (`EVENT_SERVER_FIELDS`, `event-stage.ts:19`). It refreshes the client's event counter (`generic.js:731`).
- Fields (§menuEvents): **required** `name`, `eventType` (eventType term key), `servingType` (menuType term key), `guestCount` ("מספר אורחים"), `sections[]` (may be `[]`; `{_id, name = sectionCategory key, sortOrder, items[{recipeId, recipeType, derivedPortions, portionsPerDiner?, sellPrice? (money), unlinkedName?}]}`). Optional: `eventDate` (YYYY-MM-DD), `startTime`/`serveTime` (HH:MM or `''`), `clientId` (+ `clientName`, `clientPhone` snapshots), `pricePerGuest` (money), `designId`, `subtitle`, `bottomNote`, `cuisineTags`, `timeline[≤20]`, `deposit`, `payments[]`, `labour[]`, `crew[]`, `extraCosts`, `targetsOverride`.
- Rules: `eventTypeSnapshot`/`servingTypeSnapshot` copy name + `coefficient` (multiplies portions) at selection; a staff creator's money is stripped; staff can create. `pricing`, `performanceTags`, `planSnapshot` are client-computed caches — never hand-write.
- Undo: P40 (trash). Risk `S`. Skill: client first (P46: `find_items clients` by phone/name), then date, guests, type, serving; sections/dishes only from `find_items dishes|recipes`.

### P31 Edit an event (menu, guests, date, price)
- UI: `/menu-intelligence/:id` (the event workspace: sections, dish rows, pricing meter, stage bar, notes, payments, crew, timeline, dietary, logistics, loading list, shopping trip, supplier orders, prep sheets, quote panel, export). Data: `PUT /data/menuEvents/:id` (merge; client-owned fields only; frozen `planSnapshot` survives, `generic.js:879`). `finished` events are locked for the special routes (409 `EVENT_FINISHED`). Money paths need `editMoney`. Risk `S`. Skill: edits of `sections` replace the whole array — read the event first (`get_item`), modify, send.

### P32 Move an event through the stages
- UI: stage bar (labels `event_stage_inquiry` פנייה, `_quote_sent` הצעת מחיר נשלחה, `_deposit_paid` מקדמה שולמה, `_ordering` הזמנות, `_execution` ביצוע, `_post_production` פוסט-פרודקשן, `_finished` הסתיים, `_not_closed` לא נסגר). Data: `PUT /api/v1/events/:id/stage` (`special-actions.md` §5). Rules: needs `eventDate` from `deposit_paid` on; `not_closed` only from `inquiry|quote_sent` with reason (`price`=מחיר, `date_taken`, `no_reply`, `other`); `finished` only via P34; only owner/consultant or the event's creator may change stage (`permissions.js:70`). Entering `ordering` stores and `execution` freezes the plan snapshot. Undo: move again (not out of `finished`). Risk `S`.

### P33 Notes, deposit and payments, crew and labour (event money and people)
- Notes: `POST|PUT|DELETE /events/:id/notes` (any member adds; author edits/deletes; ≤2000 chars; delete is hard). Payments (money): generic PUT of `payments[]` `{_id, amount>0, dueDate?, paidDate?, method ∈ cash|transfer|card|bit|paybox|cheque|other (Hebrew מזומן, העברה בנקאית, כרטיס אשראי, ביט, פייבוקס, שיק, אחר), note}` and `deposit {amount?, date?}`; `paidDate` set = received. Crew (`crew[]`: `{id, name, roleKey?, roleName?, phone?, callTime HH:MM, note}` — roster, never pay) and labour (`labour[]` `{roleKey, roleName, count 1..500, hours?, rate (money), unit hour|event}`; roles come from `settings.labourRates`, P67). Risk `S`-money for payments/labour/deposit; crew `S`.

### P34 Close the event: closing, finish, reopen
- UI: closing dialog (`event-closing-dialog`), "סיים אירוע". Data: `PUT /events/:id/closing` (supplier rows planned vs paid, arrival ticks, invoice photos (Cloudinary https URLs ≤10), purchases, actual extra/labour/revenue), `POST /events/:id/finish` (owner), `POST /events/:id/reopen` (owner), `POST /events/:id/refresh-plan`. Finish locks the event (`EVENT_FINISHED`). Risk: closing `S`-money; finish `N` (owner decision, locks edits).

### P35 Client price quote
- UI: quote panel (`event-quote-panel`); client sees `/q/:token`. Data: `POST /events/:id/quotes` (immutable numbered snapshot: client-visible fields only — no costs, margins, suppliers), `…/email {to}` (external e-mail; first send moves `inquiry` → `quote_sent`), `…/sent {via}`, `…/withdraw`. Owner only. Risk: create `S`; email `N`.

### P36 Site logistics checklist (intake / site visit), loading list, returns
- UI: logistics panel, loading list, returns dialog; data: `PUT /events/:id/logistics` (owner, module `event_logistics`), `PUT /events/:id/loading`, `PUT /events/:id/returns`; AI: `POST /ai/logistics/extract` (notes → draft). Vocabulary (`event-logistics.ts`): phases `intake|site_visit`; sections `infrastructure, space, service, rentals, access, staff, weather, food, other` (+ the business's own `logisticsSection` terms); answer status `unchecked|needed|not_needed|client_provides`; payer `client|quoted|chef|ours`; questions are `taxonomyTerms` kind `logisticsItem` (key = the Hebrew question). Returns: per row `planned, returned, missing, broken, lossCost (money)` with `returned+missing+broken ≤ planned`. Risk `S`.

### P37 Dietary needs of the guests
- `PUT /events/:id/dietary {needs[≤30]}`: `{_id, kind ∈ allergy|vegetarian|vegan|kosher|other, allergenKey (required for allergy; an allergen key), label, guests 1..100000, note?}`; replaces the whole list; health data (log has counts only). Risk `S`. Skill: allergen Hebrew → key.

### P38 Shopping trip and prep sheet of an event
- Shopping: `PUT /events/:id/shopping {key,taken} | {addExtra:{name,qtyText?,note?}} | {removeExtra:id}` (any member). Prep sheet: see P61. Risk `S`.

### P39 Event day timeline
- `timeline[≤20]` of `{_id, key ∈ prep|loading|departure|arrival|setup|serving|teardown|return|custom, label (custom needs it), time HH:MM, note≤120}` saved with the event (generic PUT). `/day-schedule` shows all events of a day with overlaps (`day_schedule_overlap`). Risk `S`.

### P40 Delete / restore an event
- Soft delete via event actions → Trash (`trash_menu_events`); client counters refreshed (`generic.js:1630`, restore `:588`); staff delete only own events. Risk `D`.

### P41 Event templates ("תפריט שמור")
- UI: the event workspace "שמור כתבנית" (`event_save_as_template`) and a start-from-template action in the menu library. Data: `POST|PUT|DELETE /data/eventTemplates` (owner only, module `events`, **hard delete**, `collections.js:35`). Fields: `name`, `eventType`, `servingType`, `guestCount`, `sections`, optional `pricePerGuest, extraCosts, targetsOverride, cuisineTags, designId, subtitle, bottomNote, logistics, sourceEventId`. Risk `S`; delete `N`.

### P42 Production units (events bought and prepped together)
- UI: `/production-units`, `/production-units/:id`. Data: `POST|PUT|DELETE /data/productionUnits` (any member, module `events`, soft delete). Fields: `name` (1..100), `eventIds[1..30]`, `dateFrom?`, `dateTo?`, `sent{supplierId → {at, name, lines[≤500]}}` (what was already ordered). Risk `S`/`D`.

### P43 Calendar and day schedule (read)
- `/events-calendar`, `/day-schedule`: read `menuEvents`. Risk `R`.

### P44 Venues (places of events) — module `events`, owner/consultant write
- UI: `/venues/list|add|view/:id|edit/:id`. Data: `POST|PUT|DELETE /data/venues` (soft delete; staff read only). Fields: **required** `nameHebrew`, `environmentType` (`professional_kitchen|outdoor_field|client_home|popup_venue`), `availableInfrastructure[]` (`{equipmentId, availableQuantity}`; may be `[]`); optional `address` (geocoded from a saved spot via `GET /api/v1/geocode/reverse`), `capacity` (label `capacity` "תפוסה"), `contactName`, `contactPhone`, `contacts[]`, `operatingHours[]` (`{days, time, dayIndexes?, open?, close?}`), `active`, `photoUrl`, `videos[]`, `location {lat,lng,accuracy}|null`, `notes`. Duplicate name refused in the UI (`duplicate_venue_name`). Risk `S`/`D`. Skill: venue vs address; equipment ids via `find_items equipment`.

### P45 Equipment
- UI: `/inventory/equipment`, `/inventory/equipment/add|edit/:id` (old `/equipment/*` redirects). Data: `POST|PUT|DELETE /data/equipment` (soft delete; any member). Fields: **required** `nameHebrew`, `category` (`heat_source|tool|container|packaging|infrastructure|consumable`), `ownedQuantity`, `isConsumable`; optional `scalingRule {perGuests, minQuantity, maxQuantity?}`, `tags`, `notes`. Custom categories exist as `equipmentCategory` terms but "equipment `category` is a fixed enum" (`taxonomy-term.schema.ts` TERM_REFERENCES comment). Label `owned_quantity` "כמות בבעלות". Risk `S`/`D`.

---

## F. Clients, requests, front desk (modules `events`/`frontdesk`/`tables`)

### P46 Add a client (owner)
- UI: `/clients` ("לקוח חדש", `shared/client-form`: name, phone, type, company, e-mail, source, notes). Data: `POST /data/clients`. Fields and gaps: `field-gaps-1008.md` §3. Rules: **same phone = same client** — returns the existing client with 200 and writes nothing (`generic.js:716-718`); server sets `source:'manual'` if empty, `firstSeenAt`, zero counters, `phoneNormalized`, `phoneKey` (last 9 digits), `liveKey` (`:688-695`). Labels: `client_name` "שם לקוח", `client_type_private` פרטי / `_business` עסקי / `_production_company` חברת הפקה, `client_company_name`, `client_notes`. Risk `S`. Skill: phone is mandatory (`^[0-9+\-\s()]{7,20}$`); check existing first (`find_items clients`).

### P47 Edit a client; tags
- UI: `/clients/:id` (profile; tags editor `client-profile.component.ts:158-177`). `PUT /data/clients/:id` (merge; server-owned fields stay). A changed phone that another live client has = 409 `PHONE_TAKEN`. Reserved tags: `vip, allergy, repeat_no_show`. Risk `S`.

### P48 Delete / restore a client
- Soft delete (`trash_clients`); **409 `CLIENT_IN_USE`** while live events use it (`generic.js:1593-1597`); restore 409 `PHONE_TAKEN`/`CLIENT_MERGED`. Risk `D`.

### P49 Merge two clients; do-not-contact
- `POST /clients/:id/merge {intoId}` (irreversible, `N`); `PUT /clients/:id/do-not-contact {on, reason?}` (`S`). `special-actions.md` §6.

### P50 Import clients from a file
- `POST /customer-import/clients` (`customer-import.js:107`; needs `editMoney` and module events/frontdesk). Risk `S`.

### P51 Handle a customer request (the inbox)
- UI: `/requests` and `/inbox`, `/inbox/:id` (requests + conversations), `/bookings`. Data: `POST /requests` (phone request typed by a member), `PUT /requests/:id/status`, `PUT /requests/:id/wanted`, `POST /requests/:id/approve` (creates booking or event), `POST /requests/:id/decline`. Fields (§requests): `kind` (`table|event|tasting|consultation`), `status` (`new, qualified, needs_info, approved, declined, cancelled, expired`), `channel` (`manual|public_form|whatsapp|sim`), `guestName`, `guestPhone`, `wanted {date, time, partySize, eventTypeKey, budgetPerGuest, location}`, `answers[]`; decline reasons `full, out_of_area, below_minimum, date_taken, other`. Any member (module `frontdesk`); decisions are final. Risk: read `R`; approve `S`-strong; decline `N`.

### P52 Table bookings, walk-ins, waitlist (module `tables`)
- UI: `/bookings`, `/frontdesk/floor-plan`. Data: `POST /bookings {clientId | guest:{name,phone}, date, time, partySize, areaKey?, tableKeys?, notes?}`, `/bookings/walk-in`, `PUT /bookings/:id/status|when|tables`, `GET /bookings/availability|day`; waitlist `POST /waitlist`, `PUT /waitlist/:id/notify|left|seat`. Booking statuses `confirmed, seated, finished, no_show, cancelled`; sources `request, phone, walk_in, whatsapp, google, ai`. Table engine refuses with 409 `NO_TABLE` + alternatives. Cancel/no-show are statuses (no delete). Risk `S`.

### P53 Floor plan
- `PUT /floor-plan {grid, areas[1..10], tables[≤200], joins[≤60]}` (replaces whole; owner; 409 `TABLE_IN_USE`); keys are 6–12 char `[a-z0-9]`; table `shape` `round|square|rect`, `minSeats/maxSeats` 1..30. Risk `S`-strong (replace whole).

### P54 Conversations (guest chats)
- UI: `/inbox/:id`; Data: `GET /conversations`, `/:id/messages`, **`POST /:id/messages` (sends a WhatsApp message)**, `PUT /:id/takeover|release|close`. Risk: read `R`; reply `N`.

### P55 Front-desk profile, onboarding, assistant on/off
- UI: `/frontdesk/settings`, `/frontdesk/onboarding`, `/frontdesk/assistant`, `/frontdesk/simulator`; `PUT /business/front-desk/assistant-level`, `/front-desk/status`, `POST /business/front-desk-intake`, `POST|PUT /data/frontDeskProfiles` (one per business; owner; hard delete; a POST always starts as `draft`, only the platform admin raises the assistant level beyond what the owner switch sets, `generic.js:643-646`). Risk `N` (turns a customer-facing bot / public page on).

### P56 Knowledge items (what the guest bot may say)
- UI: `/frontdesk/knowledge`; `POST|PUT|DELETE /data/knowledgeItems` (owner, soft delete), `PUT /knowledge/approve {ids}`, `POST /ai/knowledge-import`. Fields: `topic` (`hours|location|menu|prices|policy|dietary|events|faq|other`), `question` (≤200), `answer` (≤1200), `status` (`draft|approved`), `source`, `visibility` (`public|internal`), `variations[≤5]`. Risk `S`.

---

## G. Menus, menu design, menu import

### P57 Menu design (the look of a printed menu) — module `menu_design`
- UI: `/menu-design`, `/menu-design/new`, `/menu-design/:id`. Data: `POST|PUT|DELETE /data/menuDesigns` (soft delete; any member of a business with the module, staff edit only their own; `trash_menu_designs`), `PUT /business/menu-design-default {designId}`, per event `designId` (`'base'` = plain look). Fields (§menuDesigns): `name` (1..60), `baseTemplate` (`classic|modern|rustic|minimal`), `fonts`, `colors` (six `#rrggbb`), `background` (`color|texture|image`; image must be a Cloudinary https URL), `frame`, `divider`, `logo`, `layout`, `fixedTexts`, `origin` (`manual|ai`). Risk `S`/`D`.

### P58 AI menu design — `POST /ai/menu-design/refine|from-image|from-words` (`from-words` generates menu pictures: **image-generation cost**; gated by the platform admin's image-AI switch `PUT /admin/users/:userId/image-ai`). Risk `N`/AI cost.

### P59 Export a menu (PDF / print)
- Client-side export sheet (`menu-export-sheet`, `menu-export.service.ts`); `latestExport` is server-owned. Risk `R`.

### P60 Import a menu from a photo/text (restaurant dishes)
- UI: `/recipe-book/import` / menu import wizard; Data: `POST /ai/menu-import/dishes` (≤40 rows, no save), `POST|PUT|DELETE /data/menuImports` (kept until done; soft delete; row states `idle|ready|failed|saved|skipped`), then each dish is drafted through `/ai/generate` and saved as a recipe/dish (P11) and/or a dish-analysis dish (P63). Photo kept via `POST /files` with `purpose: 'menu'`. Risk `S` + AI quota.

---

## H. Prep sheets, production, month plan, dish analysis

### P61 Live prep sheet of an event (module `events`)
- UI: `/prep-sheets` (PrepDayPage) and the event's prep tab. Data: `GET /prep-sheets?from&to`, `GET /prep-sheets/event/:eventId`, `PUT /prep-sheets/event/:eventId` (snapshot of the event's prep lines by station, returns what changed vs the last sheet), `PUT /prep-sheets/:id/lines/done {key, done}`, `DELETE /prep-sheets/:id` (creator/owner/consultant, hard). Risk `S`.

### P62 Daily prep sheet for a restaurant (module `dish_analysis`)
- UI: `/daily-prep`. Data: `GET /daily-prep?date`, `PUT /daily-prep/:date {lines}` (built from the pars of P05), `PUT /daily-prep/:id/lines/on-hand {key,onHand}` (recomputes `make` for the line), `PUT /daily-prep/:id/lines/done`, `DELETE`. Risk `S`.

### P63 Dish analysis: dishes with prices and costs (restaurant; module `dish_analysis`)
- UI: `/restaurant-menu` (menu dishes), `/restaurant-menu/sales`, `/restaurant-menu/sales/import`, `/menu-intelligence`-like reports. Data: `POST|PUT|DELETE /data/menuDishes` (owner/consultant; hard delete). Fields (§menuDishes): `name` (1..200), `costSource` (`recipe|product|typed|units|components`) with matching `recipeId | productId+productAmount+productUnit | typedCost | components[1..30]`, `priceWithVat` (money, 0..100000), `course` (course key), `active` (default true), `note`. Staff read `name, course, active, note` only. Changing the source replaces the other source fields (`generic.js:887-891`). Risk `S`-money.

### P64 Dish sales: month and day (money)
- UI: sales page/import. Data: `POST|PUT /data/dishSalesMonths` (`{month YYYY-MM, rows[≤300]{menuDishId, nameSnapshot, sold, returned, returnReasons, netSales}, note}`; 409 `MONTH_EXISTS` for a second month; a closed month is frozen: 409 `MONTH_CLOSED`, `generic.js:872`), `POST|PUT|DELETE /data/dishSalesAliases` (POS name → dish or skip, `portionFactor`), `POST /api/v1/sales-days/import` (POS file; `editMoney`), `GET /sales-days`, `/sales-days/month-totals`. Risk `S`-money.

### P65 Monthly plan (module `monthly_plan`, money)
- UI: `/monthly-plan`. Data: `POST /month-plans {month}`, `PUT /month-plans/:month` (sets only the named paths), `POST /:month/invoice-lines/close`, `POST /:month/close` (freezes the month and its dish-sales month), `POST /:month/reopen {reason}`. Fields (§monthPlans): `targets {foodPct, labourPct, primePct, fixedPct, profitPct}`, `vatRatePct`, `dealerType` (`murshe|patur|company`), `revenue {plan, actual}`, `fixed {mode lines|rough, lines[≤40]}`, `labour {mode employer|gross, factor 1..2}`, `purchases {actual, source typed|invoices}`, `status` (`open|closed`). Close = `S`-strong (freezes); everything owner/consultant. Risk `S`.

### P66 Consultant diagnosis (module `consultant_diag` on the consultant's home business)
- UI: `/diagnosis`, `/diagnosis/:id`. Data: `POST /diag`, `PUT /diag/:id/menu|invoices|status`, `GET /diag/:id/data`, `POST /ai/diag/menu`. Fields: `name`, `periodDays` (30..365, default 60), `menu[≤300]{name, sellPrice, dishId?}`, `pricesIncludeVat` (default true), `vatPct` (default 18), `invoiceIds`, `homeBusinessId`, `status` (`open|done`). Risk `S`.

---

## J. Settings, business, team, taxonomy

### P67 Business settings (owner only; consultant denied)
- UI: `/settings` (settings tab). Data: `PUT /api/v1/business/settings` (`business.js:69`). Fields (`business.schema.ts:41-60`; defaults `BUSINESS_SETTINGS_DEFAULTS`): `profitTargetPct` 0..<100 (25), `safetyMarginPct` 0..<100 (10), `overrunThresholdPct` >0..100 (10), `priceRiseAlertPct` (5), `vatRatePct` 0..100 (18), `dealerType` `murshe|patur|company` (`murshe`; `patur` counts costs gross, `:21-22`), `monthTargets` (five %), `deliveryCommission {woltPct, tenBisPct}`, `labourRates[≤20]` `{key, name, rate, unit hour|event}` unique keys and names. Whole-object PUT (the older keys that a form omits keep the stored value, `business.js:46`). Risk `S`-strong (changes every price/cost calculation). Money type `businesses` (`settings`, `baseline`).

### P68 Business name, kind, staff-visible stages, hidden logistics questions, baseline
- `PUT /business/name {name 1..200}`, `/kind {kind private_chef|catering|restaurant|combined}` (stored only; modules are set by the platform admin), `/staff-visible-stages {stages[]}` (the EVENT_STAGES staff may see), `/logistics-hidden {keys[≤300]}`, `/baseline` (opening estimates, whole replace). Owner. Risk `S`.

### P69 Team (owner only)
- `GET/POST /business/team` (create a staff login with a client-hashed password), invites (`/team/invites`, resend, delete), `DELETE /business/team/:userId`, `PUT /team/:userId/password`. Risk `N`.

### P70 Taxonomy terms: units, categories, allergens, labels, courses, stations, event types, serving types, section categories, preparation categories, logistics questions…
- UI: settings/metadata screens (`metadata_serving_types_title` "סוגי הגשה"), "add" rows in every picker (add-option rule, `standards-domain.md`). Data: `POST|PUT|DELETE /data/taxonomyTerms` — **owner only for every kind** (`editTaxonomy`, `generic.js:217`, `permissions.js:20`). Term fields: `kind`, `key` (≥1), `sortOrder` (≥0 int) plus per kind: label `color #rrggbb` + `autoTriggers[]`; course `color?`; unit `gramRate>0`; preparation `categoryKey?`; eventType `coefficient?` (portions multiplier >0, ≤2 decimals); menuType `fields[]` (subset of `sell_price, food_cost_money, food_cost_pct, serving_portions, serving_portions_pct`) + `coefficient?`; logisticsItem `phase, section, answerType, environments?, hint?, removedAt?`.
- Rules: a business term whose key equals a shared one is 409 "already exists for everyone" (`generic.js:706-708`); **re-keying a term renames the key in every document that used it** (`renameTermEverywhere`, `:277-294`, `:960-965`); **deleting a used term is 409 `referencedBy`** (`:1604-1608`); a term's kind cannot change. Terms are hard-deleted. Dictionary label per key: `DICTIONARY_OVERRIDES` personal doc + platform admin's global layer (`generic.js:458,766`). Risk `S` (create); re-key `N`; delete `N`.

### P71 Notifications, AI usage, dashboard and reports (read)
- `/dashboard` (`GET /stats/business`, `/stats/report`), bell (`GET /notifications`, `POST /notifications/read-all|:id/read`), `/report`, `GET /ai/usage`, `GET /business/usage-report`. Risk `R`.

### P72 Consultant access
- A platform admin grants (`POST /access/grants`); the owner or admin revokes (`DELETE /access/grants/:id`); a consultant switches business (`POST /auth/switch-business`). Risk `N`.

---

## K. Trash and restore (`/trash`)

### P73 Look at the Trash, restore, empty
- UI: `/trash` (9 types, see §0.2). Data per type: `GET /data/:type/trash`, `PUT /data/:type/:id/restore`, `PUT /data/:type/trash/restore-all`, `DELETE /data/:type/:id?permanent=true`, `DELETE /data/:type/trash` (empty). Retention 30 days then automatic disposal. Restore conflicts: products 409 name taken; clients 409 phone taken or merged; supplier/product restore re-links remembered prices/lines. Staff see and restore only their own items and no owner-only type. Risk: list/restore `S`; permanent/empty `N`.
- Hard-delete matrix (no Trash, no undo): `eventTemplates, frontDeskProfiles, purchaseOrders, menuDishes, dishSalesMonths, dishSalesAliases, stockAreas, taxonomyTerms, VERSION_HISTORY, activity_log, DICTIONARY_OVERRIDES` (via generic DELETE), prep sheets / daily prep sheets / event notes (their own routes). No delete route at all: `requests, bookings, invoices, diagnoses, stockCounts, goodsReceipts, stockMovements, floorPlans` (status changes instead; waste is voided).

## L. The assistant's own process (for completeness)

### P74 Ask the assistant (read) and confirm a change
- UI: today a page `/assistant` (plan 1007), moving to the floating-button widget (plan 1009). Data: `POST /ai/operator/turn`, `POST /ai/operator/confirm` (`special-actions.md` §10). Read types: products, recipes, dishes, suppliers, equipment, venues, clients, menuEvents (`ai-operator.schema.ts:5-7`); results capped at 6000 chars and 20 rows (`:12-13`); the reads go through `GET /api/v1/data/:type` as the caller, so staff/money/module rules apply (`operator-api.js:1-6`). Write set: suppliers, clients, create + update, text only (`field-gaps-1008.md`).
