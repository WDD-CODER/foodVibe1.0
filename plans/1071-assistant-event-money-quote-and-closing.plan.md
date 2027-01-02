# Plan 1071 — The assistant records an event's payments and workers, makes its price quote and closes it

Status: draft
Depends-on: 1070
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
Flow 11 of Step 4, first half. Actions E4, E5 and E6.finish, pages P33, P34 and P35. Payments and workers are lists inside the event, and a general change replaces the whole list. A quote can be sent but not made. Closing an event is switched off; the Human decided on 2027-01-01 that it gets a card with everything it will do.

## Goals & Success Criteria
**Primary:** "משפחת לוי שילמו 5,000 שקל במזומן" adds one payment to the right event and leaves the others as they are.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay event-payments event-labour event-crew event-quotes events-closing events-router operator-policy` passes, with the new cases of the steps below.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/operator-card-format.util.spec.ts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Paste `משפחת לוי שילמו היום 5,000 שקל`: the card shows the payment, what was paid until now and what is left.
- [human] Paste `תכין הצעת מחיר לחתונה של לוי`: the card shows guests, price per guest and the total; after it the quote is in the event, not sent.
- [human] Paste `תסגור את האירוע האחרון`: the card says what closing does and that it cannot be undone from the chat.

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
server/operator/**
server/services/operator-*.js
server/test/operator-*.test.js
scripts/operator-sim/**
src/app/core/utils/operator-card-format.util.ts
src/app/core/utils/operator-card-format.util.spec.ts
src/app/core/components/operator-widget/**
src/app/core/components/hero-fab/hero-fab.component.spec.ts
src/app/core/services/product-name-matcher.service.spec.ts
src/app/core/services/user.service.spec.ts
public/assets/data/dictionary.json
docs/operator/**
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
server/breadcrumbs.md
server/services/event-quote.js
server/test/event-quotes.test.js
server/test/live.test.js
server/test/booking-buttons.test.js
server/test/frontdesk-tables.test.js
server/test/scheduler.test.js
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — every read and every write runs as the member through the route the page uses, which decides again.
- INV-2: preserves — business and member come from the signed token; an id of another business is `not_found`.
- INV-3: preserves — one route call per confirmed step; the route keeps stock, totals and links consistent as today.
- INV-4: preserves — what the model may send is a strict Zod shape built from the shared schemas; the route checks the body again.
- INV-6: preserves — the model is called only by the server.

## Reuse Check

- E4.payment and E4.worker — family: operator-assistant — rung: 3 — why: rows of the actions table that add one entry to a list of the event, with `changeLines` of plan 1068 — uses: none (server code)
- E5 — family: operator-assistant — rung: 3 — why: a row over the quotes route; the server builds its body from the event — uses: none (server code)
- E6.finish — family: operator-assistant — rung: 3 — why: a row over the finish route — uses: none (server code)

## Adopt Check

- none — why: no new dependency; the app's own routes and the existing tools do the work.

## Defaults

- ai-knows-now — exception — why: the prompt keeps its date lines; days are counted from them as today.
- empty-state-on-list — exception — why: no list page is added or changed.
- loading-and-error-states — exception — why: no screen loads data; the panel keeps its working steps, messages and retry (plan 1059).
- hints-in-tooltips — exception — why: no hint is added.
- unit-dropdown-add — exception — why: a unit list on a card offers only units the item can be converted from (plan 1059).
- leave-and-return — exception — why: no new page state.
- app-list-container — exception — why: no list page.
- one-breakpoint-set — exception — why: no breakpoint is added.
- house-tooltip — exception — why: no tooltip is added.
- row-action-icons — exception — why: no row action is added.
- live-summary — exception — why: no summary panel.
- tooltip-tap-dismiss — exception — why: the tooltip directive is not changed.
- show-source-file — exception — why: nothing is imported from a file.
- unsaved-changes-on-leave — exception — why: the card is not a form of a page; it stays in the service when the member moves to another page.
- dropdown-opens-down — exception — why: no new dropdown; the card keeps the lists of plan 1059.
- disabled-explains-why — exception — why: no new button that can be blocked; the card keeps the rule of plan 1059.
- house-keyboard-focus — exception — why: no new control; the card keeps the keys of plan 1059.
- loader-centered — exception — why: no loader is added.
- house-scroll — exception — why: no scrolling block is added.
- confirm-destructive-action — exception — why: every write already waits for the card; nothing is deleted for good.
- deleted-product-keeps-recipe-row — exception — why: no delete of a product is added or changed; a deleted product keeps its row in a recipe as today.
- anchored-popup — exception — why: no floating box is added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `payments`, `deposit`, `labour`, `crew` of `menuEventSchema`, `labourLineSchema`, `crewMemberSchema`, `POST /events/:id/quotes` with `EVENT_CHANGED`, `figuresOf` (`event-quote.js`), `POST /events/:id/finish` with `FINISH_FROM_STAGE` and `DATE_REQUIRED`, `planSnapshot`, `money-fields.ts`, `changeLines` (plan 1068), E6.quote and E3.

## User Stories
- As an owner, I want to write down a payment the moment I get it, so that I do not chase a client who paid.
- As an owner, I want a quote ready from the event, so that I can send it while the client is still on the phone.

## Functional Requirements

### Must Have (P0)
- [ ] **Payments and deposit** (owner and consultant).
- [ ] One payment: amount, day, how, and received or planned. The server adds it to the list. The card shows paid until now and what is left, counted by the server from the event's price.
- [ ] The deposit can be set and marked as received. "שילמו מקדמה" moves no stage by itself; when the stage fits, the assistant offers the existing stage card.
- [ ] A payment can be corrected or taken out. Undo puts the list back as it was.
- [ ] More than what is left is allowed and marked.
**Workers.**
- [ ] A worker on the crew: name, role, hours. A labour line with its cost is money and only for owner and consultant; a staff member can put a name on the crew without a cost, if the event page lets them.
- [ ] **Quote** (owner).
- [ ] The server makes the body from the event: guests, price per guest, sections with the names of dishes, VAT by the business settings, valid for 14 days unless the member says another number.
- [ ] Without a price per guest or without guests the assistant asks. The card shows all numbers the client will see. Nothing is sent.
- [ ] The event changed meanwhile: `changed_since`. Undo withdraws the quote when the app's route allows it; otherwise the card says that it cannot be undone.
- [ ] Sending stays the card E6.quote, as a separate step.
- [ ] **Closing** (owner).
- [ ] The card shows: event, date, paid and not paid, whether waste and leftovers were written, and the sentence of what closing does to the stock and the numbers.
- [ ] An event without a saved plan needs figures that only the browser calculates. Then there is no card: one sentence and a button to the event's closing page.
- [ ] The refusals of the route are said in plain words: no date, wrong stage.
- [ ] Reopening is a button to the event page.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; its card, answers and buttons are pieces of plans 1058 to 1063 and are used as they are.
- New keys: `op_paid_until_now`, `op_left_to_pay`, `op_paid_more`, `op_field_pay_method`, `op_quote_valid_days`, `op_quote_total`, `op_finish_effect`, `op_finish_unpaid`, `op_link_event_closing`.

## Mockups
- none — why: only the assistant's existing card, answer buttons and text; no new piece and no change of layout.

## Atomic Sub-tasks

- [ ] A1: Add, correct or take out one payment without touching the others — row E4.payment; paid and left counted by the server. Tests: a received and a planned one; the deposit; more than the total; an event without a price; the event changed meanwhile; staff refused before any amount is read; undo — server/operator/actions/**, server/operator/actions.json, server/test/operator-record-actions.test.js, server/test/operator-undo-route.test.js
- [ ] A2: Put a worker on the event, with cost only for who may see money — row E4.worker. Tests: staff with and without a cost; the same name twice; undo — server/operator/actions/**, server/test/operator-record-actions.test.js
- [ ] A3: Make a price quote from the event — row E5; the body from `figuresOf`, never from the model. Tests: no price per guest; another number of days; VAT of a business that pays none; consultant and staff refused; the event changed meanwhile — server/operator/actions/**, server/test/operator-record-actions.test.js, server/test/operator-write-route.test.js
- [ ] A4: Close an event from a card that says everything it does — row E6.finish, mode `confirm`; only for an event with a stored plan. Tests: no plan gives the button; no date; wrong stage; already closed; owner only; the same card twice — server/operator/actions/**, server/operator/actions.json, server/test/operator-record-actions.test.js, server/test/operator-policy.test.js
- [ ] A5: Show paid, left and the numbers of the quote on the card — Tests: a payment; a quote with and without VAT; an event with money still open — server/operator/proposal-view.js, src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, src/app/core/components/operator-widget/**, public/assets/data/dictionary.json
- [ ] A6: Write the sentences first, then teach the skill to pass them — at least 6 new cases and 25 phrasings in natural kitchen Hebrew in the cases file of `event-money`, at least 8 of them `holdout: true`, 3 to 5 phrasings per case, at most 4 `expectTools`. They cover: a payment in cash; a deposit; "שילמו את השאר"; "לא 5,000, 4,500"; two events of one client; a worker with hours; a quote; a quote without a price; "ותשלח"; closing; a staff member asks how much was paid. Then the skill `event-money`: body of 40 lines at most, tools named once, "the rest" is passed as such and counted by the server. It never states a sum that is not in an answer. Recorded answers by `--write-scripted`; missing example data goes into `fixtures.js`. The one who tunes does not read holdout failures, and no assertion is removed to raise a score — server/operator/skills/event-money.md, server/operator/evals/**, server/services/operator-prompt.js, server/test/operator-skills.test.js, server/test/operator-evals-replay.test.js
- [ ] A7: Write down what the assistant can do now, for users and for the next builder — the pages P33, P34 and P35 and the rows E4, E5 and E6.finish, which changes from off to confirm by the Human's decision of 2027-01-01; the actions document and `actions.json` say the same, `coverage-pending.json` loses the rows that are done, the scoreboard row says `in work`, registry rows, folder map, manifest — docs/operator/**, server/operator/actions.json, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 835 (payments), 1060, 1063, 1068 (changing a list by what was said).
- Backend / API: none new; `figuresOf` is exported for the card when it is not yet.
- Security surface: money. Every test of a staff member reads the whole answer, the log row and the error for an amount.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- Calculating the plan of an event on the server.
- Invoices to clients and taking payments.
- Reopening an event.

## Critical Questions
- none

## Execution Notes
