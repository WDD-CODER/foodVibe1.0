# Plan 1074 — The assistant tells the business's numbers, alerts and AI use, and opens or updates a month plan

Status: draft
Depends-on: 1073
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
Flow 13 of Step 4. Actions R5 and G4, pages P71 and P65. An owner asks "how was December?" and must open three pages. The month plan is switched off; the Human decided on 2027-01-01 that it gets a card that shows every line.

## Goals & Success Criteria
**Primary:** "איך היה דצמבר לעומת נובמבר?" gives the app's own numbers, with the change counted by the server.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay business-stats notifications month-plans month-rules operator-policy operator-lookups` passes, with the new cases of the steps below.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/operator-card-format.util.spec.ts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Paste `איך היה החודש לעומת הקודם?`: the numbers are those of the report page.
- [human] Paste `מה ההתראות החדשות?`: the same as under the bell.
- [human] Paste `תפתח תוכנית לחודש הבא`: a card with every line; after it the month stands on the plan page.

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

- businessNumbers — family: operator-assistant — rung: 3 — why: one lookup over the dashboard and report routes, with the comparison counted in code — uses: none (server code)
- G4.open and G4.set — family: operator-assistant — rung: 3 — why: rows of the actions table over the month plan routes — uses: none (server code)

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

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `GET /stats/business`, `GET /stats/report`, `GET /notifications`, `GET /ai/usage`, `GET /month-plans/:month`, `POST /month-plans` with `MONTH_EXISTS`, `PUT /month-plans/:month` with `MONTH_CLOSED`, `month-plan.schema.ts`, `money-fields.ts`, lines on a card (plan 1063).

## User Stories
- As an owner, I want to ask for the numbers in the car, so that I come to the meeting prepared.
- As an owner, I want to change one cost of next month by saying it, so that the plan is never old.

## Functional Requirements

### Must Have (P0)
**Numbers.**
- [ ] This month, a named month, the last 3, 6 or 12: income, food cost, labour, waste, events, as far as the report has them. Every number, difference and percent comes from the server.
- [ ] A month that is not over says so: `נכון להיום`. A missing number is "not known yet" with what is missing for it, never zero.
- [ ] At most six numbers in an answer, and a button to the report.
- [ ] A staff member gets no money: one sentence, and what they can ask instead (events, stock, prep).
- [ ] **Alerts and AI use.** New alerts, newest first, at most 10, each with its page as a link. Reading them in the chat marks nothing as read. AI use of the month: used and left, in the words of the settings page.
- [ ] **The month plan** (owner and consultant).
- [ ] Opening a month makes the plan as the page does. It exists already: the assistant shows it and offers a change.
- [ ] Changing one line: the server puts it into the stored plan. The card shows old, new and what it does to the month's result, when the page shows that too. Undo puts the old value back; opening a month cannot be undone in the chat.
- [ ] A closed month is refused with the link. Closing and reopening a month stay on the page.
- [ ] The model gives no advice on investments, loans or taxes.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; its card, answers and buttons are pieces of plans 1058 to 1063 and are used as they are.
- Lines are those of plan 1063. New keys: `op_work_numbers` (`בודק את המספרים`), `op_until_today`, `op_not_known_yet`, `op_field_month`, `op_month_result`, `op_link_report`, `op_link_month`.

## Mockups
- none — why: only the assistant's existing card, answer buttons and text; no new piece and no change of layout.

## Atomic Sub-tasks

- [ ] A1: Answer with the numbers of the report page, compared in code — tool `business_numbers` with a period and an optional second one. Tests: staff; an open month; a month without data; a fall and a rise; the same numbers as the route — server/services/operator-lookups.js, shared/schemas/ai-operator.schema.ts, server/test/operator-lookups.test.js
- [ ] A2: Tell new alerts and the AI use of the month — tool `my_alerts`; nothing is marked as read. Tests: none; more than 10; an alert about money for staff; no allowance left — server/services/operator-lookups.js, server/test/operator-lookups.test.js
- [ ] A3: Open a month's plan and change one line of it — rows G4.open (without an item) and G4.set, mode `confirm`. Tests: the month exists; closed; changed by another member; staff; a line that is not in the plan; undo of a change — server/operator/actions/**, server/operator/actions.json, server/test/operator-record-actions.test.js, server/test/operator-policy.test.js, server/test/operator-undo-route.test.js
- [ ] A4: Show the lines of a month's plan with old and new — Tests: a new month with 12 lines; one changed line — server/operator/proposal-view.js, src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, src/app/core/components/operator-widget/**, public/assets/data/dictionary.json
- [ ] A5: Write the sentences first, then teach the skill to pass them — at least 6 new cases and 25 phrasings in natural kitchen Hebrew in the cases file of `numbers`, at least 8 of them `holdout: true`, 3 to 5 phrasings per case, at most 4 `expectTools`. They cover: this month; December against November; food cost of a quarter; "למה הרווח ירד" gives the numbers that changed and no theory; new alerts; AI use; opening a month; one changed cost; a closed month; a staff member; "תסגור את החודש" gets the link. Then the skill `numbers`: body of 40 lines at most, tools named once, it quotes numbers exactly as answered and calculates none. Recorded answers by `--write-scripted`; missing example data goes into `fixtures.js`. The one who tunes does not read holdout failures, and no assertion is removed to raise a score — server/operator/skills/numbers.md, server/operator/evals/**, server/services/operator-prompt.js, server/test/operator-skills.test.js, server/test/operator-evals-replay.test.js
- [ ] A6: Write down what the assistant can do now, for users and for the next builder — the pages P71 and P65 and the rows R5 and G4, which changes from off to confirm by the Human's decision of 2027-01-01; the actions document and `actions.json` say the same, `coverage-pending.json` loses the rows that are done, the scoreboard row says `in work`, registry rows, folder map, manifest — docs/operator/**, server/operator/actions.json, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 1060, 1063, 1068 (changing a list by what was said).
- Backend / API: two new tools. The dish sales of a month stay with their import page.
- Security surface: money for the wrong role. Both tools refuse before they read.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- Closing a month.
- Charts in the chat.
- Forecasts.

## Critical Questions
- none

## Execution Notes
