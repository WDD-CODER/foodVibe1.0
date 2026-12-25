# Field gaps of plan 1008 — suppliers and clients

Branch `orch/run-1006`, checkout `C:\coding projects\Cursor\foodVibe1.0-wt-1`. Everything below is read from code; `file:line` after each claim.

## 0. Why the assistant saved "name and phone only" (the root causes, in the order a request travels)

1. **The write set is a closed list of five supplier fields and four client fields.** `shared/schemas/ai-operator.schema.ts:98` `OPERATOR_WRITE_TYPES = ['suppliers','clients']`; supplier shape `:104-110` = `nameHebrew, contactPerson, phone, phone2, email`; client shape `:112-117` = `name, phone, email, notes`; `OPERATOR_CREATE_FIELDS` `:119-122` and `OPERATOR_UPDATE_FIELDS` `:126-129` are `z.strictObject(...)`, so any other key (e.g. `deliveryDays`) makes the whole call fail with `bad_args` (`server/services/operator-write-tools.js:167-169`: `tool.fieldSchemas[type].safeParse(...)` → `{ error: 'bad_args' }`).
2. **The model is never told the other fields exist.** The Gemini function declaration lists only `nameHebrew, name, contactPerson, phone, phone2, email, notes` (`server/services/operator-write-tools.js:94-106`), and the tool description says "A supplier needs nameHebrew; a client needs name and phone" (`:111-112`). The system prompt adds "Use only values the member gave you" and "For anything else you cannot change (other kinds of items, deleting, prices), say so" (`server/services/operator-prompt.js:12-14`).
3. **The proposal cannot carry a list or a number.** `proposalValuesSchema = z.record(z.string().min(1).max(40), z.string().max(500))` (`ai-operator.schema.ts:47`) types `fields` and `before` of the card as **string → string**. `deliveryDays` is an array of numbers, `minOrderMov`/`leadTimeDays` are numbers — none can ride in a proposal today, even if the strict shapes allowed the keys. The confirm route re-validates the proposal with the same schema (`server/services/operator-confirm.js:29-37`).
4. **The confirm step fixes the three required numeric/list supplier fields at constants.** `CREATE_DEFAULTS.suppliers = () => ({ deliveryDays: [], minOrderMov: 0, leadTimeDays: 0 })` (`operator-confirm.js:14-17`), posted together with the member's fields through `POST /api/v1/data/suppliers` (`operator-confirm.js:43`). So an assistant-created supplier always has no delivery days, no minimum order, lead time 0.
5. **Update cannot clear and sends only strings.** "Can an update clear a field? A: no" (`plans/1008-operator-assistant-confirmed-writes.plan.md`, Critical Questions); `cleanFields` drops null and empty strings (`operator-write-tools.js:25-28`); `proposeUpdate` only keeps keys whose string value differs from `String(item[key] ?? '').trim()` (`:69-70`) — an array value would be compared as a string and mis-detected.
6. **Plan 1008 states the exclusion on purpose:** "Out of Scope … Money fields (prices, minimum order value), a supplier's delivery days, a client's tags, kinds, consent and do-not-contact flag" and "Products and the like need a unit or category key resolved through the dictionary, which belongs to its own plan" (`plans/1008-…plan.md`, Out of Scope).

## 1. How delivery days are stored (exact)

