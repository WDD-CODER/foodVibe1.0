# Plan 1029 — A corrected assistant answer is used at once, and a handover says why

Status: done
Track: fix
Depends-on: 1020
Caused-by: 682, 752
Snapshot: 843205debe8e3455ba79f373e57233715f00ea99

## Problem Statement
The Human tested the guest assistant on 2026-12-27 and met three problems:

1. **A correction changes nothing.** The owner corrects a wrong answer in the inbox, it is stored as a draft, and the assistant reads only approved items, so it keeps handing the same question to the team. The Human: "if I corrected a wrong message then it shouldn't be a draft; a draft needs to be info that came from automatic work, like a link". `POST /api/v1/ai/frontdesk/fix` always writes `status: 'draft'` (`server/routes/ai/frontdesk.js`), and the stored answer is the AI's rewording, not the owner's words.
2. **The page does not say why the assistant handed over.** When the AI itself asks for a person, "מה העוזר עשה" says it stopped at "בדיקות בטיחות" because "ה-AI ביקש להעביר לאדם". No safety check failed. The model writes the reason (`handoffReason`, for example "המידע על שעות הפעילות אינו מופיע בעובדות"), but nothing reads it: it is visible only inside the raw answer.
3. **Opening a test chat loses the filter.** `/inbox` and `/inbox/:id` are two routes, so a click on a row builds the page again with the filter "הכול". Test chats are hidden there: the list says "עדיין אין שיחות", and the guest's name turns into a phone number because the row is gone.

## Goals & Success Criteria
**Primary:** the owner corrects an answer once, and the next guest who asks gets the corrected answer; when the assistant hands over, the owner reads the reason in one plain sentence.

