# Plan 1069 — The assistant says what is left to prepare, ticks lines as done and sets what is ready

Status: draft
Depends-on: 1068
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
Flow 9 of Step 4. Action G3, pages P61 and P62. A cook with dirty hands gains most from speaking, but the assistant cannot read a prep sheet: neither kind of sheet is in the list of types it may read.

## Goals & Success Criteria
**Primary:** "סיימתי את הטחינה" ticks the right line of today's sheet after one card.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay prep-sheets daily-prep operator-lookups` passes, with the new cases of the steps below.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/operator-card-format.util.spec.ts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Paste `מה נשאר להכין היום?`: the lines that are open, by station.
- [human] Paste `סיימתי את הטחינה`: a card, and after it the line is ticked on the prep page with your name.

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

- prepStatus — family: operator-assistant — rung: 3 — why: one answer over the two kinds of sheets, in place of two tools — uses: none (server code)
- G3.done and G3.onHand — family: operator-assistant — rung: 3 — why: rows of the actions table over the tick and on-hand routes — uses: none (server code)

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

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `GET /prep-sheets`, `GET /prep-sheets/event/:eventId`, `PUT /prep-sheets/:id/lines/done`, `GET /daily-prep`, `PUT /daily-prep/:id/lines/done`, `PUT /daily-prep/:id/lines/on-hand`, `prepSheetTickInputSchema`, `israelDayOf`, `find_event` (plan 1056).

## User Stories
- As a cook, I want to say that I finished something, so that I do not touch the screen with wet hands.
- As a sous-chef, I want to ask what is left, so that I can move people between stations.

## Functional Requirements

### Must Have (P0)
**Reading.**
- [ ] Today's sheet when nothing else is said: the daily sheet of a restaurant, and the sheets of the events of today and tomorrow. By station, open lines first, with how many are done.
- [ ] "What is left for the wedding" reads the sheet of that event. No sheet yet: one sentence and a link to where it is made.
**Ticking.**
- [ ] The line is found by its name inside the sheets of that day. The same preparation on two sheets: a button each, with the event or "daily".
- [ ] Several lines in one sentence make one card with all of them. Up to 10.
- [ ] A line that is already done: the assistant says by whom and when, and makes no card.
- [ ] Undo takes the tick back, unless somebody else ticked it again.
- [ ] **What is ready.** On the daily sheet, "יש כבר 2 ליטר" sets the amount on hand. The card shows needed, ready and left, counted by the server. Undo puts the old amount back.
- [ ] The amount and the unit must fit the line; another unit that cannot be converted is asked about.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; its card, answers and buttons are pieces of plans 1058 to 1063 and are used as they are.
- New keys: `op_work_prep` (`בודק את דף ההכנות`), `op_field_station`, `op_prep_done`, `op_prep_undone`, `op_prep_needed`, `op_prep_left`, `op_link_prep`.

## Mockups
- none — why: only the assistant's existing card, answer buttons and text; no new piece and no change of layout.

## Atomic Sub-tasks

- [ ] A1: Let the assistant read both kinds of prep sheets in one answer — tool `prep_status` with a day or an event, at most 60 lines, short texts. Tests: no sheet; only daily; two events on one day; a sheet with 200 lines says how many were left out; a member who may not see the event — server/services/operator-lookups.js, shared/schemas/ai-operator.schema.ts, server/test/operator-lookups.test.js
- [ ] A2: Tick a line as done, and take the tick back — row G3.done with the sheet as its item and the line's key in the fields; several lines are several steps of one plan. Tests: a key that is gone because the sheet was saved again; already done; two sheets; undo; undo after another member's tick — server/operator/actions/**, server/operator/actions.json, server/test/operator-record-actions.test.js, server/test/operator-undo-route.test.js
- [ ] A3: Set how much is ready on the daily sheet — row G3.onHand. Tests: a unit that fits, one that does not; more than needed; undo to "not set" — server/operator/actions/**, server/test/operator-record-actions.test.js, server/test/operator-undo-route.test.js
- [ ] A4: Show station, needed, ready and left on the card — Tests: done, not done, ready more than needed — server/operator/proposal-view.js, src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, src/app/core/components/operator-widget/**, public/assets/data/dictionary.json
- [ ] A5: Write the sentences first, then teach the skill to pass them — at least 6 new cases and 25 phrasings in natural kitchen Hebrew in the cases file of `prep`, at least 8 of them `holdout: true`, 3 to 5 phrasings per case, at most 4 `expectTools`. They cover: what is left today; what is left for an event; one line done; three lines done; a line on two sheets; "לא סיימתי, טעות"; an amount that is ready; a line that is not there; a day without a sheet; "תמחק את הדף" gets the link. Then the skill `prep`: body of 40 lines at most, tools named once, it reads the sheet before it makes a card and never ticks by guess. Recorded answers by `--write-scripted`; missing example data goes into `fixtures.js`. The one who tunes does not read holdout failures, and no assertion is removed to raise a score — server/operator/skills/prep.md, server/operator/evals/**, server/services/operator-prompt.js, server/test/operator-skills.test.js, server/test/operator-evals-replay.test.js
- [ ] A6: Write down what the assistant can do now, for users and for the next builder — the pages P61 and P62 and the rows of G3; the actions document and `actions.json` say the same, `coverage-pending.json` loses the rows that are done, the scoreboard row says `in work`, registry rows, folder map, manifest — docs/operator/**, server/operator/actions.json, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 848 (prep sheets), 1056, 1060.
- Backend / API: one new tool; the sheets stay written by their own routes.
- The two collections do not enter `OPERATOR_READ_TYPES`: they are not on the data API, and their own routes check who sees an event.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- Making or updating a sheet: its amounts come from the browser's planning.
- Deleting a sheet.

## Critical Questions
- none

## Execution Notes
