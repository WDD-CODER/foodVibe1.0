# Plan 1073 — The assistant books a table, moves or cancels it, seats a walk-in and keeps the waitlist

Status: draft
Depends-on: 1072
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
Flow 12 of Step 4. Action F6, page P52. The host stands at the door with a phone at the ear. The table engine already knows what is free; the assistant cannot ask it.

## Goals & Success Criteria
**Primary:** "שולחן לארבעה מחר בשמונה על שם דנה 052-1234567" gives one card, and when nothing is free, buttons with the nearest free times.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay bookings-router bookings-tables bookings-day waitlist operator-lookups` passes, with the new cases of the steps below.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/operator-card-format.util.spec.ts --include=src/app/core/components/operator-widget/operator-widget.component.spec.ts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Paste `שולחן לארבעה מחר בשמונה על שם דנה 052-1234567`: one card, and the booking is on the bookings page.
- [human] Ask for a time that is full: buttons with free times appear; press one and you get the card.
- [human] Paste `דנה מאחרת, תזיז לתשע`: the card shows old and new time.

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
- INV-7: preserves — the table engine alone says what is free, in `/bookings/availability` and again inside the booking route; the assistant passes the member's wish and shows its answer.

## Reuse Check

- F6.book, F6.move, F6.cancel, F6.walkin, F6.wait and F6.left — family: operator-assistant — rung: 3 — why: rows of the actions table over the bookings and waitlist routes; the table engine decides — uses: none (server code)
- tableStatus — family: operator-assistant — rung: 3 — why: a lookup over `/bookings/day`, `/bookings/availability` and `/waitlist` — uses: none (server code)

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

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `POST /bookings`, `POST /bookings/walk-in`, `PUT /bookings/:id/when`, `PUT /bookings/:id/status`, `GET /bookings/availability`, `GET /bookings/day`, `NO_TABLE` with `alternatives`, `MOVES` (`table-bookings.js`), `POST /waitlist`, `PUT /waitlist/:id/left`, `PUT /waitlist/:id/seat`, the modules `frontdesk` and `tables`, `choicesOf` (plan 1059), `target: 'none'` (plan 1060).

## User Stories
- As a host, I want to book while I am on the phone, so that the guest does not wait for my typing.
- As a manager, I want to ask how full tonight is, so that I can call in one more waiter.

## Functional Requirements

### Must Have (P0)
**Booking.**
- [ ] Needed: day, time, number of guests (1 to 30), name and phone. Missing ones are asked for in one question. An existing client is found by phone first, then by name.
- [ ] The engine is asked before the card. Free: the card. Not free: up to 6 buttons with the alternatives the engine gave, never times made up by the model.
- [ ] The confirm books by the route. When the table went in between, the member gets the new alternatives, not an error.
- [ ] An area ("במרפסת") is matched to the business's areas. Choosing tables by hand only for who may edit the floor.
- [ ] **Changing.** Move to another time or number of guests; cancel; mark as arrived, finished or not arrived, as far as the booking's state allows. The card shows old and new.
- [ ] The card says whether the app writes to the guest about it. This plan adds no message: when the route sends none, the card says `האורח לא מקבל הודעה`.
- [ ] **At the door.** A walk-in with its number of guests and a table. The waitlist of today: add, mark as left, seat at a table. Telling a guest that the table is ready sends a message, so it is a button to the bookings page.
- [ ] **Reading.** How full a day is, who comes at eight, who waits and how long.
- [ ] **Undo.** A new booking is undone by cancelling it, a moved one by moving it back when the old time is still free, an added guest on the waitlist by marking as left. A seated or finished table cannot be undone here.
- [ ] A business without the module gets one sentence and no card.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; its card, answers and buttons are pieces of plans 1058 to 1063 and are used as they are.
- New keys: `op_work_tables` (`בודק שולחנות פנויים`), `op_field_party`, `op_field_time`, `op_field_area`, `op_booking_label` (`{name} · {time}`), `op_guest_not_told`, `op_link_bookings`.

## Mockups
- none — why: only the assistant's existing card, answer buttons and text; no new piece and no change of layout.

## Atomic Sub-tasks

- [ ] A1: Let the assistant ask what is free, who comes and who waits — tool `table_status`. Tests: a full day; the alternatives as buttons; the module off; yesterday; a time such as 20:07 — server/services/operator-lookups.js, server/operator/proposal-view.js, shared/schemas/ai-operator.schema.ts, server/test/operator-lookups.test.js, server/test/operator-proposal-view.test.js
- [ ] A2: Book a table without letting the model choose it — row F6.book without an item. Tests: known client by phone; new guest; the table taken between card and confirm; 31 guests; an unknown area; undo — server/operator/actions/**, server/operator/actions.json, server/test/operator-record-actions.test.js, server/test/operator-write-route.test.js, server/test/operator-undo-route.test.js
- [ ] A3: Move, cancel or mark a booking — rows F6.move and F6.cancel and the states the route allows. Tests: every forbidden move in plain words; no free table at the new time; "not arrived" before the time; undo of a move — server/operator/actions/**, server/test/operator-record-actions.test.js, server/test/operator-undo-route.test.js
- [ ] A4: Seat a walk-in and keep the waitlist of today — rows F6.walkin, F6.wait, F6.left and F6.seat. Tests: a table in use; the waitlist of another day; seated twice — server/operator/actions/**, server/test/operator-record-actions.test.js
- [ ] A5: Show the booking with day, time, guests and area on the card — Tests: new, moved, cancelled, a walk-in — server/operator/proposal-view.js, src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, src/app/core/components/operator-widget/**, public/assets/data/dictionary.json
- [ ] A6: Write the sentences first, then teach the skill to pass them — at least 6 new cases and 25 phrasings in natural kitchen Hebrew in the cases file of `bookings`, at least 8 of them `holdout: true`, 3 to 5 phrasings per case, at most 4 `expectTools`. They cover: a full sentence; no phone; no time; a full evening and one button pressed; "כמו בשבוע שעבר"; move; cancel; "בעצם חמישה"; a walk-in; the waitlist; "כמה מוזמנים הערב"; a booking for an event of 120 guests goes to event intake; a business without tables. Then the skill `bookings`: body of 40 lines at most, tools named once, it always asks `table_status` before a card and never promises a table. Recorded answers by `--write-scripted`; missing example data goes into `fixtures.js`. The one who tunes does not read holdout failures, and no assertion is removed to raise a score — server/operator/skills/bookings.md, server/operator/evals/**, server/services/operator-prompt.js, server/test/operator-skills.test.js, server/test/operator-evals-replay.test.js
- [ ] A7: Write down what the assistant can do now, for users and for the next builder — the page P52 and the rows of F6; the actions document and `actions.json` say the same, `coverage-pending.json` loses the rows that are done, the scoreboard row says `in work`, registry rows, folder map, manifest — docs/operator/**, server/operator/actions.json, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: the table engine, plans 1059 (buttons), 1060.
- Backend / API: one new tool. Security surface: a guest's name and phone go into the card and the booking, never into the app log.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- Messages to guests.
- Changing the floor plan or opening hours: links (plan 1077).
- Bookings for several days at once.

## Critical Questions
- none

## Execution Notes
