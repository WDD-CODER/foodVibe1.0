# Plan 1008 — The operator assistant adds and changes a supplier or a client after the member confirms

Status: draft
Depends-on: 1006, 1007
Snapshot: ba27db6eefba28ed57b1546c632e6bde2094ac47

> Size note for the Planner: 16 files in scope, but 3 are 1006 test files listed only so a Worker may repair them, and 3 are registry or folder-map lines, so the builder writes 3 new services, edits 5 files (schema, tools, prompt, turn, route) and writes 2 test files, in order. The two test files are long (about 14 and 12 cases). If a run is too big, the natural cut is after A5: A1–A5 (the proposing tools and the turn) is useful alone, and A6–A7 (the confirm route and its HTTP proof) is the second half.

## Problem Statement

After plan 1007 a member can ask the assistant questions in a chat, and the page can show a confirm card, but the assistant still cannot propose anything: the server has no tool that does. A chef who says "add a supplier called ירקות הגליל, phone 050-1234567" has to leave the chat and type it into a form.

This plan is step 3 of 3. It adds two tools, `propose_create_item` and `propose_update_item`, and one confirm route. **The model never writes.** A propose tool only checks and prepares: it validates the values, checks the member may do it, checks that the name is free (or that the item exists and is unchanged), and returns a proposal. The turn answers with that proposal, plan 1007's page shows it as a card, and only when the member presses "אישור" the page calls `POST /api/v1/ai/operator/confirm`. That route calls no model and writes through the app's own data API (`POST` or `PUT /api/v1/data/:type`) with the member's own token, so the permission, tenant, staff, module and schema rules of `server/routes/generic.js` decide the write.

The first write set is small and safe: **create and update of suppliers and clients**, text fields only (name, contact person, phones, e-mail, notes). No delete, no money, no products, recipes, events or anything that needs a unit or a category key.

## Goals & Success Criteria

**Primary:** a member asks the assistant in Hebrew to add or change a supplier or a client; the answer carries a proposal; nothing is saved until the member confirms; after the confirm the item is stored exactly as the card showed, by the app's own data API as that member.

