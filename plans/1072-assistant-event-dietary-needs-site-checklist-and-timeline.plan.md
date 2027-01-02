# Plan 1072 — The assistant writes guests' dietary needs, the site checklist and the day's timeline of an event

Status: draft
Depends-on: 1071
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
Flow 11 of Step 4, second half. Actions E7 and E8, pages P36, P37, P39 and P40. Needs are health information, and their route replaces the whole list: a model that forgets one line would remove somebody's allergy.

## Goals & Success Criteria
**Primary:** "בחתונה של לוי יש שני אלרגיים לאגוזים" adds one need and keeps every other need of the event.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay events-dietary events-logistics events-router menu-event-create operator-lookups` passes, with the new cases of the steps below.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/operator-card-format.util.spec.ts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Paste `בחתונה של לוי יש שני אלרגיים לאגוזים ואחד טבעוני`: a card with two new lines, and the old ones still on the event.
- [human] Paste `במקום של האירוע אין מעלית ויש חניה למשאית`: the site checklist shows both answers.
- [human] Paste `תוסיף ללו״ז: קבלת פנים ב-19:00`: the line stands in the right place of the day.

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

- E7.needs, E7.site and E7.timeline — family: operator-assistant — rung: 3 — why: three rows of the actions table over the event's own routes, with `changeLines` of plan 1068 — uses: none (server code)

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

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `dietaryNeedSchema`, `DIETARY_KINDS`, `DIETARY_NEEDS_MAX`, `PUT /events/:id/dietary`, `PUT /events/:id/logistics` with `itemKey`, the module `event_logistics`, `eventTimelineSchema` and `timeline`, `logistics-visible-items`, E8.trash and E8.restore, `changeLines` (plan 1068).

## User Stories
- As an event manager, I want to write an allergy down while the client tells me, so that it cannot be forgotten.
- As a chef, I want to hear the needs of tomorrow's event, so that I plan the plates.

## Functional Requirements

### Must Have (P0)
- [ ] **Dietary needs** (owner and staff; the consultant is refused, as on the page).
- [ ] One need: kind, how many guests, and for an allergy the registered allergen. An allergen the app does not know is written as a note and said so.
- [ ] The server adds, changes or removes one need in the stored list. Removing one always names it on the card. Up to 30.
- [ ] The words of a need are never in the app log, in the error report or in the assistant's log of actions: there stands only that needs were changed. So this step cannot be undone from the chat, and the card says so before the confirm.
- [ ] The model never gives advice on whether a dish is safe. Asked, it lists the needs and links to the event.
- [ ] **The site checklist** (owner, when the module is on).
- [ ] An answer is matched to an item of the business's own list. What matches nothing goes to the free note of the list. A hidden item is not written.
- [ ] The card shows each question with its old and new answer. Undo puts the old answers back.
- [ ] The module is off: one sentence, no card.
- [ ] **The timeline.** Add, move or remove one line with its time; sorted by the server. A line after midnight belongs to the same event. Undo puts the old timeline back.
- [ ] **The Trash.** E8 moves an event to the Trash and back with the existing cards. The card says what hangs on it: open orders, payments, a quote that was sent. It is not blocked.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; its card, answers and buttons are pieces of plans 1058 to 1063 and are used as they are.
- Lines are those of plan 1063. New keys: `op_need_kind`, `op_need_guests`, `op_need_unknown_allergen`, `op_site_question`, `op_timeline_time`, `op_event_has` (`לאירוע יש {what}`), `op_link_event`.

## Mockups
- none — why: only the assistant's existing card, answer buttons and text; no new piece and no change of layout.

## Atomic Sub-tasks

- [ ] A1: Add, change or remove one dietary need and keep the others — row E7.needs; the log row without values. Tests: two needs in one sentence; an unknown allergen; 30 needs; a consultant; the list changed meanwhile; the log, the error and the recorded action hold no word of a need — server/operator/actions/**, server/operator/actions.json, server/operator/action-log.js, server/test/operator-record-actions.test.js, server/test/operator-action-log.test.js
- [ ] A2: Write answers of the site checklist by the business's own list — row E7.site. Tests: a yes, a no, a number; a hidden item; the module off; staff; undo — server/operator/actions/**, server/test/operator-record-actions.test.js, server/test/operator-undo-route.test.js
- [ ] A3: Add, move or remove a line of the day's timeline — row E7.timeline over the event's general route, with its `updatedAt`. Tests: order of lines; after midnight; two lines at one time; undo — server/operator/actions/**, server/test/operator-record-actions.test.js, server/test/operator-undo-route.test.js
- [ ] A4: Let the assistant read needs, checklist and timeline of an event — `event_facts` gains `sections` so that the model asks only for what it needs. Tests: a consultant gets no needs; the module off; an event without any — server/services/operator-lookups.js, shared/schemas/ai-operator.schema.ts, server/test/operator-lookups.test.js
- [ ] A5: Say what hangs on an event before it goes to the Trash — Tests: an open order; a received payment without its amount for staff; nothing — server/operator/proposal-view.js, server/test/operator-proposal-view.test.js, src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, public/assets/data/dictionary.json
- [ ] A6: Write the sentences first, then teach the skill to pass them — at least 6 new cases and 25 phrasings in natural kitchen Hebrew in the cases file of `event-day`, at least 8 of them `holdout: true`, 3 to 5 phrasings per case, at most 4 `expectTools`. They cover: an allergy with a number; two needs; "כבר לא טבעוני"; a need without an event; site answers; an answer that is not on the list; a new timeline line; moving one; delete and restore an event; "האם המנה בטוחה לאלרגי" gets no advice; a consultant. Then the skill `event-day`: body of 40 lines at most, tools named once, it repeats no health detail beyond the card and never judges safety. Recorded answers by `--write-scripted`; missing example data goes into `fixtures.js`. The one who tunes does not read holdout failures, and no assertion is removed to raise a score — server/operator/skills/event-day.md, server/operator/evals/**, server/services/operator-prompt.js, server/test/operator-skills.test.js, server/test/operator-evals-replay.test.js
- [ ] A7: Write down what the assistant can do now, for users and for the next builder — the pages P36, P37, P39 and P40 and the rows E7 and E8; the actions document and `actions.json` say the same, `coverage-pending.json` loses the rows that are done, the scoreboard row says `in work`, registry rows, folder map, manifest — docs/operator/**, server/operator/actions.json, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 838 (needs), 1056, 1060, 1063, 1068.
- Privacy: needs are health data. They go to the AI provider only as the words the member typed and the answer to a direct question, as with the front desk today. The stored action log keeps none of it.
- Backend / API: none new.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- The loading list, returns and the shopping trip: links to the event page (plan 1077).
- Checking a menu against needs.

## Critical Questions
- none

## Execution Notes
