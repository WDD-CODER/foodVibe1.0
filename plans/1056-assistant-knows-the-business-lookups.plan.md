# Plan 1056 — The assistant finds the last event, the stock and the prices by itself and understands near names

Status: draft
Depends-on: 1055
Snapshot: d75155aae093b2f3dcc6c32675023a9346cd2483

## Problem Statement
Step 2, plan A of the Human's second assistant program (`docs/operator/program-2.md`). "The last event" must be enough. Today it is not:

1. `find_items` sorts by name, returns at most 20 rows and knows no dates, so "last", "next" and "this week" cannot be answered.
2. Nothing joins what was ordered and received for one event.
3. Stock on hand, price history and the dashboard numbers have routes, but no tool.
4. `resolve_item` needs the exact name: "עגבניה" does not find "עגבניות".
5. The assistant does not know which page the member is looking at, so "its price went up" means nothing.

## Goals & Success Criteria
**Primary:** the server answers these questions exactly, and the model only picks the question.

- [auto] `pnpm --dir server exec vitest run operator-tools operator-lookups operator-resolvers operator-registry operator-skills operator-route operator-turn` passes, with the new cases of A1 to A7.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/operator-chat.service.spec.ts` passes, with the new cases of A7.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] A server test proves that no skill together with `load_skill` offers more than 10 tools.
- [auto] `node scripts/operator-coverage.mjs` → exit 0, and `R2`, `R4`, `R5` and `R6` are no longer in `docs/operator/coverage-pending.json`.
- [auto] `node scripts/breadcrumbs-check.mjs` → exit 0. `node scripts/ai-provider-boundary.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] In the assistant, "מה היה האירוע האחרון?" names the event the calendar shows as the last one before today.
- [human] On a product page, "כמה יש ממנו במלאי?" answers for that product, with the number the stock page shows.

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/ai-operator.schema.ts
shared/schemas/ai-operator-skill.schema.ts
server/operator/**
server/routes/ai/operator.js
server/services/operator-*.js
server/utils/stock-ledger.js
server/test/operator-*.test.js
server/test/stock-ledger.test.js
scripts/operator-sim/**
scripts/operator-coverage.mjs
src/app/core/services/operator-chat.service.ts
src/app/core/services/operator-chat.service.spec.ts
src/app/core/services/gemini.service.ts
src/app/core/services/gemini.service.spec.ts
docs/operator/**
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
src/app/core/services/breadcrumbs.md
server/breadcrumbs.md
src/app/core/services/product-name-matcher.service.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — every lookup goes through the app's own GET routes with the member's token, so each one shows only what his role may see.
- INV-2: preserves — no lookup reads the database itself; the routes scope by business.
- INV-4: preserves — the tools' arguments and the new request field are shared Zod schemas.
- INV-6: preserves — the model is still called only by the server.

## Reuse Check

- findEvent — family: operator-assistant — rung: 3 — why: a read tool in the existing registry; chooses by date in code
- eventFacts — family: operator-assistant — rung: 3 — why: a read tool that joins the event's orders and receipts through the existing GET caller
- stockStatus — family: operator-assistant — rung: 3 — why: a read tool over `/stock/on-hand` and `/stock/movements`
- priceInfo — family: operator-assistant — rung: 3 — why: a read tool over the product's sources and `/price-history`
- businessNumbers — family: operator-assistant — rung: 3 — why: a read tool over `/stats/business`
- nearNames — family: operator-assistant — rung: 3 — why: extends `matchItem` in the same file with spelling and singular/plural

- operator-lookups — family: operator-assistant — rung: 3 — why: the file the lookups live in, beside `operator-tools.js`
- operator-days — family: operator-assistant — rung: 3 — why: the one day comparison both tool files read, apart so that neither needs the other

## Adopt Check

- none — why: a small edit distance and a few Hebrew endings are short code; a library for Hebrew word forms would be far larger than the need.

## Defaults

- ai-knows-now — exception — why: the prompt already carries its date lines from `todayBlock`; the lookups count "last" and "next" on the server, in Israel time.
- empty-state-on-list — exception — why: no screen changes.
- loading-and-error-states — exception — why: no screen changes.
- hints-in-tooltips — exception — why: no screen changes.
- unit-dropdown-add — exception — why: no screen changes.
- leave-and-return — exception — why: no screen changes.
- app-list-container — exception — why: no screen changes.
- one-breakpoint-set — exception — why: no screen changes.
- house-tooltip — exception — why: no screen changes.
- row-action-icons — exception — why: no screen changes.
- live-summary — exception — why: no screen changes.
- show-source-file — exception — why: no screen changes.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `TOOLS`, `findItems`, `runTool` (`operator-tools.js`), `SUMMARY_FIELDS`, `entityInfo` (`registry.js`), `matchItem` (`resolvers.js`), `STAGE_ONE_TOOLS` (`skill-tools.js`), `movementsFromReceipt` (`stock-ledger.js`), `unitRatesFrom`, `toBase` (`shared/schemas/units/to-base`), `lastStepId` (plan 1055).

## User Stories
- As a chef, I want to say "the last event" and be understood, so that I do not have to remember its name.
- As a chef, I want to ask how much is left of a product, so that I do not have to open the stock page.

## Functional Requirements

### Must Have (P0)
**Dates.**
- [ ] `find_items` takes `from`, `to` (days, `YYYY-MM-DD`), `order` (`newest` or `oldest`) and `status`, for types that have them. The date field and the status field of each type are in `registry.js`. A type without one answers `no_date` or `no_status`. Items without a date are left out of a date search and counted in `withoutDate`.
- [ ] Without the new arguments it answers exactly as today.

**Events.**
- [ ] `find_event` takes one of `when: last | next | today`, `date`, or `client`. "Last" is the newest day before today in Israel time; "next" is the nearest day after today; events in stage `not_closed` are left out. All events of the chosen day come back: one is an answer, two or more are `ambiguous` with name, client and guest count.
- [ ] An event that is today is neither last nor next. When `last` is asked and there is an event today, the answer carries `alsoToday`, so the assistant asks which one is meant.
- [ ] `event_facts` takes an event id and gives per product, in the base unit: `ordered` and `received`, each with the number of documents behind it. Only orders whose one event is this event count (the Human, 2027-01-01); orders shared with other events are returned apart as `sharedOrders`, with a count and no amounts. Ordered counts the statuses `sent`, `partially_received` and `received`. Received leaves out rejected amounts and substitutes, as the stock ledger does. An amount that cannot be converted is listed in `notConverted`, never guessed. No money in the answer.

**Stock, prices, numbers.**
- [ ] `stock_status`: for a product, on hand, the day of its last count, its minimum, and the last 10 movements; without a product, the products under their minimum. A product never counted answers `never_counted`, not zero.
- [ ] `price_info`: today's price per supplier and the last 20 changes. A staff member gets `money_forbidden`, decided by the policy row R4 and by the route.
- [ ] `business_numbers`: what `/stats/business` gives this member, for its periods.
- [ ] `find_items` gets `trash: true` for what is in the Trash (R6).

**Names.**
- [ ] `resolve_item` matches in this order: equal; equal after removing a leading `ה`; singular or plural of the same word; one letter different in a word of 4 letters or more. The first level with a match decides. One match gives the id, the full stored name and `match: exact | near`. Two or more give `ambiguous`. No level ever picks between two.
- [ ] A near match is named in full in the reply and on the card, so the member sees it.

**The open page.**
- [ ] A turn may carry `page: { route, id? }`. The route must be one of a closed list (product, supplier, client, recipe, dish, event, order); the id has the app's id shape. The server reads the item with the member's own token and adds its type, id and name as data. An item that cannot be read adds nothing. A name the member says always wins.
- [ ] No query string, no free text and no other part of the address is sent.

**Tools per turn.**
- [ ] No turn offers more than 10 tools. Before a skill: `load_skill`, `find_items`, `get_item`, `count_items`, `find_event`, `my_actions_today`, `undo_last`. The rest come with a skill.

## UI/UX Notes
- Page recipe: none — no screen: new answers in the existing chat; no component or template changes.

## Atomic Sub-tasks

- [x] A1: Let a search ask for a period, the newest first or a status — `DATE_FIELD` and `STATUS_FIELD` per type in the registry (`menuEvents.eventDate`, `purchaseOrders.deliveryDate`, `goodsReceipts.receivedAt`, `wasteEntries.wastedAt`, `bookings`, `invoices`, `stockCounts.countedAt`, `requests`, read from the schemas), one comparison for both a day text and a time, the new arguments, `trash`. A cancelled waste entry is left out. Tests: a day at the edge of a month in Israel time; a type with no date; the old call gives the old answer — server/operator/registry.js, server/services/operator-tools.js, shared/schemas/ai-operator.schema.ts, server/test/operator-tools.test.js, server/test/operator-registry.test.js
- [x] A2: Find "the last event" in code instead of letting the model choose — `find_event` in a new file `server/services/operator-lookups.js` that adds its tools to the one registry; the rules of the Must Have. Tests: two events on one day; an event today; only future events; `not_closed`; 23:30 and 00:30 in Israel — server/services/operator-lookups.js, server/services/operator-tools.js, shared/schemas/ai-operator.schema.ts, server/test/operator-lookups.test.js
- [x] A3: Say what was ordered and received for one event — `event_facts`; reuse `movementsFromReceipt` and `toBase`, with rates from `unitRatesFrom` over the member's own unit terms, business terms last as in `unit-rates.js`. Tests: one order for one event; a shared order; a draft and a cancelled order; a rejected half; a pack unit; an amount that does not convert — server/services/operator-lookups.js, server/utils/stock-ledger.js, server/test/operator-lookups.test.js
- [x] A4: Answer stock, prices and dashboard numbers from the app's own routes — `stock_status`, `price_info`, `business_numbers`, each checked against its policy row (R2, R4, R5). Tests: never counted; under minimum; staff asks for a price — server/services/operator-lookups.js, server/services/operator-prompt.js, server/test/operator-lookups.test.js
- [x] A5: Understand near names without ever guessing between two — `nearNames` in `resolvers.js`: final letters made equal, endings `ה`, `ות`, `ים`, `יות`, a leading `ה`, edit distance 1. Tests: עגבניה and עגבניות; הבצל and בצל יבש stays a question when there are two onions; לימון against לימונים; two products one letter apart give `ambiguous`; a 3-letter word is never matched by distance — server/operator/resolvers.js, server/operator/skill-tools.js, server/test/operator-resolvers.test.js
- [x] A6: Teach the skills the new lookups and keep each turn small — skill `reads` version 2 with the new tools and without its "not yet" part; new skill `stock-and-prices` when `reads` would pass the limits of 10 tools or 40 lines; the other skills name `find_event` where they need an event. The prompt: dates of events come from `find_event`; never count, sum or compare dates yourself; say the full name when the match was near. Eval cases for each new tool, 3 phrasings each, and the test business gets dates relative to today: two past events, one of them on the same day as another, one today in a fixture of its own, orders, a receipt, a count, movements and prices — server/operator/skills/**, server/services/operator-prompt.js, server/operator/evals/**, scripts/operator-sim/**, docs/operator/coverage-pending.json, server/test/operator-skills.test.js, server/test/operator-evals-replay.test.js
- [x] A7: Tell the assistant which item is open on the screen — `page` in the request schema; `OperatorChatService` reads the router's address at send time against the closed list; the server reads the item and adds it to the system text as data. Tests: a product page; a page not in the list sends nothing; an item of another business adds nothing — shared/schemas/ai-operator.schema.ts, src/app/core/services/operator-chat.service.ts, src/app/core/services/gemini.service.ts, server/routes/ai/operator.js, server/services/operator-prompt.js, server/test/operator-route.test.js, src/app/core/services/operator-chat.service.spec.ts
- [x] A8: Write down the new tools for the next builder — process pages P09, P10, P29, P43, P71 and P73, registry rows, folder maps, manifest — docs/operator/**, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md, src/app/core/services/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 860 and 861 (stock), 845 and 846 (orders and receipts), 1013 (skills), 1055.
- New files needed: `server/services/operator-lookups.js`, `server/test/operator-lookups.test.js`, perhaps one skill file with its eval file.
- Model changes: none. Backend / API: one optional field on `/turn`. No new route.
- Auth and validation: read only. Staff see no prices: the routes strip them, and `event_facts` returns none to anyone.
- Data / migration: none. Security surface: item names reach the prompt as data, as tool results do today; the page's id is checked by shape and read with the member's own access.
- Speed: `event_facts` reads the lists of orders and receipts through the data API. This is fine at today's sizes; a route of its own is a later step if the `ms` in the log passes 1,500.
- `planSnapshot` holds money only and the planned amounts exist only in the browser, so "planned" is left out (the Human, 2027-01-01).
- The dates in the test business are relative to today. The recorded replay must not hold a date that grows old: it uses a fixed "now" given to the turn.
- Model option: choosing an event, summing and comparing names must be the same every time and are therefore code. The model only understands the sentence.
- Project checks: log query is a Done-when; folder maps in scope; no page, no dictionary key, no new collection.

## Out of Scope
- An event on a waste entry, percentages and any calculation for a card (the next plan).
- Price changes, orders, counts and every other new action (Step 4).
- Search by meaning in free text (Step 6).

## Critical Questions
- none

## Execution Notes

- Step 0: `scope-check --drift` reported drift (header, field and look commits). Every symbol Step 0 names still exists with the shape the plan assumes; built as written.
- `pnpm --dir server exec vitest run operator- stock-ledger unit-to-base receiving` -> 25 files, 362 tests passed.
- `pnpm exec ng test ... operator-chat.service.spec.ts gemini.service.spec.ts` -> TOTAL: 64 SUCCESS.
- `node scripts/operator-sim/run-evals.mjs --model replay` and `--stale` -> EVALS: pass (all scripted answers; no model was measured).
- `node scripts/operator-coverage.mjs` -> COVERAGE: ok; R2, R4, R5, R6 left `coverage-pending.json`.
- A3: `stock-ledger.js` needed no change: `movementsFromReceipt` is used as it is.
- A6: `reads` would pass 10 tools, so `stock-and-prices` is new. `events-intake` and `sends` gained `find_event` (versions 4 and 2). The test business is dated from today, and no recorded answer holds one of those dates; the unit tests give the turn a fixed `now`. The two event cases that assert "no new event" now count 4 events instead of 1.
- A8: process pages P09, P10, P29, P43, P71, P73, the index, the register and both folder maps. The manifest needed no entry.
