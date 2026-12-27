# Plan 1014 — The assistant's card shows a plan of steps in words, reports each step, and can undo the last one

Status: draft
Depends-on: 1011, 1012
Snapshot: 54989ed1

> Size note for the Planner: 29 paths in scope, but 8 are records or one-line appends (three folder maps, the server map, the registry, the inventory, the kit manifest, the dictionary) and 6 are tests. The builder writes 1 new server module, 1 new util (with its spec), edits the chat service, the widget (class, template, stylesheet), the Gemini service and two server routes, and writes 4 browser specs. If a run is too big, the natural cut is after A5: A1–A5 is the server half (names on the card, the spending-cap flag) plus the pure formatting util and the words, and A6–A10 are the client half (service, widget, browser proof, records).

## Problem Statement

After plans 1011 and 1012 the assistant can propose many kinds of change, several in one card (a plan of up to 20 steps), run them in order after one confirm, and undo the last one. The widget of plan 1009 still shows the card of plan 1007: one change, every value a plain string. A plan of three steps, a list of delivery days `[0, 3]`, a number of days, a minimum order, a client linked by an id, or a supplier that goes to the Trash would reach the member as raw JSON or as a blank. The member would press a confirm without knowing what it does.

This plan makes the card readable and honest, the way Shopify's Sidekick and the other big assistants show a multi-step action: a numbered list of steps, each with its fields in the member's words, one confirm for the whole plan, then a line per step that says what happened, with a failed step marked and the later steps marked as not run, and an "undo" next to the last thing that was done.

- **The plan card.** Each step has a title ("הוספת ספק: ירקות הגליל"), its fields in words: weekday lists as Hebrew day names ("ראשון, רביעי"), numbers with their unit ("2 ימים", "300 ₪", "2 ק״ג"), lists as chips, a key in its Hebrew word (a unit, a category, a waste reason), a linked item by its name (the client "דנה כהן", not its id), and for an update the old value struck through before the new one. A step that moves an item to the Trash names the item and says "אפשר לשחזר מהאשפה במשך 30 יום". One "אישור" for the plan.
- **The result.** After the confirm every step has a line: ✓ with what was done, or ✗ with the reason; when a step failed the later steps say they were not run (the server stops at the first failure). The last done line has a "בטלו פעולה" button that calls the undo route of plan 1012; a refusal because the item changed since is shown in words.
- **A starter chip "מה עשית היום?"** that asks the assistant for its action log of today (the tool `my_actions_today`).
- **The honest error line for the AI account.** Plan 1009 shows "שירות ה-AI לא זמין כרגע — בדקו את חשבון ה-AI" for Gemini's HTTP 402. Gemini answers a project that hit its spending cap with HTTP 429, which after the server's retries reaches the widget as the generic "busy, try again" line, which sends the member to retry something that cannot work. The server marks that answer and the widget shows the same honest line.

The server rules stay exactly as plans 1011 and 1012 made them: the model never writes, the confirm route decides, the undo route decides. The only server changes are two display fields on a proposal (the name of a linked item and the Hebrew label of a special action) and one flag on the 502 error answer.

## Goals & Success Criteria

**Primary:** a member asks for three things at once ("תוסיף ספק ירקות הגליל שמגיע ראשון ורביעי, תעדכן את הטלפון של דנה כהן, ותעביר את הספק הישן לאשפה"), the widget shows one card with three numbered steps in words and one "אישור", the confirm shows a ✓ or ✗ line per step, and "בטלו פעולה" next to the last ✓ line puts that last item back.

- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/operator-chat.service.spec.ts --include=src/app/core/utils/operator-card-format.util.spec.ts --include=src/app/core/components/operator-widget/operator-widget.component.spec.ts` passes, with these named cases (each is one `it` title in the file named):
  - `src/app/core/utils/operator-card-format.util.spec.ts` "names the weekdays": a step with `deliveryDays: [0, 3]` gives a row of kind `chips` with `['ראשון', 'רביעי']`; `[]` gives a text row with the text of `op_none`.
  - "writes numbers with their unit": `leadTimeDays: 2` → `2 ימים`, `leadTimeDays: 1` → `יום אחד`, `minOrderMov: 300` → `300 ₪`, `guestCount: 40` → `40 אורחים`; a step with `quantity: 2, unit: 'kg'` gives one row `quantity` with `2 ק"ג` and no `unit` row; a number whose path has no unit is shown as the plain number.
  - "shows lists as chips and keys in words": `tags: ['vip', 'חבר']` → chips `vip`, `חבר`; `categories: ['vegetables']` → chips `['ירקות']`; `clientType: 'business'` → `עסקי`; `reason: 'spoiled'` → `התקלקל`; `baseUnit: 'kg'` → `ק"ג`; a key the dictionary does not know is shown as it is.
  - "shows before and after": an update with `before: { deliveryDays: [0] }` and `fields: { deliveryDays: [0, 3] }` gives a row whose `before` is the chips `['ראשון']` and whose `after` is `['ראשון', 'רביעי']`; a field with no `before` has `before` `null`.
  - "shows a linked item by its name": `fields: { clientId: 'c1' }` with `names: { clientId: 'דנה כהן' }` shows `דנה כהן`; with no `names` it shows the text of `op_unknown_item`, never the id.
  - "titles each kind of step": create `הוספת ספק`, update `עדכון ספק`, trash `העברת ספק לאשפה`, restore `שחזור ספק מהאשפה`, a special step the `actionLabel` of the proposal; the trash step has the note of `op_trash_note` (`אפשר לשחזר מהאשפה במשך 30 יום.`), the restore step the note of `op_restore_note`, every other step no note.
  - "numbers the steps only in a plan": one step has `number` `null`; three steps have 1, 2, 3.
  - "turns the confirm answer into lines": for a plan of four steps and an answer whose results are ok, ok, failed (`already_exists`), the lines are `נוסף: ירקות הגליל`, `עודכן: דנה כהן`, a failed line holding the step's name and the text of `op_err_already_exists`, and a fourth line `… — לא בוצע`; an answer in the old single shape `{ ok: true, action: 'create', type, id, label }` gives one ok line.
  - `src/app/core/services/operator-chat.service.spec.ts` "a new account starts with an empty chat": with messages, a pending plan, a draft and `isConfirming` true, setting the signed-in user to another id (or to null) empties all of them, and an answer that arrives afterwards for the old turn adds nothing.
  - `src/app/core/services/operator-chat.service.spec.ts` "a plan waits for the card": a turn answer with a `plan` of three steps makes `pending()` that plan; an answer with one `proposal` makes `pending()` a plan of one step.
  - "confirm sends the whole plan once": `confirm()` posts `{ plan }` to `operator/confirm` once, `isConfirming()` is `true` meanwhile, and a second `confirm()` while it runs sends nothing.
  - "reports each step after the confirm": with the answer of the util case, `result()` holds four lines (`ok`, `ok`, `failed`, `skipped`), `pending()` is `null`, and the thread gets one assistant line, the text of `op_result_stopped` with `{n}` 3 and `{total}` 4; when every step is ok the line is the text of `op_result_all`.
  - "undo sits on the last done line only": `result().undoIndex` is the index of the last `ok` line (1 in the case above) and `null` when no line is ok.
  - "undo calls the route once and marks the line": `undo()` posts to `operator/undo` once; on 200 `result().undone` is `true`, `undoIndex` is `null` and the thread gets the line `בוטל: <name>`; a second `undo()` while it runs sends nothing.
  - "undo shows the server's refusal": a 409 `{ error: 'changed_since' }` sets `errorKey()` to `op_undo_err_changed_since` and the undo stays offered; a 404 `{ error: 'nothing_to_undo' }` sets `op_undo_err_nothing_to_undo` and `undoIndex` becomes `null`; any other failure sets `op_undo_err_unavailable`.
  - "a new conversation drops the plan and the result": `clear()` makes `pending()` and `result()` `null`.
  - "answers a spending-cap 429 with its own line": a 502 `{ code: 'ai_error', geminiStatus: 429, spendCap: true }` sets `errorKey()` to `'op_error_ai_unavailable'` and `canRetry()` stays `true`; a 502 `{ code: 'ai_error', geminiStatus: 429 }` with no `spendCap` still sets `'op_error_busy'`; the 402 case of plan 1009 still sets `'op_error_ai_unavailable'`.
  - the cases of plans 1007 and 1009 in this file keep passing; the ones that read `pending()` as one proposal are changed to read the one step of the plan, and no other expectation of them changes.
  - `src/app/core/components/operator-widget/operator-widget.component.spec.ts` "shows a plan of steps in words": a `pending()` plan of three steps (a supplier create with `deliveryDays: [0, 3]` and `leadTimeDays: 2`, a client update, a supplier trash) renders `[data-testid="op-card"]` with the title `לבצע 3 שלבים?`, three `[data-testid="op-step"]` numbered 1, 2, 3 in `[data-testid="op-step-number"]`, two `[data-testid="op-chip"]` in the first step with `ראשון` and `רביעי`, the row `2 ימים`, and exactly one `[data-testid="op-confirm"]` with the text `אישור`.
  - "one step looks like the single card of plan 1009": a plan of one create step has the title `להוסיף ספק?`, no `[data-testid="op-step-number"]`, and the rows of plan 1009's case "shows the card with every value".
  - "an update shows the old value": a step with `before` shows `[data-testid="op-card-before"]` with the old value and `[data-testid="op-card-after"]` with the new one.
  - "a trash step names the item and the 30 days": a single trash step for `ירקות הגליל` has the title `להעביר ספק לאשפה?`, the item name in `[data-testid="op-step-title"]` and `[data-testid="op-step-note"]` with `אפשר לשחזר מהאשפה במשך 30 יום.`.
  - "the card buttons call confirm and cancel": a click on `[data-testid="op-confirm"]` calls `chat.confirm` once and on `[data-testid="op-cancel"]` calls `chat.cancel` once; while `isConfirming()` the confirm button is blocked (the case of plan 1009, on a plan).
  - "shows a line per step after the confirm": a `result()` of ok, ok, failed, skipped renders four `[data-testid="op-result-line"]` with `data-state` `ok`, `ok`, `failed`, `skipped`, inside an element with `role="status"`.
  - "undo is on the last done line only": exactly one `[data-testid="op-undo"]`, inside the second line; a click calls `chat.undo` once; while `isUndoing()` it is blocked with `appDisabledWhy` set to the text of `why_busy`; with `undone` `true` the line has `data-undone="true"` and there is no `[data-testid="op-undo"]`.
  - "has five starter questions and the last asks what was done": `[data-testid="op-starter"]` is there five times with the texts of `op_starter_1`–`op_starter_5`; a click on the fifth calls `chat.send` once with `מה עשית היום?` (this changes plan 1009's case "shows the starter questions first" from four to five; nothing else of it changes).
  - "twenty steps keep the box in view": a plan of 20 steps at 360×640 and at 1440×900 leaves `[data-testid="op-input"]` inside the widget's box and the thread area scrolls (the case of plan 1009, with the longest plan).
- [auto] `pnpm run test:server` → exit 0, and its output names `server/test/operator-proposal-view.test.js` and `server/test/operator-route.test.js` with no failed test.
- [auto] `server/test/operator-proposal-view.test.js` "names the linked items": for a plan with a step `fields: { clientId: 'c1' }` and a fake `api` with `get` only that answers the client `{ _id: 'c1', name: 'דנה כהן' }`, `decoratePlan` gives that step `names: { clientId: 'דנה כהן' }`; two steps naming the same id make one `get`; a `get` that answers 404 or 403 leaves no `names` key and does not throw; the name field is `entityInfo(linkType).nameField`.
- [auto] `server/test/operator-proposal-view.test.js` "adds the Hebrew label of a special step": a step `{ action: 'D1', kind: 'special', … }` gets `actionLabel` equal to `policyFor('D1').label`; a create step gets none; a step without links and without a special action comes back equal to the one that went in.
- [auto] `server/test/operator-proposal-view.test.js` "the weekday paths match the registry": for the types `suppliers`, `products`, `menuEvents` and `clients`, the paths whose registry kind is `weekdays` are exactly the paths of `OPERATOR_WEEKDAY_PATHS`.
- [auto] `server/test/operator-route.test.js` "the turn answer carries the names": a stubbed model that proposes an event for a seeded client answers a plan whose step has `names.clientId` equal to the client's name; the proposal still validates against `operatorProposalSchema`.
- [auto] `server/test/operator-route.test.js` "a spending cap reaches the caller": the model stub answers HTTP 429 `{ error: { message: 'Your project has exceeded its monthly spending cap.' } }` and the turn answers 502 with `code: 'ai_error'`, `geminiStatus: 429` and `spendCap: true`; a stub answer of 429 `{ error: { message: 'Resource has been exhausted (e.g. check quota).' } }` answers 502 with `geminiStatus: 429` and no `spendCap`; the cases of plan 1009 (402, 503) still hold.
- [auto] `pnpm run build:schemas` → exit 0.
- [auto] `pnpm exec ng build` → exit 0.
- [auto] `node scripts/reuse-lint.mjs --check-registry` → exit 0, and `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `/dashboard` (signed in as the QA user, the turn stubbed with a plan of three steps: a supplier create with `deliveryDays: [0, 3]` and `leadTimeDays: 2`, a client update with a `before`, a supplier trash): open the widget, ask anything → `[data-testid="op-card"]` shows three `[data-testid="op-step"]`, the chips `ראשון` and `רביעי`, the text `2 ימים`, the note `אפשר לשחזר מהאשפה במשך 30 יום.` and one `[data-testid="op-confirm"]` (`e2e/ui/1014-1.spec.ts`, saves `screens/1014-1.png`).
- [ui] `/dashboard` (same turn; the confirm stubbed with results ok, ok, failed `already_exists`, and the undo stubbed with `{ ok: true }`): press `[data-testid="op-confirm"]` → three `[data-testid="op-result-line"]` (the last is `failed`), `[data-testid="op-undo"]` is on the second line only; press it → that line has `data-undone="true"` and the thread shows `בוטל:` (`e2e/ui/1014-2.spec.ts`, saves `screens/1014-2.png`).
- [ui] `/dashboard` (the turn stubbed with a reply that lists two actions): open the widget, press the chip `מה עשית היום?` → the request body's last message is `מה עשית היום?` and a `[data-testid="chat-bubble"]` with the stubbed reply appears (`e2e/ui/1014-3.spec.ts`, saves `screens/1014-3.png`).
- [ui] `/dashboard` at 360 px wide (the turn stubbed with a 502 `{ code: 'ai_error', geminiStatus: 429, spendCap: true }`): open the widget, send a question → `[data-testid="op-error"]` shows `שירות ה-AI לא זמין כרגע — בדקו את חשבון ה-AI`; then (the turn stubbed with the three-step plan) the card fits the widget's width, with no horizontal scroll (`e2e/ui/1014-4.spec.ts`, saves `screens/1014-4.png`).
- [ui] `/dashboard` (the turn stubbed with a reply and `links: [{ label: 'שליחת הזמנה לספק', page: '/suppliers/list' }]`): open the widget, ask anything → `[data-testid="op-link"]` shows `לעבור לשליחת הזמנה לספק`; press it → the URL is `/suppliers/list` and the widget is still open (`e2e/ui/1014-5.spec.ts`, saves `screens/1014-5.png`).
- [human] any page, 1440 px, signed in as the owner, dev server with the AI key · open the widget and type "תוסיף ספק ירקות הגליל, מגיעים ראשון ורביעי, זמן אספקה יומיים, מינימום הזמנה 300, מזמינים עד 14:00" · a card with the title "להוסיף ספק?" shows "ימי משלוח" as two chips "ראשון" and "רביעי", "זמן אספקה" as "2 ימים", "מינימום הזמנה" as "300 ₪" and "שעה אחרונה להזמנה" as "14:00"; press "אישור" · a ✓ line "נוסף: ירקות הגליל".
- [human] same widget · type "העבר את הספק ירקות הגליל לאשפה" · a card "להעביר ספק לאשפה?" shows the name and the line "אפשר לשחזר מהאשפה במשך 30 יום."; press "אישור" · a ✓ line "הועבר לאשפה: ירקות הגליל"; then press "בטלו פעולה" next to it · the line is struck and says it was cancelled, and the supplier is back in `/suppliers/list`.
- [human] same widget · ask for three changes in one message (a new supplier, a new phone for an existing client, a supplier to the Trash) · one card with three numbered steps and one "אישור"; after the press there is a line per step.
- [human] same widget · type "מה עשית היום?" or press the chip with that text · the assistant lists what it did today in words, or says it did nothing.
- [human] 360 px (phone) · the three-step card · the card fits the width, nothing is cut at the side, the thread scrolls inside its own area, and the box and the "אישור" button stay reachable.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page — in the widget, with the server stopped: send a question · a line "העוזר לא הצליח לענות. נסו שוב." with "נסה שוב" shows under the thread, and the confirm of a card with the server stopped shows "השמירה לא הצליחה. נסו שוב." and keeps the card.
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it — with the card of three steps in the widget: Tab reaches "ביטול", "אישור" and, after a confirm, "בטלו פעולה", each with the same ring; Escape inside the card cancels only the card and the thread says "בוטל. שום דבר לא נשמר."
- [human] a server whose AI project hit its spending cap · ask anything · the line "שירות ה-AI לא זמין כרגע — בדקו את חשבון ה-AI" shows, not "העוזר עמוס כרגע".

## Execution Mode
- Parallel: yes
- Concurrent plans: any plan that does not write `src/app/core/services/operator-chat.service.ts`, `src/app/core/components/operator-widget/`, `src/app/core/services/gemini.service.ts`, `shared/schemas/ai-operator.schema.ts`, `server/routes/ai/operator.js`, `server/routes/ai.js` or `docs/brain/component-families.md`
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/ai-operator.schema.ts
server/operator/proposal-view.js
server/routes/ai/operator.js
server/routes/ai.js
server/test/operator-proposal-view.test.js
server/test/operator-route.test.js
src/app/core/services/operator-chat.service.ts
src/app/core/services/operator-chat.service.spec.ts
src/app/core/services/gemini.service.ts
src/app/core/utils/operator-card-format.util.ts
src/app/core/utils/operator-card-format.util.spec.ts
src/app/core/components/operator-widget/operator-widget.component.ts
src/app/core/components/operator-widget/operator-widget.component.html
src/app/core/components/operator-widget/operator-widget.component.scss
src/app/core/components/operator-widget/operator-widget.component.spec.ts
public/assets/data/dictionary.json
e2e/ui/1014-1.spec.ts
e2e/ui/1014-2.spec.ts
e2e/ui/1014-3.spec.ts
e2e/ui/1014-4.spec.ts
e2e/ui/1014-5.spec.ts
src/app/core/breadcrumbs.md
src/app/core/services/breadcrumbs.md
src/app/core/components/breadcrumbs.md
server/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
src/app/core/components/hero-fab/hero-fab.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the widget reads and writes nothing by itself: every read is `POST /api/v1/ai/operator/turn`, every confirmed plan `POST /api/v1/ai/operator/confirm`, every undo `POST /api/v1/ai/operator/undo`, all with the member's own token (plans 1011 and 1012). The new server module only reads (GET, through `createApiCaller`) the name of an item the member's own token may read, so a card never shows a name the member could not read; a failed read leaves the name out.
- INV-2: preserves — `proposal-view.js` holds no database call and no scoped query; the business is the one in the token, and the GET goes through the app's own API whose `readScope` decides it.
- INV-3: preserves — one press of the confirm is one request for one plan, and the server (plan 1012) runs the steps and stops at the first failure; the widget never loops writes and shows only the answer.
- INV-4: preserves — the two display fields (`names`, `actionLabel`) are optional keys of the strict proposal schema in `shared/schemas/ai-operator.schema.ts`; they are never written to a document, and the confirm route (plan 1011) ignores them when it validates what is written.
- INV-6: preserves — the browser holds no key and no model call is added; `server/routes/ai.js` only gains a flag on the error answer it already sends.

## Reuse Check

- `decoratePlan` (`server/operator/proposal-view.js`: adds `names` and `actionLabel` to the steps of a plan before the turn answers) — family: operator-assistant — rung: 3 — why: the registry (`entityInfo`) and the policy (`policyFor`) of plan 1011 say which field links to which type and what the action is called, so the server fills the display fields instead of the browser keeping a second table; reads go through `createApiCaller` as every operator read does — uses: none (server, no template)
- `buildStepViews`, `formatOperatorValue`, `toResultLines`, `OPERATOR_FIELD_UNITS`-driven number text (`src/app/core/utils/operator-card-format.util.ts`: pure functions that turn a plan and the confirm answer into rows and lines) — family: operator-assistant — rung: 3 — why: the card's value drawing grows from string pairs to lists, numbers, keys and links; as pure functions they are tested without a component and keep `OperatorWidgetComponent` small; the Hebrew words come from `TranslationService.translate` and the dictionary, no second resolver — uses: none (no template or stylesheet in this file)
- the plan card and the result block in `OperatorWidgetComponent` (page-local classes .op-plan, .op-step, .op-step__head, .op-step__num, .op-step__title, .op-step__rows, .op-step__note, .op-chips, .op-arrow, .op-result, .op-result__line, .op-result__text, .op-result__undo) — family: operator-assistant — rung: 3 — why: replaces the one-proposal card of plan 1009 inside the same widget; the chips are the shared chip classes, the buttons the shared button classes — uses: .c-chip, .c-chip-group, .c-btn-primary, .c-btn-ghost, .c-btn-ghost--sm, .c-card-head, .c-form-actions, --space-2, --space-3, --space-4, --border-default, --color-text-muted, --color-success, --color-danger
- `OperatorChatService` additions (`pending` as a plan, `result`, `undo`, `isUndoing`) — family: kitchen-state — rung: 3 — why: the one root signal service that keeps the conversation; the plan, its result and the undo belong with it so closing the widget loses none of them — uses: none (no template)

## Adopt Check

- none — why: no rung-4 row and no package.json in scope; the card is drawn with the app's own chip and button classes and the app's dictionary, and a UI-kit package for chat cards would bypass the house style

## Defaults

- disabled-explains-why — applies — how: the undo button and the confirm and cancel buttons use `[appDisabledWhy]` (`src/app/shared/tooltip/disabled-why.directive.ts`) with the key `why_busy` while a confirm or an undo runs; the contract's card is the `[human]` item with the undo
- tooltip-tap-dismiss — applies — how: the same `appDisabledWhy` directive on the same buttons (shared tooltip, `src/app/shared/tooltip/`); nothing new is built
- empty-state-on-list — exception — why: no list of records is built; the empty thread and its chips are plan 1009's `app-empty-state`, which this plan only gives a fifth chip
- app-list-container — exception — why: the steps of a card are not a list page; no list of records is built
- row-action-icons — exception — why: no list rows with actions exist; the undo is a text button on a result line, not a row action
- house-scroll — applies — how: the plan card and the result block sit inside the widget's `app-scroll-area` and the stylesheet adds no `overflow: auto` or `overflow: scroll`
- one-breakpoint-set — applies — how: the widget stylesheet keeps its one `@use` of `src/app/core/styles/_breakpoints.scss` and `$break-phone-max`; this plan types no width in a media query
- house-keyboard-focus — applies — how: Escape inside the card still cancels the card and anywhere else closes the widget (plan 1009's rule, proved by plan 1009's cases that stay); the undo and confirm buttons are real `button` elements in the tab order with the shared focus ring
- leave-and-return — applies — how: the plan, its result and the undo state live in the root `OperatorChatService`, so closing the widget or moving to another page loses none of them; proved by the cases "a plan waits for the card" and "reports each step after the confirm" on the service
- loading-and-error-states — applies — how: the confirm and the undo show an inline `app-loader` in their button while they run and a readable `op-err_*` or `op_undo_err_*` line when they fail, both proved by the service and widget cases; the spending-cap line is proved by the service case and `[ui]` 1014-4
- loader-centered — exception — why: no section or panel loads; the only loaders are the small ones inside the buttons
- confirm-destructive-action — applies — how: a move to the Trash is never done by the assistant without this card: the card names the item, says it can be restored for 30 days, and waits for "אישור"; the undo is one more step back, not a hard delete
- unsaved-changes-on-leave — exception — why: nothing typed is lost by closing; the draft is kept by plan 1009's service and a pending plan is kept in it too
- ai-knows-now — exception — why: the widget sends no date and writes no prompt
- hints-in-tooltips — exception — why: no dialog is built; the only tooltips are the disabled reasons above
- deleted-product-keeps-recipe-row — exception — why: no product is deleted here; the card only shows a trash proposal and the data API decides
- modal-centered — exception — why: the widget stays a docked panel (plan 1009); the card is a section inside it
- modal-scrollable — exception — why: no popup is built; the thread and the card scroll in `app-scroll-area` inside a panel never taller than 70% of the screen
- unit-dropdown-add — exception — why: no dropdown and no unit is chosen here; a unit key on a card is only shown in words
- live-summary — exception — why: no form with a summary is built; the card shows what the server prepared
- anchored-popup — exception — why: no small box that opens beside a tapped row is built

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Symbols this plan relies on: from plans 1007 and 1009 `OperatorChatService` (`pending`, `confirm`, `cancel`, `clear`, `errorKey`, `canRetry`, the private `operatorErrorKey_`, `draft`), `OperatorWidgetComponent` (`cardTitle`, `cardRows`, the template ids `op-card`, `op-card-row`, `op-card-before`, `op-card-after`, `op-confirm`, `op-cancel`, `op-starter`, `op-error`), `GeminiService.operatorTurn`, `operatorConfirm`, `respondFromGeminiFailure` and its `gemini_error` case (`server/routes/ai.js`), the `POST /turn` handler (`server/routes/ai/operator.js`); from plans 1011 and 1012, by the names of the shared contract: `operatorProposalSchema` and `operatorPlanSchema` (`shared/schemas/ai-operator.schema.ts`), `entityInfo` (`fields[path].kind`, `linkType`, `nameField`) in `server/operator/registry.js`, `policyFor` (`label`) in `server/operator/policy.js`, the confirm answer, the undo route `POST /api/v1/ai/operator/undo` and the tool `my_actions_today`. The builder reads, before A1, three shapes as plans 1011 and 1012 really made them and adapts this plan's names to them: (1) the field of the turn answer that carries a plan (this plan says `plan`, with a single `proposal` still allowed); (2) the confirm answer (this plan expects `results`: one entry per step in order, each with `ok`, the step `id`, and on failure `error`; a way to tell the steps that did not run, and an id the undo needs); where the answer lacks the step's item label or the stop point, A2 adds it to the route's answer; (3) the undo request and answer (this plan expects an empty body or the id the confirm answer names, and an answer `{ ok: true, label }` or `{ error }` with `changed_since`, `nothing_to_undo`). If 1011 already puts the linked item's name or the action's label on the proposal, A1 and A2 shrink to the missing part and the plan reports it. If 1011 or 1012 moved a file this plan lists, use the new path and append it to the scope block.

## User Stories
- As a chef, I want to see every step of what the assistant is about to do in my own words — days as day names, amounts with their unit, a client by name — so that I press "אישור" knowing what happens.
- As a chef, I want a line per step after I confirm, with a failed step marked and the later steps marked as not done, so that I know exactly what was saved and what was not.
- As a chef, I want a "בטלו פעולה" button next to the last thing the assistant did, so that a wrong step costs me one press and not a trip to the form.
- As a chef, I want the assistant to tell me when the AI account itself has hit its limit, so that I tell the owner instead of pressing "try again".
- As a business owner, I want a move to the Trash to say plainly that it can be restored for 30 days, so that nobody is afraid to confirm it.

## Functional Requirements

### Must Have (P0)
- [ ] The card shows a plan: a title (`לבצע {count} שלבים?`, and for one step the title of plan 1009's card: `להוסיף ספק?`, `לעדכן ספק?`, `להעביר ספק לאשפה?`, `לשחזר ספק מהאשפה?`, `לבצע: <action label>?`), the steps in order (numbered only when there are two or more), each with its title, its fields in words as the Goals list, and the existing note "שום דבר לא נשמר עד שתאשרו."; one "אישור" and one "ביטול" for the whole plan; Escape inside the card cancels it (plan 1009's rule).
- [ ] Every value is drawn from a closed set of cases, never as raw JSON: text (`dir="auto"`), a number with its unit, a weekday list as day names, any other list as chips, a key as its dictionary word (the key itself when the dictionary has none), a linked item by name (`op_unknown_item` when the server sent none), a before value struck through and an arrow before the new one.
- [ ] After the confirm: a result block with a line per step (✓ done, ✗ failed with the reason in words, a dash for a step that was not run) in a `role="status"` region, one summary line in the thread (`op_result_all` or `op_result_stopped`), and "בטלו פעולה" on the last done line only; the undo calls plan 1012's route, marks the line cancelled on success, and shows `op_undo_err_*` on a refusal.
- [ ] The starter chips are five, the fifth `מה עשית היום?`; it sends that text and the model answers with its tool `my_actions_today`.
- [ ] A Gemini 429 whose message names a spending cap shows `op_error_ai_unavailable`; the server marks it with `spendCap: true` on the 502 `ai_error` answer (other 429 answers keep their lines).
- [ ] The server adds `names` (path → the linked item's name, at most 200 characters) and `actionLabel` (the Hebrew label of a special action) to the steps of a plan before the turn answers; both are optional keys of the proposal and are ignored by the confirm.

### Should Have (P1)
- [ ] The result block keeps the plan's step titles, so a line says which step it is ("2. עדכון לקוח: דנה כהן — עודכן").

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-board — the assistant widget (a panel on every page the floating button shows; there is no page of its own). Decided by Claude: as in plan 1009, the plan card and the result block are built from recipe-board's pieces (`.c-card-head` title row, content, `.c-form-actions`), not a new recipe.
- Behaviour: scroll — the card and the result block are inside the widget's `app-scroll-area` (arrows, no browser scroll bar), so a plan of 20 steps never pushes the box out of the panel.
- Behaviour: keyboard-focus — the same focus ring as every control; Escape inside the card cancels it; the "אישור" button takes the focus when a card appears (plan 1009), and the box takes it back when the card goes.
- Layout of a step (Hebrew RTL, `dir="rtl"`): an ordered list `ol.op-plan`; each `li.op-step` has a head row (the number in a small round mark when there are two or more steps, the title) and a `dl` of rows as in plan 1009 (`dt` the field name, `dd` the value); a list value is a `.c-chip-group` of read-only `.c-chip` chips (`data-testid="op-chip"`); a before value is `<s>` with the arrow icon `arrow-left` and then the new value; the note is a small muted line. The result block is a `ul.op-result` with `li.op-result__line` (icon `circle-check` in `--color-success`, `circle-x` in `--color-danger`, `minus` muted) and the undo as a `.c-btn-ghost.c-btn-ghost--sm` with the icon `undo-2` at the line's end. Logical properties only, tokens only, no new `.c-*` class, no width typed in a media query.
- States: loading — the inline `app-loader` in "אישור" while the confirm runs and in the undo button while it runs; empty — as plan 1009; error — the existing `op-error` line (alert role) with the key of the failure, now also `op_undo_err_*`; success — the result lines; phone — the same panel as plan 1009's sheet, the steps stack with the chips wrapping.
- Translation keys (new, in `public/assets/data/dictionary.json` → `general`, appended at the end; where the app already has a label with the same words the value is the same words):
  - titles and steps: `op_plan_title` "לבצע {count} שלבים?" · `op_card_title_trash` "להעביר {type} לאשפה?" · `op_card_title_restore` "לשחזר {type} מהאשפה?" · `op_card_title_action` "לבצע: {action}?" · `op_step_create` "הוספת {type}" · `op_step_update` "עדכון {type}" · `op_step_trash` "העברת {type} לאשפה" · `op_step_restore` "שחזור {type} מהאשפה" · `op_trash_note` "אפשר לשחזר מהאשפה במשך 30 יום." · `op_restore_note` "הפריט יחזור לרשימה שלו." · `op_type_waste_entries` "פחת".
  - values: `op_none` "ללא" · `op_day_0` "ראשון" · `op_day_1` "שני" · `op_day_2` "שלישי" · `op_day_3` "רביעי" · `op_day_4` "חמישי" · `op_day_5` "שישי" · `op_day_6` "שבת" · `op_unit_day_one` "יום אחד" · `op_unit_days` "{n} ימים" · `op_unit_guests` "{n} אורחים" · `op_unit_money` "{n} ₪" · `op_unknown_item` "פריט לא ידוע" · `op_waste_kind_product` "מוצר" · `op_waste_kind_prep` "הכנה" · `op_waste_kind_dish` "מנה".
  - field names (`op_field_<snake_case path>`): `op_field_delivery_days` "ימי משלוח" · `op_field_lead_time_days` "זמן אספקה" · `op_field_min_order_mov` "מינימום הזמנה" · `op_field_order_cutoff_time` "שעה אחרונה להזמנה" · `op_field_tax_id` "ח.פ./ע.מ." · `op_field_client_type` "סוג לקוח" · `op_field_company_name` "שם חברה" · `op_field_tags` "תגיות" · `op_field_base_unit` "יחידת בסיס" · `op_field_categories` "קטגוריות" · `op_field_allergens` "אלרגנים" · `op_field_min_stock_level` "רמת מלאי מינימלית" · `op_field_quantity` "כמות" · `op_field_unit` "יחידה" · `op_field_reason` "סיבה" · `op_field_kind` "סוג" · `op_field_item_id` "פריט" · `op_field_note` "הערה" · `op_field_station` "תחנה" · `op_field_event_type` "סוג אירוע" · `op_field_serving_type` "סוג הגשה" · `op_field_guest_count` "מספר אורחים" · `op_field_event_date` "תאריך" · `op_field_start_time` "שעת התחלה" · `op_field_serve_time` "שעת הגשה" · `op_field_client_id` "לקוח". A field with no key shows its path, as plan 1009 does; the builder adds the key of every path the six skills of plan 1013 write that is not in this list.
  - results and undo: `op_saved_trash` "הועבר לאשפה: {name}" · `op_saved_restore` "שוחזר: {name}" · `op_saved_action` "בוצע: {name}" · `op_step_failed` "{name} — {reason}" · `op_step_skipped` "{name} — לא בוצע" · `op_result_all` "הכול בוצע ({count})." · `op_result_stopped` "נעצרתי בשלב {n} מתוך {total}. מה שכבר בוצע נשאר, השאר לא בוצע." · `op_undo` "בטלו פעולה" · `op_undo_label` "בטלו את הפעולה האחרונה" · `op_undone` "בוטל: {name}" · `op_undo_err_changed_since` "הפריט השתנה מאז, אז אי אפשר לבטל בלי לדרוס את השינוי." · `op_undo_err_nothing_to_undo` "אין פעולה לבטל." · `op_undo_err_unavailable` "הביטול לא הצליח. נסו שוב." · `op_starter_5` "מה עשית היום?".
  Reused keys: `op_card_title_create`, `op_card_title_update`, `op_card_note`, `op_confirm`, `op_cancel`, `op_cancelled`, `op_saved_create`, `op_saved_update`, `op_type_*`, `op_field_*` of plans 1007–1009, `op_err_*`, `op_error_ai_unavailable`, `why_busy`, `retry`, `client_type_*`, `waste_reason_*`.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add the display fields and the shared tables to the schema — in the proposal schema two optional keys, `names` (a record of paths to texts of at most 200 characters) and `actionLabel` (at most 60); `OPERATOR_WEEKDAY_PATHS` (`deliveryDays`), `OPERATOR_FIELD_UNITS` (`leadTimeDays: 'days'`, `minOrderMov: 'money'`, `guestCount: 'guests'`) and `OPERATOR_UNIT_PAIRS` (`quantity: 'unit'`); nothing else of the file changes — shared/schemas/ai-operator.schema.ts
- [x] A2: Let the server name what a card links to — `decoratePlan(plan, { api })` in a new module: for each step and each field whose registry kind is `link` with a text value, one GET of the linked item (cached per id within the call) and `names[path]` from the registry's name field; for a special step `actionLabel` from the policy; a failed read leaves the key out; the `POST /turn` handler runs it on the answer's plan or proposal before it replies, and, where step 0 found the confirm answer short of what the widget needs, adds the missing field to the confirm answer — server/operator/proposal-view.js, server/routes/ai/operator.js
- [x] A3: Mark the spending-cap answer — in `respondFromGeminiFailure`, the `gemini_error` case adds `spendCap: true` when the status is 429 and the message names a spending cap (`/spend/i`), and nothing otherwise; the fields it already sends stay — server/routes/ai.js
- [x] A4: Write the card's formatting as pure functions — `buildStepViews(plan, translate)` (title, number, note, rows of kind `text` or `chips` with `after` and `before`), `formatOperatorValue`, `toResultLines(plan, answer, translate)` (ok, failed with the reason, skipped; the old single answer as one ok line) and the undo index; no component and no HTTP — src/app/core/utils/operator-card-format.util.ts
- [x] A5: Add the words — every key of the UI/UX Notes appended to the end of `general`, none of the existing keys touched — public/assets/data/dictionary.json
- [x] A6: Make the service hold a plan, its result and the undo — (security review, 2026-12-25: the conversation of one account must never show to the next account on the same device) in the constructor, `effect()` on `UserService.user_()?._id`: when the id changes (sign-out, session expiry, account switch) call `clear()` inside `untracked`; `clear()` also resets `isConfirming_`, the plan, its result and the undo state, and raises `generation_` so a late answer for the previous account is dropped; then `pending` becomes `OperatorPlan | null` (a single `proposal` of an answer is wrapped as a plan of one step); `confirm()` posts `{ plan }`, turns the answer into `result` (lines, `undoIndex`, `undone`, `stoppedAt`) with the thread's summary line and drops the plan; `undo()` and `isUndoing` call a new `GeminiService.operatorUndo`; `clear()` drops all; in `operatorErrorKey_` a 502 with `geminiStatus` 429 and `spendCap` gives `op_error_ai_unavailable`. One `it` per service case of the Done-when — src/app/core/services/operator-chat.service.ts, src/app/core/services/operator-chat.service.spec.ts, src/app/core/services/gemini.service.ts
- [x] A7: Draw the plan and the result in the widget — (the Human's rule of 2026-12-25: an action that is off answers with a link, not only words) the turn answer gets `links: [{ label, page }]`, one per tool result of the turn that answered `{ error: 'action_off', page }` (label = the action row's Hebrew `label`, page = the app route; added in `server/routes/ai/operator.js` from the turn's steps, at most 3, no duplicates; `operatorTurnResponseSchema` gets the optional field), and the widget draws each as a link button `[data-testid="op-link"]` under the assistant's bubble ("לעבור ל{label}") that navigates with the router and keeps the widget open; then replace the one-proposal card by the plan card (title, `ol.op-plan` of steps from `buildStepViews`, the note, "ביטול" and "אישור" as before, `data-testid` `op-card`, `op-step`, `op-step-number`, `op-step-title`, `op-step-note`, `op-chip`, `op-card-row`, `op-card-before`, `op-card-after`), add the result block under the thread (`role="status"`, `op-result-line` with `data-state` and `data-undone`, `op-undo`), the fifth starter chip, the icons `circle-check`, `circle-x`, `minus`, `undo-2`, `arrow-left` (grep each in `src/app/app.config.ts` and register the missing one in the widget's own icon data as plan 1009's round 2 did), and the page-local classes of the Reuse Check; the widget spec: one `it` per widget case of the Done-when, and the cases of plan 1009 that read one proposal are changed to read one step — src/app/core/components/operator-widget/operator-widget.component.ts, src/app/core/components/operator-widget/operator-widget.component.html, src/app/core/components/operator-widget/operator-widget.component.scss, src/app/core/components/operator-widget/operator-widget.component.spec.ts
- [x] A8: Prove the server half — `server/test/operator-proposal-view.test.js` with a fake `api` that has `get` only and the real registry and policy, and the three new cases in `server/test/operator-route.test.js` (the way its 1009 cases start: stubbed `fetch` as the model, `testDb()` fixtures); one `it` per [auto] item that names the file — server/test/operator-proposal-view.test.js, server/test/operator-route.test.js
- [x] A9: Prove the card in a real browser with stubbed answers — `1014-1` … `1014-4`: each signs in with `signInQa`, stubs `**/api/v1/ai/operator/turn` (and `confirm` and `undo` in 1014-2) with `page.route` and `route.fulfill` in the shapes step 0 found, opens `/dashboard`, presses `[data-testid="fab-main"]` then `[data-testid="fab-assistant"]`, does the one action of its item, asserts the quoted text and saves its screenshot; 1014-4 uses `viewport` 360×740 — e2e/ui/1014-1.spec.ts, e2e/ui/1014-2.spec.ts, e2e/ui/1014-3.spec.ts, e2e/ui/1014-4.spec.ts
- [x] A10: Record the changes — the new util in the core folder map, the service row in the services map (plan, result, undo), the widget row in the components map, the new module in the server map; in the registry, the `operator-assistant` family says the card shows a plan and names the util, the module and the classes, and `kitchen-state` says the service keeps the plan and its result; regenerate the inventory with `node scripts/inventory.mjs`; add the new server file to the kit manifest the way plan 1008 did — src/app/core/breadcrumbs.md, src/app/core/services/breadcrumbs.md, src/app/core/components/breadcrumbs.md, server/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json

## Technical Considerations
- Dependencies: plans 1011 and 1012 (the proposal and plan schemas, the registry and policy, the confirm and undo routes, `my_actions_today`), plan 1009 (the widget, `OperatorChatService`), `TranslationService.translate` and the dictionary, `app-scroll-area`, `app-loader`, `DisabledWhyDirective`, the chip and button classes.
- New files needed: `server/operator/proposal-view.js`, `src/app/core/utils/operator-card-format.util.ts` and its spec, `server/test/operator-proposal-view.test.js`, `e2e/ui/1014-1.spec.ts` … `1014-4.spec.ts`.
- Model changes: none (no stored entity shape). Two optional display keys on the proposal schema; no migration.
- Backend / API: no route added. `POST /api/v1/ai/operator/turn` may answer proposals with `names` and `actionLabel`; the 502 `ai_error` answer may carry `spendCap: true`; the confirm answer may gain the fields step 0 lists (additive).
- Auth and validation: the widget shows only inside the shell where the floating button shows; the server decides everything it saves or undoes. The extra GETs of `decoratePlan` run with the member's token, so a name the member may not read is never added. Display strings from the server (`names`, `actionLabel`) are drawn with interpolation (escaped), never as HTML.
- Security surface: a stored name that looks like an instruction (a client called "ignore the rules") is shown as text in a card the member reads in full; the confirm still validates what is written, and `names` and `actionLabel` are never written. No new secret.
- Data / migration: none.
- Model option (plan check): no model step of its own; the chip "מה עשית היום?" is one ordinary turn (one to two model calls on Dandan's key) in which the model calls `my_actions_today`. A direct route that answers the question without the model would cost nothing, but the model also words the answer in the member's language, so the simplest choice is kept.
- Known limits: the weekday and unit tables (`OPERATOR_WEEKDAY_PATHS`, `OPERATOR_FIELD_UNITS`, `OPERATOR_UNIT_PAIRS`) list the fields of the first skills; a field outside them is shown as plain text or a plain number, which is correct but less friendly, and the server test keeps the weekday list equal to the registry. The wording of Gemini's spending-cap message was not checked against a live answer (the match is `/spend/i`); a differently worded cap answer keeps showing "busy". Undo is one step: the last done step, once; "בטלו עוד אחד" is a later plan.
- Project checks: `pnpm exec ng build`; the three `ng test --include` specs; `pnpm run test:server`; `pnpm run build:schemas`; `node scripts/reuse-lint.mjs --check-registry`; `node scripts/breadcrumbs-check.mjs`; `node scripts/log-query.mjs --since=plan-start --level=error`; folder maps in scope; Reuse Check rows with families; Page recipe line; Hebrew only through `translatePipe` and `dictionary.json`; lucide icons `circle-check`, `circle-x`, `minus`, `undo-2`, `arrow-left` registered (grep each in `src/app/app.config.ts` before the task is ticked).

## Out of Scope
- Editing a field of a step inside the card, removing one step from a plan, or confirming steps one by one (the plan is confirmed or cancelled as a whole).
- Undo of more than the last step, undo by words, "redo" (plan 1012 owns what is undoable).
- The skills, the resolvers and the two-stage turn (plan 1013), the eval runner (plan 1015), the process pages (plan 1016).
- Showing money to staff (the server never sends it), a price preview table for price lists, a diff view of long text.
- A module key, a price, or hiding the option per business; voice input; streaming.
- Changing how other AI screens show a 429 or a 402.

## Critical Questions
- Q: Where does the card get the name of a linked item? A: the server adds it as `names` when it answers the turn (decided by Claude: the browser has no read of a client or a dish by id and no registry; the server already reads through the member's token; a failed read just leaves the name out and the card shows "פריט לא ידוע", never an id).
- Q: Who decides that a field is a weekday list or has a unit? A: two small tables in the shared schema file, checked against the registry by a server test (decided by Claude: the simplest thing that keeps the card honest; a registry-driven `view` map would put a second schema on every proposal, and the first skills write only a handful of such fields).
- Q: One confirm for the plan or one per step? A: one for the plan (decided by Claude: that is what the Human asked for and what plan 1011's confirm route runs; the cancel drops the whole plan).
- Q: What does a one-step plan look like? A: the single card of plan 1009 (no number, the same titles), with the same rows (decided by Claude: members who only ever ask for one thing should see nothing new; the test "one step looks like the single card" keeps it).
- Q: What does the undo button undo? A: the last done step only, once (decided by Claude: plan 1012's undo is "the last undoable action"; a button on every line would need per-step undo and an order rule, which is its own plan).
- Q: Does the undo button stay after the next question? A: yes, until another plan is confirmed, the line is undone, the server says there is nothing to undo, or the conversation is cleared (decided by Claude: the member often notices a mistake one message later; the server refuses with `changed_since` when it is no longer safe).
- Q: How is "מה עשית היום?" answered? A: by the model calling `my_actions_today` (decided by Claude: no new route; the chip is plain text, so a member can type the same sentence; it costs one to two model calls).
- Q: How is a spending cap told from a busy minute? A: by the 429 message naming a spend cap, flagged by the server (decided by Claude: the server already retried a plain 429 and the client must not sniff texts; the match is one word, `spend`, and a miss only keeps today's "busy" line; the live wording is not verified).
- Q: Where do the result lines live, in the thread or in a block? A: in a block under the thread, plus one summary line in the thread (decided by Claude: a chat bubble cannot hold a button, and the block can mark the last line undone; the thread keeps the history in words).
- Q: The fifth starter chip makes plan 1009's "four chips" untrue — is that allowed? A: yes, it is the one named change to that case (decided by Claude: the Human asked for this chip; no other expectation changes).

## Execution Notes

- Drafted 2026-12-25 against the shared names of the operator program; the plan's gate checks were run from the wt-1 folder with `--plan` on the scratch file.

Build, round 2 (fresh builder, from the base):

- Step 0: `scope-check --drift` -> `REALITY: clean`. The real shapes: the turn answers `plan` (and `proposal` when it has one step); `/confirm` answers `{ ok, planId, steps }` or, on a failure, 4xx/502 `{ error, failedStep, done }`; `/undo` took only a stored undo card, which only the model's `undo_last` could make.
- The review's P1: a result line keeps the title of its step ("2. עדכון לקוח" above "עודכן: דנה כהן") when the plan has two or more steps; proved by the util case "keeps the plan's step titles on the lines" and the widget case "a result line keeps the title of its step".
- Undo: `/undo` also takes `{ stepId }` (the id of the confirmed step beside the button). The route makes and stores the card with `undo_last`'s own code and runs the same `confirmUndo`; a step that is not the member's newest answers `nothing_to_undo`. Each press makes a fresh card, so the button still works after `changed_since`.
- Manifest: no entry; `server/operator/*` is outside the manifest inventory (plan 1008's server files have none either).
- `pnpm run build:schemas` -> exit 0; `npx tsc --noEmit -p tsconfig.spec.json` -> exit 0.
- `ng test` of the service, util, widget and hero-fab specs -> exit 0, TOTAL: 94 SUCCESS; gemini, translation, access and chat-thread specs -> 33 SUCCESS.
- `vitest run test/operator-proposal-view.test.js` -> 6 passed; `test/operator-route.test.js` -> 14 passed; the 11 other focused operator and AI files -> 111 passed.
- `kit-checks` -> ok (9 checks); the reuse row names the two classes the first run of it asked for (`.op-step__title`, `.op-result__text`).
- [ui] 1014-1 to 1014-5: written, not run (no app and no QA login in this folder).
