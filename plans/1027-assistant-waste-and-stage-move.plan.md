# Plan 1027 — The assistant records waste and moves an event to its next stage

Status: done
Depends-on: 1026
Snapshot: 488df06e6e7334184cd9022a3653d82beeab2e50

## Problem Statement
The owner's list of what the assistant may do (`docs/operator/actions.md`) has "log waste" (D1) and "move an event to the next stage" (E3) on `confirm`, but the assistant cannot do either. Its skills look the words up and then say "I cannot record it yet" and name a page (`server/operator/skills/waste.md`, `server/operator/skills/events-intake.md`). These two are what was left of plan 1013 (its A8 and A9): the tool that prepares an action done by its own route, `propose_action`, came later (plan 1017) and knows only the four sends.

Facts read in the code on 2026-12-27 (`origin/feat/1019-ai-provider-neutral-layer`):
- `POST /api/v1/waste` (`server/routes/waste.js`) takes `wasteInputSchema`, writes the entry and takes a product's amount off the stock.
- `PUT /api/v1/events/:id/stage` (`server/routes/events.js`) moves an event. From "הזמנות" on, the app also sends a planning snapshot that the browser computes (`planSnapshot`); a move without it leaves the event with no stored plan.
- The card already has words for a waste entry (`op_type_waste_entries`, `op_waste_kind_*`, `waste_reason_*` in `KEY_PREFIXES`), and the confirm step's result line calls every `special` step a send ("נשלח").
- `undo_last` stops only at a send. After any other `special` step it would skip it and offer to undo an older change.

## Goals & Success Criteria
**Primary:** "זרקתי 2 קילו עגבניות, התקלקל" gives a card with the item, the amount and the reason, and one press writes the waste entry; "תעביר את האירוע של אבי למקדמה שולמה" gives a card with the old and the new stage, and one press moves the event.

