# Plan 1059 — The assistant shows its steps, takes speech, and lets the member fix the card itself

Status: draft
Depends-on: 1058
Snapshot: ea4bb9f6850ae38f0a9224c87638ab0998ef3000

## Problem Statement
Step 3, second half, of the Human's second assistant program (`docs/operator/program-2.md`). After plan 1058 the panel is in place, but:

1. A request takes several model calls and the member sees only three moving dots until the end.
2. A card with one wrong number needs another message and another round of the AI, which can change something else.
3. A cook cannot speak to it, although the app already records and writes down Hebrew.
4. A question such as "which of the two events?" must be answered by typing a name.

## Goals & Success Criteria
**Primary:** the member speaks, sees what is being looked up, corrects a number on the card and saves, without a second AI round.

- [auto] `pnpm --dir server exec vitest run live operator-turn operator-route operator-proposal-view operator-write-route operator-record-actions operator-registry ai-voice-transcribe` passes, with the new cases of A1 to A5.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/live.service.spec.ts --include=src/app/core/services/operator-chat.service.spec.ts --include=src/app/core/components/operator-widget/operator-widget.component.spec.ts --include=src/app/core/utils/operator-card-format.util.spec.ts --include=src/app/shared/voice-note/voice-note.component.spec.ts` passes, with the new cases of A2, A4, A5 and A6.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/breadcrumbs-check.mjs` → exit 0. `node scripts/ai-provider-boundary.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] At 360, 390, 600, 1024 and 1440 px a card with an amount, a unit and a reason has no cut text and its two lists open inside the panel.
- [human] Ask for waste of the last event: the steps appear one after another before the card.
- [human] Change the amount on the card and press `אישור`: the waste page shows the amount you typed.
- [human] On the phone press the microphone, say a sentence and press stop: the words appear in the box and are not sent until you press send.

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
shared/schemas/ai-voice.schema.ts
server/operator/proposal-view.js
server/operator/registry.js
server/operator/special-actions.js
server/operator/action-log.js
server/routes/ai/operator.js
server/routes/ai/voice.js
server/services/live-bus.js
server/services/operator-*.js
server/test/live.test.js
server/test/operator-*.test.js
server/test/ai-voice-transcribe.test.js
server/test/booking-buttons.test.js
server/test/event-quotes.test.js
server/test/frontdesk-tables.test.js
server/test/scheduler.test.js
src/app/core/components/hero-fab/hero-fab.component.spec.ts
src/app/core/services/product-name-matcher.service.spec.ts
src/app/core/services/user.service.spec.ts
src/app/core/services/live.service.ts
src/app/core/services/live.service.spec.ts
src/app/core/services/operator-chat.service.ts
src/app/core/services/operator-chat.service.spec.ts
src/app/core/services/gemini.service.ts
src/app/core/services/gemini.service.spec.ts
src/app/core/components/operator-widget/**
src/app/core/utils/operator-card-format.util.ts
src/app/core/utils/operator-card-format.util.spec.ts
src/app/shared/voice-note/**
public/assets/data/dictionary.json
e2e/ui/1014-*.spec.ts
e2e/ui/1059-*.spec.ts
docs/operator/**
docs/app-guide/shell.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
src/app/core/components/breadcrumbs.md
src/app/core/services/breadcrumbs.md
src/app/core/utils/breadcrumbs.md
src/app/shared/breadcrumbs.md
server/breadcrumbs.md
plans/mockups/1059/**
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — a changed field goes through the same confirm, with the same permission and field checks, as the value the assistant proposed.
- INV-2: preserves — a working step is sent only to the tab of the member who asked; user and business come from the signed token.
- INV-4: preserves — what can be changed, the choices and the new voice purpose are in the shared Zod schemas; the server checks every value again.
- INV-6: preserves — speech is written down by the existing server route.

## Reuse Check

- tellTab — family: live-bus — rung: 3 — why: the open live channel already reaches this tab; one more function beside `publish`, so no second stream — uses: none (server code beside publish; LiveService hands it on)
- editableFields — family: operator-assistant — rung: 3 — why: what a field is (number, date, closed list) is already known to the registry and to the special actions; the card only needs to be told — uses: none (server code over entityInfo, writableFields and RECORD_ACTIONS)
- choicesOf — family: operator-assistant — rung: 3 — why: like `linksOf`, built from the tool answers of the turn and not from the model's words — uses: none (server code beside linksOf)
- the fields on the card — family: operator-assistant — rung: 2 — why: the app's own controls in place of a row of text — uses: .c-input, app-custom-select, app-date-field
- voice-note compact — family: voice-note — rung: 3 — why: the same recorder without its own text box and send button, as an input of the existing component — uses: .c-icon-btn, app-loader, appDisabledWhy
- the local classes `.op-card__row--edit`, `.op-fields`, `.op-fields__one`, `.is-wrong`, `.op-card__why`, `.op-steps`, `.is-running` — family: operator-assistant — rung: 2 — why: places and sizes of the fields and the steps inside the one panel; fields, lines and error text are the app's own classes — uses: .c-input, .op-result__line, .op-error, .op-step__note
- the local classes `.voice-note-compact`, `.voice-note-mic` — family: voice-note — rung: 3 — why: the row and the colour of the compact form — uses: .c-icon-btn, --color-primary

## Adopt Check

- none — why: recording, transcription and the live channel exist in the app.

## Defaults

- unsaved-changes-on-leave — exception — why: the card is not a form of a page; it stays in the service when the member moves to another page, with the changed values.
- unit-dropdown-add — exception — why: the list offers only units this item can be converted from; a new unit has no rate, so the save would be refused.
- dropdown-opens-down — applies — how: `app-custom-select` inside the panel's scroll area.
- disabled-explains-why — applies — how: `אישור` with an empty or wrong value says what is missing; the microphone says when the AI provider takes no speech.
- house-keyboard-focus — applies — how: Enter in a field confirms nothing; Escape closes an open list first, then the card's question, then the panel.
- house-tooltip — applies — how: the microphone's name and its privacy line.
- hints-in-tooltips — applies — how: that the recording is not kept stands in the microphone's tooltip.
- loading-and-error-states — exception — why: no screen loads data; the steps show that a turn runs, and a failed turn or transcription keeps today's messages and retry.
- loader-centered — exception — why: the steps stand where the answer will come, as the typing dots do today.
- live-summary — exception — why: no totals on the card.
- one-breakpoint-set — exception — why: no breakpoint is added.
- house-scroll — exception — why: no scrolling block is added.
- empty-state-on-list — exception — why: no list is added.
- leave-and-return — exception — why: no new way to another page.
- confirm-destructive-action — exception — why: no delete is added.
- row-action-icons — exception — why: no row action is added.
- tooltip-tap-dismiss — exception — why: the tooltip directive is not changed.
- anchored-popup — exception — why: no floating box is added.
- app-list-container — exception — why: no list page.
- ai-knows-now — exception — why: the prompt keeps its date lines.
- show-source-file — exception — why: no file is imported; a recording for the assistant is not kept.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `openStream`, `publish`, `send` (`live-bus.js`), `LIVE_TAB_ID` and the header `x-tab-id`, `runOneTurn` (`operator-turn.js`), `decoratePlan`, `linksOf` (`proposal-view.js`), `RECORD_ACTIONS.D1`, `shareOfEvent` and the `percent` field (plan 1057), `find_event` and `match: near` (plan 1056), `buildStepViews`, `VoiceNoteComponent`, `VOICE_PURPOSES`.

## User Stories
- As a cook, I want to say what happened instead of typing it, so that I can do it between two dishes.
- As a chef, I want to change 12 to 10 on the card, so that I do not have to explain it again.
- As a member, I want to see that it is checking the right thing, so that I do not wonder whether it is stuck.

## Functional Requirements

### Must Have (P0)
**Showing the work.**
- [ ] While a turn runs, the panel shows short steps in plain words: `מחפש את האירוע`, `בודק מה הוזמן והתקבל`, `מחפש את הפריט`, `בודק מלאי`, `בודק מחירים`, `מכין כרטיס`. The running one turns, the finished ones have a check. The same step twice in a row is one line.
- [ ] A step is a code from a closed list, sent when its tool starts. It carries no name, no value and no text of the member.
- [ ] It reaches only the tab that asked. Another tab of the same member, and another member, get nothing.
- [ ] It is help and never a condition: with the live channel down the dots stay and the answer comes as today. A step that arrives after the answer, or from an earlier turn, is dropped.

**Fixing on the card.**
- [ ] On the card of a create, a change or a waste entry, a number, a date, a unit and a value from a closed list are fields. Names, links, lists, long texts, a send, an undo and a stage move stay text.
- [ ] The server says which fields can be changed and gives the choices: for a unit, only those the item can be converted from. The browser does not guess.
- [ ] `אישור` sends the card as it stands. The server checks every field as it does today and trusts nothing of the card. A refusal marks the field and keeps what the member typed.
- [ ] An empty or impossible value blocks `אישור` with the reason.
- [ ] After a change of the amount or unit of a card made from a percent, the percent and its calculation line go, and the typed amount counts. The event stays.
- [ ] A changed price shows the old price beside it and the difference in percent, counted again while typing.
- [ ] The app log gets the names of the changed fields, without values, so that we can measure how often a card was wrong.

**Speaking.**
- [ ] The microphone stands beside the camera. Press: it records and shows the time and a stop button. Stop: the words come into the box, after what was typed. Nothing is sent by itself.
- [ ] A recording for the assistant is written down and not kept.
- [ ] No microphone, no permission, or an AI provider without speech: the button says why and typing works.

**Answering.**
- [ ] When the assistant asks which of several items is meant, each found item is a button with what tells them apart (an event: its client and time). At most 6. Pressing one sends its full name as the member's answer. Typing still works.
- [ ] The buttons come from the tool's answer, never from the model's text, and go with the next message.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel of plan 1058; fields, steps and buttons are pieces inside it.
- Behaviour: loading — the steps.
- Behaviour: motion — the running step's icon; under reduced motion it stands still.
- The mockup `plans/mockups/1059/side-panel.html` is the reference (states 3, 4 and 6 and the box); when the worktree lacks it, read it in the main folder.
- The steps are announced politely to a screen reader (`role="status"`), one line at a time.
- On a phone the amount opens the number keyboard (`inputmode="decimal"`).
- New keys: one per step (`op_work_…`), `op_edit_empty`, `op_edit_invalid`, `op_price_change` (`{percent}%`), `op_mic` (`הקלטה`), `op_mic_tip` (the recording is not kept). `op_input_placeholder` becomes `מה קרה? כתבו, דברו או צלמו`.

## Mockups
- side-panel — page: every page, the assistant — change — file: plans/mockups/1059/side-panel.html — covers: src/app/core/components/operator-widget/**, src/app/shared/voice-note/** — does: a grey field on the card can be typed in or opened as a list; "אישור" saves the card as it stands; "ביטול" saves nothing; the microphone records and its words go into the box; an answer button sends that answer; the working steps cannot be pressed

Mockups-approved: Human 2027-01-02 — c1f63b61860e2d3a

## Atomic Sub-tasks

- [x] A1: Tell the waiting tab which step is running — `tellTab({ userId, businessId, tabId, notice })` in the live bus sends only to a stream where all three match and does nothing without a tab id; `runOneTurn` gets an optional `onStep` and calls it when a tool starts, with the code of a closed table from tool to step; a tool without a row tells nothing; an error in `onStep` never stops the turn. The notice is `{ type: 'operator-step', turnId, step }`; `turnId` is an optional id the browser sends with the turn. Tests: another tab, member and business get nothing; the order of steps; a broken stream; no value in a notice — server/services/live-bus.js, server/services/operator-turn.js, server/routes/ai/operator.js, shared/schemas/ai-operator.schema.ts, server/test/live.test.js, server/test/operator-turn.test.js, server/test/operator-route.test.js
- [x] A2: Show the steps in place of the dots — `LiveService` hands the notice to the chat service, which keeps the steps of the running turn only; the panel draws them where the answer will stand. Tests: a late step and a step of another turn are dropped; the same step twice is one line; without steps the dots stay — src/app/core/services/live.service.ts, src/app/core/services/live.service.spec.ts, src/app/core/services/operator-chat.service.ts, src/app/core/services/gemini.service.ts, src/app/core/components/operator-widget/**, public/assets/data/dictionary.json
- [x] A3: Let the server say what can be changed on a card — `decoratePlan` adds `editable: { <field>: { kind: 'number' | 'date' | 'choice', options?, min? } }` from the registry's field kinds and, for waste, from a list beside its schema; unit choices from the item's own units; money fields only for a member who may write them. `editable` is part of the card for showing only: the confirm ignores it, as it does `names`. Tests: a send, an undo and a stage move have none; a staff member gets no price; units of a product with a pack — server/operator/proposal-view.js, server/operator/registry.js, server/operator/special-actions.js, shared/schemas/ai-operator.schema.ts, server/test/operator-proposal-view.test.js, server/test/operator-registry.test.js
- [x] A4: Change a value on the card and save it without the AI — the fields in the card; the chat service holds the changes and builds the confirmed plan from them; the percent rule; the price difference; a refusal names its field (`field` in the confirm's failure answer) and the field shows it; the server compares the confirmed values with the stored card and logs `operator.card.edited` with the field names only. Tests: a changed amount is what is saved; a forged field outside `editable` is still checked by the confirm and refused when not allowed; a percent card with a changed amount; an empty amount; undo after a changed card puts the old state back — src/app/core/components/operator-widget/**, src/app/core/services/operator-chat.service.ts, src/app/core/utils/operator-card-format.util.ts, server/services/operator-confirm.js, server/routes/ai/operator.js, server/operator/action-log.js, shared/schemas/ai-operator.schema.ts, server/test/operator-write-route.test.js, server/test/operator-record-actions.test.js, public/assets/data/dictionary.json
- [x] A5: Speak instead of typing — purpose `operator` in `VOICE_PURPOSES`; for it the route keeps no file and answers `fileId: null`; `app-voice-note` gets the input `compact`: one button, then the time and stop, then the loader; stopping writes down at once and appends to `text`. The other two users of the component look and behave as today. Tests: nothing is stored for `operator`; the two other purposes still store; the text is appended; no permission — shared/schemas/ai-voice.schema.ts, server/routes/ai/voice.js, server/test/ai-voice-transcribe.test.js, src/app/shared/voice-note/**, src/app/core/components/operator-widget/**, public/assets/data/dictionary.json
- [x] A6: Answer a question with one press — `choicesOf(messages)` beside `linksOf`: when the turn ends without a card and its last tool answer is `ambiguous`, up to 6 `{ label, detail?, text }`; two with the same name get the detail into `text`. Tests: two events on one day; two products with near names; a turn that ends in a card has none; the buttons go with the next message — server/operator/proposal-view.js, server/routes/ai/operator.js, shared/schemas/ai-operator.schema.ts, server/test/operator-proposal-view.test.js, src/app/core/services/operator-chat.service.ts, src/app/core/components/operator-widget/**
- [x] A7: Check it in a browser at each width — a card with fields, the lists inside the panel, the answer buttons; the older card specs read a field's value where they read a text — e2e/ui/1059-*.spec.ts, e2e/ui/1014-*.spec.ts
- [x] A8: Write down what changed for users and for the next builder — the page `shell` of the app guide, the rule "what can be changed on a card" in the actions document so that each new flow declares its fields, registry rows, folder maps, manifest — docs/app-guide/shell.md, docs/operator/**, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, src/app/core/components/breadcrumbs.md, src/app/core/services/breadcrumbs.md, src/app/core/utils/breadcrumbs.md, src/app/shared/breadcrumbs.md, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 1055 to 1058; 872 (live channel); 621 and 623 (speech).
- Model changes: none. Backend / API: optional `turnId` on `/turn`; `editable` and `choices` in its answer; `field` in a refusal of `/confirm`; a new notice type on the live channel.
- Why the live channel and not a streamed answer: the channel is open in every tab, already passes compression and the proxy, and a failure of it costs only the steps. A streamed `/turn` would need its own reading, its own error handling and would pass by the interceptors. The channel serves one server process only, as its own decision record says.
- Auth and validation: the confirm stays the only judge. A card changed in the browser is no new power: today's confirm already checks each field from scratch.
- Privacy: a notice holds a code; the log holds field names; a recording for the assistant is not stored. The existing line that recordings are kept stays true for the other two uses.
- Cost: one transcription per recording, counted in the business's AI allowance as today. Free tier only (D80).
- The times of the program (first sign within 1 second, card within 10) depend on the model. The Planner measures them after the merge; they are no Done-when here.
- Project checks: log query is a Done-when; folder maps in scope; no new collection, no new page.

## Out of Scope
- New actions (Step 4). Each declares its changeable fields by the rule of A8.
- Adding or removing lines of a list on the card: comes with orders and receiving.
- Speaking answers aloud, and sending by voice without a press.

## Critical Questions
- none

## Execution Notes

### Build (orch-builder, 2027-01-02)
- `vitest run` of the 92 server test files of `builder-tests.mjs` -> exit 0, 92 files, 1819 passed.
- `ng test --include` of the plan's 5 specs -> 164 passed; of the 109 listed app specs in three groups -> 863, 1129, 106 passed.
- `node --test` of the 10 listed script tests -> 131 passed, 0 failed.
- `node scripts/app-guide.mjs --check` -> GUIDE: ok.
- A7: `e2e/ui/1059-1.spec.ts` written, not run (no app in this folder). The 1014 specs stub their answers without `editable`, so their cards read as text as before: unchanged.
- Gate fix: `LiveService` (first download) no longer imports the chat service; the chat listens to `live.operatorSteps$`. `pnpm run build` -> exit 0, initial total 859.52 kB (was 1.36 MB, limit 1 MB). `ng test` of the 4 focused specs -> 160 passed.
- A refused value may be confirmed again under the same proposal id: the failed step row is taken again only for `invalid`, `unit_not_convertible`, `unknown_key`, `missing_fields`, never for a send.

### Round 2 (orch-builder, 2027-01-02) — tester findings
- Answer buttons: every tool answer of the turn is read, not only the last one (this replaces that wording of A6), and `find_event` with `alsoToday` is a question too.
- Card: "1,000" is a thousand; a number below zero is refused by the registry and blocked on the card.
- The four fault scripts -> OK each. `vitest run` of the operator and listed server files -> exit 0, 716 passed; `node --test` of the 6 script tests -> 89 passed; `ng test` of 4 specs -> 157 passed.