- [auto] `pnpm run test:server` → exit 0, and its output names `server/test/operator-write-tools.test.js` and `server/test/operator-write-route.test.js` with no failed test; the 1006 files `server/test/operator-tools.test.js`, `server/test/operator-turn.test.js` and `server/test/operator-route.test.js` still pass (they are in the scope only so a Worker may repair one if a change here breaks it; none of their cases is meant to change).
- [auto] `server/test/operator-write-tools.test.js` "declares two propose tools and no tool that writes": `writeDeclarations().map(d => d.name)` is `['propose_create_item', 'propose_update_item']`, each `parameters.properties.type.enum` is `['suppliers', 'clients']`, and the 1006 `TOOLS` still hold exactly `find_items`, `get_item`, `count_items`.
- [auto] `server/test/operator-write-tools.test.js` "knows the two write types": `OPERATOR_WRITE_TYPES` is `['suppliers', 'clients']`; `OPERATOR_CREATE_FIELDS.suppliers` accepts `{ nameHebrew: 'א' }` and refuses `{}` and `{ nameHebrew: 'א', deliveryDays: [] }`; `OPERATOR_CREATE_FIELDS.clients` refuses a body without `phone`; `OPERATOR_UPDATE_FIELDS.suppliers` refuses `{}` and accepts `{ email: 'a@b.co' }`.
- [auto] `server/test/operator-write-tools.test.js` "a create proposal holds the checked fields and writes nothing": with a fake `api` that has `get` only and an empty list, `propose_create_item { type: 'suppliers', fields: { nameHebrew: ' ירקות הגליל ', phone: '0501234567' } }` answers a result whose `proposal` is `{ action: 'create', type: 'suppliers', label: 'ירקות הגליל', fields: { nameHebrew: 'ירקות הגליל', phone: '0501234567' } }`; the fake `api` got no call other than `get`.
- [auto] `server/test/operator-write-tools.test.js` "drops empty values and refuses what is not allowed": `fields: { nameHebrew: 'א', phone: '', email: null }` gives a proposal with `nameHebrew` only; each of these answers `{ error: 'bad_args' }` with no `get`: `fields` holding `deliveryDays`, `price` or `createdBy`; `type: 'products'`; a client without `phone`; a client `phone: 'abc'`; a supplier `email: 'x'`; a value of 501 characters.
- [auto] `server/test/operator-write-tools.test.js` "does not propose a name that exists": a list holding `{ _id: 's1', nameHebrew: 'ירקות הגליל' }` makes `propose_create_item` for `' ירקות הגליל'` answer `{ error: 'already_exists', id: 's1' }`; a list holding a client with phone `050-123-4567` makes a client create with phone `0501234567` answer `{ error: 'already_exists', id: <that client's _id> }`.
- [auto] `server/test/operator-write-tools.test.js` "an update shows the old value": `get` answers `{ _id: 's1', nameHebrew: 'ירקות הגליל', phone: '050', updatedAt: 5, businessId: 'b', createdBy: 'u' }`; `propose_update_item { type: 'suppliers', id: 's1', fields: { phone: '0501234567' } }` answers the proposal `{ action: 'update', type: 'suppliers', id: 's1', label: 'ירקות הגליל', fields: { phone: '0501234567' }, before: { phone: '050' }, baseUpdatedAt: 5 }`; with the same phone as stored it answers `{ error: 'no_change' }`.
- [auto] `server/test/operator-write-tools.test.js` "staff are refused before any card": with `user` `{ userId: 'u2', businessId: 'b', businessRole: 'staff' }` both propose tools answer `{ error: 'forbidden' }`; with no `user` they answer `{ error: 'forbidden' }` too.
- [auto] `server/test/operator-write-tools.test.js` "turns API refusals into tool errors": a `get` answering 404 gives `{ error: 'not_found' }` for an update; a `get` answering 403 `{ error: 'MODULE_OFF' }` gives `{ error: 'module_off' }` for a client create.
- [auto] `server/test/operator-write-tools.test.js` "the turn returns the proposal and tells the model nothing is saved": `runOperatorTurn` with a scripted model that first calls `propose_create_item` and then answers `הכנתי כרטיס` returns `{ ok: true, reply: 'הכנתי כרטיס', proposal: <the proposal>, steps: [{ tool: 'propose_create_item', ok: true, count: 1 }], model }`; the second request the model got holds a `functionResponse` whose `response` has `pending: true`, no `proposal` key, and a `note` containing `Nothing is saved until the member confirms`.
- [auto] `server/test/operator-write-tools.test.js` "only one proposal per turn": two `propose_create_item` calls in one model answer give the first a proposal and the second `{ error: 'one_change_at_a_time' }`; the turn's `proposal` is the first.
- [auto] `server/test/operator-write-tools.test.js` "the request declares the propose tools and the prompt says nothing is saved until confirm": `buildOperatorBody(...)` has the five tool names in `tools[0].functionDeclarations`, and its system instruction contains `nothing is saved until the member confirms` and does not contain `cannot create or change anything yet`.
- [auto] `server/test/operator-write-tools.test.js` "no file the model reaches requires the write caller": the text of `operator-tools.js`, `operator-write-tools.js`, `operator-turn.js` and `operator-prompt.js` has no `operator-write-api`; `Object.keys(createWriteCaller({ baseUrl: 'http://127.0.0.1:1', authorization: 'Bearer x', requestId: 'r' }))` is `['post', 'put']`.
- [auto] `server/test/operator-write-tools.test.js` "logs ids and types only": after a create proposal with name `ירקות הגליל` and phone `0501234567`, an update proposal and a `confirmProposal` call with fake callers, the JSON of every logged object has neither the name nor the phone, and holds `event`, `tool` or `action`, `type`, `status`, `ms` and ids only.
- [auto] `server/test/operator-write-route.test.js` "a turn with a proposal answers the card and writes nothing": the fake model calls `propose_create_item` for a supplier and then answers a text; the reply is 200 with `proposal.action` `'create'`, and the `suppliers` collection has no document for that business.
- [auto] `server/test/operator-write-route.test.js` "confirm creates a supplier through the data API": `POST /api/v1/ai/operator/confirm` with that proposal answers 200 `{ ok: true, action: 'create', type: 'suppliers', id, label: 'ירקות הגליל' }`; the stored document has `nameHebrew`, the caller's `businessId`, `createdBy` equal to the caller's `userId`, `schemaVersion` 2, `deliveryDays` `[]`, `minOrderMov` 0 and `leadTimeDays` 0.
- [auto] `server/test/operator-write-route.test.js` "confirm updates one field and keeps the rest": a seeded supplier with `phone` and `email`; an update proposal for `phone` with the stored `updatedAt` as `baseUpdatedAt` answers 200; the stored `phone` is the new one, `email` is unchanged and `updatedAt` is larger.
- [auto] `server/test/operator-write-route.test.js` "confirm refuses an item that changed since the card": `baseUpdatedAt` differs from the stored `updatedAt` → 409 `{ error: 'changed_since' }` and the document is unchanged.
- [auto] `server/test/operator-write-route.test.js` "confirm twice does not make two": two identical supplier create confirms answer 200 and then 409 `{ error: 'already_exists' }`, one document; two client create confirms with the same phone written differently answer 200 and 409 `{ error: 'already_exists' }`, one document.
- [auto] `server/test/operator-write-route.test.js` "staff may not": a staff token on `confirm` answers 403 `{ error: 'forbidden' }` and nothing is written; a staff turn whose model proposes gets the tool result `{ error: 'forbidden' }` and the answer has no `proposal`.
- [auto] `server/test/operator-write-route.test.js` "another business's item is not found": an update proposal for a supplier of business A, confirmed by the owner of business B → 404 `{ error: 'not_found' }`, the document is unchanged.
- [auto] `server/test/operator-write-route.test.js` "a module that is off": a business whose modules are `[]` confirming a client create → 403 `{ error: 'module_off' }`, nothing written.
- [auto] `server/test/operator-write-route.test.js` "confirm calls no model": after a successful confirm the stubbed `fetch` was never called and the `aiUsage` collection has no row.
- [auto] `server/test/operator-write-route.test.js` "bad confirm bodies are refused": each of these answers 400 `{ error: 'invalid' }` and writes nothing: `type: 'products'`; a `fields` key `price`; an update without `id`; an update without `baseUpdatedAt`; a create with an `id`; a body with an extra top-level key; no body.
- [auto] `server/test/operator-write-route.test.js` "off in production": with `NODE_ENV=production` and no `AI_OPERATOR`, `confirm` answers 404; with `AI_OPERATOR=1` it is reached (a valid create answers 200).
- [auto] `pnpm run build:schemas` → exit 0.
- [auto] `node scripts/reuse-lint.mjs --check-registry` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Assistant page (`/assistant`), dev server with the AI key, owner account, 1440 px · type "תוסיף ספק בשם ירקות הגליל, טלפון 050-1234567" and press Enter · a short answer says a card is ready, and a card "להוסיף ספק?" shows two rows, "שם" with "ירקות הגליל" and "טלפון" with the number; open `/suppliers/list` in another tab · the supplier is not there yet; press "אישור" on the card · the card goes, a line "נוסף: ירקות הגליל" appears in the thread, and after a refresh the supplier is in the list.
- [human] Assistant page (`/assistant`), same setup · type "תוסיף לקוח בשם דנה כהן" (no phone) · the assistant asks for the phone and shows no card; then type "הטלפון שלה 052-7654321" · a card "להוסיף לקוח?" shows the name and the phone; press "ביטול" · the line "בוטל. שום דבר לא נשמר." appears and `/clients` has no new client.
- [human] Assistant page (`/assistant`), same setup · type "תשנה את הטלפון של ירקות הגליל ל-052-7654321" · a card "לעדכן ספק?" shows the "טלפון" row with the old number crossed out and the new one; press "אישור" · the line "עודכן: ירקות הגליל" appears and the supplier's page shows the new phone.
- [human] Assistant page (`/assistant`), same setup · type "מחק את הספק ירקות הגליל" and then "תשנה את המחיר של עגבניות ל-5" · the assistant says it cannot do each one, in one sentence, and no card appears.