- Field name: **`deliveryDays`** on the `suppliers` document. Schema: `deliveryDays: z.array(z.number())`, **required** (`shared/schemas/entities/supplier.schema.ts:15`; generated copy `server/generated/schemas/entities/supplier.schema.js:17`). The schema itself does NOT bound the numbers or forbid duplicates.
- Shape: an array of integers, a **set of weekday indexes where 0 = Sunday … 6 = Saturday**. Evidence:
  - the form builds 7 checkboxes and stores the index of each ticked one: `deliveryDays.push(i)` (`src/app/pages/suppliers/components/supplier-form/supplier-form.component.ts:221-224`, `Array.from({ length: 7 }, …)` at `:123`); labels `DAY_KEYS = ['day_sun','day_mon','day_tue','day_wed','day_thu','day_fri','day_sat']` (`:36`) and the list shows them via `DAY_LABELS` with the same order (`supplier-list.component.ts:51`, `:355-358`);
  - the reader accepts only integers 0..6: `(terms.deliveryDays ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)` (`src/app/core/utils/supplier-schedule.util.ts:67-69`) and maps to a weekday with `getUTCDay()` (`:49`), where JS `getUTCDay()` is 0 = Sunday;
  - Hebrew labels (`public/assets/data/dictionary.json`, section `general`): `day_sun`="א", `day_mon`="ב", `day_tue`="ג", `day_wed`="ד", `day_thu`="ה", `day_fri`="ו", `day_sat`="ש"; the field label is `delivery_days`="ימי משלוח".
- Allowed values (in practice): `[]` (none) or any subset of `{0,1,2,3,4,5,6}`, written ascending without repeats by the form (the loop at `:221-224` goes 0→6). Example: Sunday + Wednesday = `[0, 3]`. Israeli business week: Sunday 0 … Thursday 4, Friday 5, Saturday 6.
- Written by: the supplier form (`persist_` → `supplierData.addSupplier/updateSupplier` → `POST|PUT /api/v1/data/suppliers[/:id]`), the list's bulk "delivery days" action (`supplier-list.component.ts:52, 338-343`), the customer import (always `[]`, `server/routes/customer-import.js:84`), the AI-less quick-add flow (`src/app/core/services/add-supplier-flow.service.ts:62` → `deliveryDays: []`), the catalogue seed (`server/scripts/catalog-enrichment/lib/build-docs.js:17`).
- Read by: ordering/purchase-order planning — `planSchedule(terms, eventDate, now)` (`src/app/core/utils/supplier-schedule.util.ts:62-`) works out next delivery, "order by" date and cutoff from `deliveryDays` + `leadTimeDays` + `orderCutoffTime`; `none` when all three are empty (`:65-67`).
- Related schedule fields on the same document: `leadTimeDays` (number, required, days between order and delivery; form `min=0`), `orderCutoffTime` (`"HH:MM"` 24h, optional, regex `^([01]\d|2[0-3]):[0-5]\d$`, `supplier.schema.ts:14`), `minOrderMov` (number, required, minimum order value in shekels; display `₪{n}`, `supplier-list.component.ts:350-353`).

## 2. Suppliers — every schema field vs the 1008 write set

Schema: `shared/schemas/entities/supplier.schema.ts:5-31` (strictObject). Staff may not write suppliers at all (`OWNER_ONLY_TYPES`, `server/utils/permissions.js:28`); owner and consultant may. Module gate: none (suppliers are not in `MODULE_OF_TYPE`, `shared/schemas/modules-pure.ts:57-72`). Soft delete (`collections.js:27`). `_masterId/_userModified` lineage: suppliers are cloneable (`collections.js:27`).