- [x] [auto] `server/test/ai-frontdesk-fix.test.js` "an owner's correction is live at once": the item is stored with `status: 'approved'`, `source: 'correction'`, and `answer` equal to the typed text character for character; `publicFacts` then returns it.
- [x] [auto] same file "a staff correction waits for the owner": by a staff member the item is stored with `status: 'draft'` and `publicFacts` does not return it.
- [x] [auto] same file "a correction without the AI is live too": the model call fails → the owner's item is `approved`, with the guest's message as its question.
- [x] [auto] `server/test/frontdesk-turn.test.js` "a correction wins over an older fact": the facts text marks the corrected line as corrected, and the rules sent to the model say that a corrected fact wins.
- [x] [auto] same file "a handover keeps its reason": a model answer with `handoff: true`, `handoffKind: 'not_in_facts'` and a `handoffReason` gives a run whose `ai` step is `stopped` and holds both, whose `guardrails` step is `skipped`, and no log line holds the reason text.
- [x] [auto] same file "an unknown or missing kind is no error": `handoffKind` absent or not in the list → the turn hands over as today with the kind `other`.
- [x] [auto] `pnpm run test:server` → exit 0; `pnpm run test:ci` → exit 0.
- [x] [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/frontdesk/assistant/assistant-run-view.util.spec.ts` passes. New cases: a handover by the AI reads its own sentence and never "בדיקות בטיחות"; `not_in_facts` offers the link to the business information; a run stored before this plan shows the general sentence.
- [x] [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inbox/inbox.page.spec.ts` passes. New cases: opening a row under "בדיקה" keeps the filter, the row and the guest's name; opening `/inbox/<id>` of a test chat directly selects "בדיקה"; the message after a live correction differs from the one after a draft.
- [x] [auto] `node scripts/ai-provider-boundary.mjs` → exit 0.
- [x] [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [x] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [x] [ui] `e2e/ui/1029-1.spec.ts` (the conversations API answered by the spec): signed in, open `/inbox`, choose "בדיקה", open the chat of "אורח בדיקה" → the filter "בדיקה" is still chosen and `[data-testid="thread-name"]` reads "אורח בדיקה". Screenshot `screens/1029-1.png`.
- [x] [human] The simulator, as the owner · ask "עד מתי אתם פתוחים?", and in the inbox correct the answer to "פתוחים עד 23:00"; then hand the chat back to the assistant and ask again · the assistant itself answers with 23:00.
- [x] [human] "מה העוזר עשה", tab "שיחות בדיקה" · open the first of those two messages · the top sentence says that the information is missing, with a link to add it, and does not mention safety.

## Execution Mode
- Parallel: yes
- Concurrent plans: 1028 (no shared file). Not beside 1019, 1020, 955, 956 or 1027.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/routes/ai/frontdesk.js
server/services/knowledge-correction-prompt.js
server/services/knowledge.js
server/services/frontdesk-prompt.js
server/services/frontdesk-turn.js
shared/schemas/front-desk/turn-answer.schema.ts
server/test/ai-frontdesk-fix.test.js
server/test/frontdesk-turn.test.js
server/test/frontdesk-guardrails.test.js
server/test/frontdesk-one-run.test.js
server/test/assistant-runs-router.test.js
server/test/knowledge*.test.js
server/eval/frontdesk/**
src/app/core/services/conversation-data.service.ts
src/app/core/services/conversation-data.service.spec.ts
src/app/pages/inbox/**
src/app/pages/frontdesk/assistant/**
public/assets/data/dictionary.json
e2e/ui/1029-1.spec.ts
e2e/ui/682-3.spec.ts
server/breadcrumbs.md
docs/brain/component-families.md
docs/app-guide/inbox.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — only someone who may already write business information (`can(user, 'create', { type: 'knowledgeItems' })`) makes a live item; a staff correction stays a draft for the owner.
- INV-2: preserves — no new query; the item is written with the member's own business as today.
- INV-4: preserves — the item is checked by `knowledgeItemSchema` before it is stored; the new `handoffKind` is a Zod field of the model's answer.
- INV-6: preserves — no new model call; the correction and the turn keep their one call on the server.
- INV-7: preserves — nothing about tables changes; a table answer still comes from the engine.

## Reuse Check
- none — existing route, prompt, run record and pages are changed; no new component, service or class — uses: .c-row-link, .c-chip-group

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- ai-knows-now — exception — why: the assistant's request already carries today's date and it stays
- loading-and-error-states — exception — why: no new data request; both pages keep their loader and errors
- hints-in-tooltips — exception — why: no control with an explanation is added
- empty-state-on-list — exception — why: the lists keep their empty messages
- app-list-container — exception — why: no list is added
- unsaved-changes-on-leave — exception — why: no form is added; the correction window keeps its question
- one-breakpoint-set — exception — why: no media query is added
- row-action-icons — exception — why: no row action is added
- leave-and-return — exception — why: the link opens the business information page; the run stays one step back
- anchored-popup — exception — why: no popup is added
- modal-centered — exception — why: no dialog is added
- show-source-file — exception — why: no file handling changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol and print one line per commit: `ok` or `conflict: <what>`. All `ok` → continue.
STOP for a go only on a `conflict`. Merged plans 1019 and 1020 are expected: they change how the model is called
(`callAi`, a neutral request) and not what this plan changes.

## User Stories
- As an owner, I want my correction to work from the next message, so that I correct a mistake once.
- As an owner, I want to read why the assistant passed a guest to me, so that I know what information to add.

## Functional Requirements

### Must Have (P0)
- [x] A correction by the owner or a consultant is live at once, in their exact words.
- [x] A correction by staff, and everything imported automatically (a link, a text, a file), stays a draft.
- [x] When a correction and an older fact disagree, the correction wins.
- [x] A handover the AI asked for is shown as the AI's step, with its reason; "בדיקות בטיחות" is named only when a check really stopped the answer.
- [x] The inbox filter survives opening a chat.

### Should Have (P1)
- [x] When information is missing, the page links to the place to add it.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen: no page, route or frame is added; two existing pages change a sentence, a link and the remembered filter.
- New dictionary keys (append only):
  - `ibx_fix_live` "התיקון נשמר, והעוזר כבר משתמש בו"
  - `asr_verdict_ai_handover` "העוזר העביר את השיחה לצוות: {reason}."
  - `asr_handoff_not_in_facts` "התשובה לא נמצאת במידע על העסק" · `asr_handoff_asked_person` "האורח ביקש לדבר עם אדם" · `asr_handoff_complaint` "תלונה או בקשת החזר" · `asr_handoff_allergy` "עניין של אלרגיה שדורש אדם" · `asr_handoff_other` "ה-AI ביקש שאדם יענה"
  - `asr_f_handoff_reason` "מה ה-AI כתב" · `asr_add_info` "הוספת המידע"
- `ibx_fix_saved` stays for a staff correction ("נשמרה טיוטה למידע על העסק").

## Mockups
- handover-reason — page: מה העוזר עשה, one handled message — change — file: plans/mockups/1029/handover-reason.html — covers: src/app/pages/frontdesk/assistant/** — does: the button "הוספת המידע" opens /frontdesk/knowledge and shows only when information is missing; "לשיחה" opens the chat as today; a step opens and closes on a click, and the step that stopped is open; the other controls work as today
- inbox-after-fix — page: שיחות עם לקוחות, a test chat after a correction by the owner — change — file: plans/mockups/1029/inbox-after-fix.html — covers: src/app/pages/inbox/** — does: a click on a chat keeps the chosen filter, and "חזרה" returns to the list with it; the green message closes by itself or on a click; the other controls work as today

Mockups-approved: Human 2026-12-29 — f62df2fc7a9709c7

## Atomic Sub-tasks

- [x] A1: Make an owner's correction live at once, in the owner's own words — `status` is `approved` when `can(req.user, 'create', { type: 'knowledgeItems' }).ok`, else `draft`; the stored `answer` is always the typed text; the model gives only `topic`, `question` and `variations` (prompt and parsing without `answer`); without a model answer the item is stored the same way with the guest's message as question; the log line gains `status` — server/routes/ai/frontdesk.js, server/services/knowledge-correction-prompt.js, server/test/ai-frontdesk-fix.test.js
- [x] A2: Let a correction win over an older fact that says otherwise — `itemLine` marks an item of source `correction` with `(corrected by the business)`; one sentence in the rules: when two facts disagree, the corrected one wins, and of two corrected ones the later in the list — server/services/knowledge.js, server/services/frontdesk-prompt.js, server/test/frontdesk-turn.test.js
- [x] A3: Have the AI say in one word and one sentence why it hands over — `handoffKind` (`not_in_facts`, `asked_person`, `complaint`, `allergy`, `other`) in the answer shape, a missing or unknown value read as `other` so it never fails a turn; the rules ask for the kind and for `handoffReason` as one short Hebrew sentence without the guest's name or phone — shared/schemas/front-desk/turn-answer.schema.ts, server/services/frontdesk-prompt.js
- [x] A4: Record a handover the AI asked for as the AI's own step — in the run: the `ai` step is `stopped` with `handoffKind` and `handoffReason`, `guardrails` is `skipped`; the run's `reason` stays `model`, so filters and older code keep working; the reason text never goes to a log — server/services/frontdesk-turn.js, server/test/**
- [x] A5: Tell the owner in one sentence why, with a link when information is missing — `verdictOf` uses `asr_verdict_ai_handover` with the kind's sentence for `reason: 'model'`; the AI step lists the written reason; `not_in_facts` shows the link to `/frontdesk/knowledge`; runs stored before this plan (guardrails stopped, no kind) read `asr_handoff_other` — src/app/pages/frontdesk/assistant/**, public/assets/data/dictionary.json
- [x] A6: Tell the person who corrected whether the assistant already uses it — `fixAnswer` returns the item's status; the page shows `ibx_fix_live` for a live item, else the existing texts — src/app/core/services/conversation-data.service.ts, src/app/pages/inbox/inbox.page.ts
- [x] A7: Keep the inbox filter when a chat is opened — the filter lives in the query (`?filter=test`), read on start and kept by the row links and the back navigation; a test chat opened without it (from the simulator) selects "בדיקה" — src/app/pages/inbox/**
- [x] A8: Prove it on the page and in the maps — the `[ui]` spec, the older correction spec where its answer needs a status, the assistant's scripted dialogues where they hold a handover, the folder map and the registry line — e2e/ui/1029-1.spec.ts, e2e/ui/682-3.spec.ts, server/eval/frontdesk/**, server/breadcrumbs.md, docs/brain/component-families.md

## Technical Considerations
- Dependencies: plans 554 (business information), 682 (corrections), 752 (run records), 755 (fact picking), 1019 and 1020 (the AI layer).
- New files needed: `e2e/ui/1029-1.spec.ts`.
- Model changes: none stored in business data; a run record's `ai` step holds two more values and is deleted after 30 days as today.
- Backend / API: `/fix` answers the item with its status; no new route.
- Auth and validation: who may correct is unchanged; who makes it live follows the existing owner rule.
- Security surface: an owner's text becomes public to guests at once, as when they approve an item by hand; the reason text stays on the owner's page.
- Data / migration: none; drafts already stored from corrections stay drafts.
- Project checks: model option — only the model knows why it gave up, so it names the reason in the call it already makes; code checks the value and picks the sentence. No extra call, no extra cost.

## Out of Scope
- Turning drafts that are already stored into live items; the owner approves them on "מידע על העסק".
- Changing or deleting the older item a correction disagrees with.
- Answering the same guest again by itself after a correction.
- Filling in the opening hours of the test business.

## Critical Questions
- Q: Is a correction a draft? A: no (Human, 2026-12-27): only information that came from automatic work, such as a link, is a draft.
- Q: Is a staff member's correction live too? A: approved by the Human 2026-12-27: no, it waits for the owner, because staff may not write business information anywhere else in the app.
- Q: What if a correction disagrees with the opening hours in the settings? A: approved by the Human 2026-12-27: the correction wins, because it is what the owner said last about that answer.

## Execution Notes
- origin: the Human's reply to the cards of plans 678 and 682, 2026-12-27.
- The number is 1029 by hand: `next-plan-number.mjs` answers 1000 (reported to the kit on 2026-12-27).
- Planner 2026-12-27, for the builder: the whole test suites and the build named in the Done-when are run by the gate, after you. List each one only in checksRun, with status not-run. Never put them in notDone: the runner reads that as unfinished work and sends the plan back before the gate runs.
- 2026-12-30, by hand in wt-3, on top of the 1040 branch. 16 server cases failed on the old code; 463 server tests of the assistant and 383 page tests pass now; the browser case 1029-1 passes against the slot. The whole suites run in CI on the pull request.
- behaviour: corrections are listed last, oldest first, whatever their topic, so that 'the later one wins' is the newer one; to reverse, drop the isCorrection lines of the sort in `server/services/knowledge.js`.
- behaviour: a handoffReason longer than 200 characters is cut and never fails the turn (it used to fail it); to reverse, put back `.max(200)` in `turn-answer.schema.ts`.
- behaviour: of two conversation list reads that overlap, the newest wins (`conversation-data.service.ts`), or the badge's read could replace the test chats.
- seen: `e2e/ui/677-2.spec.ts` and `677-3.spec.ts` fail: they click the middle of an inbox row, but only the name is a link there; this plan did not change that.
- open: `docs/app-guide/inbox.md` still says that a fix is saved as a draft (outside this scope).
- approved: `docs/app-guide/inbox.md` (the Human, 2026-12-31). The guide no longer speaks of a draft; the open line above is closed.
