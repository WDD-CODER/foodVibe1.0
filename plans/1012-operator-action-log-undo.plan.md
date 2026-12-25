# Plan 1012 — Every assistant action is logged with what it changed, and the member can undo the last one

Status: draft
Depends-on: 1011
Snapshot: 54989ed1

> Size note for the Planner: 21 paths in scope, but 6 are not real writing: 3 are repair-only tests (`server/test/operator-write-tools.test.js` and `server/test/operator-write-route.test.js` of plan 1011, whose fixtures the log and the single-use ids change, and `server/test/erase-client.test.js`, whose expected counts gain one key) and 3 are map, registry or inventory lines. The builder writes 5 new files (the entity schema, `action-log.js`, `operator-undo.js` and 2 test files), adds one block each to 6 existing files (collections, indexes, business delete, client erase, schema index, shared operator schema) and edits the confirm step, the turn, the prompt and the route. The cut point is **after A4**: A1–A4 (schema, collection, indexes, the log service, the delete and erase hooks) leave the log filling up and are useful alone; A5–A8 (the undo tools, the undo route and their proofs) are the second half.

## Problem Statement

After plan 1011 the assistant changes the member's data (adds, edits, trashes, restores) in plans of up to 20 steps, but nothing remembers what it did. The owner decision of 2026-12-25 (`docs/operator/program.md`) says every action is written to the assistant's action log (who, what, before and after, when, which request) and the last one can be undone from the chat. Today a wrong card confirmed in a hurry means the member must work out by hand what the old values were; a proposal id works once only per server process (plan 1011 keeps them in memory); and there is no way to ask "what did you do today?".

This plan adds the log and the undo, server only:

1. **The log** — a server-only collection `assistantActions` with one row per proposal (written when a turn answers a plan) and one row per executed step (written as the step starts and completed when it ends), each with the member, the business, the action id, the tool, the arguments, the **before and after** of what changed, the HTTP status, the model, the request id and the plan id. Rows go by themselves after 30 days.
2. **Single-use for good** — the step row is created by a unique index on (business, proposal id), so a proposal id works once even after a restart or on a second server.
3. **Undo** — the tool `undo_last` prepares a card for the member's own newest undoable step; `POST /api/v1/ai/operator/undo` puts the item back **through the app's own data API** (undo of an add = Trash; of a trash = restore; of a restore = Trash; of an edit = the old values) and refuses with `changed_since` when the item changed after the assistant's step.
4. **"What did I do today"** — the read tool `my_actions_today`.

**The model still never writes.** `undo_last` only prepares a card; the undo route writes, and only after the member pressed the button. The card that shows an undo is plan 1014; until then the turn carries it as `undo` and the widget of plan 1009 does not show it.

## Goals & Success Criteria

**Primary:** after the assistant added a supplier, the member says "תבטל" and confirms the card; the supplier is in the Trash. After the assistant changed a phone, an undo puts the old phone back; if someone edited that supplier in between, the undo is refused with `changed_since` and nothing changes. Every step the assistant ran is a row with its before and after.