| field | schema (required?) | 1008 create | 1008 update | what the UI form offers | gap / what a skill must do |
|---|---|---|---|---|---|
| `nameHebrew` | string ≤200, **required** (`:7`) | yes, `textValue(200)` (`ai-operator.schema.ts:105`) | yes (partial) | yes, required, duplicate-name validator (`supplier-form.component.ts:126-134`) | none. Duplicate check = lower-cased trimmed equality against all live suppliers (`operator-write-tools.js:18,46`); the UI validator `duplicateEntityNameValidator` is the same idea |
| `contactPerson` | string, optional (`:8`) | yes ≤100 | yes | yes | none (schema has no max; the write shape caps 100) |
| `phone` | string, optional (`:9`) | yes ≤30 | yes | yes | none; no format check on suppliers (clients have one) |
| `phone2` | string, optional (`:10`) | yes ≤30 | yes | **not on the form** | allowed by 1008 though the UI has no field for it |
| `email` | string ≤200 + email regex, optional (`:12`) | yes (regex `^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$`, `ai-operator.schema.ts:101`) | yes | yes (`emailValidator`) | none. Used by "send order by email" (`purchase-orders.js:87-102`) |
| `orderCutoffTime` | `"HH:MM"`, optional (`:14`) | **no** | no | yes | add; text with a regex; ask "after what hour does he stop taking orders?" |
| `deliveryDays` | `number[]`, **required** (`:15`) | **no** (forced to `[]` at confirm, `operator-confirm.js:14-17`) | **no** | yes, 7 day chips | **THE GAP.** Needs (a) the key in the strict shape, (b) a list type in the proposal (today string→string only, `ai-operator.schema.ts:47`), (c) a Hebrew-day → index resolver in the skill (see §1), (d) the confirm card to show days as words |
| `minOrderMov` | number, **required** (`:16`) | no (forced to 0) | no | yes, `min=0` | add as a non-negative number (shekels); money-like but NOT in `MONEY_FIELDS` (`shared/schemas/money-fields.ts` has no `suppliers` key) → not hidden from staff, no `editMoney` check |
| `leadTimeDays` | number, **required** (`:17`) | no (forced to 0) | no | yes, `min=0` | add as a non-negative number of days |
| `supplierLogoUrl` | string, optional (`:18`) | no | no | no (set by the catalogue seed / master) | leave out; it is a URL, never typed by a chef |
| `sourceFileId` | string ≤64, optional (`:20`) | no | no | no | server-linked: only `customer-import` / the price-list import stamps it (`customer-import.js:70`); never from an assistant |
| `taxId` | 9 digits, optional (`:22`) | no | no | **no field on the supplier form** (set by invoice reading and customer import, `customer-import.js:68-73`) | could be added: 9-digit company number "ח.פ./ע.מ."; validate `^\d{9}$` |
| `legacyImport`, `legacySupplierCode` | deprecated provenance (`:24-26`) | no | no | no | never |
| `unlinkedFromProducts` | array, server-written (`:28`) | no | no | no | never: it is the memory a delete leaves so a restore puts the prices back (`server/utils/delete-links.js:1-10`) |
| `_masterId`, `_userModified` | lineage (`:29-30`) | no | no | no | stamped by the generic API: `_masterId = _id`, `_userModified = false` on create, `_userModified = true` on each update (`generic.js:676,836`); the POST route strips client-sent values (`generic.js:630`) |