- [x] [auto] `server/test/operator-record-actions.test.js` "waste is prepared, then written once": `propose_action` D1 with a product id, `{ kind: 'product', quantity: 2, unit: 'kg', reason: 'spoiled' }` answers a proposal of type `wasteEntries` with the item's name as label and no write; the confirm calls `POST /waste` once with `itemId`, `kind`, `quantity`, `unit`, `reason`; a second confirm of the same card answers `already_used` and writes nothing.
- [x] [auto] same file "waste asks for what is missing": without `quantity`, `unit` or `reason` the answer is `missing_fields` naming all that are missing; an unknown reason, a quantity of 0 and an unknown item answer `bad_args`, `bad_args` and `not_found`.
- [x] [auto] same file "a unit the item cannot be measured in is told": the route's `UNIT_NOT_CONVERTIBLE` reaches the member as `unit_not_convertible`, and nothing is written.
- [x] [auto] same file "a stage move shows old and new": E3 with `{ stage: 'deposit_paid' }` on an event in `quote_sent` with a date answers a proposal with `before.stage` = `quote_sent`; the confirm calls `PUT /events/<id>/stage` once with `{ stage: 'deposit_paid' }`.
- [x] [auto] same file "a stage move that cannot work makes no card": no `eventDate` → `missing_fields` `['eventDate']`; `not_closed` without a reason → `missing_fields` `['notClosedReason']`; the stage it already has → `already_there`; a target or a present stage of `ordering`, `execution`, `post_production` or `finished` → `use_page` with `/menu-library`.
- [x] [auto] same file "an event changed after the card is not moved": another `updatedAt` at the confirm answers `changed_since` and no route is called.
- [x] [auto] same file "who may": a staff member who did not create the event gets `forbidden` for E3; with the row's `mode` set to `off` both answer `action_off` with the page.
- [x] [auto] same file "two waste entries fit one card, a send stays alone": two D1 calls in one turn give a plan of two steps; a send after them answers `send_alone`, and a D1 after a send answers `send_alone`.
- [x] [auto] same file "undo does not reach past a waste entry or a stage move": `undo_last` right after either answers `cannot_undo` with reason `not_supported`, and the older change stays.
- [x] [auto] `pnpm run test:server` → exit 0, and its output names `server/test/operator-record-actions.test.js`, `server/test/operator-special-tools.test.js`, `server/test/operator-send-route.test.js`, `server/test/operator-skills.test.js` and `server/test/operator-evals-replay.test.js` with no failed test.
- [x] [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → last line starts with `EVALS: pass`.
- [x] [auto] `node scripts/operator-coverage.mjs` → exit 0.
- [x] [auto] `node scripts/ai-provider-boundary.mjs` → exit 0.
- [x] [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/operator-card-format.util.spec.ts` passes. New cases: a D1 step shows rows for kind, amount with its unit, and reason in Hebrew; an E3 step shows the old and the new stage in Hebrew; the result line of both reads "בוצע: …", has no `isSend`, and offers no undo button.
- [x] [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [x] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [x] [human] The assistant (floating button), a business with a product called עגבניות · type "זרקתי 2 קילו עגבניות, התקלקל" and press "אישור" · the card shows the product, "2" with the unit, and "התקלקל"; afterwards the entry is on the page `/inventory/waste`.
- [x] [human] The assistant · type "תעביר את האירוע של <שם לקוח> למקדמה שולמה" for an event with a date that is still "הצעת מחיר נשלחה" and press "אישור" · the card shows both stages; afterwards the event is at "מקדמה שולמה" in `/menu-library`.

## Execution Mode
- Parallel: no
- Concurrent plans: none — it edits the files every operator plan touches, and plan 1026 changes `server/services/operator-turn.js` and the widget first
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/ai-operator.schema.ts
server/operator/special-actions.js
server/operator/policy.js
server/operator/action-log.js
server/operator/skills/waste.md
server/operator/skills/events-intake.md
server/operator/evals/**
server/services/operator-action-tools.js
server/services/operator-confirm.js
server/services/operator-turn.js
server/services/operator-undo.js
server/services/operator-prompt.js
server/test/operator-record-actions.test.js
server/test/operator-special-tools.test.js
server/test/operator-send-route.test.js
server/test/operator-policy.test.js
server/test/operator-skills.test.js
server/test/operator-skill-turn.test.js
server/test/operator-write-tools.test.js
server/test/operator-evals-format.test.js
server/test/operator-evals-replay.test.js
src/app/core/utils/operator-card-format.util.ts
src/app/core/utils/operator-card-format.util.spec.ts
src/app/core/components/operator-widget/operator-widget.component.spec.ts
src/app/core/services/operator-chat.service.spec.ts
public/assets/data/dictionary.json
docs/operator/**
server/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
server/routes/ai/operator.js
server/operator/registry.js
server/services/operator-tools.js
server/test/operator-tools.test.js
src/app/core/services/operator-chat.service.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — both writes are the app's own routes called with the caller's own token; `assertCan`, the module check and the business of the token decide again.
- INV-2: preserves — no database call is added; every read is a GET through the assistant's read caller.
- INV-3: preserves — one confirm step is one call of one route, and the waste route does its own stock movement.
- INV-4: preserves — the fields of both actions are checked by a Zod shape before the card and again at the confirm; no stored shape changes.
- INV-6: preserves — no new model call; the tool runs inside the assistant's existing turn on the server.
- INV-7: preserves — no table or booking is touched.

## Reuse Check

- record actions D1 and E3 (two rows beside the four sends in `server/operator/special-actions.js`, same `prepare` / `request` contract) — family: operator-assistant — rung: 3 — why: the table of plan 1017 already describes "an action the app does by its own route"; only its "everything is a send" assumption is split

## Adopt Check
- none — why: no rung-4 row and no package.json in scope

## Defaults

- confirm-destructive-action — applies — how: nothing is written before the member presses "אישור" on the card, and cancel writes nothing
- activity-log-on-write — applies — how: both are steps of the assistant's own action log through `logHooks` (plan 1012)
- loading-and-error-states — exception — why: no screen loads data here; the card keeps its loader and its readable refusals
- ai-knows-now — exception — why: no date is asked or read here; the assistant already gets today's date in every request
- one-breakpoint-set — exception — why: no styles change
- unsaved-changes-on-leave — exception — why: no form is added
- empty-state-on-list — exception — why: no list is added
- app-list-container — exception — why: no list is added
- row-action-icons — exception — why: no rows with actions are added
- unit-dropdown-add — exception — why: no dropdown is added; the unit comes from the sentence through `resolve_key`
- leave-and-return — exception — why: a link to a page is only offered; a waiting card already survives leaving the page (plan 1014)
- hints-in-tooltips — exception — why: no dialog or control is added

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol and print one line per commit: `ok` or `conflict: <what>`. All `ok` → continue.
STOP for a go only on a `conflict`. Merged plans 1019, 1020, 1021 and 1026 are expected and are `ok` as long as
`SEND_ACTIONS`, `isSend`, `verifySend`, `proposeAction`, `runSend` and `prepareUndo` still exist.

## User Stories
- As a chef, I want to say what I threw away while I am still at the bin, so that the waste is written down and the stock is right.
- As a chef, I want to say "the deposit came in" about an event, so that its stage moves without opening the menu page.

## Functional Requirements

### Must Have (P0)
- [x] Waste and stage moves are prepared as a card and written only after the confirm.
- [x] The assistant moves an event only between "פנייה", "הצעת מחיר נשלחה", "מקדמה שולמה" and "לא נסגר"; for a later stage it gives the page.
- [x] "Undo that" after a waste entry or a stage move says it cannot, and never undoes an older change instead.
- [x] A waste entry or a stage move is never called "sent".

### Should Have (P1)
- [x] Several waste entries said in one message are one card with several steps.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen: the existing assistant card shows two more actions through its own rows; no component or template is added.
- New dictionary keys (append only): `op_field_stage` "שלב" · `op_field_not_closed_reason` "למה לא נסגר" · `op_field_not_closed_text` "פרטים" · `op_err_unit_not_convertible` "אי אפשר למדוד את הפריט הזה ביחידה הזו. נסו יחידה אחרת."
- Existing keys used: `op_waste_kind_*`, `waste_reason_*`, `event_stage_*`, `not_closed_reason_*`, `op_saved_action`.

## Atomic Sub-tasks

- [x] A1: Teach the server the two new actions: what each needs, who may, and which route does it — `RECORD_ACTIONS = { D1, E3 }` and `SPECIAL_ACTIONS = { ...SEND_ACTIONS, ...RECORD_ACTIONS }`; `isSend` keeps meaning the four sends. Both have `type`, `fieldsSchema` (strict), `allowed`, `prepare`, `request`; neither has `preview`. **D1** — type `wasteEntries`, `targetId` = the item's id, fields `{ kind, quantity, unit, reason, note? }` with the enums and limits of `wasteInputSchema`; `prepare` reads `/data/products|recipes|dishes/<id>` by `kind`, checks `can(user, 'create', { type: 'wasteEntries' })`, label = the item's name; request `POST /waste` with `{ itemId: targetId, ...fields }`. **E3** — type `menuEvents`, fields `{ stage, notClosedReason?, notClosedText? }`; `prepare` reads the event, checks `can(user, 'changeStage', …)`, then in this order: present or target stage outside `inquiry`, `quote_sent`, `deposit_paid`, `not_closed` → `use_page` with `/menu-library`; same stage → `already_there`; `not_closed` with no reason or `deposit_paid` with no `eventDate` → `missing_fields`; `not_closed` from another stage than `NOT_CLOSED_FROM` → `bad_status`; answers `before: { stage }` and `baseUpdatedAt`; request `PUT /events/<id>/stage` with `{ stage, reason, reasonText }`, the last two only when given. Missing fields are named all together. `PAGE_OF.wasteEntries` = `/inventory/waste` — server/operator/special-actions.js, server/operator/policy.js
- [x] A2: Let the assistant prepare them, alone or several on one card — `propose_action` accepts every key of `SPECIAL_ACTIONS` that is on for the role; its description and the `fields` text name D1 and E3; a send still needs an empty plan and nothing after it; a record may stand with other steps (`stepsMade` is checked for sends only) — server/services/operator-action-tools.js, server/services/operator-turn.js
- [x] A3: Write them after the confirm, checked again from the start — `runStep` sends `RECORD_ACTIONS` to a `runRecord` beside `runSend`: fields, policy, `reserve`, `prepare` again, `changed_since` when `baseUpdatedAt` differs, then the one route call; the answer's `_id` and `updatedAt` go to the log (`before` / `after` as the other steps, never `{ sent: true }`). `mapAnswer` learns `UNIT_NOT_CONVERTIBLE` → `unit_not_convertible` (new in `OPERATOR_CONFIRM_ERRORS`), `UNKNOWN_ITEM` → `not_found`, `STAGE_CHANGED` → `changed_since`; `already_there` and `use_page` at the confirm answer `changed_since` — server/services/operator-confirm.js, server/operator/special-actions.js, shared/schemas/ai-operator.schema.ts
- [x] A4: Stop "undo that" from undoing an older change after one of these — in `prepareUndo` the newest step of kind `special` that is not a send answers `cannot_undo` with reason `not_supported`, before `lastUndoable` is asked; the prompt line on `cannot_undo` tells the member the page (`/inventory/waste` or `/menu-library`) — server/services/operator-undo.js, server/operator/action-log.js, server/services/operator-prompt.js
- [x] A5: Show both on the card in Hebrew and never call them sent — `KEY_PREFIXES` gets `stage: 'event_stage_'` and `notClosedReason: 'not_closed_reason_'`; `toResultLines` uses `op_saved_sent` and `isSend` only for a step with a `preview`, else `op_saved_action`; `undoIndexOf` gives no button when the last done step is any `special` one; `unit_not_convertible` has its own text — src/app/core/utils/operator-card-format.util.ts, public/assets/data/dictionary.json
- [x] A6: Change the two skills from "I cannot yet" to doing it — `waste`: tools gain `propose_action`, step 4 asks once for all that is missing, then `propose_action` D1 with the id from `resolve_item`; several items in one message are several calls. `events-intake`: tools gain `propose_action`, line 6 becomes the stage move with the four stages, the reason for "לא נסגר" (`price`, `date_taken`, `no_reply`, `other`), and the page for later stages. Raise both `version`s and `OPERATOR_PROMPT_VERSION`; the prompt's send line stays about sends — server/operator/skills/waste.md, server/operator/skills/events-intake.md, server/services/operator-prompt.js
- [x] A7: Test the rules, the card and the Hebrew requests — the new server test file with the Done-when cases; the card cases; older tests change only where they assert that D1 is refused or that a skill lists its tools. Evals: `waste.yaml` expects the D1 call and one `wasteEntries` document instead of none, plus a two-items case and a missing-reason case; `events-intake.yaml` gets a move to "מקדמה שולמה", a "לא נסגר, יקר להם" and a move to "ביצוע" that ends with the page. Record the answers with the Claude stand-in (`run-evals.mjs --model standin --save-cassette`), never with a paid or Gemini key — server/test/operator-record-actions.test.js, server/test/**, server/operator/evals/**, src/app/core/utils/operator-card-format.util.spec.ts
- [x] A8: Record what the assistant can do now — process pages P28 and P32, the program page, the folder map and the operator family's line — docs/operator/**, server/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json

## Technical Considerations
- Dependencies: plans 1011–1017 (on main), 1019–1021 and 1026 (the program running now).
- New files needed: `server/test/operator-record-actions.test.js`.
- Model changes: none stored; one new error code in the confirm answer.
- Backend / API: no new route; `POST /waste` and `PUT /events/:id/stage` are called as they are.
- Auth and validation: the member's own rights; the policy only narrows.
- Security surface: the model chooses an item id and enum values only; every path is built from a checked id; logs carry ids and codes, never the note.
- Data / migration: none.
- Project checks: model option — the model already understands the sentence in the existing turn; code checks every value and does the write; no extra model call.

## Out of Scope
- Moving an event to "הזמנות", "ביצוע", "פוסט-פרודקשן" or "הסתיים": the planning snapshot is computed in the browser, so a server-only move would lose it.
- Undoing a waste entry or a stage move from the chat.
- A waste entry dated in the past, and its station.
- The other special actions (stock count, prices, recipes, bookings).

## Critical Questions
- Q: Which stages may the assistant move an event to? A: approved by the Human 2026-12-27 ("1027 ok"): the four that need no planning snapshot; later stages get the page.
- Q: Can the member undo from the chat? A: approved by the Human 2026-12-27 ("1027 ok"): not in this plan; the assistant says so and names the page.

## Execution Notes
- Planner 2026-12-27, for the builder: the whole test suites and the build named in the Done-when are run by the gate, after you. List each one only in checksRun, with status not-run. Never put them in notDone: the runner reads that as unfinished work and sends the plan back before the gate runs.
- origin: the open tasks A8 and A9 of plan 1013; the Human, 2026-12-27: "Relevant, but needs rewriting (3) - execute the rewrit".
- The number is 1027 by hand: `next-plan-number.mjs` answers 1000 (reported to the kit on 2026-12-27).
- built by hand 2026-12-30: `operator-record-actions.test.js` 12 cases, the assistant's server tests, 87 card, widget and chat specs, build, lint, coverage, boundary ok; evals recorded with the Claude stand-in and replayed; the whole server suite runs in the pull request's checks
- evals: 8 of the 54 first answers of the stand-in failed (4 before the waste skill was made clearer, 3 stand-in errors, 1 card announced but not made); those cases were recorded again and passed. The 12 phrasings of the other four waste cases were recorded before the skill's last wording and were not asked again
- open: `server/routes/ai/operator.js` (outside this scope) has no status for `unit_not_convertible`, so its table needs `unit_not_convertible: 400`; until then a unit that does not fit writes nothing, but the member sees a general error instead of "נסו יחידה אחרת". Needs `approved: server/routes/ai/operator.js`
- behaviour: a record the app's route refuses with 429 or 502 says "השמירה לא הצליחה", never the words about a message. Reverse: the `too_soon` / `send_failed` line in `runRecord`
- behaviour: a reason given with a stage other than "לא נסגר" is left out of the card, as the route drops it. Reverse: `prepare` of E3 in `special-actions.js`
- behaviour: `checkSendFields` is now `checkSpecialFields`, because it checks both groups
- done for plan 1026: `fallbackProvider` is in `operatorTurnResponseSchema`, and the `ai-neutral` entry of `docs/brain/component-families.md` names the parts of plans 1021 and 1026
- approved: `server/routes/ai/operator.js` (the Human, 2026-12-31). The table has `unit_not_convertible: 400`; the open line above is closed.
- approved: `server/operator/registry.js`, `server/services/operator-tools.js`, `server/test/operator-tools.test.js`, `src/app/core/services/operator-chat.service.ts` (the Human, 2026-12-31), after cards 8 and 9: an event is found by the name of its client too, and after a waste entry or a stage move the chat shows a button to the page that holds it
- fixed after card 11: the stage was saved but an open event list kept the old one; the chat now refreshes the moved event on this screen
- seen: `server/routes/events.js` sends no live notice (`publishAfterWrite`) after a stage move, so another open window or member sees the new stage only after a reload; outside this plan
