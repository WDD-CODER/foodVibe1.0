# Plan 1058 — The assistant opens with one press as a side panel and starts ready for a job

Status: draft
Depends-on: 1057
Snapshot: ea4bb9f6850ae38f0a9224c87638ab0998ef3000

## Problem Statement
Step 3, first half, of the Human's second assistant program (`docs/operator/program-2.md`). The Human chose the side panel (2027-01-02). Today:

1. The assistant is the last option of the flame button's menu, without its name on a phone. Nobody finds it there, and a computer needs two presses although its top bar has room.
2. It is a small box over the corner of the page, at most 70% high, and covers what the member is asking about.
3. It opens with a robot, a long sentence and five questions that are the same on every page and for every role.
4. What it did today can only be asked for in words.
5. An action that is switched off ends in a small link the eye misses.

## Goals & Success Criteria
**Primary:** the assistant is easy to find on every page (one press on a computer, the first line of the flame on a phone) and opens with an empty box and jobs that fit the page.

- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/components/operator-widget/operator-widget.component.spec.ts --include=src/app/core/components/hero-fab/hero-fab.component.spec.ts --include=src/app/core/components/header/header.component.spec.ts --include=src/app/appRoot/app.component.spec.ts --include=src/app/core/services/assistant-panel.service.spec.ts --include=src/app/core/services/operator-chat.service.spec.ts --include=src/app/core/utils/assistant-starters.util.spec.ts` passes, with the new cases of A1 to A6.
- [auto] `pnpm --dir server exec vitest run operator-action-log operator-recent-route operator-undo-route` passes, with the new cases of A5.
- [auto] `node scripts/breadcrumbs-check.mjs` → exit 0. `node scripts/app-guide.mjs --check` → exit 0. `node scripts/operator-coverage.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] At 360, 390, 600, 768, 1024 and 1440 px, with the panel closed and open: no sideways scroll, nothing of the header is cut off or pushed out, and the box at the bottom of the panel is fully visible.
- [ui] At 1440 px the open panel covers no part of the page or of a bar fixed to its bottom (`/menu-intelligence`).
- [human] On the computer, press `העוזר` in the top bar: the panel opens at the side and the page stays usable.
- [human] On the phone, press the flame and then `העוזר`, right above it: the panel opens nearly full height, and the box stays above the keyboard while you type.
- [human] Save something, open the clock button: the action is on top with `בטלו פעולה`, older ones are under it.
- [human] Recent actions of a member who did nothing yet: the list's page with no items · open the page · a message says the list is empty
- [human] Recent actions while the server does not answer: the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page
- [human] Recent actions: any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own
- [human] The assistant's buttons: any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it
- [human] The sparkle, clock and close buttons: any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it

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
server/operator/action-log.js
server/operator/proposal-view.js
server/routes/ai/operator.js
server/services/operator-undo.js
server/test/operator-action-log.test.js
server/test/operator-recent-route.test.js
server/test/operator-undo-route.test.js
server/test/operator-proposal-view.test.js
src/styles.scss
src/app/appRoot/**
src/app/core/components/header/**
src/app/core/components/hero-fab/**
src/app/core/components/operator-widget/**
src/app/core/services/assistant-panel.service.ts
src/app/core/services/assistant-panel.service.spec.ts
src/app/core/services/operator-chat.service.ts
src/app/core/services/operator-chat.service.spec.ts
src/app/core/services/gemini.service.ts
src/app/core/services/gemini.service.spec.ts
src/app/core/utils/assistant-starters.util.ts
src/app/core/utils/assistant-starters.util.spec.ts
src/app/core/utils/operator-card-format.util.ts
src/app/core/utils/operator-card-format.util.spec.ts
src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.scss
public/assets/data/dictionary.json
e2e/ui/1009-*.spec.ts
e2e/ui/1014-*.spec.ts
e2e/ui/1017-*.spec.ts
e2e/ui/1018-*.spec.ts
e2e/ui/1058-*.spec.ts
docs/operator/**
docs/app-guide/shell.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
src/app/core/breadcrumbs.md
src/app/core/components/breadcrumbs.md
src/app/core/services/breadcrumbs.md
src/app/core/utils/breadcrumbs.md
server/breadcrumbs.md
plans/mockups/1058/**
server/test/operator-record-actions.test.js
server/test/operator-special-tools.test.js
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

- INV-1: preserves — the recent actions are read from the member's own log rows; opening an item goes through its page and that page's own checks.
- INV-2: preserves — the new route uses the log's `mine(user)` filter: business and member from the signed token.
- INV-4: preserves — the answer of the new route is a shared Zod schema.
- INV-6: preserves — no AI call is added.

## Reuse Check

- AssistantPanelService (`assistant-panel`) — family: assistant-panel — rung: 4 — why: the top bar and the flame's menu, two different components, and the app frame must share whether the panel is open; today that signal is private to the flame button — uses: none (a service without UI, in the pattern of LayoutModeService)
- starterKeysFor (`assistant-starters`) — family: operator-assistant — rung: 3 — why: replaces the fixed list `STARTER_KEYS` of the widget with a choice by page and role — uses: none (a pure function over the route, the role and the modules)
- recentActions — family: operator-assistant — rung: 3 — why: extends `actionsToday` in the same file to more days, with the same filter and the same row shape — uses: none (server code beside actionsToday and newestStep)
- the panel, its recent list and its "cannot" line — family: operator-assistant — rung: 2 — why: the existing widget gets another place and size; rows, buttons and empty state are the app's own — uses: .c-icon-btn, .c-btn-ghost, .c-btn-primary, .c-card-head, app-scroll-area, app-empty-state, app-loader, appTooltip
- the local classes `.app-frame`, `.header-assistant`, `.header-assistant__word`, `.fab-action--named`, `.is-panel-open`, `.op-widget__recent`, `.op-hello`, `.op-starter`, `.op-links`, `.op-recent__title`, `.op-recent__loading`, `.op-recent__list`, `.op-recent__row`, `.op-recent__text`, `.op-form__text`, `.op-attach`, `.op-send` — family: operator-assistant — rung: 2 — why: places and sizes of one component each; surfaces, buttons and rows are the app's own engine classes — uses: .c-btn-primary, .c-btn-ghost, .c-icon-btn, .c-input
- `.c-is-on` — family: engine-classes — rung: 3 — why: the top bar button and the clock share one look while they hold something open — uses: .c-btn-primary, .c-icon-btn

## Adopt Check

- AssistantPanelService — verdict: skip — why: one signal and three short methods; the rest of the plan is the app's own pieces.

## Defaults

- one-breakpoint-set — applies — how: phone, tablet, desktop and large from the shared breakpoint names; the panel moves the page aside only from the large step.
- empty-state-on-list — applies — how: the recent list shows `app-empty-state` with "no actions yet".
- loading-and-error-states — applies — how: the recent list shows `app-loader` while it loads and an error line with `retry` when it fails.
- loader-centered — applies — how: the loader of the recent list sits in the middle of the list's area.
- house-scroll — applies — how: the panel's body keeps `app-scroll-area`.
- house-keyboard-focus — applies — how: Escape closes the recent list first, then the panel; closing returns the focus to the button that opened it.
- house-tooltip — applies — how: the clock and close buttons, and the top-bar button without its word, use `[appTooltip]`.
- disabled-explains-why — applies — how: the undo button keeps `[appDisabledWhy]` while an undo runs.
- leave-and-return — exception — why: no page sends the member to another page to finish its own work; the conversation and the typed line already stay in the service when he moves, and on a phone the panel opens again as it was.
- hints-in-tooltips — exception — why: no explanation text is added.
- modal-centered — exception — why: the assistant is a panel and not a popup; the Human chose its place from the mockups. It fades in and does not slide.
- modal-scrollable — exception — why: no popup is added; the panel's body scrolls and its box stays.
- anchored-popup — exception — why: no popup is added.
- app-list-container — exception — why: a short list inside a panel, not a list page.
- row-action-icons — exception — why: the list has no edit or delete; undo and "open" are not among the shared row icons.
- confirm-destructive-action — exception — why: undo restores what was there, as today.
- unsaved-changes-on-leave — exception — why: no form is added; a page's own guard still asks when a link leaves it.
- unit-dropdown-add — exception — why: no dropdown is added.
- live-summary — exception — why: no summary.
- tooltip-tap-dismiss — exception — why: the tooltip directive is not changed.
- show-source-file — exception — why: nothing is imported from a file.
- ai-knows-now — exception — why: no AI request changes.
- deleted-product-keeps-recipe-row — exception — why: nothing is deleted; no product or recipe is touched.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `isAssistantOpen_`, `showAssistant_`, `hidden_`, `isOnEntityForm_` (`hero-fab.component.ts`), `OperatorWidgetComponent` (`raised`, `closed`), `STARTER_KEYS`, `OperatorChatService` with the `jobs` signal of plan 1055, `actionsToday`, `newestStep` (`action-log.js`), `operatorUndoStepRequestSchema`, `linksOf` (`proposal-view.js`), `--fab-lane`, `--page-end-bar`.

## User Stories
- As a cook with wet hands, I want to open the assistant with one press, so that I can report waste before I forget it.
- As an owner, I want to see the page while I ask about it, so that I can check the answer.
- As a member, I want to see what the assistant did and take the last thing back, so that I trust it.

## Functional Requirements

### Must Have (P0)
**Opening.**
- [ ] From 600 px one button stands in the top bar beside the brand: the sparkle and `העוזר`; from 600 to 1023 px the sparkle alone, with its name as tooltip and label. It shows the open state and also closes the panel (`aria-expanded`, `aria-controls`).
- [ ] On a phone, where there is no top bar, the assistant stays in the flame's menu (the Human, 2027-01-02): the line closest to the flame, with the sparkle and, unlike the other lines, its name. It is there on every page that shows the flame; where the flame hides (while scrolling, on add and edit forms) it hides too, as today.
- [ ] From 600 px the flame's menu no longer has the option. Nothing else of the flame changes.
- [ ] Both ways in show only to a signed-in member, never on `/welcome` and the public pages, and, as today, not in the production build.

**Place.**
- [ ] From 1440 px the panel is 26rem wide at the far side under the header, and the page, its tabs and a bar fixed to the bottom move aside, so nothing is covered.
- [ ] From 600 to 1439 px it has the same width and lies over the far side of the page; the page behind stays usable.
- [ ] On a phone it takes the width and nearly the whole height over the tab bar, as a dialog that keeps the focus inside. With the keyboard open the box stays visible.
- [ ] While it is open the flame is hidden. Popups, the yes/no question and the toast stay above it.
- [ ] A link to another page leaves the panel open from 600 px and closes it on a phone, where it would hide the page.
- [ ] It stays open between pages. After a reload it is closed.

**Starting.**
- [ ] Without an open job the panel shows `מה לעשות?` and 3 or 4 jobs; the box has the focus (on a phone only when it was opened by a press, so the keyboard opens once).
- [ ] The jobs fit the open page and what this member may do. A job stands in the list only when the assistant can do it today: each has an eval case of its own, and a test holds the two lists together. A page without jobs of its own gets the general ones.
- [ ] Finished jobs of plan 1055 stand folded under the jobs, not above them.

**In its place.**
- [ ] The card, its result and its undo stand inside the job they belong to.
- [ ] The answer to something switched off is one sentence and one clear button to the right page, in the look of a main button.

**Recent actions.**
- [ ] The clock button opens the member's last 30 actions of the last 30 days, newest first: what was done, on which item, when, and whether it was taken back. No values are shown.
- [ ] Only the newest action has `בטלו פעולה`, and only while it can be taken back. Every other row has a button to its item's page when that page exists. An action that can never be taken back says so.
- [ ] An undo in the list and an undo in the job are the same undo: both places show it.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel, a piece on every page with the header: title row, content, fixed box at the bottom, empty state, loader and error line from the recipe's pieces.
- Behaviour: scroll — the panel's body and the recent list.
- Behaviour: motion — the panel fades as today and the page moves aside without an animation; under reduced motion there is none.
- The mockup `plans/mockups/1058/side-panel.html` is the reference; when the worktree lacks it, read it in the main folder. It shows plans 1058 and 1059 together: the working steps, the fields that can be changed, the microphone and the answer buttons are plan 1059. Here the card keeps its rows of text and the box has the camera and the send button.
- One width in one place: `--assistant-w` on the root, 0 when closed or under 1440 px. The page frame, the tabs, the acting banner and `.pricing-meter` read it.
- New keys: `op_start_title` (`מה לעשות?`), `op_recent` (`פעולות אחרונות`), `op_recent_empty` (`עוד לא נעשו פעולות`), `op_recent_error`, `op_recent_undone` (`בוטל`), `op_recent_no_undo` (`אי אפשר לבטל`), one per job (`op_start_…`), and the words of a done action per kind (`עודכן {type}: {name}`). `op_input_placeholder` becomes `מה קרה? כתבו או צלמו`. The old `op_starter_1…5` and `op_empty` go when nothing uses them.

## Mockups
- side-panel — page: every page, the assistant — change — file: plans/mockups/1058/side-panel.html — covers: src/styles.scss, src/app/appRoot/**, src/app/core/components/header/**, src/app/core/components/hero-fab/**, src/app/core/components/operator-widget/**, src/app/pages/menu-intelligence/components/pricing-meter/** — does: the sparkle button of the top bar opens and closes the panel; on a phone the flame opens its menu and "העוזר" in it opens the panel; a suggested job is sent at once; the clock opens and closes the recent actions; "בטלו פעולה" takes the newest action back; an arrow button opens the item's page; the X closes the panel and keeps the conversation

Mockups-approved: Human 2027-01-02 — df31f85657ea2b90

## Atomic Sub-tasks

- [x] A1: Keep "is the assistant open" in one place that both buttons and the page frame can read — `AssistantPanelService` with `isOpen_`, `canShow_` (signed in, not production, not a bare or welcome page), `open(from)`, `close()`, `toggle(from)`; `from` is the element that gets the focus back. Signing out closes it. Tests: open, close, focus target gone, sign-out — src/app/core/services/assistant-panel.service.ts, src/app/core/services/assistant-panel.service.spec.ts
- [x] A2: Open the assistant with one press from every page — the button in `brand-section` of the header; the option of the flame's menu becomes the first one, shows its name, and stands there only on a phone; `isAssistantOpen_` moves to the service; the flame hidden while the panel is open. Tests: shown to a member, not to a visitor, not in production, not on `/welcome`; on a phone the option is first and named; from 600 px it is gone — src/app/core/components/header/**, src/app/core/components/hero-fab/**
- [x] A3: Give the panel its place at each width — the deferred widget moves to the app frame; `--assistant-w` set from the service and the large breakpoint; the frame, tabs, acting banner and the price bar read it; on a phone dialog role, focus kept inside, height from the visual viewport so the keyboard does not cover the box; on a phone a page change closes it. Remove the input `raised`. Tests: the frame's variable at each width; a page change on a phone and on a computer — src/app/appRoot/**, src/app/core/components/operator-widget/**, src/styles.scss, src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.scss
- [x] A4: Start with jobs that fit the page and the member instead of five fixed questions — `starterKeysFor({ route, role, modules })`: at most 4, page jobs first, then general ones, never one the member may not do. First set: waste of the last event, what was wasted this week, what is short in stock, what is the next event, this product's price history (owner and consultant), a new supplier. A test reads the eval files and fails on a job without a case. Folded jobs stand under them — src/app/core/utils/assistant-starters.util.ts, src/app/core/utils/assistant-starters.util.spec.ts, src/app/core/components/operator-widget/**, public/assets/data/dictionary.json
- [x] A5: Read the member's recent actions — `recentActions({ user, days: 30, limit: 30 })` beside `actionsToday`, both over one query; `GET /api/v1/ai/operator/actions` behind the same gate, token and limiter, answering `{ items: [{ stepId, at, kind, type, label, actionLabel?, page?, undone, canUndo }] }` by a shared schema; `canUndo` is true for at most the first row, decided by the same rule as `/undo`; no field values leave the server. Tests: another member's and another business's rows never appear; a 31-day-old row; a newest row that cannot be undone; an undone row; the log is down answers 503 — shared/schemas/ai-operator.schema.ts, server/operator/action-log.js, server/operator/proposal-view.js, server/routes/ai/operator.js, server/services/operator-undo.js, server/test/operator-action-log.test.js, server/test/operator-recent-route.test.js, server/test/operator-undo-route.test.js
- [x] A6: Show the recent actions and keep everything of a job together — the clock button and its list with loading, empty and failed states; undo through the service's one undo, so the job's result line changes too; the list is read again after a save or an undo while it is open; the button of a switched-off action in the look of a main button. Tests: one undo button at most; undo from the list marks the job's line; a failed read shows retry — src/app/core/components/operator-widget/**, src/app/core/services/operator-chat.service.ts, src/app/core/services/gemini.service.ts, src/app/core/utils/operator-card-format.util.ts, public/assets/data/dictionary.json
- [x] A7: Keep the browser checks working and add the new ones — the 12 specs that open the assistant through the flame's menu use the top bar's button at the computer width, and one of them goes through the flame at the phone width; new specs for the [ui] lines above at the six widths — e2e/ui/1009-*.spec.ts, e2e/ui/1014-*.spec.ts, e2e/ui/1017-*.spec.ts, e2e/ui/1018-*.spec.ts, e2e/ui/1058-*.spec.ts
- [x] A8: Write down what changed for users and for the next builder — the page `shell` of the app guide (the two assistant rows and the flow), registry rows and classes, folder maps, manifest; and in `docs/operator/program-2.md`, under "Changes after the review", the Human's decisions of 2027-01-02: the side panel was chosen; C6 receiving, D3 finishing a stock count, C7 a supplier credit, E6.finish closing an event, F4.dnc and G4 get a card with every line; F4.merge, G2 and J2 stay links; X1 to X3 never; the 14 processes without an action (P07, P15, P21, P38, P41, P42, P50, P53, P55, P56, P59, P60, P63, P66) link to their page — docs/app-guide/shell.md, docs/operator/**, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, src/app/core/breadcrumbs.md, src/app/core/components/breadcrumbs.md, src/app/core/services/breadcrumbs.md, src/app/core/utils/breadcrumbs.md, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plan 1055 (jobs, undo of waste), 1056 (events, stock, prices), 1057 (waste by percent). Without them a suggested job would fail.
- Model changes: none. Backend / API: one new GET route. Data / migration: none.
- Auth and validation: the new route reads only rows of the signed member; a limit of 30 rows; no values, so a member whose role lost money access sees no price.
- Why the page moves aside only from 1440 px: 26rem less at 1024 px leaves about 600 px for a page that believes it has a desktop, because the pages choose their layout by the window and not by their own width.
- Why no jobs for receiving and invoices: those flows come in Step 4; each adds its own job to the list.
- The panel's code stays out of the first download (`@defer`, as today).
- The flame is hidden while the panel is open because both stand in the same corner. To reverse: give `.hero-fab-container` an end offset of `--assistant-w`.
- Project checks: log query is a Done-when; folder maps in scope; app guide in scope; no new route in the router, no new collection.

## Out of Scope
- The steps while it works, changing fields on the card, the microphone and the answer buttons (plan 1059).
- Switching the decided actions on: each comes with its flow in Step 4.
- Opening the assistant in production (Step 5).

## Critical Questions
- none

## Execution Notes

- `node scripts/lib/builder-tests.mjs` list: app specs `ng test` in two batches -> exit 0, TOTAL 720 SUCCESS and 390 SUCCESS.
- Server specs of that list: `pnpm --dir server exec vitest run …` -> exit 0, 36 files, 736 tests passed.
- Script tests of that list: `node --test …` -> exit 0, pass 67, fail 0.
- The jobs against the eval cases are held by `server/test/operator-proposal-view.test.js`: a browser spec cannot read the eval files.
- e2e specs (A7) written, not run: no running app in the build folder. The three phone specs (1009-4, 1014-4, 1017-2) keep the flame.
- behaviour: "what was wasted this week" and "what is the next event" are not among the jobs, no eval case covers them; "what was the last event" stands instead. Reverse: add the eval cases and a row each in `STARTER_JOBS`.
- behaviour: [design] the new-conversation button stays in the panel header beside the clock; the mockup does not draw it. Reverse: drop the button.
- behaviour: the list's answer has one more optional field, `noUndo`, so a row can say it can never be taken back. Reverse: drop the field and its note.
- behaviour: the top bar button closes the panel at once; the close button and Escape fade it. Reverse: fade from the button too.