## Execution Mode
- Parallel: yes
- Concurrent plans: any plan that does not write a file of `server/services/operator-*.js`, `server/routes/ai/operator.js`, `shared/schemas/ai-operator.schema.ts` or `docs/brain/component-families.md`
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/ai-operator.schema.ts
server/services/operator-write-api.js
server/services/operator-write-tools.js
server/services/operator-confirm.js
server/services/operator-tools.js
server/services/operator-prompt.js
server/services/operator-turn.js
server/routes/ai/operator.js
server/test/operator-write-tools.test.js
server/test/operator-write-route.test.js
server/test/operator-tools.test.js
server/test/operator-turn.test.js
server/test/operator-route.test.js
server/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — a write happens in one place, `confirmProposal`, and only by `POST` or `PUT /api/v1/data/:type[/:id]` on the server itself with the caller's own `Authorization` header, so `assertCan`, `stampNew`, the staff rules, `requireModuleForType`, the schema check and the product-name and client-phone rules of `server/routes/generic.js` decide every write; the business is the one in the signed token. `can` from `server/utils/permissions.js` is called (not copied) before a card is shown and again before the write, so a staff member never sees a card the API would refuse. Nothing writes to the database directly.
- INV-2: preserves — the new services hold no database call and no scoped query.
- INV-3: preserves — one confirm is one request for one document; nothing loops writes.
- INV-4: preserves — the proposal fields are Zod schemas in `shared/schemas/ai-operator.schema.ts` (strict, per type), and the stored document is checked again by the entity schema inside `generic.js`.
- INV-6: preserves — no new model call: the propose tools run inside the existing turn (`askOperatorModel` is still the only `callGemini` call) and the confirm route calls no model at all.

