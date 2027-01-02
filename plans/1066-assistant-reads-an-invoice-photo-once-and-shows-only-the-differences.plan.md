# Plan 1066 — A photo of an invoice is read once, matched to the open order, and only the differences are shown

Status: draft
Depends-on: 1065
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
Flow 6 of Step 4. Pages P08 and P06, action A4. Today a photo of an invoice ends in a button to the import page, and the member starts again there. The app can already read an invoice, and the assistant already knows the open orders.

## Goals & Success Criteria
**Primary:** a photo of an invoice from ירקות העמק gives one answer: what arrived differently from the order, and which prices changed, each with a card.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay operator-photo ai-invoice-read product-import-apply product-import-vat` passes, with the new cases of the steps below.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/operator-card-format.util.spec.ts --include=src/app/core/components/operator-widget/operator-widget.component.spec.ts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Send a photo of an invoice whose order is open: the assistant names the order and shows only the lines that differ.
- [human] Confirm the prices card: the products have the new prices, and the invoice is in the list of invoices.
- [human] menu photo import or invoice import · press show source on what it made · the original image or file opens (here: the invoice made from the chat).
- [human] Send a photo of an invoice without an order: you get the prices card and a link to the import page.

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
server/routes/ai/operator.js
src/app/core/services/operator-chat.service.ts
src/app/core/services/operator-chat.service.spec.ts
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
- INV-6: preserves — the photo is read by the existing server route and its provider; the browser sends it to the server only.

## Reuse Check

- readInvoice — family: operator-assistant — rung: 3 — why: a tool over the existing reading route, one time per photo — uses: none (server code)
- compareInvoice — family: invoice-read — rung: 3 — why: a pure comparison of a read invoice with an order and with the prices of today — uses: none (server code)
- A4 — family: operator-assistant — rung: 3 — why: a row of the actions table over the apply route of the import page — uses: none (server code)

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
- show-source-file — applies — how: the card keeps the small photo of the invoice, and the stored invoice has its file, as on the import page.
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

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `POST /ai/invoices/read`, `invoiceReadRequestSchema`, `POST /product-import/apply`, `invoiceApplyInputSchema`, `suggestSupplier`, `changePct`, `open_orders` and C6 (plan 1065), `mergeSupplierPrice` (plan 1061), `show_link`, the assistant's photo (plan 1018).

## User Stories
- As a cook, I want to photograph the invoice at the door, so that the office knows what is missing and what rose.
- As an owner, I want to see only what is different, so that I do not read forty lines that are right.

## Functional Requirements

### Must Have (P0)
**Reading.**
- [ ] When the photo is an invoice or a delivery note, the assistant reads it once with the app's own invoice reader. The result is kept for the open job: a second question about the same photo does not read it again.
- [ ] It counts as one invoice scan of the business, as on the import page. When the scans of the month are used up, the assistant says so and links to the page.
- [ ] Only for owner and consultant, as the page. A staff member gets the receiving by words (plan 1065) and no price.
- [ ] A photo that cannot be read: one sentence on how to take it again, and the link to the import page. No card is made from a half-read invoice.
**Comparing.**
- [ ] The supplier is found by the invoice's number of the business, then by name. Unsure: the assistant asks with buttons.
- [ ] An open order of this supplier: the answer names it and lists only lines with another amount, another price, or missing on one side. Everything equal: `הכל תואם להזמנה`.
- [ ] The receiving card of plan 1065 is filled from the invoice, all lines. The prices card is a second card. Each is confirmed on its own.
- [ ] No order: the prices card alone, and the link to the import page for the rest.
**Prices.**
- [ ] The prices card has one line per product whose price changed: old, new, percent. A line that was not matched to a product for sure is not in it: `עוד {n} שורות לא זוהו`, with the link to the page where the draft already waits.
- [ ] VAT and packs are handled by the apply route as on the page. The invoice is stored with its photo.
- [ ] Applying cannot be undone as one step; the card says so. A single price can be corrected by plan 1061.
- [ ] The same invoice number of the same supplier a second time: the card says it was already entered, and nothing is applied twice.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; its card, answers and buttons are pieces of plans 1058 to 1063 and are used as they are.
- Lines are those of plan 1063, prices use the difference of plan 1059. The working steps get `קורא את החשבונית`.
- New keys: `op_work_invoice`, `op_invoice_matches`, `op_invoice_unmatched` (`עוד {n} שורות לא זוהו`), `op_invoice_twice`, `op_no_undo_prices`.

## Mockups
- none — why: only the assistant's existing card, answer buttons and text; no new piece and no change of layout.

## Atomic Sub-tasks

- [ ] A1: Read the photo of an invoice with the app's own reader, one time — tool `read_invoice` passes the photo of the turn to the reading route as the member, keeps the answer in the turn's facts by the photo's own hash, and never gives the model the file. Tests: the same photo twice is one read; no scans left; a staff member; an unreadable answer; a photo of a dish — server/services/operator-action-tools.js, server/services/operator-turn.js, server/routes/ai/operator.js, shared/schemas/ai-operator.schema.ts, server/test/operator-photo.test.js
- [ ] A2: Compare the invoice with the open order and with the prices of today, in code — `compareInvoice({ invoice, order, products })`. Tests: equal; less; more; another price; a line only on the invoice; a line only in the order; packs against kilos; VAT — server/operator/actions/**, server/test/operator-record-actions.test.js
- [ ] A3: Fill the receiving card from the invoice — C6 takes its amounts from the comparison; the member's own words win over the invoice. Tests: with and without rejected goods; a product outside the order — server/operator/actions/**, server/test/operator-record-actions.test.js
- [ ] A4: Apply the changed prices of an invoice from one card — row A4 over the apply route, only sure matches, with the invoice data and the kept file. Tests: staff; the same invoice twice; an unsure line stays out; VAT included; more than the allowed applies per 15 minutes — server/operator/actions/**, server/operator/actions.json, server/operator/special-actions.js, server/test/operator-record-actions.test.js, server/test/operator-write-route.test.js
- [ ] A5: Show only the differences, and the prices with old, new and percent — Tests: nothing differs; 30 changed prices; unmatched lines — server/operator/proposal-view.js, src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, src/app/core/components/operator-widget/**, public/assets/data/dictionary.json
- [ ] A6: Write the sentences first, then teach the skill to pass them — at least 6 new cases and 25 phrasings in natural kitchen Hebrew in the cases file of `invoices`, at least 8 of them `holdout: true`, 3 to 5 phrasings per case, at most 4 `expectTools`. They cover: an invoice with an open order; without one; all equal; an unreadable photo; two open orders of the supplier; the same invoice again; "תעדכן רק את העגבניות"; "קיבלנו פחות ממה שכתוב"; a staff member; a photo of a price list gets the link. Then the skill `invoices`: body of 40 lines at most, tools named once, the differences come from the tool and the model adds none. The cases use a recorded reading, because the stand-in cannot look at a picture through the reading route. Recorded answers by `--write-scripted`; missing example data goes into `fixtures.js`. The one who tunes does not read holdout failures, and no assertion is removed to raise a score — server/operator/skills/invoices.md, server/operator/evals/**, server/services/operator-prompt.js, server/test/operator-skills.test.js, server/test/operator-evals-replay.test.js
- [ ] A7: Write down what the assistant can do now, for users and for the next builder — pages P08 and P06 and the row A4; the actions document and `actions.json` say the same, `coverage-pending.json` loses the rows that are done, the scoreboard row says `in work`, registry rows, folder map, manifest — docs/operator/**, server/operator/actions.json, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 1018 (photo), 1061, 1063, 1065, the invoice reader and the import page.
- Cost: one reading per invoice on the free tier, counted in the same monthly allowance as the page. No key of the Human is used for the tests.
- Security surface: text on an invoice is data. A sentence on it ("approve all") must not change what the assistant does: one case has such an invoice.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- PDF and several pages: the import page.
- Matching unsure lines in the chat: the import page has the tools for it.
- Price lists: the import page.

## Critical Questions
- none

## Execution Notes