What a supplier needs to be useful for ordering: `deliveryDays`, `leadTimeDays`, `minOrderMov`, `orderCutoffTime`, `email`, and the **prices on products** (`products[].sources[]`, a different entity — a supplier "has" a product only through the product's `sources[].supplierId`, `product.schema.ts:5-16`).

Side effects of supplier writes: a delete soft-deletes and pulls the supplier's price rows out of every product, remembering them in `unlinkedFromProducts` (`generic.js:1600-1602,1618-1626`); a restore puts them back (`generic.js:583-587`); bulk delete (`DELETE /data/suppliers/bulk`) is a hard `deleteMany` and unlinks without memory (`generic.js:1512,1515`). Pushing to master is platform-admin only (`generic.js:1150`).

## 3. Clients — every schema field vs the 1008 write set

Schema: `shared/schemas/entities/client.schema.ts:73-118` (strictObject). Owner-only to write; staff read only `name, phone, tags, kinds` (`shared/schemas/staff-fields.ts:5`; `permissions.js:28`). Module gate: `events` OR `frontdesk` (`modules-pure.ts:65`). Soft delete (`collections.js:50`). Not cloneable.

| field | schema (required?) | 1008 create | 1008 update | UI form (`src/app/shared/client-form`) | gap / what a skill must do |
|---|---|---|---|---|---|
| `name` | string ≤200, **required** (`:75`) | yes ≤200 | yes | yes | none |
| `phone` | `^[0-9+\-\s()]{7,20}$`, **required** (`:76`) | yes, same regex (`ai-operator.schema.ts:102`) | yes | yes | none. Phone is the identity: same last-9-digits = same client; a POST of a known phone returns the EXISTING client with 200 and writes nothing (`generic.js:716-718`); a change to a taken phone is 409 `PHONE_TAKEN` (`generic.js:907-908`) |
| `clientType` | enum `private | business | production_company`, default `private` (`:83`) | **no** | no | yes (`client_type_private`="פרטי", `client_type_business`="עסקי", `client_type_production_company`="חברת הפקה") | add; enum with the three Hebrew labels |
| `companyName` | string ≤200 (`:84`) | no | no | yes ("שם חברה", `client_company_name`) | add (relevant when type ≠ private) |
| `email` | string ≤200, no format check (`:85`) | yes (≤200, no regex) | yes | yes | none |
| `notes` | string ≤2000 (`:86`) | yes, but write shape caps **500** (`ai-operator.schema.ts:116`) | yes | yes ("הערות לקוח") | cap mismatch (500 vs 2000); decide whether to raise |
| `source` | string ≤100 (`:87`) | no | no | yes (free text) | server stamps `'manual'` when empty on create (`generic.js:689`); assistants should send e.g. `'assistant'`? — open question |
| `tags` | string[] ≤12, each ≤40 (`:91`) | **no** | no | edited from the client profile (`client-profile.component.ts:158-177`) | add as a list; reserved tags `vip`, `allergy`, `repeat_no_show` (`RESERVED_CLIENT_TAGS`, `:43`) |
| `language` | enum `he|en|ar|ru` (`:111`) | no | no | no field on the form | optional add |
| `consent` | object (terms, marketing) (`:105-110`) | no | no | no | never (legal record) |
| `sourceFileId` | string ≤64 (`:89`) | no | no | no | never (import link) |
| **server-owned, dropped from every client write** (`CLIENT_SERVER_FIELDS`, `:52-64`): `phoneNormalized, phoneKey, kinds, lifecycle, firstSeenAt, lastContactAt, counters, waId, mergedInto, doNotContact, liveKey` | various | no | no | no | never writable through the generic API (`generic.js:194-199`, stripped in POST `:637` and PUT `:843`). `kinds` (diner/event_client/lead) is set by the server from requests/bookings/events. `doNotContact` only through `PUT /api/v1/clients/:id/do-not-contact` (`routes/clients.js:123`). `mergedInto` only through `POST /api/v1/clients/:id/merge` (`routes/clients.js:76`) |

Side effects of client writes: phone normalisation and `phoneKey` derivation on every write (`generic.js:189-192, 695, 895-898`); first-seen and `counters` zeroed on create (`generic.js:688-692`); delete is soft, **blocked with 409 `CLIENT_IN_USE` while live events use the client** (`generic.js:1593-1597`), frees the phone (`$unset liveKey`, `:1626`); restore re-takes the phone or 409 `PHONE_TAKEN` and a merged client never comes back (`generic.js:562-567`).

## 4. Smallest change that closes the user's example ("add a supplier with its delivery days")

1. `ai-operator.schema.ts`: add to `supplierWriteShape` — `orderCutoffTime` (HH:MM regex), `deliveryDays: z.array(z.number().int().min(0).max(6)).max(7)` (dedupe + sort), `minOrderMov: z.number().min(0)`, `leadTimeDays: z.number().min(0)`; widen `proposalValuesSchema` from `record<string,string>` to a value union (`string | number | number[]`) for `fields` and `before`.
2. `operator-write-tools.js`: add the properties to `fieldsParameter` (with a description that spells "0=Sunday … 6=Saturday, the Israeli week") and give `proposeUpdate`'s compare a structural equality instead of `String(...)` (`:69-70`).
3. `operator-confirm.js`: keep `CREATE_DEFAULTS` only for the keys the member did not give (today the spread is `{ ...fields, ...CREATE_DEFAULTS }`, so **the defaults OVERRIDE the member's values** because `CREATE_DEFAULTS[type]()` is spread last, `operator-confirm.js:44`; this must be flipped to `{ ...CREATE_DEFAULTS[type](), ...fields }` or the new fields would be silently reset).
4. The page's confirm card must render lists (days as "א׳, ד׳"), which is a client change in plan 1007's card.