## Reuse Check

- operator write pieces (`operator-write-tools`, `operator-confirm`, `operator-write-api`) — family: operator-assistant — rung: 3 — why: same family as plan 1006's read tools; the propose tools sit in their own file with their own registry so the 1006 test "declares three tools" stays true, and the write caller is a second file on purpose, so no tool the model reaches can require it

## Adopt Check

- none — why: no rung-4 row and no package.json in scope; the write path is the app's own data API (the decision of plan 1006 stands: no `ai` SDK, which would bypass the model chain, the ledger and the caps)

## Defaults

- confirm-destructive-action — exception — why: nothing is deleted or discarded in this plan; every create or update waits for the confirm card of plan 1007
- unsaved-changes-on-leave — exception — why: no form and no screen; the card of plan 1007 is the only step before a write
- deleted-product-keeps-recipe-row — exception — why: no product and no delete is touched
- ai-knows-now — exception — why: the propose tools carry names, phones and e-mails only, no date; `todayBlock` stays in the prompt and is proved by plan 1006's test "tells the model the date"
- loading-and-error-states — exception — why: server only, nothing is shown; the trigger word comes from the `server/` paths
- one-breakpoint-set — exception — why: server only, no stylesheet; the trigger word comes from the `server/routes/` paths
- unit-dropdown-add — exception — why: no dropdown and no unit is written; the first write set avoids every field that needs a unit or category key

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Symbols this plan relies on: from plan 1006 `createApiCaller`, `defaultBaseUrl` (`server/services/operator-api.js`), `TOOLS`, `runTool`, `declarations` and the unexported `readList`, `apiError` (`server/services/operator-tools.js`), `OPERATOR_SYSTEM_PROMPT`, `buildOperatorBody` (`server/services/operator-prompt.js`), `runOperatorTurn` (`server/services/operator-turn.js`), `operatorEnabled`-style gate, `operatorLimiter`, `askOperatorModel` and the `POST /turn` handler (`server/routes/ai/operator.js`), `OPERATOR_READ_TYPES`, `OPERATOR_TEXT_MAX`; from plan 1007 `operatorProposalSchema`, `operatorConfirmRequestSchema`, `operatorConfirmResponseSchema`, `OPERATOR_CONFIRM_ERRORS` (`shared/schemas/ai-operator.schema.ts`); `can` (`server/utils/permissions.js`); `verifyToken` (`server/middleware/auth.js`); the routes `GET /:type`, `GET /:type/:id`, `POST /:type`, `PUT /:type/:id` and `OWNER_ONLY_TYPES` containing `clients` and `suppliers` (`server/routes/generic.js`, `server/utils/permissions.js`); `buildTestApp`, `signTestToken`, `testDb` (`server/test/helpers/app.js`); the family heading `operator-assistant` in `docs/brain/component-families.md`.

## User Stories
- As a chef, I want to tell the assistant "add a supplier called X, phone Y" and press one confirm button, so that I do not have to open a form and type it again.
- As a chef, I want to see every value before it is saved and be able to cancel, so that a wrong guess of the assistant never reaches my data.
- As a business owner, I want the assistant to change only what the signed-in member may change, with the same rules as the forms, so that a staff member cannot use the chat to do what the app forbids.
- As Dandan, I want the model to have no way to write at all, so that a confused or tricked model can at worst show a wrong card.

## Functional Requirements

