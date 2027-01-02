# Plan 1061 — The assistant changes one supplier's price, shows old, new and percent, and tells the price history

Status: draft
Depends-on: 1060
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
Flow 2 of Step 4. Actions A3 and R4, pages P04 and P09. Today the only way to change a price is to replace the whole list of suppliers of a product:

1. A mistake of the model can drop another supplier from the product.
2. The card shows a list of suppliers, not "32 → 35, 9% more".
3. Nobody asks whether the price is for a kilo or for a box, or with VAT.

## Goals & Success Criteria
**Primary:** "ירקות העמק העלו את העגבניות ל-7 שקל לקילו" gives one card with the old price, the new price and the percent, and changes nothing else on the product.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay price-history-route operator-registry operator-lookups` passes, with the new cases of the steps below.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/operator-card-format.util.spec.ts --include=src/app/core/components/operator-widget/operator-widget.component.spec.ts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Paste `ירקות העמק העלו את העגבניות ל-7 שקל לקילו`: the card shows the old price, the new one and the percent.
- [human] Confirm it and open the product: only this supplier's price changed.
- [human] Paste `כמה עלו העגבניות בשלושת החודשים האחרונים?`: the answer names prices and dates, with no card.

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

- A3.price — family: operator-assistant — rung: 3 — why: a row of the actions table that changes one price of one supplier; the generic update can only replace the whole list — uses: none (server code)
- mergeSupplierPrice — family: supplier-refs — rung: 3 — why: a pure function that puts one price into the product's own list and keeps every other supplier as stored — uses: none (server code)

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

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `A3` and `R4` (`actions.json`), `price_info` (`operator-lookups.js`), `GET /price-history`, `GET /product-import/price-rises`, `productSourceSchema`, `price-unit.ts`, `to-base.ts`, the price difference on the card (plan 1059), `undo` and `words` of an action row (plan 1060).

## User Stories
- As an owner, I want to say a new price the moment the supplier tells me, so that my food cost is right today.
- As a chef, I want to hear how much a product rose, so that I can argue with the supplier.

## Functional Requirements

### Must Have (P0)
**Changing a price.**
- [ ] Action `A3.price` takes the product, the supplier, the price, and what it is for: a base unit (kilo, litre, piece) or one of the product's own packs. The server merges it into the stored list and sends the whole product by the route the product page uses.
- [ ] The supplier must already be on the product. When it is not, the card adds it to the product and says so (`ספק חדש במוצר`).
- [ ] A product with one supplier needs no supplier in the sentence. With several, and none named, the assistant asks with one button per supplier.
- [ ] A price without "for what" is taken per the unit the product already has for that supplier. When nothing is stored yet, the assistant asks.
- [ ] The price is stored without VAT for a business that pays VAT, as the product page does. When the member says "כולל מע״מ", the server takes it off and the card shows both numbers.
- [ ] The card shows: product, supplier, per what, old price, new price, percent up or down. The price can be changed on the card. A change above 50% shows `שינוי חריג, בדקו` and is not blocked.
- [ ] Undo puts the old price back, or takes a supplier that was added off the product.
- [ ] Only owner and consultant. A staff member is told that prices are for the manager, and no price is in the answer.
**Reading prices.**
- [ ] The assistant answers what a product costs now at each supplier, how it changed in a period, and which products rose the most. The numbers come from the server's answer, and the percent is counted by the server.
- [ ] The general update of a product refuses a change of the suppliers list with `use_action`, so that no other way around the merge exists. Creating a product with a first price keeps working.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; its card, answers and buttons are pieces of plans 1058 to 1063 and are used as they are.
- The card uses the price difference of plan 1059.
- New keys: `op_field_price_per` (`מחיר ל`), `op_price_new_supplier`, `op_price_with_vat` (`{gross} כולל מע״מ = {net} לפני`), `op_price_unusual`.

## Mockups
- none — why: only the assistant's existing card, answer buttons and text; no new piece and no change of layout.

## Atomic Sub-tasks

- [ ] A1: Change one supplier's price in code, without touching the rest of the product — `mergeSupplierPrice({ product, supplierId, price, per, vatIncluded, vatRate })` answers the new list with old and new price per the same unit, or an error. Tests: two suppliers, the other stays byte for byte; a pack price; VAT; a new supplier; a hidden price; zero and negative refused — server/operator/actions/**, server/test/operator-record-actions.test.js
- [ ] A2: Add the action with its card, its rule for who may, and its undo — row `A3.price`, route `PUT /data/products/:id` with the product's `updatedAt`; `A3` stays as the rule for money in a general update; the refusal `use_action`. Tests: staff refused before any read of a price; the product changed meanwhile; undo of a changed and of an added price; a supplier of another business — server/operator/actions/**, server/operator/actions.json, server/operator/special-actions.js, server/services/operator-write-tools.js, server/test/operator-record-actions.test.js, server/test/operator-write-tools.test.js, server/test/operator-undo-route.test.js
- [ ] A3: Answer questions about prices with numbers the server counted — `price_info` gains a period, first and last price with the percent, and the list of the biggest rises from the route the dashboard uses. Tests: a staff member; a product without history; two suppliers; the percent of a price that fell — server/services/operator-lookups.js, shared/schemas/ai-operator.schema.ts, server/test/operator-lookups.test.js
- [ ] A4: Show old price, new price and percent on the card, and let the price be corrected there — the rows, the VAT line, the unusual line; `editable` for the price. Tests: up, down, a first price, the VAT line — server/operator/proposal-view.js, src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, src/app/core/components/operator-widget/**, public/assets/data/dictionary.json
- [ ] A5: Write the sentences first, then teach the skill to pass them — at least 6 new cases and 25 phrasings in natural kitchen Hebrew in the cases file of `prices`, at least 8 of them `holdout: true`, 3 to 5 phrasings per case, at most 4 `expectTools`. They cover: a price for a kilo; a price for a box; two suppliers and none named; a product said unclearly; "כולל מע״מ"; "לא, 6.5" after the save; a staff member; the history of one product; "מה התייקר החודש"; raising all prices of a supplier by 5% is refused with a link to the price import. Then the skill `prices`: body of 40 lines at most, tools named once, it never calculates a percent or VAT and never states a price that is not in an answer. The price lines leave the skill `stock-and-prices`. Recorded answers by `--write-scripted`; missing example data goes into `fixtures.js`. The one who tunes does not read holdout failures, and no assertion is removed to raise a score — server/operator/skills/prices.md, server/operator/evals/**, server/services/operator-prompt.js, server/test/operator-skills.test.js, server/test/operator-evals-replay.test.js
- [ ] A6: Write down what the assistant can do now, for users and for the next builder — pages P04 and P09 and the rows A3, A3.price and R4; the actions document and `actions.json` say the same, `coverage-pending.json` loses the rows that are done, the scoreboard row says `in work`, registry rows, folder map, manifest — docs/operator/**, server/operator/actions.json, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 1059 (price difference, changeable fields), 1060; the product route and the price history it writes.
- Backend / API: none new; the history row is written by the product route as today.
- Security surface: a price must not leak to staff through an error, a label or the log: the test reads every answer of a staff member.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- Changing many prices at once: plan 1066 (invoice) and the import page.
- The selling price of a dish: plan 1068.

## Critical Questions
- none

## Execution Notes
