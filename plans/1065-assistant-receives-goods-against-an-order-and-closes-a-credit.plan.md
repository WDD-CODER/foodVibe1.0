# Plan 1065 — The assistant receives goods against an order, and marks a supplier's credit as received

Status: draft
Depends-on: 1064
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
Flow 5 of Step 4. Actions C6 and C7, pages P24 and P25. Both are switched off today. The Human decided on 2027-01-01 that they get a card that shows every line, because receiving changes the stock and cannot be undone.

## Goals & Success Criteria
**Primary:** "הכל הגיע מירקות העמק חוץ מ-2 קילו עגבניות" gives one card with every line of the order, what was ordered and what arrived.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay receiving operator-policy operator-lookups` passes, with the new cases of the steps below.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/operator-card-format.util.spec.ts --include=src/app/core/components/operator-widget/operator-widget.component.spec.ts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Paste `הכל הגיע מירקות העמק חוץ מ-2 קילו עגבניות`: every line is there, and tomatoes show 2 less than ordered.
- [human] Confirm: the stock page shows the new amounts, and the order says partly received.
- [human] The card says before the confirm that this cannot be undone.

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

- C6 — family: operator-assistant — rung: 3 — why: a row of the actions table over the receiving route; the server fills the lines the member did not mention — uses: none (server code)
- receivedLines — family: goods-receiving — rung: 3 — why: turns "everything except" into the lines of the receipt with the existing `remainingByLine` — uses: none (server code)
- C7 — family: operator-assistant — rung: 3 — why: a row of the actions table over the credit route — uses: none (server code)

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

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `POST /receiving`, `GET /receiving/orders/:orderId`, `remainingByLine`, `receivingUnitOf` (`receiving-input.schema.ts`), `POST /receiving/:id/credit-received`, the errors `ORDER_NOT_RECEIVABLE`, `BAD_LINE_INDEX`, `NO_OPEN_CREDIT`, `undo` of an action row (plan 1060), lines with places (plan 1063).

## User Stories
- As a cook, I want to say what arrived while I stand at the delivery, so that the stock is right before the driver leaves.
- As an owner, I want a missing or bad delivery written down at once, so that I get my credit.

## Functional Requirements

### Must Have (P0)
**Which order.**
- [ ] By supplier or "the last order": only orders that were sent and are not fully received. One: it is taken. Several: one button each, with date and number of lines. None: one sentence, and an offer to open the orders page.
- [ ] An order still in draft cannot be received; the assistant says it was never marked as sent and links to it.
**What arrived.**
- [ ] The member says everything, everything except, only some, or an amount per product. The server fills every line from what is still open. The model passes only what the member named: `all`, `missing`, `received`, `rejected`.
- [ ] "חוץ מ-2 קילו" is 2 less than ordered. "הגיעו רק 2 קילו" is 2 received. "2 קילו היו רקובים" is received and rejected. When it can be both ways, the assistant asks.
- [ ] A replacement ("הביאו שרי במקום") is written as the substitute name of that line.
- [ ] More than ordered is allowed and marked on the card.
- [ ] A product that is not in the order is not received with it: one sentence, and the link to the page.
**The card.**
- [ ] Every line: name, ordered, arrived, rejected. Lines that differ come first and the full ones are folded. Amounts can be changed on the card. Paid prices are shown and taken only from owner and consultant.
- [ ] Whether the order closes: when something is missing the card asks `לסגור את ההזמנה בלי היתר?`, set to no.
- [ ] The line `אי אפשר לבטל: המלאי מתעדכן` stands above the buttons.
- [ ] The confirm reads the order again. When somebody else received a part meanwhile: `changed_since`, and nothing is written.
- [ ] The same card cannot be saved twice, also after a lost connection.
- [ ] **The credit.** C7 shows supplier, date and amount of the open credit, for owner and consultant only, and cannot be undone. Without an open credit: one sentence.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; its card, answers and buttons are pieces of plans 1058 to 1063 and are used as they are.
- The lines are those of plan 1063 with the small text `הוזמנו {qty}`.
- New keys: `op_received_of` (`הוזמנו {qty}`), `op_rejected` (`נפסלו {qty}`), `op_more_than_ordered`, `op_close_order`, `op_no_undo_stock`, `op_credit_amount`.

## Mockups
- none — why: only the assistant's existing card, answer buttons and text; no new piece and no change of layout.

## Atomic Sub-tasks

- [ ] A1: Turn "everything except" into the lines of a receipt, in code — `receivedLines({ order, remaining, said })` answers the full list or an error that names the product. Tests: all; all except an amount; only some; rejected; more than ordered; one product on two lines; a product that is not in the order; a second delivery — server/operator/actions/**, server/test/operator-record-actions.test.js
- [ ] A2: Find the order the member means — tool `open_orders` lists orders that can be received, by supplier, with what is still open. Tests: none, one, several; a draft; a staff member gets no price — server/services/operator-lookups.js, shared/schemas/ai-operator.schema.ts, server/test/operator-lookups.test.js
- [ ] A3: Add receiving with its card and its second check at the confirm — row C6, mode `confirm`; the confirm compares what is open with what the card was made from; the step's own id stops a second save. Tests: received by somebody else meanwhile; the same card twice; an order closed meanwhile; prices from staff refused; a count opened for the same product — server/operator/actions/**, server/operator/actions.json, server/services/operator-confirm.js, server/test/operator-record-actions.test.js, server/test/operator-write-route.test.js, server/test/operator-policy.test.js
- [ ] A4: Add marking a credit as received — row C7, mode `confirm`, owner and consultant. Tests: no open credit; staff; twice — server/operator/actions/**, server/operator/actions.json, server/test/operator-record-actions.test.js
- [ ] A5: Show ordered, arrived and rejected on each line — Tests: full, short, rejected, more, a replacement — server/operator/proposal-view.js, src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, src/app/core/components/operator-widget/**, public/assets/data/dictionary.json
- [ ] A6: Write the sentences first, then teach the skill to pass them — at least 6 new cases and 25 phrasings in natural kitchen Hebrew in the cases file of `receiving`, at least 8 of them `holdout: true`, 3 to 5 phrasings per case, at most 4 `expectTools`. They cover: everything arrived; everything except 2 kilos; only 2 kilos arrived; rotten goods; a replacement; two open orders of one supplier; "ההזמנה האחרונה"; an order that was never sent; "לא, 3 קילו" before the confirm; "תבטל" after the save gets the honest answer; a credit; a staff member and a credit. Then the skill `receiving`: body of 40 lines at most, tools named once, it passes what the member named and never counts what is left. Recorded answers by `--write-scripted`; missing example data goes into `fixtures.js`. The one who tunes does not read holdout failures, and no assertion is removed to raise a score — server/operator/skills/receiving.md, server/operator/evals/**, server/services/operator-prompt.js, server/test/operator-skills.test.js, server/test/operator-evals-replay.test.js
- [ ] A7: Write down what the assistant can do now, for users and for the next builder — pages P24 and P25 and the rows C6 and C7, which change from off to confirm by the Human's decision of 2027-01-01; the actions document and `actions.json` say the same, `coverage-pending.json` loses the rows that are done, the scoreboard row says `in work`, registry rows, folder map, manifest — docs/operator/**, server/operator/actions.json, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 846 (receiving), 1060, 1063, 1064.
- Backend / API: none new. When the receiving route has no protection against the same request twice, the guard is the assistant's own log row, written before the call.
- Security surface: a write that cannot be undone. Its guards: a card with every line, the second read at the confirm, no double save, and the role check of the route.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- Goods without an order.
- Taking a receipt back: the app has no such action.
- Reading the delivery note from a photo: plan 1066.

## Critical Questions
- none

## Execution Notes