### Must Have (P0)
- [ ] Two tools, `propose_create_item` and `propose_update_item`, for the types `suppliers` and `clients`; they write nothing, and they have no way to call a write.
- [ ] Fields the tools accept (every value a trimmed text): suppliers `nameHebrew` (1–200), `contactPerson` (1–100), `phone` (1–30), `phone2` (1–30), `email` (1–200, one `@` and a dot after it); clients `name` (1–200), `phone` (7–30, digits, `+`, `-`, spaces and brackets), `email` (1–200), `notes` (1–500). A create needs `nameHebrew` for a supplier and `name` and `phone` for a client. An update needs at least one field and cannot clear a field. Empty and null values are dropped before checking; any other key is `bad_args`.
- [ ] Before a card: the member may do it (`can`), the module is on (the API answers), the supplier name is free (case and edge spaces ignored) or the client's phone is not already a client's (last 9 digits), an update's item exists and really changes something.
- [ ] A turn answers `{ reply, steps, model, proposal? }`; at most one proposal per turn; the model is told the card is shown and nothing is saved.
- [ ] `POST /api/v1/ai/operator/confirm` with `{ proposal }`: same gate as the turn (404 in production without `AI_OPERATOR=1`), `verifyToken`, the operator limiter; no model call, no allowance use; checks the proposal again from scratch; writes by the data API as the caller; answers `{ ok, action, type, id, label }` or `{ error }` with `error` one of `module_off`, `forbidden`, `not_found`, `changed_since`, `already_exists`, `invalid`, `unavailable`.
- [ ] An update is refused with `changed_since` when the item's `updatedAt` is not the `baseUpdatedAt` of the card.
- [ ] Logs carry ids, tool or action names, types, statuses and durations only: never a name, a phone, an e-mail or a note.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: none — no screen: this plan is server only; the card and the thread are plan 1007's page
- No translation keys: plan 1007 holds every key the card and the refusals need (`op_card_*`, `op_err_*`, `op_saved_*`). The model answers in the language of the user's last message; the system instruction stays English.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Define what the assistant may write and how it asks — append to the schema file: `OPERATOR_WRITE_TYPES = ['suppliers', 'clients'] as const`; per-type strict field schemas, every value `z.string().trim()` with the limits of the Must Have (`email` of a supplier with the regex `^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$`, `phone` of a client with `^[0-9+\-\s()]{7,20}$`); `OPERATOR_CREATE_FIELDS = { suppliers: z.strictObject({ nameHebrew (required), contactPerson, phone, phone2, email (optional) }), clients: z.strictObject({ name, phone (required), email, notes (optional) }) }`; `OPERATOR_UPDATE_FIELDS` with the same keys all optional and a refinement of at least one key; `proposeCreateArgsSchema = z.strictObject({ type: z.enum(OPERATOR_WRITE_TYPES), fields: z.record(z.string(), z.unknown()) })` and `proposeUpdateArgsSchema` with `id: z.string().min(1).max(64)` added. Nothing from plan 1006 or 1007 is changed — shared/schemas/ai-operator.schema.ts
- [x] A2: Give the confirm step its own way to write, apart from the read caller — `createWriteCaller({ baseUrl, authorization, requestId })` returns exactly `{ post(path, body), put(path, body) }`, built like `createApiCaller` (`node:http`, same headers and 8,000 ms limit, `Content-Type: application/json`, the JSON body written with its `Content-Length`; answers `{ status, body }`, or `{ status: 0, body: null }` on a network error or a timeout). It is required by `operator-confirm.js` and the route only. `createApiCaller` is not touched, so 1006's "only GET" test stays true — server/services/operator-write-api.js
- [x] A3: Teach the assistant to prepare a change — export `readList` and `apiError` from `operator-tools.js` (add them to `module.exports`; nothing else changes there). In the new file: `WRITE_TOOLS` of `{ name, description, parameters, run }` with `writeDeclarations()` and `runWriteTool(name, args, { api, log, user, proposalMade })`. Declarations (English, one sentence on what it does and one on when to use it): `propose_create_item { type, fields }` and `propose_update_item { type, id, fields }`; `type` is an enum of `OPERATOR_WRITE_TYPES`; `fields` is an object with the optional string properties `nameHebrew`, `name`, `contactPerson`, `phone`, `phone2`, `email`, `notes`, each with a short description. `runWriteTool`: unknown name → `{ error: 'unknown_tool' }`; `proposalMade` → `{ error: 'one_change_at_a_time' }`; the args are checked with the A1 schema, `fields` cleaned of null and `''` and checked with the per-type create or update schema, any failure → `{ error: 'bad_args' }` and no call; no `user` or `can(user, 'create' | 'edit', …)` refused → `{ error: 'forbidden' }`. Create: `readList(api, type)` (failure → `apiError`), a supplier whose trimmed lower-case `nameHebrew` equals the new one, or a client whose `phone` shares the last 9 digits with the new one → `{ error: 'already_exists', id }`; else `{ proposal: { action: 'create', type, label: <the name>, fields } }`. Update: `api.get('/data/' + type + '/' + encodeURIComponent(id))` with the same not-a-document guard as `get_item` (an array or a body without `_id` → `not_found`); `can(user, 'edit', { type, doc: item })`; the fields whose trimmed value differs from the stored text are kept, none left → `{ error: 'no_change' }`; a renamed supplier whose new name another supplier has → `already_exists`; else `{ proposal: { action: 'update', type, id, label: <stored name>, fields: <the changed ones>, before: <the stored text of those keys that exist, each cut to 500>, baseUpdatedAt: item.updatedAt ?? 0 } }`. Each run logs `operator.tool.ok` or `operator.tool.failed` with `{ tool, type, status, count, ms }` only — server/services/operator-write-tools.js, server/services/operator-tools.js
- [x] A4: Tell the model about the new tools and the new rules — `buildOperatorBody` sends `functionDeclarations: [...declarations(), ...writeDeclarations()]`. In `OPERATOR_SYSTEM_PROMPT` replace the sentence "You can look things up and cannot create or change anything yet, so when asked to change something, say so in one sentence." with four lines (English): "You cannot save anything yourself. To add or change a supplier or a client, call propose_create_item or propose_update_item: it shows the member a card, and nothing is saved until the member confirms." · "After a proposal, say in one sentence what you prepared and that it waits for the member's confirmation. Never say that something was added or changed unless an assistant line in the conversation says so." · "Before you propose a new item, call find_items to check that its name is not taken. Before you propose a change, find the item with find_items and use its _id. Use only values the member gave you; when a needed value is missing (a client needs a phone), ask for it." · "For anything else you cannot change (other kinds of items, deleting, prices), say so in one sentence." All other lines stay as they are — server/services/operator-prompt.js
- [x] A5: Let the turn carry a proposal — `runOperatorTurn({ messages, ask, api, log, now, user })` (`user` is new and optional): a call whose name is one of `writeDeclarations()` goes to `runWriteTool` with `{ api, log, user, proposalMade: proposal !== null }`, every other call to `runTool` as before. A result with `proposal` is kept (the first only) and the model gets `{ pending: true, note: 'A card with this change is shown to the member. Nothing is saved until the member confirms.' }` in its place; the step is `{ tool, ok: !result.error, count: result.proposal ? 1 : <as before> }`. A successful turn returns `proposal` too when there is one. Everything else, including the five-call limit, stays — server/services/operator-turn.js
- [x] A6: Write only after the member confirms — `confirmProposal({ proposal, api, writeApi, user, log })` in the new file: the proposal must pass `operatorConfirmRequestSchema`'s proposal schema and then, for the confirm, `type` in `OPERATOR_WRITE_TYPES`, `fields` valid for the action (A1 schemas), a create without `id`, an update with `id` and a numeric `baseUpdatedAt` — else `{ error: 'invalid' }`; `can` (`create` or `edit`) refused → `forbidden`. Create: the same duplicate check as the tool (`already_exists`), then `writeApi.post('/data/' + type, { ...fields, ...CREATE_DEFAULTS[type] })` with `CREATE_DEFAULTS = { suppliers: { deliveryDays: [], minOrderMov: 0, leadTimeDays: 0 }, clients: {} }` (fixed values, not from the model); a client answer with status 200 means the phone was already a client's and nothing was written → `already_exists`; status 201 → `{ ok: true, action, type, id: body._id, label }`. Update: `api.get` the item (same guard; 403 `MODULE_OFF` → `module_off`, 404 → `not_found`), `(item.updatedAt ?? 0) !== baseUpdatedAt` → `changed_since`, the renamed-name check, then `writeApi.put('/data/' + type + '/' + encodeURIComponent(id), fields)` (the data API merges the fields into the stored document); 200 → `ok`. A write answer is mapped: 400 → `invalid`, 403 with `MODULE_OFF` → `module_off`, other 403 → `forbidden`, 404 → `not_found`, 409 → `already_exists`, anything else → `unavailable`. `label` is the new name when the fields have one, else the stored name. Logs `operator.write.ok` or `operator.write.failed` with `{ action, type, id, status, error, ms }` only. Then the route: `POST /confirm` on the operator router with the same gate, `verifyToken` and `operatorLimiter` as `/turn`, no `GEMINI_API_KEY` check and no model; a body that fails `operatorConfirmRequestSchema` answers 400 `{ error: 'invalid' }`; the answer status is 200 for ok and by error: `invalid` 400, `forbidden` 403, `module_off` 403, `not_found` 404, `changed_since` 409, `already_exists` 409, `unavailable` 502, with the body `{ error }`. The `/turn` handler passes `user: req.user` to `runOperatorTurn` and adds `proposal` to its answer when the turn has one — server/services/operator-confirm.js, server/routes/ai/operator.js
- [x] A7: Prove it with fake callers and with the real app — `server/test/operator-write-tools.test.js`: fake `api` objects with `get` only and a fake `log`, `runWriteTool` and `runOperatorTurn` with a scripted `ask`, `confirmProposal` with fake `api` and `writeApi`; one `it` per [auto] item that names the file. `server/test/operator-write-route.test.js`: the way `server/test/operator-route.test.js` starts (`buildTestApp()`, `app.listen(0)`, `process.env.PORT`, the model faked by stubbing global `fetch`, fixtures with `testDb()` and valid supplier and client documents with `_id`, `businessId`, `userId`, `createdBy`, `createdAt`, `updatedAt` and `schemaVersion: 2`); one `it` per [auto] item that names the file — server/test/operator-write-tools.test.js, server/test/operator-write-route.test.js
- [x] A8: Record the new pieces — add the three services and the two test files to the folder map and note the `/confirm` route on the `routes/ai/operator.js` row; add the new modules to the `operator-assistant` family entry ("Plan 1008: writes only after a confirm: `propose_*` tools, `confirmProposal`, `createWriteCaller`; a tool the model reaches never requires the write caller"); regenerate the inventory with `node scripts/inventory.mjs` — server/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md

