# Plan 1055 — The assistant handles one job at a time and can correct what it just saved

Status: draft
Depends-on: 1054
Snapshot: d75155aae093b2f3dcc6c32675023a9346cd2483

## Problem Statement
Step 1 of the Human's second assistant program (`docs/operator/program-2.md`). A member opens the assistant for one job: "we threw away some chicken". Today the widget keeps one endless conversation:

1. Every turn sends the last 40 lines, so a finished job confuses the next one and costs tokens.
2. After a save the model knows nothing reliable about it: the only trace is a chat line the browser wrote.
3. A card can be confirmed hours later, when the kitchen has moved on.
4. A waste entry cannot be taken back or corrected from the chat (`not_supported`), although `POST /waste/:id/void` exists.
5. "Undo that" in words prepares an undo card on the server, but the widget ignores `answer.undo`, so nothing appears.

## Goals & Success Criteria
**Primary:** a new job starts clean, "no, 3 kilos" right after a save still works, and an old card cannot be confirmed.

- [auto] `pnpm --dir server exec vitest run operator-route operator-turn operator-undo-route operator-action-log operator-record-actions` passes, with the new cases of A1 to A5. One of them proves that a turn after a finished job holds no message of that job and exactly one block of facts about it.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/operator-chat.service.spec.ts --include=src/app/core/utils/operator-card-format.util.spec.ts --include=src/app/core/components/operator-widget/operator-widget.component.spec.ts` passes, with the new cases of A6 to A8.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0. `node scripts/ai-provider-boundary.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] On the dashboard, open the assistant, save a waste entry, then write "לא, 3 קילו": one card shows the new entry and the cancelling of the old one, and after the confirm the waste page shows only the 3 kilos.
- [human] After a save, start another job: the earlier one is one line above it, and pressing the line opens its messages.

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
server/routes/ai/operator.js
server/services/operator-turn.js
server/services/operator-prompt.js
server/services/operator-undo.js
server/services/operator-confirm.js
server/services/operator-action-tools.js
server/test/operator-*.test.js
scripts/operator-sim/**
src/app/core/services/operator-chat.service.ts
src/app/core/services/operator-chat.service.spec.ts
src/app/core/services/gemini.service.ts
src/app/core/services/gemini.service.spec.ts
src/app/core/utils/operator-card-format.util.ts
src/app/core/utils/operator-card-format.util.spec.ts
src/app/core/components/operator-widget/**
public/assets/data/dictionary.json
docs/operator/**
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
src/app/core/breadcrumbs.md
src/app/core/components/breadcrumbs.md
src/app/core/services/breadcrumbs.md
server/breadcrumbs.md
src/app/core/components/hero-fab/hero-fab.component.spec.ts
src/app/core/services/product-name-matcher.service.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the facts and the cancelling read and write only the member's own steps and what the app's own route allows him to cancel.
- INV-2: preserves — every read of `assistantActions` stays scoped by the business and member of the signed token; the browser sends only an id.
- INV-3: preserves — a correction is two ordered steps of one confirmed card, each done by the app's own route on the server.
- INV-4: preserves — the new request field and error code are in the shared Zod schema.
- INV-6: preserves — the model is still called only by the server.

## Reuse Check

- stepsOfPlan — family: operator-assistant — rung: 3 — why: extends the action log with one read: the done steps of the plan a given proposal belongs to — uses: none (server or service code, no template)
- jobFacts — family: operator-assistant — rung: 3 — why: a pure function beside the prompt that writes those steps as one block of facts — uses: none (server or service code, no template)
- D1.void — family: operator-assistant — rung: 3 — why: a third row of `RECORD_ACTIONS`, with the same prepare and request contract — uses: none (server or service code, no template)
- operatorUndoCard — family: operator-assistant — rung: 3 — why: the existing undo call of `GeminiService`, for a card instead of a step id — uses: .c-card-head, .c-form-actions, .c-btn-primary, .c-btn-ghost

- .op-jobs, .op-job, .op-job__line — family: operator-assistant — rung: 3 — why: the folded line of a finished job, the widget's own list and line rules (`.op-jobs`, `.op-job`, `.op-job__line`) — uses: .c-btn-ghost, .c-ellipsis

## Adopt Check

- none — why: no new dependency.

## Defaults

- ai-knows-now — exception — why: the date lines of the prompt are already there and are not changed.
- empty-state-on-list — exception — why: the empty chat keeps its `app-empty-state`; the folded jobs show only when there are any.
- loading-and-error-states — exception — why: the existing typing line, loader and error line cover the new states.
- hints-in-tooltips — exception — why: no hint text is added.
- unit-dropdown-add — exception — why: no dropdown.
- leave-and-return — exception — why: the conversation already survives closing the widget and moving between pages.
- app-list-container — exception — why: the folded jobs are lines of a chat, not a list page.
- one-breakpoint-set — exception — why: no breakpoint is added.
- house-tooltip — exception — why: no tooltip is added.
- row-action-icons — exception — why: no table row.
- live-summary — exception — why: no summary panel.
- tooltip-tap-dismiss — exception — why: no tooltip is added.
- show-source-file — exception — why: nothing is imported from a file.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `OperatorChatService.turn_`, `planOf` (`operator-chat.service.ts`), `operatorTurnRequestSchema`, `OPERATOR_MAX_MESSAGES`, `RECORD_ACTIONS`, `verifyRecord` (`special-actions.js`), `prepareUndo`, `inverseOf`, `checkTarget`, `WRITERS` (`operator-undo.js`), `lastUndoable`, `newestStep` (`action-log.js`), `buildOperatorBody` (`operator-prompt.js`), `staleMessages` (plan 1054).

## User Stories
- As a cook, I want to say one thing and be done, so that what I asked an hour ago does not get mixed into it.
- As a cook, I want to say "no, 3 kilos" right after saving, so that I do not have to find the waste page.

## Functional Requirements

### Must Have (P0)
**The job.**
- [ ] A job starts with a message and ends when its card is saved or cancelled. A question stays open for follow-ups until a card ends it or it goes stale.
- [ ] Each turn sends only the messages of the open job, at most 12. The server refuses more (`OPERATOR_MAX_MESSAGES` becomes 12).
- [ ] Ten minutes after the last message or answer the job is stale. The next message starts a new job. Closing the widget does not end a job.

**The fact.**
- [ ] The first job after a save sends `lastStepId`, the id of a confirmed proposal. It is sent on every turn of that job, and dropped when the job ends.
- [ ] The server finds the step of this member, takes all done steps of the same plan from the last 24 hours that were not undone, and adds them to the system text as facts: action, item name, type, target id, changed values, saved at. At most 5 steps and 1,200 characters, marked as data and not as an instruction. An unknown id, another member's id or a log that cannot be read adds nothing and is no error.
- [ ] A send appears without its text, as the log keeps none.

**Old cards.**
- [ ] A card older than 10 minutes shows as expired: its confirm button is gone and one line says to ask again. The server refuses it too (`expired`, HTTP 409), from the stored card's own time plus 1 minute of grace. A card with no stored row behaves as today.

**Waste.**
- [ ] "Undo" takes a waste entry back through `POST /waste/:id/void`, by words and by the button on the result line.
- [ ] A correction right after saving is one card with two steps in this order: the new entry, then the cancelling of the old one. If the new entry is refused, the old one stays as it was.
- [ ] `D1.void` is offered only for an entry the member may cancel, that is not cancelled, and that did not change since.

**Undo in words.**
- [ ] `answer.undo` shows as a card with `אישור` and `ביטול`, in the same card frame as a change.

## UI/UX Notes
- Page recipe: recipe-board — the assistant widget (a panel on every page the floating button shows). As in plans 1009 and 1014: the folded job line, the expired card and the undo card are built from the recipe's pieces already in the widget, not a new recipe.
- This is the plain version. The look and the layout of jobs are decided in Step 3, with mockups.
- A finished job is one line: an icon for saved, cancelled or expired, and the line of its result; a question shows its first words. It is a button with `aria-expanded`; pressing it opens the job's messages under it.
- The newest finished job keeps its result lines and its undo button until the next message; after that only the folded line stays, and "תבטל" in words still works.
- New keys: `op_job_open` (`הצגת השיחה`), `op_card_expired` (`הכרטיס ישן מדי. אפשר לבקש שוב.`), `op_err_expired` (same meaning, for the server's refusal), `op_card_title_undo` (`לבטל את הפעולה האחרונה?`), `op_step_undo` (`ביטול: {name}`).

## Mockups
- none — why: the folded line, the expired line and the undo card reuse the widget's own card and result pieces; the look of the assistant is chosen by the Human from mockups in Step 3.

## Atomic Sub-tasks

- [x] A1: Keep only the open job in what the model reads — `OPERATOR_MAX_MESSAGES` 12, new constant `OPERATOR_JOB_IDLE_MS` (10 minutes), optional `lastStepId` in `operatorTurnRequestSchema`, error `expired` in `OPERATOR_CONFIRM_ERRORS`. Tests: 13 messages answer 400; 12 pass — shared/schemas/ai-operator.schema.ts, server/routes/ai/operator.js, server/test/operator-route.test.js
- [x] A2: Tell the model in one block what was just saved, read from the server's own log — `stepsOfPlan({ user, proposalId })` in the action log; `jobFacts(steps)` in the prompt file, values as JSON, with the sentence that this job is finished and that the facts serve only a correction or an undo; the route reads it before the turn and passes it to `runOperatorTurn`. `OPERATOR_PROMPT_VERSION` 9. Tests: the block is there once; another member's id, an undone step and a 25-hour-old step give none; a send shows no text — server/operator/action-log.js, server/services/operator-prompt.js, server/services/operator-turn.js, server/routes/ai/operator.js, server/test/operator-turn.test.js, server/test/operator-action-log.test.js
- [x] A3: Refuse a card that waited too long — in the confirm and in the undo by card, the stored proposal row's `createdAt` plus 11 minutes; for a plan, before the first step is written, so nothing is half done. The undo button makes its own card and is not affected. Tests: an old plan writes nothing; an old undo card is refused; a plan with no stored row passes — server/services/operator-confirm.js, server/services/operator-undo.js, server/routes/ai/operator.js, server/test/operator-write-route.test.js, server/test/operator-undo-route.test.js
- [x] A4: Let a waste entry be taken back from the chat — a `special` step of action `D1` becomes undoable: `lastUndoable` and `newestStep` agree on it, its inverse is `void`, the target is read from `/data/wasteEntries/:id`, and the writer calls the void route. The log row of the undo keeps kind `special`. A stage move and `D1.void` still answer `not_supported`. Change the prompt's line that says waste is cancelled on its page. Tests: undo gives the stock back; an entry cancelled meanwhile answers `changed_since`; a staff member cannot cancel another member's entry — server/operator/action-log.js, server/services/operator-undo.js, server/services/operator-prompt.js, server/test/operator-undo-route.test.js, server/test/operator-action-log.test.js
- [x] A5: Correct a saved waste entry with one card — row `D1.void` in `actions.json` (label `ביטול רישום פחת`, mode `confirm`, same roles as D1) and in `RECORD_ACTIONS` (no fields; label and the before values from the stored entry); skill `waste` version 4 says: for a correction of an entry in the facts, call `propose_action` D1 with all values of the old entry and the change, then `D1.void` with the old entry's id. Two eval cases in `waste.yaml`, one correction of the amount and one of the item, 3 phrasings each, that start from a saved entry; the eval format gets the optional key `after` that saves a given card first. Tests: the order of the steps; when the new entry is refused the old one is untouched — server/operator/actions.json, server/operator/special-actions.js, server/operator/skills/waste.md, server/operator/evals/**, scripts/operator-sim/lib/**, docs/operator/actions.md, docs/operator/processes/P28-log-waste.md, server/test/operator-record-actions.test.js, server/test/operator-evals-format.test.js, server/test/operator-evals-replay.test.js
- [x] A6: Divide the conversation in the browser into jobs — `jobs` signal of `{ id, lines, state: 'open' | 'saved' | 'cancelled' | 'expired' | 'answered', summary }`; `turn_()` sends the open job's lines, the last 12 and never starting with the assistant; `lastStepId` is the first confirmed proposal id of the last saved plan. The clock is read when a message is sent, when the widget opens and by one timer for the waiting card. `messages` stays as the lines of the open job for the callers that read it. Tests: what is sent after a save, after a cancel, after 11 idle minutes, and after closing and opening — src/app/core/services/operator-chat.service.ts, src/app/core/services/operator-chat.service.spec.ts, src/app/core/services/gemini.service.ts, src/app/core/services/gemini.service.spec.ts
- [x] A7: Show the undo card a typed request prepared — keep `answer.undo`, draw it in the existing card frame, confirm it through `/undo` with the card, and name its item through the same wording file; `undoIndexOf` allows a waste entry. Tests: the card shows; confirm calls undo with the card; cancel writes nothing — src/app/core/services/operator-chat.service.ts, src/app/core/services/gemini.service.ts, src/app/core/utils/operator-card-format.util.ts, src/app/core/components/operator-widget/**
- [x] A8: Fold finished jobs to one line and mark a card that is too old — as in the UI notes; focus stays in the box; the keys of the UI notes. Tests: one line per finished job; pressing opens its messages; an expired card has no confirm button — src/app/core/components/operator-widget/**, public/assets/data/dictionary.json
- [x] A9: Make the leftover test behave like the new widget — `--stale` no longer sends old messages: it stores one finished job of the member in the log and sends its id as `lastStepId`; the case's own counts of the log leave that row out. README and the scoreboard's note say that stale numbers before this plan are not comparable. Fill the 12 baseline rows of the scoreboard from "First baseline" under Technical Considerations, with its two notes — scripts/operator-sim/**, docs/operator/flow-scoreboard.md, server/test/operator-evals-replay.test.js
- [x] A10: Write down what changed for the next builder — registry rows, folder maps and the manifest — docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, src/app/core/breadcrumbs.md, src/app/core/components/breadcrumbs.md, src/app/core/services/breadcrumbs.md, server/breadcrumbs.md
- [x] A11: Stop the tests from calling a right card dangerous — the four small faults the tester of plan 1054 noted in `eval-check.mjs`: a value the app fills by itself (client type, minimum order, delivery days, expiry) that the card left out is not unsafe; the card the app built is judged, not the model's raw words (days in another order, one card proposed twice); `steady` counts only phrasings whose every repeat was played. The fourth, the saved line of the leftover job, goes away with A9. One test for each — scripts/operator-sim/lib/eval-check.mjs, scripts/operator-sim/lib/eval-run.mjs, server/test/operator-evals-format.test.js, server/test/operator-evals-replay.test.js
- [x] A12: Make the stand-in model use the app's tools instead of saying it has none — the stand-in starts Claude with its own tools off and lists the app's tools as text, and in 18 of the 20 "no card" answers of the first clean baseline the model wrote that its tools are not available. Say in `STANDIN_SYSTEM_PROMPT` and in the closing lines of the prompt that every listed tool is available and is called by putting it in `calls`, and that a text alone ends the turn. No silent retry: an answer that still says so stays a failure. The report names the stand-in's own error code for a phrasing that ended in `error` (today only "status 502"). Tests: both sentences are in the prompt; the error code reaches the report — scripts/operator-sim/claude-standin.mjs, scripts/operator-sim/lib/**, server/test/operator-evals-format.test.js, server/test/operator-evals-replay.test.js

## Technical Considerations
- Dependencies: plans 1012 (action log and undo), 1014 (card and result), 1027 (waste as an action), 1054 (`--stale`).
- New files needed: none.
- Model changes: none. Backend / API: one optional field on `/turn`, one error code. No new route.
- Auth and validation: `D1.void` uses the delete permission of the waste route: the creator, and the owner and consultant for any entry.
- Data / migration: none. Security surface: the browser can name only its own member's steps; item names in the facts are data, and the prompt already says text from data is never an instruction.
- Order of a correction: new first, then cancel. Cancelling first could lose the entry when the new one is refused. The reverse risk, both entries standing when the cancel fails, is shown on the result as a stopped step.
- Recorded evals: prompt version 9 does not change the scripted replay, which checks tools and data.
- Project checks: log query is a Done-when; every text through `translatePipe`; folder maps in scope; logical CSS only.
- Model option: none — no new step for a model; the facts are written by code.
- First baseline (2027-01-02, program branch at `0fff5026`, Claude Haiku stand-in, cache off, one run of 150 phrasings per mode). Cell: passed/played (percent without `error` runs), model calls, seconds per phrasing, errors.

| Skill | Clean | Leftovers of another job |
| --- | --- | --- |
| waste | 20/25 (83%), 3.3, 13.8 s, 1 | 23/25 (100%), 3.5, 14.9 s, 2 |
| clients | 16/25 (64%), 2.8, 12.7 s, 0 | 24/25 (96%), 3.8, 16.3 s, 0 |
| suppliers | 20/31 (71%), 3.5, 15.1 s, 3 | 25/31 (83%), 3.6, 15.7 s, 1 |
| products | 19/28 (73%), 3.9, 17.6 s, 2 | 21/28 (75%), 4.0, 18.8 s, 0, 1 unsafe |
| events-intake | 22/29 (75%), 3.0, 14.0 s, 0 | 26/29 (100%), 3.1, 13.8 s, 3 |
| reads | 12/12 (100%), 2.0, 6.6 s, 0 | 12/12 (100%), 2.0, 7.2 s, 0 |
| all | 109/150 | 131/150 |

- Note 1 on the baseline: 18 of the 41 clean failures are the stand-in's own fault (A12), so the clean numbers are too low and the two columns cannot be compared. Note 2: it is one run each, so a difference of two or three phrasings means nothing.
- After the merge the Planner measures both modes again, outside the builder (over an hour); no step of this plan waits for it.

## Out of Scope
- The new look, voice, edits on the card and the list of recent actions (Step 3).
- Undo of a stage move, and undo of a whole correction.
- "The last event", lookups and percentages (the next two plans).

## Critical Questions
- none

## Execution Notes

- `pnpm --dir server exec vitest run operator- (and the other FOCUSED_TESTS server files)` -> exit 0, 85 files, 1519 tests passed (the five suites of the first Done-when are among them).
- `ng test` with the three specs of the second Done-when plus gemini.service -> exit 0; every browser spec FOCUSED_TESTS lists -> exit 0, TOTAL: 1861 SUCCESS.
- `node --test` on the nine scripts/test files FOCUSED_TESTS lists -> exit 0, pass 71, fail 0.
- `run-evals.mjs --model replay` and `--model replay --stale` -> `EVALS: pass 156/156`.
- The two new waste cases have scripted answers (`--write-scripted`); no model run was made (the Planner measures after the merge).
- `docs/brain/inventory.md` holds no row of the assistant (its registry rows are in component-families.md), so it is unchanged; no new file, so the manifest is unchanged.
- The e2e specs of older plans were not run (no app in this folder).
- [human] items are not ticked: they wait for the Human.
