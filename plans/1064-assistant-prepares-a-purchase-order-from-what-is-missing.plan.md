# Plan 1064 — The assistant prepares a purchase order as a draft, from what is missing or from what the member says

Status: draft
Depends-on: 1063
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
Flow 4 of Step 4. Action C4, page P22. The assistant can send an order but not make one. The amounts that the reorder page suggests are calculated only in the browser, so the model would have to guess them.

## Goals & Success Criteria
**Primary:** "תכין הזמנה לירקות העמק ממה שחסר" gives one card with the lines and amounts of the reorder page, saved as a draft.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay purchase-orders operator-lookups operator-write-tools` passes, with the new cases of the steps below.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/reorder-suggestions.util.spec.ts --include=src/app/core/engine/supplier-choice.spec.ts --include=src/app/core/utils/operator-card-format.util.spec.ts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Paste `תכין הזמנה לירקות העמק ממה שחסר`: products and amounts are those of the reorder page.
- [human] Paste `תזמין 10 קילו עגבניות ו-5 קילו בצל`: one card, and after `אישור` the draft is on the orders page. Nothing was sent.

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
shared/schemas/stock/**
shared/schemas/units/**
src/app/core/utils/reorder-suggestions.util.ts
src/app/core/utils/reorder-suggestions.util.spec.ts
src/app/core/utils/supplier-orders.util.ts
src/app/core/utils/supplier-orders.util.spec.ts
src/app/core/utils/supplier-unit.util.ts
src/app/core/utils/recipe-cost.constants.ts
src/app/core/engine/supplier-choice.ts
src/app/core/engine/supplier-choice.spec.ts
src/app/core/engine/rounding.ts
src/app/core/utils/breadcrumbs.md
src/app/core/engine/breadcrumbs.md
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

- suggestOrder — family: operator-assistant — rung: 3 — why: a server tool that answers the suggested lines of one supplier with the same code as the page — uses: none (server code)
- the reorder rule in shared code — family: reorder-quantity-box — rung: 1 — why: the existing functions move to the shared folder and are exported again from their old place, so that page and server cannot give two answers — uses: none (pure code)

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

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `buildReorderSuggestions`, `chooseReorderSupplier`, `itemFor`, `reorderOrderLines` (`reorder-suggestions.util.ts`), `cheapestSupplier`, `orderAtSource`, `packCount` (`supplier-choice.ts`), `formatQty` (`rounding.ts`), `reorder-need.ts` (plan 1062), `purchaseOrderSchema` with `source` and `status`, C4 and C5, the lines of a card (plan 1063).

## User Stories
- As a chef, I want an order ready from what is missing, so that I only check it and send it.
- As a cook, I want to dictate an order in the storeroom, so that nothing is forgotten on the way to the office.

## Functional Requirements

### Must Have (P0)
**What goes into the order.**
- [ ] From what is missing: for one supplier, or one card per supplier (up to 4) when none is named. Lines, packs and amounts are those of the reorder page.
- [ ] From what the member says: each product and amount. The server puts the amount into the supplier's pack as the page does and shows both (`5 ק״ג · ארגז אחד`).
- [ ] A product that the supplier does not sell is named in one sentence and left out; the assistant asks whether to order it from its own supplier.
- [ ] A named product without a supplier cannot be ordered: one sentence and a link to the product.
- [ ] A second order for the same supplier on the same day: when a draft is open, the assistant asks whether to add to it or to make a new one.
**The card and after.**
- [ ] The card shows supplier, delivery day when the supplier has fixed days, and every line. The total is shown to owner and consultant only.
- [ ] It is always saved as a draft. "ותשלח" makes the draft first, and then the existing send card as a second step.
- [ ] Undo moves the draft to the Trash, as for any create.
- [ ] **For an event.** When the member says the lines, the order is linked to the event. "Order everything for the event" is a link to the orders part of the event page: those amounts are planned in the browser and the server does not have them.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; its card, answers and buttons are pieces of plans 1058 to 1063 and are used as they are.
- New keys: `op_field_supplier`, `op_field_delivery_day`, `op_order_total`, `op_link_event_orders` (`להזמנות של האירוע`).

## Mockups
- none — why: only the assistant's existing card, answer buttons and text; no new piece and no change of layout.

## Atomic Sub-tasks

- [ ] A1: Move the calculation of an order into code that page and server share — the functions of the symbols list go to `shared/schemas/stock/reorder-order.ts` and `shared/schemas/units/supplier-pack.ts`, with plain types in place of the browser's models; the old files export them again. No page file changes. Tests: every existing spec of these files passes unchanged — shared/schemas/stock/**, shared/schemas/units/**, src/app/core/utils/reorder-suggestions.util.ts, src/app/core/engine/supplier-choice.ts, src/app/core/engine/rounding.ts, src/app/core/utils/reorder-suggestions.util.spec.ts, src/app/core/engine/supplier-choice.spec.ts
- [ ] A2: Let the assistant ask the server for the suggested lines of a supplier — tool `suggest_order` with `supplierId?` or `lines?: [{ productId, quantity, unit }]`; it answers per supplier: lines ready for the order, products left out with the reason, an open draft. Tests: the examples of the page's spec give the same lines; a pack; a product without a supplier; an open draft; a staff member gets no price — server/services/operator-lookups.js, shared/schemas/ai-operator.schema.ts, server/test/operator-lookups.test.js
- [ ] A3: Make the draft from those lines and nothing else — create of `purchaseOrders` takes only status draft, fills number, date, `sendCount` and `source` itself; an event id is checked; adding to an open draft is a change of its lines. Tests: a model that sends status `sent` is refused; `source` with and without an event; undo — server/operator/registry.js, server/services/operator-write-tools.js, server/operator/actions/**, server/test/operator-write-tools.test.js, server/test/operator-record-actions.test.js
- [ ] A4: Show the order on the card with packs and delivery day — Tests: with and without a total; a pack line — server/operator/proposal-view.js, src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, public/assets/data/dictionary.json
- [ ] A5: Write the sentences first, then teach the skill to pass them — at least 6 new cases and 25 phrasings in natural kitchen Hebrew in the cases file of `orders`, at least 8 of them `holdout: true`, 3 to 5 phrasings per case, at most 4 `expectTools`. They cover: from what is missing for one supplier; for all suppliers; two dictated lines; "כמו ההזמנה האחרונה"; a product the supplier does not sell; an open draft; "תוריד את הבצל" before the confirm; "ותשלח"; everything for an event gets the link; a staff member asks what it costs. Then the skill `orders`: body of 40 lines at most, tools named once, the lines always come from `suggest_order` and no amount is calculated by the model. It names C4 and C5. Recorded answers by `--write-scripted`; missing example data goes into `fixtures.js`. The one who tunes does not read holdout failures, and no assertion is removed to raise a score — server/operator/skills/orders.md, server/operator/evals/**, server/services/operator-prompt.js, server/test/operator-skills.test.js, server/test/operator-evals-replay.test.js
- [ ] A6: Write down what the assistant can do now, for users and for the next builder — page P22 and the rows C4 and C5; the actions document and `actions.json` say the same, `coverage-pending.json` loses the rows that are done, the scoreboard row says `in work`, registry rows, folder map, manifest — docs/operator/**, server/operator/actions.json, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 1062 (the rule of what is missing), 1063 (lines), the pages reorder and orders.
- Backend / API: one new tool; orders are written by the existing data route.
- Why the code moves instead of a copy on the server: two copies would give two orders for the same stock, and the member would trust neither.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- Calculating the amounts of an event on the server.
- Sending: the existing card of C5.

## Critical Questions
- none

## Execution Notes
