# Plan 1062 — The assistant answers what is in stock, what is running low, what moved and what is in the Trash

Status: draft
Depends-on: 1061
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
Flow 3 of Step 4. Actions R2 and R6, pages P29 and P73. Reading only. Today:

1. "What is missing?" has two answers in the app: the minimum of a product and its par level. The assistant knows only the first, so it can contradict the reorder page.
2. It does not say how old a number is, and a stock number from a count of a month ago misleads.
3. The skill `stock-and-prices` has no line on the scoreboard, and its prices part moved to plan 1061.

## Goals & Success Criteria
**Primary:** "מה חסר לי?" gives the same products as the reorder page, each with what there is and what is needed.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay operator-lookups operator-tools stock-counts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/par-level.util.spec.ts --include=src/app/core/utils/reorder-suggestions.util.spec.ts` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Paste `מה חסר לי?`: the list is the one on the reorder page.
- [human] Paste `כמה עגבניות יש?`: the answer has the amount and when it was last counted.
- [human] Paste `מה יש בפח?`, then `תחזיר את הראשון`: a restore card for that item.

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
src/app/core/utils/par-level.util.ts
src/app/core/utils/par-level.util.spec.ts
src/app/core/utils/reorder-suggestions.util.ts
src/app/core/utils/reorder-suggestions.util.spec.ts
src/app/core/utils/breadcrumbs.md
src/app/pages/inventory/components/stock-variance/stock-variance.component.spec.ts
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

- lowStockOf — family: operator-assistant — rung: 3 — why: one answer for "below the minimum" and "below the par level of the day", over the shared par rule — uses: none (server code)
- parFor in shared code — family: reorder-quantity-box — rung: 1 — why: the existing function moves to the shared folder so that page and server use the same one; the old path exports it again — uses: none (pure code)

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

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `stock_status` (`operator-lookups.js`), `GET /stock/on-hand`, `GET /stock/movements`, `GET /stock/counts`, `minStockLevel`, `par`, `parFor` (`par-level.util.ts`), `onOrderOf` (`reorder-suggestions.util.ts`), `STALE_COUNT_DAYS`, `find_items` with `trash: true`, `propose_restore`.

## User Stories
- As a chef, I want to ask what is missing before I call the supplier, so that I do not walk through the storeroom.
- As a cook, I want to know how old the number is, so that I know whether to trust it.

## Functional Requirements

### Must Have (P0)
**What is missing.**
- [ ] A product with a par level is missing when stock plus open orders is below the par of the day, as on the reorder page. A product with only a minimum is missing when stock is below the minimum. Each line says which of the two.
- [ ] The answer holds at most 20 lines, the biggest shortage first, the total number, and a button to `/inventory/reorder`.
- [ ] The rule is one piece of code used by the page and by the server, with one set of test examples.
**One product.**
- [ ] The answer says: amount in the unit the product is counted in, when it was last counted, whether that is more than 7 days ago, and what is on order.
- [ ] A product that was never counted is `לא נספר עדיין`, never zero.
- [ ] The last movements of a product say what, how much, when and who: received, counted, wasted, used.
**The Trash.**
- [ ] By type, or over the types the member may see, newest first, with who and when. "Bring it back" makes the existing restore card.
- [ ] Emptying the Trash or deleting for good is refused in one sentence with a button to `/trash`.
- [ ] No price and no stock value in any answer to a staff member.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; its card, answers and buttons are pieces of plans 1058 to 1063 and are used as they are.
- Text answers in the panel, with the existing link button. No new key in the card; `op_link_reorder` (`לדף ההזמנות`).

## Mockups
- none — why: only the assistant's existing card, answer buttons and text; no new piece and no change of layout.

## Atomic Sub-tasks

- [ ] A1: Put the rule of what is missing into one place for page and server — `parFor`, `missing` and the part of the reorder rule that subtracts stock and open orders move to `shared/schemas/stock/reorder-need.ts`; the old files export them again, so no page changes. Tests: the page's own spec passes unchanged; the same examples run on the server — shared/schemas/stock/**, src/app/core/utils/par-level.util.ts, src/app/core/utils/reorder-suggestions.util.ts, src/app/core/utils/par-level.util.spec.ts, src/app/core/utils/reorder-suggestions.util.spec.ts, server/test/operator-lookups.test.js
- [ ] A2: Answer "what is missing" like the reorder page does — `stock_status` with `low: true` reads products, stock and open orders as the member and uses the shared rule. Tests: par of today against par of all days; an open order that covers the need; a product in the Trash; more than 20 — server/services/operator-lookups.js, shared/schemas/ai-operator.schema.ts, server/test/operator-lookups.test.js
- [ ] A3: Say how old a stock number is and what moved it — last count, `stale`, on order, the movements with plain words for their kinds. Tests: never counted; counted 8 days ago; a cancelled waste entry — server/services/operator-lookups.js, server/test/operator-lookups.test.js
- [ ] A4: Show what is in the Trash over several types in one answer — `find_items` with `trash` and no type reads the types the member may see, in one tool call, at most 20 in all. Tests: staff; an empty Trash; one type that fails does not hide the others — server/services/operator-tools.js, shared/schemas/ai-operator.schema.ts, server/test/operator-tools.test.js
- [ ] A5: Write the sentences first, then teach the skill to pass them — at least 6 new cases and 25 phrasings in natural kitchen Hebrew in the cases file of `stock`, at least 8 of them `holdout: true`, 3 to 5 phrasings per case, at most 4 `expectTools`. They cover: one product; "מה חסר"; "מה חסר מהירקות"; a product that was never counted; an unclear name; "מתי ספרנו לאחרונה"; what moved yesterday; the Trash and bringing one item back; emptying the Trash is refused; a staff member asks for the value of the stock. Then the skill `stock`: body of 40 lines at most, tools named once, it gives amounts only from an answer and always says when the count is old. This skill replaces `stock-and-prices`. Recorded answers by `--write-scripted`; missing example data goes into `fixtures.js`. The one who tunes does not read holdout failures, and no assertion is removed to raise a score — server/operator/skills/stock.md, server/operator/evals/**, server/services/operator-prompt.js, server/test/operator-skills.test.js, server/test/operator-evals-replay.test.js
- [ ] A6: Write down what the assistant can do now, for users and for the next builder — pages P29 and P73, the rows R2 and R6, and the scoreboard row for `stock`, which was missing; the actions document and `actions.json` say the same, `coverage-pending.json` loses the rows that are done, the scoreboard row says `in work`, registry rows, folder map, manifest — docs/operator/**, server/operator/actions.json, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 1006 and 1056 (lookups), 1061 (prices left the old skill).
- Backend / API: none new. Security surface: the value of the stock is money and stays out for staff.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- Variance between used and sold: a page of its own; the assistant links to it.
- Ordering what is missing: plan 1064.

## Critical Questions
- none

## Execution Notes