Server tests run with `pnpm run test:server` (on a plan branch it runs the test files the plan's diff names, `scripts/test-server.mjs`); each named case is one `it` title in the file named. There is no `[human]` item: the card for an undo is plan 1014, so nothing here can be judged by a person yet; plan 1014 carries the human cards for undo.

- [auto] `pnpm run test:server` → exit 0, and the output names `server/test/operator-action-log.test.js` and `server/test/operator-undo-route.test.js` with no failed test; `server/test/operator-write-tools.test.js`, `server/test/operator-write-route.test.js` (plan 1011) and `server/test/erase-client.test.js` still pass (listed only so a Worker may repair a fixture or an expected count; none of their cases is meant to change, except that the expected `counts` of `runErase` in `server/test/erase-client.test.js` gain `actions: 0`).
- [auto] `server/test/operator-action-log.test.js` "the collection is server-only with a schema and indexes": `COLLECTIONS` has `{ name: 'assistantActions', userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }`; `SCHEMA_BY_COLLECTION.assistantActions` exists; the test database's `assistantActions` has the indexes `assistant_actions_user_created` (`businessId`, `userId`, `createdAt` -1), `assistant_actions_step_unique` (unique, `businessId`, `proposalId`, partial on `row: 'step'`), `assistant_actions_proposal` (`businessId`, `proposalId`, `row`) and `assistant_actions_ttl` (`expiresAt`, `expireAfterSeconds` 0); `GET /api/v1/data/assistantActions` answers 403 (not a data API type).
- [auto] `server/test/operator-action-log.test.js` "logs a row per proposal with ids, tool, model and plan": `logProposals` for a plan of two steps from member `u1` of business `b1`, model `m1`, request `r1` writes two rows `row: 'proposal'` with the same `planId`, `stepIndex` 0 and 1, `proposalId`, `action`, `kind`, `tool` (`propose_create`, `propose_update`), `type`, `args` (the proposal's fields), `model: 'm1'`, `requestId: 'r1'`, `userId: 'u1'`, `businessId: 'b1'`, `expiresAt` 30 days after `createdAt`; each row passes `assistantActionSchema`; no row has a key `text`, `reply` or `messages`.
- [auto] `server/test/operator-action-log.test.js` "a step row is reserved once per proposal": `beginStep` answers `{ ok: true, token }` the first time and `{ ok: false, error: 'already_used' }` the second time for the same business and proposal id, and `{ ok: true }` for the same id in another business; one row exists per business.
- [auto] `server/test/operator-action-log.test.js` "finishing a step records before, after, status and the item's version": after `beginStep` and `finishStep` with `{ ok: true, status: 200, before: { phone: '050' }, after: { phone: '052' }, updatedAtAfter: 9, ms: 4 }` the row has those values, `ok: true`, and still passes the schema; `finishStep` with `ok: false, error: 'changed_since'` stores `ok: false` and the error code only.
- [auto] `server/test/operator-action-log.test.js` "the last undoable action is the member's own, newest, whole and recent": rows of two members, an older step, a failed step, a step older than 24 hours, an `undo` row and an already undone step; `lastUndoable` answers the newest step of the asking member that has `ok: true`, a kind of `create`, `update`, `trash` or `restore`, no `undoneAt`, and is less than 24 hours old; another member's step and another business's step are never answered; with none it answers `null`.
- [auto] `server/test/operator-action-log.test.js` "my actions today lists the member's rows since midnight in Israel": with `now` 2026-12-25T10:00:00Z the day starts 2026-12-24T22:00:00Z; a row at 21:59Z the day before is left out; rows are newest first, at most 30, and carry `at`, `action`, `kind`, `type`, `label`, `ok`, `error`, `undone` and no `before`, `after` or `args`.
- [auto] `server/test/operator-action-log.test.js` "a log that cannot be written does not stop the work": with a collection whose `insertOne` throws, `logProposals` resolves without throwing and logs one warning with no values; `confirmPlan` with the log-backed `reserve` falls back to the in-memory set and still runs the step.
- [auto] `server/test/operator-action-log.test.js` "the app log carries ids only": every object passed to `log.info` or `log.warn` by `logProposals`, `beginStep`, `finishStep`, `lastUndoable` and `runUndoTool` has none of the names, phones or numbers used in the arguments and holds only `event`, `action`, `kind`, `type`, `status`, `count`, `error`, `id`, `planId` and `ms`.
- [auto] `server/test/operator-action-log.test.js` "deleting a business deletes its action rows": `deleteBusinessServerData` for business `b1` removes its `assistantActions` rows and leaves those of `b2`; its counts hold `assistantActions` with the number removed.
- [auto] `server/test/operator-action-log.test.js` "erasing a client removes the rows about that client": `runErase` with `write: true` for a client of business `b1` deletes the `assistantActions` rows whose `type` is `clients` and whose `targetId` is a deleted client or whose `args` or `before` or `after` hold the erased phone, and keeps the others; `counts.actions` says how many; without `write` the rows stay and the count is still given.
- [auto] `server/test/operator-undo-route.test.js` "records every proposal and every confirmed step": a turn whose model proposes a supplier create answers 200 and the collection holds one `proposal` row for that business and member; `POST /api/v1/ai/operator/confirm` of that plan answers 200 and the collection holds one `step` row with `ok: true`, `status` 201, `after` holding the supplier's name, `updatedAtAfter` equal to the stored `updatedAt` and `model` equal to the one the turn used; a failed step (an update of an id that does not exist) gets a row with `ok: false` and `error: 'not_found'`.
- [auto] `server/test/operator-undo-route.test.js` "a proposal id stays used after a restart": confirming the same plan twice answers 200 and then 409 `{ error: 'already_used', failedStep: 0, done: [] }` even after the in-memory set of plan 1011 was emptied (`_resetUsedForTests`), and the collection holds one step row for it.
- [auto] `server/test/operator-undo-route.test.js` "undo of an add moves the item to the Trash": after a confirmed supplier create, a turn whose model calls `undo_last` answers 200 with `undo` (a proposal with `action: 'L1'`, `kind: 'special'`, `type: 'suppliers'`, `targetId` the new supplier, `undoOf: { kind: 'create', type: 'suppliers', label }`) and no `plan`; `POST /api/v1/ai/operator/undo` with it answers 200 `{ ok: true, undone: { kind: 'trash', type: 'suppliers', targetId, label } }`; the stored supplier has `deletedAt`; the step row has `undoneAt` and an `undo` row exists with `ok: true`.
- [auto] `server/test/operator-undo-route.test.js` "undo of an edit puts the old values back": a confirmed update of a supplier's `phone` and `deliveryDays` (`deliveryDays` from `[0]` to `[0, 3]`), then the undo, answers 200; the stored `phone` and `deliveryDays` are the old ones; `updatedAt` is larger; the undo card's `fields` are the old values and its `before` the values then stored.
- [auto] `server/test/operator-undo-route.test.js` "undo of a trash restores and undo of a restore trashes": confirmed trash then undo → the supplier is listed again with its prices back; confirmed restore then undo → it is in the Trash again.
- [auto] `server/test/operator-undo-route.test.js` "undo is refused when the item changed since": after a confirmed update, the owner changes the same supplier directly (`PUT /api/v1/data/suppliers/:id`); `undo_last` answers the model `{ error: 'changed_since' }` with no `undo`; a hand-made undo body for that step answers 409 `{ error: 'changed_since' }`; the stored values are the owner's.
- [auto] `server/test/operator-undo-route.test.js` "undo works once and walks back one step at a time": the same undo body twice answers 200 then 409 `{ error: 'already_used' }`; after two confirmed steps, the first `undo_last` offers the second step, and after that undo is confirmed the next `undo_last` offers the first.
- [auto] `server/test/operator-undo-route.test.js` "says plainly what cannot be undone": an update that added an optional field the item did not have (`email` on a supplier without one) → `undo_last` answers `{ error: 'cannot_undo', reason: 'field_was_absent' }`; an add of a purchase order (a type with no Trash) → `{ error: 'cannot_undo', reason: 'no_trash' }`; with no step at all → `{ error: 'nothing_to_undo' }`; none of them writes.
- [auto] `server/test/operator-undo-route.test.js` "undo only my own actions": a step of another member of the same business and a step of another business are never offered; a hand-made undo body naming another member's `L1` proposal answers 404 `{ error: 'not_found' }`; a staff member who created a product can undo that add, and cannot undo a product another member changed (the rule of `can`).
- [auto] `server/test/operator-undo-route.test.js` "my_actions_today answers what was done": after two confirmed steps and one undo, a turn whose model calls `my_actions_today` hands the model rows (newest first) with `at`, `action`, `kind`, `type`, `label`, `ok`, `undone` and no values; a member with no action today gets `{ items: [], count: 0 }`.
- [auto] `server/test/operator-undo-route.test.js` "an undo that is switched off is refused": with `policy._useRowsForTests` rows where L1 is `off`, `undo_last` answers `{ error: 'action_off', page }`, the request declares no `undo_last`, and a hand-made undo body answers 403 `{ error: 'action_off' }`; with L2 off `my_actions_today` answers `action_off`; after `_resetForTests()` both work.
- [auto] `server/test/operator-undo-route.test.js` "undo calls no model and is off in production": after a successful undo the stubbed `fetch` was never called and `aiUsage` has no row; with `NODE_ENV=production` and no `AI_OPERATOR` the route answers 404, with `AI_OPERATOR=1` it is reached; bodies with `type`, an extra key, no body or a proposal that is not an `L1` answer 400 `{ error: 'invalid' }`.
- [auto] `server/test/operator-undo-route.test.js` "the model has no way to write an undo": the text of `operator-undo.js`, `operator-tools.js`, `operator-write-tools.js`, `operator-turn.js`, `operator-prompt.js` and `action-log.js` has no `operator-write-api`; no tool declaration other than `undo_last` and the propose tools can reach the undo route.
- [auto] `pnpm run build:schemas` → exit 0.
- [auto] `pnpm exec ng build` → exit 0 (the shared operator schema is imported by the widget).
- [auto] `node scripts/reuse-lint.mjs --check-registry` → exit 0, and `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.

## Execution Mode
- Parallel: no
- Concurrent plans: none — it edits the files every other operator plan touches (`server/services/operator-*.js`, `server/routes/ai/operator.js`, `shared/schemas/ai-operator.schema.ts`, `docs/brain/component-families.md`) and the collection list
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/ai-operator.schema.ts
shared/schemas/entities/assistant-action.schema.ts
shared/schemas/entities/index.ts
server/constants/collections.js
server/db.js
server/services/business.js
server/scripts/erase-client.js
server/test/erase-client.test.js
server/operator/action-log.js
server/services/operator-undo.js
server/services/operator-confirm.js
server/services/operator-turn.js
server/services/operator-prompt.js
server/routes/ai/operator.js
server/test/operator-action-log.test.js
server/test/operator-undo-route.test.js
server/test/operator-write-tools.test.js
server/test/operator-write-route.test.js
server/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
server/test/admin-business-delete.test.js
server/test/admin-platform.test.js
server/test/business-data.test.js
server/test/collections.test.js
server/test/cross-business.test.js
server/test/daily-prep.test.js
server/test/event-quotes.test.js
server/test/frontdesk-runs.test.js
server/test/generic-lineage.test.js
server/test/helpers/app.js
server/test/invoice-memory.test.js
server/test/menu-design-schema.test.js
server/test/menu-import-schema.test.js
server/test/operator-turn.test.js
server/test/prep-sheets.test.js
server/test/restaurant-registry.test.js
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

- INV-1: preserves — the undo writes only by `PUT` or `DELETE /api/v1/data/:type/:id` and `PUT …/restore` on the server itself with the caller's own `Authorization` header, so `assertCan`, the staff and money rules, `requireModuleForType`, the schema check and the product and client rules of `server/routes/generic.js` decide it; `can` from `server/utils/permissions.js` is called (not copied) before the card and again at the undo, and `moneyFieldsChanged` with `editMoney` guards an undo of a money value. Every log query is scoped by the business and the member of the signed token (never a value from the request body); a member only ever sees or undoes their own rows. The log rows are written by the server, never through the data API.
- INV-2: preserves — `assistantActions` rows carry `businessId` and every query of the log filters by it first; the rows go with the business (`deleteBusinessServerData`) and with an erased client (`erase-client.js`); a new business starts with none (the collection is not cloneable and has no master rows).
- INV-3: preserves — an undo is one request for one step, one document through the data API; nothing loops writes on the client, and a plan is not undone in one request on purpose (one step per undo).
- INV-4: preserves — the log row has its own entity schema in `shared/schemas/entities/assistant-action.schema.ts`, registered in `SCHEMA_BY_COLLECTION`; every row is checked with it before `insertOne` or `updateOne`; the undo's writes are checked again by the entity schema inside `generic.js`.
- INV-6: preserves — no new model call: `undo_last` and `my_actions_today` run inside the existing turn (`askOperatorModel` is still the only `callGemini` call) and the undo route calls no model.

## Reuse Check

- operator action log (`server/operator/action-log.js`) — family: operator-assistant — rung: 3 — why: the log of what the assistant did sits beside the policy and registry of plan 1011; the nearest storage patterns (`assistantRuns`, `decisionLog`) hold the guest bot's runs and the front-desk decisions, with other rows and other readers, so a third server-only collection with the same TTL mechanism is the smaller choice
- operator undo tools and step (`server/services/operator-undo.js`) — family: operator-assistant — rung: 3 — why: same family as the propose tools and the confirm step of plan 1011; the undo is a second kind of confirmed write, and it receives the write caller as an argument like `confirmPlan` does so no tool file requires it

## Adopt Check

- none — why: no rung-4 row and no package.json in scope; the log uses the app's own MongoDB collections and the TTL index mechanism already used by `assistantRuns` and `app_logs`

## Defaults

- confirm-destructive-action — exception — why: an undo is itself a card the member confirms before anything changes, and the only thing it can delete is a move to the Trash that the member can restore; nothing is removed for good
- activity-log-on-write — applies — how: the assistant's own action log, `server/operator/action-log.js`, written around every step the confirm route and the undo route run (never a log call in each tool)
- deleted-product-keeps-recipe-row — exception — why: an undo of a trash restores through the data API's own restore route, which re-links the recipe rows and supplier prices that the delete remembered (`server/utils/delete-links.js`); no recipe screen is built here
- unsaved-changes-on-leave — exception — why: no form and no screen
- ai-knows-now — exception — why: the day of `my_actions_today` is computed by code in Israel time from the server clock, not told to the model; `todayBlock` stays in the prompt, proved by plan 1006's test "tells the model the date"
- loading-and-error-states — exception — why: server only, nothing is shown; the trigger word comes from the `server/` paths
- one-breakpoint-set — exception — why: server only, no stylesheet; the trigger word comes from the `server/routes/` paths
- unit-dropdown-add — exception — why: no dropdown and no unit is written
- empty-state-on-list — exception — why: server only; no list is drawn (the word "list" is the log's list of actions)
- app-list-container — exception — why: server only; no list page is built
- row-action-icons — exception — why: server only; no row action is drawn
- live-summary — exception — why: server only; no summary is drawn
- loader-centered — exception — why: server only; no loader is drawn

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Symbols this plan relies on: from plan 1011 `confirmPlan` with its `reserve` and `onStep` hooks and the in-memory `_resetUsedForTests` (`server/services/operator-confirm.js`), `createPolicy`, `decide`, `_useRowsForTests`, `_resetForTests` (`server/operator/policy.js`), `entityInfo`, `checkFields` (`server/operator/registry.js`), `readItem`, `readTrash`, `runWriteTool`, `writeDeclarations` (`server/services/operator-write-tools.js`), `createWriteCaller` with `post`, `put` and the guarded `delete` (`server/services/operator-write-api.js`), `runOperatorTurn` with `plan`, `buildOperatorBody` (`server/services/operator-turn.js`, `operator-prompt.js`), the `POST /turn` and `POST /confirm` handlers and `CONFIRM_STATUS` (`server/routes/ai/operator.js`), `operatorProposalSchema`, `operatorPlanSchema`, `OPERATOR_CONFIRM_ERRORS`, `operatorValueSchema` (`shared/schemas/ai-operator.schema.ts`); `COLLECTIONS` (`server/constants/collections.js`), the `assistantRuns` index block (`server/db.js`), `deleteBusinessServerData` and its `serverOnly` list (`server/services/business.js`), `runErase` and `planErase` (`server/scripts/erase-client.js`), `SCHEMA_BY_COLLECTION` (`shared/schemas/entities/index.ts`), `assistantRunSchema` as the model of a server-only schema; `can`, `moneyFieldsChanged` (`server/utils/permissions.js`); `scopeFilter` (`server/utils/business-scope.js`); `newId` (`server/utils/id.js`); `buildTestApp`, `signTestToken`, `testDb` (`server/test/helpers/app.js`); the family heading `operator-assistant` in `docs/brain/component-families.md`.

## User Stories
- As a chef, I want to say "undo that" and press one confirm button after the assistant changed the wrong thing, so that I do not have to remember the old values.
- As a business owner, I want a record of what the assistant did on my business, by whom and what it changed, so that I can trust it with real data.
- As a chef, I want the assistant to tell me what it did today, so that I know where I stopped.
- As a member, I want an undo to refuse when someone else changed the item after the assistant did, so that it never wipes a newer edit.
- As Dandan, I want the log to keep ids and values only in the database and never in the app logs, and to go with the business or the erased client, so that it is not a new place where private data stays.

## Functional Requirements

### Must Have (P0)
- [ ] Collection `assistantActions` (server-only, not cloneable, no backup), its entity schema and indexes, rows deleted by a TTL 30 days after they were made, and with the business or an erased client.
- [ ] `server/operator/action-log.js`: `logProposals`, `beginStep`, `finishStep`, `lastUndoable`, `actionsToday`, `logUndo`, `proposalRow`, `markProposalUsed`; none throws (a failed log write is a warning, never a reason to stop a write the member confirmed or to refuse a read).
- [ ] A row per proposal when a turn answers a plan or an undo card, and a row per step as the step starts (the reservation: unique per business and proposal id) completed when it ends, with action id, kind, tool, type, target id, label, arguments, before, after (the changed keys only), HTTP status, ok and error code, model, request id, plan id, member, business and the item's `updatedAt` after the step.
- [ ] `undo_last` (tool): prepares the undo card for the member's own newest undoable step (24 hours at most), checking policy row L1, `can`, that the item is as the step left it, and that the step can be undone; answers the model `{ pending: true, note }`; the turn answers `undo` with the proposal and never together with a plan.
- [ ] `POST /api/v1/ai/operator/undo` with `{ proposal }`: same gate as the turn, no model; loads the stored `L1` proposal row of this member, uses it once, re-checks everything, puts the item back through the data API, marks the step undone, writes an `undo` row, answers `{ ok: true, undone: { kind, type, targetId, label } }` or `{ error }`.
- [ ] `my_actions_today` (read tool, policy row L2): the member's rows since midnight in Israel, newest first, at most 30, without values.
- [ ] Undo of an add is a move to the Trash; of a trash is a restore; of a restore is a move to the Trash; of an edit is the old values; never a permanent delete, never `/bulk`.
- [ ] Logs of the app carry ids, action ids, kinds, types, statuses, counts, error codes and durations only; never a value of the member's data.

### Should Have (P1)
- [ ] The log-backed reservation replaces the in-memory set of plan 1011 in the confirm route; the in-memory set stays as the fallback when the log cannot be written.

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: none — no screen: this plan is server only; the card for an undo and the line "what I did today" are plan 1014
- No translation keys: no text is shown. The model answers in the language of the user's last message; the system instruction stays English.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked. A4 is a safe cut point (see the size note).

- [x] A1: Define the log row and register the collection — new `shared/schemas/entities/assistant-action.schema.ts` (model: `assistant-run.schema.ts`): `ASSISTANT_ACTION_ROWS = ['proposal','step','undo']`, `ASSISTANT_ACTION_KINDS = ['create','update','trash','restore','special']`, `assistantActionSchema = z.strictObject({ _id, businessId, userId, row, planId?, proposalId?, stepIndex? (int ≥ 0), action (1–40), kind, tool? (≤ 40), type (≤ 40), targetId? (≤ 64), label (≤ 200), args? (record of JSON, ≤ 8,000 characters as JSON), before?, after? (same), beforeAbsent? (array of ≤ 40 strings), status? (number or null), ok? (boolean or null: `null` while a step runs), error? (≤ 40), model? (≤ 80), skill? (`{ id, version }`, empty until plan 1013), requestId? (≤ 80), updatedAtAfter? (number), targetStepId? (an undo card's step), usedAt? , undoneAt?, undoneBy?, startedAt?, ms?, createdAt (number), expiresAt (`z.date()`) })`, with a comment that rows live 30 days, hold the arguments and the changed values of the member's own business data and never a message of the conversation; export from `shared/schemas/entities/index.ts` (`export *` and `assistantActions: assistantActionSchema` in `SCHEMA_BY_COLLECTION`). In `server/constants/collections.js` add `{ name: 'assistantActions', userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }` with a plan comment (server-only; written only by `server/operator/action-log.js`; read through the assistant's tools). In `server/db.js`, beside the `assistantRuns` indexes: `assistant_actions_user_created` (`{ businessId: 1, userId: 1, createdAt: -1 }`), `assistant_actions_step_unique` (`{ businessId: 1, proposalId: 1 }`, unique, `partialFilterExpression: { row: 'step' }`), `assistant_actions_proposal` (`{ businessId: 1, proposalId: 1, row: 1 }`) and `assistant_actions_ttl` (`{ expiresAt: 1 }`, `expireAfterSeconds: 0`) — shared/schemas/entities/assistant-action.schema.ts, shared/schemas/entities/index.ts, server/constants/collections.js, server/db.js
- [x] A2: Write the log service — new `server/operator/action-log.js` over `mongoose.connection.db.collection('assistantActions')`, every query starting with `scopeFilter({ user })` and the member's `userId`, every row built, checked with `assistantActionSchema.safeParse` and inserted or updated only after it passes, `expiresAt` = `createdAt` + 30 days: `logProposals({ user, plan, undo, model, requestId, log })` (a `proposal` row per step with `tool` taken from the kind — create → `propose_create`, update → `propose_update`, trash → `propose_trash`, restore → `propose_restore` — and, for an undo card, one row with `action: 'L1'`, `tool: 'undo_last'` and its `targetStepId`); `beginStep({ user, planId, proposal, index, requestId, log })` inserts the `step` row with `ok: null` and `startedAt`, answering `{ ok: true, token: <row id> }`, or `{ ok: false, error: 'already_used' }` on the duplicate-key error of the unique index; `finishStep({ token, result })` sets `ok`, `status`, `error`, `before`, `after`, `beforeAbsent`, `updatedAtAfter`, `ms`, and `model` copied from the proposal row of the same id; `lastUndoable({ user, now })` (newest `step` row of this member, `ok: true`, kind not `special`, no `undoneAt`, `createdAt` within 24 hours); `actionsToday({ user, now })` (rows `step` and `undo` of this member since midnight Asia/Jerusalem, newest first, at most 30, shaped without values: `at`, `action`, `kind`, `type`, `label`, `ok`, `error`, `undone`); `proposalRow({ user, id })` and `markProposalUsed({ user, id, now })` (`findOneAndUpdate` where `usedAt` does not exist); `logUndo({ user, step, result, requestId })` and `markUndone({ step, undoRowId })`. No function throws: a failure is `log.warn` with `{ event: 'operator.log.failed', op, error }` and the function answers its safe default (`logProposals` nothing, `beginStep` `{ ok: true, token: null, degraded: true }`, `finishStep` nothing, `lastUndoable` and `actionsToday` an unavailable result the tool answers as `{ error: 'unavailable' }`). App logs hold ids and codes only — server/operator/action-log.js
- [x] A3: Log what the confirm step does — in `operator-confirm.js` nothing about the steps changes except what plan 1011 left open: `confirmPlan`'s `reserve` and `onStep` hooks are the only coupling; the route builds `reserve = (proposal, index) => actionLog.beginStep(…)` (a `degraded` answer falls back to the in-memory reservation of plan 1011) and `onStep = result => actionLog.finishStep({ token: result.token, result })`, passing the request id and the plan id. In `server/routes/ai/operator.js` `/turn` answers as before and, after a successful turn, calls `logProposals({ user: req.user, plan: turn.plan, undo: turn.undo, model: turn.model, requestId: req.id, log: req.log })` before it answers (a log failure never changes the answer); the answer to the member keeps `plan`, `proposal` and now `undo` (the internal `undoTargetStepId` is not sent) — server/services/operator-confirm.js, server/routes/ai/operator.js
- [x] A4: Clean up with the business and the client — `server/services/business.js`: add `'assistantActions'` to the `serverOnly` list of `deleteBusinessServerData` (counts are keyed by name); `server/scripts/erase-client.js`: `runErase` also removes (or, without `write`, counts) the `assistantActions` rows of the business whose `type` is `clients` and whose `targetId` is one of `plan.deleteClients`, plus any row of the business whose `args`, `before` or `after` holds the erased phone's digits (a text match on the JSON of those three fields, never logged), and its result counts hold `actions`; `formatResult` prints the line `assistant actions: <verb> N` — server/services/business.js, server/scripts/erase-client.js
- [x] A5: Teach the assistant to take a step back — new `server/services/operator-undo.js` (it never requires `operator-write-api`; the write caller is an argument): `UNDO_TOOLS` of `undo_last` (no arguments) and `my_actions_today` (no arguments), `undoDeclarations({ policy, user })` (a tool is declared only when its row, L1 or L2, is on for the role), `runUndoTool(name, args, { api, log, user, policy, now, planMade })`. `undo_last`: unknown arguments → `bad_args`; `planMade` (the turn already holds proposals) → `{ error: 'not_with_changes' }`; `decide` for L1 (`action_off` with the page `/trash`, or `forbidden`); `lastUndoable` → none → `{ error: 'nothing_to_undo' }`; the inverse is chosen: `create` → trash (the type must have a Trash, else `{ error: 'cannot_undo', reason: 'no_trash' }`), `update` → the old values (`beforeAbsent` not empty → `{ error: 'cannot_undo', reason: 'field_was_absent' }`), `trash` → restore, `restore` → trash; the item is read (`readItem`, or `readTrash` for the undo of a trash) and its `updatedAt` must equal the step's `updatedAtAfter` and its place (live or in the Trash) must be where the step left it, else `{ error: 'changed_since' }`; `can` for the inverse (`edit` or `delete` with the doc) and, for an update that restores a money path, `moneyFieldsChanged` with `editMoney`; the card is `{ id: newId(), action: 'L1', kind: 'special', type, targetId, label, fields: <the old values for an update, else {}>, before: <the values stored now for those keys, else {}>, baseUpdatedAt: step.updatedAtAfter, undoOf: { kind: <the step's kind>, type, label } }`; the model hears `{ pending: true, note: 'A card to undo this is shown to the member. Nothing is undone until the member confirms.' }`. `my_actions_today`: `decide` for L2, then `actionsToday` → `{ items, count }`. Logs `operator.tool.ok` or `operator.tool.failed` with `{ tool, type, action, status, count, ms }`. In `shared/schemas/ai-operator.schema.ts`: `operatorProposalSchema` gets the optional `undoOf: z.strictObject({ kind: enum, type, label })`; a `special` proposal may have 0 to 40 fields and an optional `targetId`; `operatorTurnResponseSchema` gets `undo` (optional proposal); `operatorUndoRequestSchema = z.strictObject({ proposal: operatorProposalSchema })`; `operatorUndoResponseSchema = z.strictObject({ ok: z.literal(true), undone: z.strictObject({ kind, type, targetId, label }) })`; `OPERATOR_CONFIRM_ERRORS` adds `nothing_to_undo` and `cannot_undo` — server/services/operator-undo.js, shared/schemas/ai-operator.schema.ts
- [x] A6: Let the turn and the prompt know the two tools — `runOperatorTurn`: a call whose name is one of `undoDeclarations` goes to `runUndoTool` with `planMade: proposals.length > 0`; a result with `proposal` is kept as the turn's `undo` (the first only) with the step id it came with as `undoTargetStepId`, and the model hears the `pending` note; while an `undo` is held, a propose tool answers the model `{ error: 'undo_pending' }` without running; the turn answer carries `undo` when there is one and never both `undo` and `plan`. `buildOperatorBody`: the tools are the read, propose and `undoDeclarations({ policy, user })`; the system instruction adds (English): "To take back the member's last change, call undo_last: it shows the member a card and nothing is undone until the member confirms; if it answers changed_since, say that the item was changed after you changed it and so you will not undo it, if cannot_undo say what cannot be undone and where the member can do it by hand, if nothing_to_undo say there is nothing to undo. To tell the member what you did today, call my_actions_today and say it in a short list without values." — server/services/operator-turn.js, server/services/operator-prompt.js
- [x] A7: Put the item back after the confirm — `confirmUndo({ proposal, api, writeApi, user, log, policy, now })` in `operator-undo.js`: the body passes `operatorUndoRequestSchema` and `action === 'L1'`, else `invalid`; `decide` for L1 → `action_off` or `forbidden`; `proposalRow` of this member and business for `proposal.id` with `action: 'L1'` → missing → `not_found`; `markProposalUsed` → already used → `already_used`; the step row `targetStepId` is read again: not found or `undoneAt` set → `nothing_to_undo`; the item is read again and checked as in the tool (`changed_since`, `can`, money); then `writeApi.delete('/data/' + type + '/' + id)` (undo of an add or of a restore), `writeApi.put('/data/' + type + '/' + id + '/restore', {})` (undo of a trash) or `writeApi.put('/data/' + type + '/' + id, step.before)` (undo of an edit; the data API merges them); a write answer maps as in plan 1011's confirm (400 `invalid`, 403 `module_off` or `forbidden`, 404 `not_found`, 409 `already_exists`, `in_use` or `conflict`, else `unavailable`); on success `markUndone`, `logUndo` (an `undo` row with the inverse kind, `before` and `after` swapped, `ok`, `status`, `targetStepId`, `updatedAtAfter`) and the answer `{ ok: true, undone: { kind: <the inverse kind>, type, targetId, label } }`; logs `operator.undo.ok` or `operator.undo.failed` with `{ action: 'L1', kind, type, id, status, error, ms }`. Then the route `POST /undo` in `server/routes/ai/operator.js`: same gate, `verifyToken` and `operatorLimiter` as `/confirm`, no `GEMINI_API_KEY` check and no model; a body that fails `operatorUndoRequestSchema` answers 400 `{ error: 'invalid' }`; the status by error as in `CONFIRM_STATUS` plus `nothing_to_undo` 404 and `cannot_undo` 409; a crash answers 500 `{ error: 'Server error' }` and logs `operator.undo.crashed` — server/services/operator-undo.js, server/routes/ai/operator.js
- [x] A8: Prove it — `server/test/operator-action-log.test.js` (the real test database via `testDb()`, the log functions called directly with fake `log` objects, `deleteBusinessServerData` and `runErase` on seeded rows) and `server/test/operator-undo-route.test.js` (the way `server/test/operator-write-route.test.js` starts: `buildTestApp()`, `app.listen(0)`, `process.env.PORT`, the model faked by stubbing global `fetch`, fixtures with `testDb()`; the unique index is created by the test app's start or by a helper that calls the index block of `server/db.js`); the two plan-1011 test files repaired where the log changes what they see (a `beforeEach` that clears `assistantActions`) and `server/test/erase-client.test.js` repaired for the new `actions` count; one `it` per [auto] item that names the file — server/test/operator-action-log.test.js, server/test/operator-undo-route.test.js, server/test/operator-write-tools.test.js, server/test/operator-write-route.test.js, server/test/erase-client.test.js
- [x] A9: Record the new pieces — add `server/operator/action-log.js` and `server/services/operator-undo.js` to the folder map, note `POST /undo` on the `routes/ai/operator.js` row and `assistantActions` in the collections list of `server/breadcrumbs.md` if it lists them; add the pieces to the `operator-assistant` family entry (`logProposals`, `beginStep`, `finishStep`, `lastUndoable`, `actionsToday`, `runUndoTool`, `confirmUndo`) with "Plan 1012: every proposal and step is a row of `assistantActions` (30 days, ids and the changed values of the business's own data, never a message); undo puts the item back through the data API and never permanently; a tool the model reaches never requires the write caller"; regenerate the inventory with `node scripts/inventory.mjs` — server/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md

## Technical Considerations
- Dependencies: plan 1011 (the policy, the registry, the plan confirm with its `reserve` and `onStep` hooks, the write caller with `delete`, the turn with `plan`), `server/routes/generic.js` (called over HTTP, not changed), `server/utils/permissions.js` (called, not changed), the TTL mechanism of `assistantRuns`.
- New files needed: `shared/schemas/entities/assistant-action.schema.ts`, `server/operator/action-log.js`, `server/services/operator-undo.js`, `server/test/operator-action-log.test.js`, `server/test/operator-undo-route.test.js`.
- Model changes: a new server-only collection `assistantActions` (schema, indexes, TTL); no change to an existing entity shape.
- Backend / API: new `POST /api/v1/ai/operator/undo`; `POST /api/v1/ai/operator/turn` may answer `undo`; `POST /api/v1/ai/operator/confirm` is unchanged on the wire (its reservation is now log-backed).
- Auth and validation: any signed-in member reaches the undo route (`verifyToken`, the operator limiter); the member may undo only their own steps (the log query filters by `userId` and `businessId` from the token), only the newest undoable one at a time, only within 24 hours, and only what `can` and the data API would let them do by hand. The undo proposal posted by the page is checked against the `L1` proposal row the server stored for that member, so a browser cannot name another step.
- Security surface: the log stores the member's own business data (names, phones) in the changed fields, like the data it mirrors, in the same database, and it is bounded: 30 days, deleted with the business, scrubbed on a client erase. It never stores the conversation, the model's reply or the system instruction. App logs carry ids only. The undo has no way to reach `?permanent`, `/bulk` or `/trash` (the write caller of plan 1011 refuses those paths). No new secret.
- Data / migration: none; the collection and indexes are created on start like the others.
- Model option (plan check): none needed beyond what plan 1011 uses: the model only decides to call `undo_last` or `my_actions_today`; the choice of the step, the check and the write are code.
- Known limits: undo takes back one step at a time (a plan of three steps takes three undos, newest first); an edit that added a field the item did not have cannot be undone because the data API merges and cannot remove a key (`field_was_absent`); the add of an item of a type with no Trash (purchase orders, saved menus, storage areas, terms) cannot be undone by the assistant (`no_trash`); an undo of a trash fails with `already_exists` or `conflict` if the item's name or phone was taken since; the 24-hour window and the 30-day retention are constants in `action-log.js`; a step logged while the database refuses the log write has no row and cannot be undone; the card and the "what I did" list are plan 1014.
- Project checks: `pnpm run test:server`; `pnpm run build:schemas`; `pnpm exec ng build`; `node scripts/reuse-lint.mjs --check-registry`; `node scripts/breadcrumbs-check.mjs`; `node scripts/log-query.mjs --since=plan-start --level=error`; folder map (`server/breadcrumbs.md` in scope); Reuse Check rows with a family; no page, so no recipe, no dictionary key and no hotspot.

## Out of Scope
- The undo card, the line that tells what was undone, and the "what I did today" list in the widget (plan 1014).
- Skills and resolvers (plan 1013); the `skill` field of a row stays empty until then.
- Undo of a whole plan in one request, redo, an undo of an undo, undo older than 24 hours.
- A page where the owner reads the log, an admin view of other members' actions, export of the log.
- An activity-log entry in the app's own `activity_log` collection.
- Undo of anything the assistant did not do itself (the member's own edits in the app).
- Permanent delete of anything, emptying the Trash, bulk delete.

## Critical Questions
- Q: How long is the log kept? A: 30 days, by a TTL index on `expiresAt` (decided by Claude: the same mechanism and length as `assistantRuns`; the undo window is only 24 hours).
- Q: Why is the unique guard a step row made before the write and not a row made after? A: so two requests for one proposal id cannot both run: the second insert fails on the index before anything is written (decided by Claude: simplest safe; a crash between the two leaves a `started` row with `ok: null` that is never offered for undo).
- Q: What does the log do when the database refuses the write? A: it warns and goes on; the member's confirmed write is not blocked and the in-memory reservation takes over (decided by Claude: a log failure must not turn a confirmed save into an error after the fact, and refusing the confirm would hide the problem from the member).
- Q: Which step does "undo" take back? A: the member's own newest step that succeeded, was not undone and is less than 24 hours old; one step per undo (decided by Claude: "its own last action" in `actions.md` L1; walking back one at a time is the simplest rule that cannot surprise).
- Q: Can an edit that filled an empty field be undone? A: no, `cannot_undo` with `field_was_absent` (decided by Claude: the data API merges fields and cannot remove one; faking it with an empty value would store a wrong "empty" that the entity schema may refuse).
- Q: Can the add of a purchase order be undone? A: no (decided by Claude: that type has no Trash and the assistant never deletes for good; the member removes it by hand).
- Q: Does an undo need the original action to be on? A: no, only L1 and the member's own rights (decided by Claude: an undo restores what was there; switching C2 off later should not strand the member with a change they cannot take back, and `can` plus the data API still decide).
- Q: What if the item was changed after the step? A: `changed_since`, nothing changes, the assistant says so (decided by Claude: a silent overwrite of a newer edit is worse than one more question — the rule of plan 1008).
- Q: Is the undo proposal trusted when the page sends it back? A: only as a name for the server's own stored `L1` row of this member; the step, the values and the kind come from the stored rows (decided by Claude: the browser must not be able to name another step or other values).
- Q: Where does the proposal's model name come from for a step row? A: the proposal row of the same id (decided by Claude: the confirm route does not know the model; the turn did).
- Q: Does the log hold a message the member typed? A: never; it holds the arguments of a proposal (fields the member asked for) and the changed values (decided by Claude: the logging rule of plan 1006 — no message text — also holds for the collection).
- Q: When the erase script removes a client, what happens to the log rows about that client? A: they are deleted too (decided by Claude: a before and after of a client row holds the name and phone, so leaving it would defeat the erase; `erase-client.js` is in the scope for this reason).

## Execution Notes

- `pnpm run build:schemas` → exit 0.
- `pnpm exec vitest run` on 28 server test files by name (the two new ones, the operator ones, erase-client, collections, business-data, admin and the other scoped files) → exit 0, 28 files, 503 tests passed.
- Deviation (A5): `nothing_to_undo` and `cannot_undo` are not in `OPERATOR_CONFIRM_ERRORS` but in `OPERATOR_UNDO_ERRORS` beside it: `src/app/core/services/operator-chat.service.spec.ts` (outside the scope) asserts the confirm list exactly, and `/confirm` never answers these two.
- The app log: the lines of `action-log.js` and `runUndoTool` use `kind` for the failed operation and no `op` or `tool` key, because the [auto] item "the app log carries ids only" lists the allowed keys (`action` L1 or L2 names the tool).
- `server/test/operator-write-tools.test.js`: the expected list of declared tools gained `undo_last` and `my_actions_today`.
- `finishStep` takes `user` and `log` too, so its query is scoped like the others. A step row also holds `updatedAtBefore`, used to walk back through several steps on one item.
- `node scripts/inventory.mjs` → written, no change.
- Fix round 1: `pnpm exec ng build` → exit 0 (CommonJS warnings only; output written to dist/food-vibe1.0).