## Technical Considerations
- Dependencies: plan 1006 (the turn, the read tools, the router, the gate and the limiter), plan 1007 (the schemas of the proposal and the confirm, and the card that shows it), `server/routes/generic.js` (called over HTTP, not changed), `server/utils/permissions.js` (`can`, called, not changed).
- New files needed: `server/services/operator-write-api.js`, `server/services/operator-write-tools.js`, `server/services/operator-confirm.js`, `server/test/operator-write-tools.test.js`, `server/test/operator-write-route.test.js`.
- Model changes: none (no entity shape). New Zod schemas for the tool arguments and the allowed fields.
- Backend / API: new `POST /api/v1/ai/operator/confirm`; `POST /api/v1/ai/operator/turn` may now answer a `proposal`. A dedicated confirm route, not the generic contract, because it checks a proposal and maps errors for the card; the write itself is the generic route.
- Auth and validation: any signed-in member reaches both routes (`verifyToken`); what the member may do is decided twice by `can` and then by `generic.js` itself (staff cannot write suppliers or clients at all; a consultant may). The proposal is validated by Zod on the way in and again on confirm: the page sends back what it got, and a browser that changes it can do no more than the same member could do with the data API directly.
- Security surface: the model is untrusted and now influences what is shown, never what is written: it has no write caller, and its arguments are limited to a closed type set, closed field names, and short strings. Stored text it read (a supplier's note) can contain instructions; the prompt marks tool results as data, and the worst outcome is a wrong card that the member sees in full (every value that will be written is on the card; the fixed defaults of a new supplier are constants in code) and can cancel. A proposal is not signed (decided: it grants nothing the member's token does not already grant). No new secret.
- Data / migration: none.
- Model option (plan check): code cannot turn a sentence like "תוסיף ספק ירקות הגליל, 050…" into field values, so the model does the understanding (which tool, which fields) and code checks its work (Zod, `can`, duplicates, the API's own rules, the member's confirm). Cost on Dandan's key: the same 2 to 5 calls per turn as plan 1006 on the free tier; the confirm costs no model call. Not tried on a real model before saving (no key in the planning chat): the first three `[human]` items are that try.
- Known limits: a supplier's duplicate check reads the whole list (as `find_items` does, 1006's known cost); two members confirming the same new supplier at the same instant can both pass the duplicate check (the generic route has no unique index on supplier names); an update cannot clear a field and cannot touch a client's tags, kinds or consent.
- Project checks: `pnpm run test:server`; `pnpm run build:schemas`; `node scripts/reuse-lint.mjs --check-registry`; `node scripts/log-query.mjs --since=plan-start --level=error`; folder map (`server/breadcrumbs.md` in scope); Reuse Check row with a family; no page, so no recipe, no dictionary key and no hotspot.

