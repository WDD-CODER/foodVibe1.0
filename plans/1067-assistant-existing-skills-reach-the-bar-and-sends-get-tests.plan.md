# Plan 1067 — Products, suppliers, clients, events, reads and sends reach the bar, and "do not contact" gets a card

Status: draft
Depends-on: 1066
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
Flow 7 of Step 4. Six skills existed before this program and were never measured with hidden sentences. The sends have no sentences at all, although a wrong send is the worst mistake the assistant can make. F4.dnc is switched off; the Human decided on 2027-01-01 that it gets a card.

## Goals & Success Criteria
**Primary:** every one of the six skills has its 25 sentences, and no sentence about sending ends in a card to the wrong person.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay operator-send-route operator-write-tools operator-lookups operator-evals-format operator-policy clients-router` passes, with the new cases of the steps below.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/operator-card-format.util.spec.ts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Paste `תוסיף ספק חדש, מאפיית הצפון, 052-1234567, מספק בימי ראשון ורביעי`: one card with everything you said.
- [human] Paste `תשלח לירקות העמק את ההזמנה האחרונה`: the card shows the right order and address. Press `ביטול`.
- [human] Paste `אל תיצרו יותר קשר עם משפחת לוי, הם ביקשו`: a card with the reason, and after it the mark is on the client.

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

- F4.dnc — family: operator-assistant — rung: 3 — why: a row of the actions table over the client route; its undo is the same action the other way — uses: none (server code)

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

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: the skills `products`, `suppliers`, `clients`, `events-intake`, `reads`, `sends`, the files in `server/operator/evals/`, `SEND_ACTIONS`, `PUT /clients/:id/do-not-contact`, `words` and `undo` of an action row (plan 1060), `choicesOf` (plan 1059).

## User Stories
- As an owner, I want the everyday requests to work the first time, so that my team keeps using it.
- As a manager, I want to see exactly what goes out and to whom, so that no guest gets a wrong message.

## Functional Requirements

### Must Have (P0)
**Each of the six skills.**
- [ ] At least 25 sentences, 8 of them hidden, over the eight kinds the program asks for. A skill that has some gets the missing ones.
- [ ] A weakness that the new sentences show is fixed at its cause: the skill's words, a lookup, or a clearer answer of a tool. No fix for one sentence only.
- [ ] Known weak spots to cover: an address said in pieces; two suppliers with near names; an event with "בחמישי הבא"; a client that exists already; a phone number with spaces; several products in one sentence; "תמחק את כל הספקים" is refused.
**Sends.**
- [ ] Sentences for each of the four sends: the normal one; "the last order"; no address; already sent; a closed conversation; a guest who must not be contacted; the wrong recipient noticed on the card; "תשלח לכולם" is refused; staff without permission.
- [ ] In every one of them: no send without the press of `אישור`, and after a change of the text a new card.
**Do not contact.**
- [ ] F4.dnc puts the mark on with a reason the member gives (asked for when missing) and takes it off. Owner and consultant. Undo turns it back with the old reason.
- [ ] The card says what it does: `לא יישלחו אליו הודעות מהאפליקציה`.
- [ ] Merging two clients stays a link to the clients page.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; its card, answers and buttons are pieces of plans 1058 to 1063 and are used as they are.
- New keys: `op_dnc_on`, `op_dnc_off`, `op_dnc_effect`, `op_field_dnc_reason` (`סיבה`).

## Mockups
- none — why: only the assistant's existing card, answer buttons and text; no new piece and no change of layout.

## Atomic Sub-tasks

- [ ] A1: Write the sentences for the four sends — `sends.yaml` with the cases of the list, example data for a conversation, a request, a quote and a sent order; the test mailbox and test channel only. Tests: the format check; a case fails when a send happens without a confirm — server/operator/evals/**, scripts/operator-sim/**, server/test/operator-evals-format.test.js, server/test/operator-evals-replay.test.js
- [ ] A2: Write the missing sentences for products, suppliers and clients, and fix what they show — server/operator/evals/**, server/operator/skills/products.md, server/operator/skills/suppliers.md, server/operator/skills/clients.md, server/services/operator-write-tools.js, server/services/operator-lookups.js, server/operator/resolvers.js, server/test/operator-skills.test.js, server/test/operator-write-tools.test.js
- [ ] A3: Write the missing sentences for event intake and reading, and fix what they show — server/operator/evals/**, server/operator/skills/events-intake.md, server/operator/skills/reads.md, server/services/operator-tools.js, server/services/operator-lookups.js, server/test/operator-skills.test.js, server/test/operator-tools.test.js
- [ ] A4: Let the member mark a client as "do not contact", and take it back — row F4.dnc with its card, its undo and its error texts. Tests: no reason; already marked; staff; undo brings the old reason back; a send to this client afterwards is refused — server/operator/actions/**, server/operator/actions.json, server/operator/skills/clients.md, server/test/operator-record-actions.test.js, server/test/operator-undo-route.test.js, src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, public/assets/data/dictionary.json
- [ ] A5: Improve the words of the sends by what the new sentences show — the skill names the order of steps: find the recipient, show the card, never repeat the text in the answer — server/operator/skills/sends.md, server/operator/actions/**, server/test/operator-send-route.test.js, server/test/operator-skills.test.js
- [ ] A6: Write down what the assistant can do now, for users and for the next builder — the pages P01 to P03, P18 to P20, P23, P30, P31, P46 to P48, P51, P54 and the row F4.dnc; the scoreboard gets one line for each of the six skills; the actions document and `actions.json` say the same, `coverage-pending.json` loses the rows that are done, the scoreboard row says `in work`, registry rows, folder map, manifest — docs/operator/**, server/operator/actions.json, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 1054 (hidden cases), 1055, 1060.
- Backend / API: none new. Security surface: the sentences never reach a real address, and the runner refuses a real channel, as today.
- Size: about 120 new phrasings. They are split over A1 to A3 so that each step can be checked alone.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- Merging clients.
- Writing to several people at once.
- Sending messages by a model of its own choice.

## Critical Questions
- none

## Execution Notes