## Out of Scope
- The chat page and the confirm card (plan 1007).
- Delete, restore, merge, or any other write than create and update.
- Types other than suppliers and clients: products, recipes, dishes, equipment, venues, events, requests, bookings, invoices, stock, taxonomy terms. Products and the like need a unit or category key resolved through the dictionary, which belongs to its own plan.
- Money fields (prices, minimum order value), a supplier's delivery days, a client's tags, kinds, consent and do-not-contact flag.
- Several changes in one turn, undo, a history of what the assistant changed, an activity-log entry (the default `activity-log-on-write` is not on).
- Voice input, WhatsApp, an MCP server.
- Storing conversations or proposals on the server.
- A module key and a price for the feature (the switch stays `AI_OPERATOR`).
- A paid model; the Hebrew eval set; a server-side text filter or paging for the generic read.

## Critical Questions
- Q: Which types and fields first? A: suppliers and clients, text fields only (decided by Claude: both are owner-only types, so staff can never reach the write; their fields are plain text, so no unit, category, allergen or price key has to be resolved through the dictionary, which the Hebrew-canonical rules forbid guessing).
- Q: Is delete included? A: no (decided by Claude: a delete needs the typed-confirm rule and the link rules of `delete-links.js`; the first write set should not be able to take anything away).
- Q: Who writes, the model's tool or a separate route? A: a separate confirm route that calls no model (decided by Claude: the model then has no write path at all, and the write is exactly "the member pressed the button").
- Q: Is the proposal signed so the page cannot change it? A: no (decided by Claude: the member's own token can already do anything the confirm route does through the data API, so a signature would protect nothing; the route re-validates everything instead).
- Q: What if the item changed between the card and the confirm? A: the confirm is refused with `changed_since` and the page tells the member to ask again (decided by Claude: a silent overwrite of a newer edit is worse than one more question).
- Q: What if the name or the phone is already there? A: no card; the model is told `already_exists` with the id, so it can offer to update that item (decided by Claude: duplicates are the most likely mistake of a model that heard "add"; the confirm checks again for a double press).
- Q: How many changes per turn? A: one (decided by Claude: one card at a time keeps the confirm step simple to read and to test).
- Q: Can staff use it? A: they are refused before any card for these two types (decided by Claude: `OWNER_ONLY_TYPES` already says staff never write suppliers or clients; the tool calls the same `can`).
- Q: Can an update clear a field? A: no (decided by Claude: "make it empty" is rare and the stored-null rules of the data API make it easy to get wrong; a later plan can add it).
- Q: Which limit applies to the confirm route? A: the operator limiter, 60 per 15 minutes per user, on top of the data API's own write limit (decided by Claude: no new number to choose).

## Execution Notes

- Focused server tests (`npx vitest run` on operator-write-tools, operator-write-route, operator-tools, operator-turn, operator-route, taxonomy-terms-api) → 6 files, 82 tests passed.
- `ng test --include` operator-chat.service.spec.ts + assistant.page.spec.ts → 21 SUCCESS.
- `pnpm run build:schemas` → exit 0. `reuse-lint --check-registry` → exit 0. `log-query --level=error` → exit 0 (SKIP: no database configured).
- kit-manifest-check, kit-checks (9), override-check, lint:icons, lint:no-native-select, plan-ledger-check, breadcrumbs-check → exit 0. ci-scope-check → exit 0 (skipped, it read no branch name).
- `node scripts/scope-check.mjs --diff=origin/orch/run-1006` (worktree copy) → SCOPE: ok. The main folder's copy, run from here, checked the main folder's files and said `out`.
- A client's changed phone is also checked against other clients before the card (Must Have "Before a card"), not only a renamed supplier.
- `pnpm run test:server`, `test:ci`, `lint`, `build`: left to the gate.
