# Plan 1007 — The operator assistant gets a chat page, with a confirm card for changes it proposes

Status: draft
Depends-on: 1006
Snapshot: ba27db6eefba28ed57b1546c632e6bde2094ac47

> Size note for the Planner: 17 files in scope, but 8 of them are one-line appends or generated lists (route, dictionary, style-check map, two folder maps, two registry files, one inventory). The builder writes 9 real files. If one builder run is too much, cut after A5: A1–A5 is the working page, A6–A8 are the route, the browser proof and the records.

## Problem Statement

Plan 1006 gave the server an assistant that reads the kitchen's data, but nobody can talk to it: there is no screen. A chef who wants to ask "do I have tomatoes?" in plain words has nowhere to type.

This plan is step 2 of 3. It adds one page, `/assistant`: a thread of messages, a box to type in, a send button, the waiting and failure states, the "switch model" button every AI screen already has, and a **confirm card**. The card is for step 3 (plan 1008): when the server answers a turn with a proposed change, the page shows exactly what would be saved and two buttons, and nothing is saved until the member presses the confirm button. The proposal and confirm shapes are defined here, so 1008 builds the server to a contract that already has a screen. Before plan 1008 lands, the server never sends a proposal, so the card never shows outside tests.

No link to the page is added yet (see Critical Questions): the page is reached by its address `/assistant`. The conversation lives in the browser's memory only; nothing is stored on the server.

## Goals & Success Criteria

**Primary:** a signed-in member opens `/assistant`, types a question in Hebrew, presses Enter, sees the answer from `POST /api/v1/ai/operator/turn` in the thread, and, when the answer carries a proposed change, sees a card with every value that would be written and presses "אישור" or "ביטול".

- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/operator-chat.service.spec.ts --include=src/app/pages/assistant/assistant.page.spec.ts` passes, with these named cases (each is one `it` title in the file named):
  - `src/app/core/services/operator-chat.service.spec.ts` "sends the history and shows the reply": after `send('יש לי עגבניות?')` the request to `/api/v1/ai/operator/turn` has the body `{ messages: [{ role: 'user', text: 'יש לי עגבניות?' }] }`, and `messages()` then holds the user line and the reply, in that order.
  - "keeps at most 40 messages and starts with a user line": with 45 earlier messages whose oldest are assistant lines, the body holds 40 or fewer messages and `messages[0].role` is `'user'`.
  - "sends the model the user switched to": after a 429 `{ error: 'model_exhausted', model: 'a', nextModel: 'b' }` and `GeminiService.acceptModelSwitch()`, the next body has `model: 'b'`.
  - "a failed turn keeps the question and retry sends it once": a 500 sets `errorKey()` to `'op_error_generic'`; `retry()` sends the same history, and `messages()` holds the user line once.
  - "answers 404 as not switched on": a 404 sets `isUnavailable()` to `true` and `errorKey()` to `'op_error_unavailable'`.
  - "offers the model switch": the 429 above sets `errorKey()` to `'ai_model_exhausted_prompt'` and `GeminiService.modelSwitch()` to `{ from: 'a', to: 'b' }`.
  - "a proposal waits for the card": a reply with `proposal` sets `pending()` to it and sends no request to `/ai/operator/confirm`.
  - "confirm writes once": `confirm()` called twice before the answer sends one POST to `/api/v1/ai/operator/confirm` with the body `{ proposal }`; on `{ ok: true, action: 'create', type: 'suppliers', id: 's1', label: 'ירקות הגליל' }` `pending()` is `null` and the last message is the assistant line `נוסף: ירקות הגליל`.
  - "cancel writes nothing": `cancel()` sends no request, `pending()` is `null`, the last message is the assistant line `בוטל. שום דבר לא נשמר.`
  - "a new question drops the card": `send()` while a proposal is pending makes `pending()` `null` before the request goes.
  - "confirm shows the server's refusal": a 409 `{ error: 'changed_since' }` sets `errorKey()` to `'op_err_changed_since'` and clears `pending()`; a 403 `{ error: 'forbidden' }` sets `'op_err_forbidden'` and keeps `pending()`.
  - "the proposal contract holds": `operatorProposalSchema` accepts a create proposal for `suppliers` with `fields: { nameHebrew: 'א' }` and no `id`; refuses an update without `id`, a create with an `id`, a proposal with no `fields` key, one with 13 `fields` keys, and a value of 501 characters; `OPERATOR_CONFIRM_ERRORS` is `['module_off', 'forbidden', 'not_found', 'changed_since', 'already_exists', 'invalid', 'unavailable']`; `operatorConfirmRequestSchema` refuses a body with an extra key.
  - `src/app/pages/assistant/assistant.page.spec.ts` "shows the empty message first": `[data-testid="op-empty"]` is there and `app-chat-thread` is not.
  - "send waits for text": with an empty box `[data-testid="op-send"]` has `appDisabledWhy` set to the text of `op_why_empty` and a click calls `send` zero times.
  - "Enter sends and Shift+Enter does not": a `keydown` Enter without Shift on `[data-testid="op-input"]` calls `chat.send` once with the typed text and empties the box; with Shift it calls nothing.
  - "shows dots while the answer is coming": while `isSending()` is `true`, `app-chat-thread` has `typing` `true`, and `[data-testid="op-send"]` holds an inline `app-loader`.
  - "draws the user on one side and the assistant on the other": two messages give `app-chat-thread` `[data-mine="true"]` for the user line only.
  - "shows the card with every value": a `pending()` create proposal for `suppliers` with `fields: { nameHebrew: 'ירקות הגליל', phone: '0501234567' }` renders `[data-testid="op-card"]` with the title `להוסיף ספק?`, two `[data-testid="op-card-row"]` rows (label `שם` value `ירקות הגליל`; label `טלפון` value `0501234567`) and no `[data-testid="op-card-before"]`; an update proposal with `before: { phone: '050' }` shows that old value in `[data-testid="op-card-before"]`.
  - "the card buttons call confirm and cancel": a click on `[data-testid="op-confirm"]` calls `chat.confirm` once; on `[data-testid="op-cancel"]` or Escape inside the card calls `chat.cancel` once; while `isConfirming()` the confirm button is disabled.
  - "the error line has retry and the switch button": with `errorKey()` set and a model switch offered, `[data-testid="op-error"]` shows the translated key, `[data-testid="op-retry"]` and `[data-testid="op-switch-model"]` (text `עבור ל-b`); a click on each calls `retry` and `acceptModelSwitch` then `retry`.
  - "not switched on hides the box": with `isUnavailable()` `true`, `[data-testid="op-unavailable"]` is there and `[data-testid="op-input"]` is not.
- [auto] `pnpm run build:schemas` → exit 0 (the shared schema file still compiles for the server).
- [auto] `pnpm exec ng build` → exit 0.
- [auto] `pnpm run test:server` → exit 0 (the schema file is shared with 1006's server tests; they must still pass).
- [auto] `node scripts/reuse-lint.mjs --check-registry` → exit 0, and `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `/assistant` (signed in as the QA user, the model answers stubbed with `page.route`): type `יש לי עגבניות?` in `[data-testid="op-input"]` and press Enter → a `[data-testid="chat-bubble"]` with the text `כן, יש עגבנייה אחת` appears (`e2e/ui/1007-1.spec.ts`, saves `screens/1007-1.png`).
- [ui] `/assistant` (signed in as the QA user, the turn answer stubbed with a create proposal for a supplier `ירקות הגליל` and the confirm answer stubbed with `{ ok: true, … }`): press `[data-testid="op-confirm"]` on the card → `[data-testid="op-card"]` is gone and a `[data-testid="chat-bubble"]` with the text `נוסף: ירקות הגליל` appears (`e2e/ui/1007-2.spec.ts`, saves `screens/1007-2.png`).
- [human] Assistant page (`/assistant`), 360 px and 1440 px, nothing typed yet · open the page · the title "העוזר" and the line "שואלים בעברית פשוטה, והעוזר מחפש באפליקציה"; in the middle a small robot icon with the message "שאלו אותי אם יש לכם מוצר, מה יש במתכון, מי הספק או אילו אירועים מתקרבים"; at the bottom a box "מה תרצו לדעת?" and a send button.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used — on `/assistant` with the box empty: hover the send button · a tooltip "כתבו הודעה קודם" shows.
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it — on `/assistant` with the box empty, the send button is the blocked button.
- [human] Assistant page (`/assistant`), dev server with the AI key, 1440 px · type "יש לי עגבניות?" and press Enter · your line sits at one side; while you wait the dots "העוזר כותב…" show, then a bubble tagged "העוזר" answers from your real products (or says nothing was found); the box is empty again and ready to type. A small tick under the assistant's bubble is expected.
- [human] Assistant page (`/assistant`), 360 px · send two or three questions until the thread is longer than the screen · the thread scrolls inside its own area with the arrows (no browser scroll bar), the newest message is in view, the box stays at the bottom of the screen, and nothing scrolls sideways.

## Execution Mode
- Parallel: yes
- Concurrent plans: any plan that does not write `src/app/core/services/gemini.service.ts`, `shared/schemas/ai-operator.schema.ts` or `docs/brain/component-families.md`
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/ai-operator.schema.ts
src/app/core/services/gemini.service.ts
src/app/core/services/operator-chat.service.ts
src/app/core/services/operator-chat.service.spec.ts
src/app/pages/assistant/assistant.page.ts
src/app/pages/assistant/assistant.page.html
src/app/pages/assistant/assistant.page.scss
src/app/pages/assistant/assistant.page.spec.ts
src/app/app.routes.ts
public/assets/data/dictionary.json
docs/qa/styleqa-pages.json
e2e/ui/1007-1.spec.ts
e2e/ui/1007-2.spec.ts
src/app/pages/breadcrumbs.md
src/app/core/services/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
src/app/core/guards/pending-changes-routes.spec.ts
src/app/core/services/product-name-matcher.service.spec.ts
src/app/pages/frontdesk/assistant/assistant-settings.data.spec.ts
docs/workflow-kit/manifest.json
_shared/debt-baseline.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the page reads and writes nothing by itself. Every read goes through `POST /api/v1/ai/operator/turn` (plan 1006: the member's own token, the API's own scope, staff and money rules) and every confirmed change through `POST /api/v1/ai/operator/confirm` (plan 1008, same token). The business is the one in the member's token, never one the page names.
- INV-3: preserves — one press of the confirm button is one request for one item; the page never loops writes.
- INV-4: preserves — the proposal, the turn answer and the confirm request and answer are Zod schemas in `shared/schemas/ai-operator.schema.ts`; no entity shape changes and the server (plan 1008) validates every write against the entity's own schema.
- INV-6: preserves — the browser sends text to the server and holds no key; the only model call stays in `server/routes/ai/operator.js` (plan 1006). `GeminiService` gets two methods that call the server's routes, as it does for every other AI screen.

## Reuse Check

- OperatorChatService (`operator-chat.service.ts`: the conversation, the pending card, the send / retry / confirm / cancel calls) — family: kitchen-state — rung: 3 — why: it is one more root signal service that several pieces read (`FrontDeskBadgeService` and `LayoutModeService` are listed in that family); the conversation must survive leaving and re-opening the page — uses: none (no template)
- AssistantPage (the chat page and its confirm card; page-local layout classes .op-panel, .op-end, .op-error, .op-form, .op-card, .op-card__label, .op-card__rows, .op-card__row, .op-card__field, .op-card__value, .op-card__before, .op-card__note) — family: chat-thread — rung: 2 — why: the thread is drawn by `app-chat-thread` as it is (inputs `messages`, `now`, `perspective: 'guest'`, `typing`); the user's lines are mapped to inbound messages so they sit at the inline end, the assistant's to outbound messages by author `ai`; the card is a section of the page, not a new component — uses: .c-glass-panel, .c-card-head, .c-card-head__title, .c-form-actions, .c-input, .c-btn-primary, .c-btn-ghost, .c-btn-ghost--sm, --space-2, --space-3, --space-4, --border-default, --color-text-muted
- The model-switch button, the cap and daily-limit lines — family: feedback — rung: 1 — why: reuses `aiCapErrorKey` (`ai-error.util.ts`), `GeminiService.offerModelSwitch / acceptModelSwitch / modelSwitch` and the existing keys `ai_model_exhausted_prompt`, `ai_model_switch_to`, `ai_daily_limit_reached_all`, `ai_limit_reached` — uses: none (no new piece)

## Adopt Check

- none — why: no rung-4 row and no package.json in scope; the chat is built from `app-chat-thread` and the app's own AI client. The server side of the assistant was decided in plan 1006 (no `ai`, `@hashbrownai/angular` or `@copilotkit/angular`: they bypass the model chain, the ledger and the caps, or need Angular 22).

## Defaults

- disabled-explains-why — applies — how: the send button and the new-conversation button use `[appDisabledWhy]` (`src/app/shared/tooltip/disabled-why.directive.ts`) with the keys `op_why_empty`, `op_why_sending` and `op_why_no_chat`; the contract's card is the second `[human]` item
- empty-state-on-list — applies — how: the empty thread is `app-empty-state` (`data-testid="op-empty"`); the contract's card is the first `[human]` item
- tooltip-tap-dismiss — applies — how: the same `appDisabledWhy` directive (shared tooltip, `src/app/shared/tooltip/`) on the send and new-conversation buttons; the contract's card is the third `[human]` item
- house-scroll — applies — how: the thread scrolls in `app-scroll-area` and the page stylesheet has no `overflow: auto` or `overflow: scroll` (the lint of the default reads `src/app/**/*.scss`)
- house-keyboard-focus — exception — why: no popup is opened and the ring is the global one; Escape inside the card, the one keyboard step of this page, is proved by the page spec "the card buttons call confirm and cancel"
- leave-and-return — exception — why: the page sends the member nowhere to act and brings nothing back; the thread is kept in a root service
- one-breakpoint-set — applies — how: the page stylesheet has no `@media` of its own (one column at every width, the box sticks to the bottom of its panel); if one is needed it uses the names of `src/app/core/styles/_breakpoints.scss`
- loading-and-error-states — exception — why: nothing loads when the page opens; its one wait is the model's answer (the typing dots and an inline loader in the send button), and its failure shows a readable line with "נסה שוב", both proved by the page spec and `[ui]` 1007-1
- loader-centered — exception — why: no section, list or panel loads; the only loader is the small one inside the send button
- unsaved-changes-on-leave — exception — why: the line typed in the box is not saved work and nothing is kept on the server; sending is its only action
- confirm-destructive-action — exception — why: nothing is deleted or discarded here; the confirm card asks before every change the assistant proposes
- ai-knows-now — exception — why: the page sends no date and writes no prompt; the date lines come from `todayBlock` in plan 1006's prompt, proved there
- hints-in-tooltips — exception — why: no dialog is built; the only tooltips are the disabled reasons above
- anchored-popup — exception — why: no floating box is built; the confirm card is a section of the page
- modal-centered — exception — why: no popup is built; a working panel that must leave the page visible is shown inside the page (the default's own exception)
- modal-scrollable — exception — why: no popup is built; the thread scrolls in `app-scroll-area`

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Symbols this plan relies on: `operatorTurnRequestSchema`, `OPERATOR_MAX_MESSAGES`, `OPERATOR_TEXT_MAX` and `OPERATOR_READ_TYPES` (`shared/schemas/ai-operator.schema.ts`, plan 1006); the route `POST /api/v1/ai/operator/turn` answering `{ reply, steps, model }` (`server/routes/ai/operator.js`); `GeminiService` with `offerModelSwitch`, `acceptModelSwitch`, `modelSwitch` and the private `modelParam_` (`src/app/core/services/gemini.service.ts`); `incrementGeminiUsage` (`gemini-usage.util.ts`); `API.ai` (`http-storage.adapter.ts`); `aiCapErrorKey` (`src/app/core/utils/ai-error.util.ts`); `ChatThreadComponent` with the inputs `messages`, `now`, `perspective`, `typing` and the `data-testid`s `chat-bubble` and `data-mine` (`src/app/shared/chat-thread/`); `Message` (`@models/conversation.model`); `PageHeaderComponent` (`titleKey`, `subtitleKey`, the `[header-actions]` slot); `EmptyStateComponent` (`messageKey`, `icon`); `ScrollAreaComponent` (`maxBlockSize`); `DisabledWhyDirective` (`appDisabledWhy`); `TranslationService.translate`; `authGuard` and the `{ path: '**' }` entry of `src/app/app.routes.ts`; `signInQa` (`e2e/helpers/qa-session.ts`); the icons `bot`, `send`, `sparkles`, `circle-x`, `alert-triangle`, `rotate-ccw` registered in `src/app/app.config.ts`.

## User Stories
- As a chef, I want to type a question to the assistant in my own words and see its answer in a chat, so that I get what I need without searching the app.
- As a chef, I want to see exactly what the assistant wants to add or change, with a confirm and a cancel button, so that nothing is saved without my say.
- As a chef, I want a readable line and a retry button when the assistant fails, and the "switch model" button when its daily limit is out, so that I am never stuck on a blank screen.
- As a business owner, I want the page to keep working when the assistant is not switched on for my server, with a clear message, so that nobody sees a broken screen.

## Functional Requirements

### Must Have (P0)
- [ ] Page `/assistant` (any signed-in member; the server decides what the assistant may do): the thread, the box, the send button, the empty message, the typing dots, the error line.
- [ ] Enter sends, Shift+Enter makes a new line; the box takes 4,000 characters at most (`OPERATOR_TEXT_MAX`); empty or spaces-only text is never sent.
- [ ] Each turn sends the earlier messages as text (at most the last 40, starting with a user line); nothing is stored on the server, and a reload starts a new conversation.
- [ ] A failed turn keeps the question and offers "נסה שוב"; a 429 `model_exhausted` offers the switch button; a 404 shows "not switched on" and hides the box.
- [ ] A turn answer with `proposal` shows the confirm card with every `fields` value (and the old value for an update); "אישור" sends the proposal once to `POST /api/v1/ai/operator/confirm`; "ביטול" and Escape inside the card send nothing; a new question drops the card.
- [ ] After a confirm or a cancel the page adds one assistant line to the thread (`נוסף: …`, `עודכן: …` or `בוטל. שום דבר לא נשמר.`), so the next turn tells the model what really happened.
- [ ] The proposal, the turn answer and the confirm request and answer are Zod schemas in `shared/schemas/ai-operator.schema.ts` (contract for plan 1008).

### Should Have (P1)
- [ ] "שיחה חדשה" in the page header clears the thread and any card (disabled with a reason while the thread is empty).
- [ ] The newest message or card scrolls into view; after sending, the focus is back in the box; when the card shows, the focus moves to its confirm button.

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-board — Assistant (`/assistant`): `app-page-header` (title, subtitle, the "שיחה חדשה" action), then one `.c-glass-panel` holding the thread and the box, and the confirm card as a second `.c-glass-panel` section under the thread (a card is a `.c-glass-panel` with a `.c-card-head` title row, content, `.c-form-actions` and, in the empty state, `app-empty-state`). Decided by Claude: no recipe is made for chats and recipe-board's "page header and panels" fits; the chat is a plain page, not a floating panel.
- Behaviour: scroll — the thread is inside `app-scroll-area` (arrows, no browser scroll bar), its `maxBlockSize` leaves the header and the box in view (`calc(100dvh - 20rem)` at most 40rem).
- Behaviour: keyboard-focus — the same focus ring as every control; Escape inside the card cancels it; after sending, the focus returns to the box.
- States (recipe-board): loading — the typing dots in the thread and a small inline `app-loader` in the send button while a turn or a confirm runs; empty — `app-empty-state` with the `bot` icon; error — a readable line with `alert` role under the thread (icon `circle-x`, the key's text, "נסה שוב" and, when offered, "עבור ל-<model>"); not switched on — `app-empty-state` with the `alert-triangle` icon in place of the thread and the box; phone — one column, the box stays at the bottom of the panel.
- Hebrew RTL: the page is `dir="rtl"`; the box has `dir="auto"`; card values (phones, e-mails) have `dir="auto"` so digits and Latin text read right. Logical CSS properties only; no `@media`.
- Known wart (accepted, see Critical Questions): `app-chat-thread` draws a delivery tick under outbound bubbles, so the assistant's bubbles show one.
- Translation keys (all new, in `public/assets/data/dictionary.json` → `general`, appended at the end):
  `op_title` "העוזר" · `op_subtitle` "שואלים בעברית פשוטה, והעוזר מחפש באפליקציה" · `op_new_chat` "שיחה חדשה" · `op_why_no_chat` "אין עדיין שיחה להתחיל מחדש" · `op_empty` "שאלו אותי אם יש לכם מוצר, מה יש במתכון, מי הספק או אילו אירועים מתקרבים" · `op_input_label` "הודעה לעוזר" · `op_input_placeholder` "מה תרצו לדעת?" · `op_send` "שליחה" · `op_why_empty` "כתבו הודעה קודם" · `op_why_sending` "העוזר עונה עכשיו" · `op_error_generic` "העוזר לא הצליח לענות. נסו שוב." · `op_error_busy` "העוזר עמוס כרגע. נסו שוב בעוד רגע." · `op_error_timeout` "העוזר לא ענה בזמן. נסו שוב." · `op_error_unavailable` "העוזר עדיין לא פעיל בשרת הזה." · `op_card_title_create` "להוסיף {type}?" · `op_card_title_update` "לעדכן {type}?" · `op_card_note` "שום דבר לא נשמר עד שתאשרו." · `op_confirm` "אישור" · `op_cancel` "ביטול" · `op_cancelled` "בוטל. שום דבר לא נשמר." · `op_saved_create` "נוסף: {name}" · `op_saved_update` "עודכן: {name}" · `op_type_products` "מוצר" · `op_type_recipes` "מתכון" · `op_type_dishes` "מנה" · `op_type_suppliers` "ספק" · `op_type_equipment` "ציוד" · `op_type_venues` "מקום" · `op_type_clients` "לקוח" · `op_type_menu_events` "אירוע" · `op_field_name` "שם" · `op_field_phone` "טלפון" · `op_field_phone2` "טלפון נוסף" · `op_field_email` "אימייל" · `op_field_notes` "הערות" · `op_field_contact_person` "איש קשר" · `op_err_module_off` "החלק הזה של האפליקציה לא פעיל בעסק שלכם" · `op_err_forbidden` "אין לכם הרשאה לעשות את זה" · `op_err_not_found` "הפריט כבר לא קיים" · `op_err_changed_since` "הפריט השתנה מאז ההצעה. בקשו מהעוזר שוב." · `op_err_already_exists` "כבר יש פריט כזה" · `op_err_invalid` "אי אפשר לשמור את זה כך" · `op_err_unavailable` "השמירה לא הצליחה. נסו שוב." (keys are lowercase with underscores: the page turns the stored type name `menuEvents` into `menu_events`).
  Reused keys: `retry`, `chat_typing`, `ai_model_exhausted_prompt`, `ai_model_switch_to`, `ai_daily_limit_reached_all`, `ai_limit_reached`, `ai_menu_error_not_configured`, `ai_monthly_cap_reached`, `ai_budget_exhausted_short`.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Give the chat answer and the confirm step one shape — append to the 1006 file: `OPERATOR_PROPOSAL_ACTIONS = ['create', 'update'] as const`, `OPERATOR_PROPOSAL_MAX_FIELDS = 12`, `OPERATOR_VALUE_MAX = 500`; `operatorProposalSchema = z.strictObject({ action: z.enum(OPERATOR_PROPOSAL_ACTIONS), type: z.enum(OPERATOR_READ_TYPES), id: z.string().min(1).max(64).optional(), label: z.string().max(200), fields: z.record(z.string().min(1).max(40), z.string().max(OPERATOR_VALUE_MAX)), before: z.record(z.string().min(1).max(40), z.string().max(OPERATOR_VALUE_MAX)).optional(), baseUpdatedAt: z.number().optional() })` with two refinements: `fields` has 1 to `OPERATOR_PROPOSAL_MAX_FIELDS` keys, and `id` is present exactly when `action` is `'update'`; `operatorTurnResponseSchema = z.strictObject({ reply: z.string(), steps: z.array(z.strictObject({ tool: z.string(), ok: z.boolean(), count: z.number() })), model: z.string(), proposal: operatorProposalSchema.optional() })`; `OPERATOR_CONFIRM_ERRORS = ['module_off', 'forbidden', 'not_found', 'changed_since', 'already_exists', 'invalid', 'unavailable'] as const`; `operatorConfirmRequestSchema = z.strictObject({ proposal: operatorProposalSchema })`; `operatorConfirmResponseSchema = z.strictObject({ ok: z.literal(true), action: z.enum(OPERATOR_PROPOSAL_ACTIONS), type: z.enum(OPERATOR_READ_TYPES), id: z.string(), label: z.string() })`; exported types `OperatorProposal`, `OperatorTurnResponse`, `OperatorConfirmResponse`, `OperatorConfirmError`. A refused confirm is an HTTP error whose body is `{ error: <one of OPERATOR_CONFIRM_ERRORS> }`. Nothing existing is changed — shared/schemas/ai-operator.schema.ts
- [x] A2: Let the app call the assistant's two routes — in `GeminiService`: `operatorTurn(messages: { role: 'user' | 'assistant'; text: string }[])` posts `{ messages, ...this.modelParam_() }` to `API.ai('operator/turn')` (no `withRetry`: a person presses retry), calls `incrementGeminiUsage()` once on success and returns the answer typed `OperatorTurnResponse`; `operatorConfirm(proposal: OperatorProposal)` posts `{ proposal }` to `API.ai('operator/confirm')` and returns `OperatorConfirmResponse` (no model, so no usage count). Both throw the `HttpErrorResponse` as it is. Types come in with `import type` — src/app/core/services/gemini.service.ts
- [x] A3: Keep the conversation in one root service — `OperatorChatService` (`providedIn: 'root'`, `inject()`, private signals with a trailing `_` and read-only public ones): `messages` (`{ id, role: 'user' | 'assistant', text, at }[]`), `isSending`, `isConfirming`, `errorKey` (string or null), `isUnavailable`, `pending` (an `OperatorProposal` or null), and `canRetry` (`computed`: an error is set and the last message is the user's). `send(text)`: trim and cut to `OPERATOR_TEXT_MAX`; ignore empty text or a send already running; drop `pending`; clear `errorKey`; add the user line; then `turn_()`. `retry()` runs `turn_()` again without adding a line. `turn_()` builds the history from `messages()` (the last `OPERATOR_MAX_MESSAGES`, then dropping leading assistant lines), calls `GeminiService.operatorTurn`, adds the reply as an assistant line and sets `pending` to the answer's `proposal` or null; on an error it sets `errorKey` with `operatorErrorKey_(err)`: `aiCapErrorKey(err)` first; then `GeminiService.offerModelSwitch(err)` → `'ai_model_exhausted_prompt'`; then status 404 → `'op_error_unavailable'` and `isUnavailable` true; 429 with `code` `'daily_limit_reached'` → `'ai_daily_limit_reached_all'`; other 429 → `'ai_limit_reached'`; 504 → `'op_error_timeout'`; 503 → `'ai_menu_error_not_configured'`; body `code` `'ai_error'` → `'op_error_busy'`; anything else → `'op_error_generic'`. `confirm()`: ignore when `pending` is null or `isConfirming`; call `GeminiService.operatorConfirm`; on success clear `pending` and add the assistant line from `TranslationService.translate('op_saved_create' | 'op_saved_update')` with `{name}` replaced by the answer's `label`; on an error set `errorKey` to `'op_err_' + body.error` when it is one of `OPERATOR_CONFIRM_ERRORS`, else `'op_err_unavailable'`; clear `pending` for `changed_since`, `not_found` and `already_exists`, keep it for the others. `cancel()`: clear `pending`, add the assistant line `op_cancelled`, send nothing. `clear()`: empty everything. Spec with `HttpTestingController` and the real `GeminiService`: one `it` per case named in the Done-when — src/app/core/services/operator-chat.service.ts, src/app/core/services/operator-chat.service.spec.ts
- [x] A4: Add the words — the keys of the UI/UX Notes, appended to the end of the `general` section; no existing key is touched — public/assets/data/dictionary.json
- [x] A5: Build the chat page — standalone `AssistantPage`, `OnPush`, `inject()` for `OperatorChatService`, `GeminiService`, `TranslationService`. Template in this order: `app-page-header` (`titleKey="op_title"`, `subtitleKey="op_subtitle"`, in `[header-actions]` a `c-btn-ghost` "שיחה חדשה" with the `rotate-ccw` icon, `[appDisabledWhy]` the text of `op_why_no_chat` while there is no message, calls `chat.clear()`); `@if (chat.isUnavailable())` → `app-empty-state` (`data-testid="op-unavailable"`, `messageKey="op_error_unavailable"`, icon `alert-triangle`); otherwise one `.c-glass-panel` holding `app-scroll-area` with either `app-empty-state` (`data-testid="op-empty"`, `op_empty`, icon `bot`) or `app-chat-thread` (`perspective="guest"`, `[typing]="chat.isSending()"`, `[now]` from the clock) and an end anchor `data-testid="op-end"`; under it the card `@if (chat.pending(); as p)`: a `section.c-glass-panel` (`data-testid="op-card"`, `role="group"`, `(keydown.escape)="chat.cancel()"`) with `.c-card-head` (icon `sparkles`, `h2.c-card-head__title` = `op_card_title_create` or `_update` with `{type}` replaced by the translated `op_type_` plus the type in snake_case (`menuEvents` → `menu_events`)), the item label, one `data-testid="op-card-row"` row per key of `p.fields` (label from `op_field_<snake_case of the key>`, `nameHebrew` and `name` both → `op_field_name`, an unknown key shows the key itself; the new value in `data-testid="op-card-after"`; when `p.before` has the key, the old value struck through in `data-testid="op-card-before"`), the note `op_card_note`, and `.c-form-actions` with `.c-btn-ghost` `op_cancel` (`data-testid="op-cancel"`) first and `.c-btn-primary` `op_confirm` (`data-testid="op-confirm"`, disabled with an inline small `app-loader` while `chat.isConfirming()`); the error line `@if (chat.errorKey(); as key)` (`data-testid="op-error"`, `role="alert"`, icon `circle-x`, `{{ key | translatePipe }}`, `.c-btn-ghost--sm` retry `data-testid="op-retry"` when `chat.canRetry()`, `.c-btn-ghost--sm` "עבור ל-<model>" `data-testid="op-switch-model"` when `GeminiService.modelSwitch()` is set, which calls `acceptModelSwitch()` then `chat.retry()`); the box form: `textarea.c-input` (`data-testid="op-input"`, `dir="auto"`, `rows="2"`, `maxlength="4000"`, `aria-label` of `op_input_label`, placeholder `op_input_placeholder`, Enter without Shift sends and prevents the new line) and `.c-btn-primary` send (`data-testid="op-send"`, icon `send`, `[appDisabledWhy]` = `op_why_empty` when the text is empty or `op_why_sending` while sending, a small inline `app-loader` while sending). The thread messages are `computed` from `chat.messages()`: a user line → a `Message` with `direction: 'in'`, `author: 'guest'`; an assistant line → `direction: 'out'`, `author: 'ai'`, `status: 'sent'`, `kind: 'text'`, other required fields filled with `''` and the line's `id`. An `effect` scrolls the end anchor into view after a new message or card (`block: 'end'`, no smooth scrolling under reduced motion) and moves the focus: to the box after a send, to `op-confirm` when a card appears. The stylesheet has page-local classes only (`.op-*`, no `.c-*`), logical properties, tokens, no `@media`, the box sticks to the panel's bottom. Spec: one `it` per page case named in the Done-when — src/app/pages/assistant/assistant.page.ts, src/app/pages/assistant/assistant.page.html, src/app/pages/assistant/assistant.page.scss, src/app/pages/assistant/assistant.page.spec.ts
- [x] A6: Open the route and add the page to the style check — one entry `{ path: 'assistant', canActivate: [authGuard], loadComponent: () => import('./pages/assistant/assistant.page').then(m => m.AssistantPage) }` before the public routes of `src/app/app.routes.ts`, with a one-line comment naming plan 1007 and saying that no link to the page exists yet; one page object `{ slug: 'assistant', aliases: ['העוזר', 'operator'], title: 'העוזר', routes: ['/assistant'], auth: true }` appended to `pages` — src/app/app.routes.ts, docs/qa/styleqa-pages.json
- [x] A7: Prove the page in a real browser with stubbed answers — each spec signs in with `signInQa`, stubs `**/api/v1/ai/operator/turn` (and, in 1007-2, `**/api/v1/ai/operator/confirm`) with `page.route` and `route.fulfill({ json })`, opens `/assistant`, does the one action of its Done-when item, asserts the quoted text and saves its screenshot. 1007-2 stubs the turn with a reply, `steps: []`, `model: 'm'` and a `proposal` `{ action: 'create', type: 'suppliers', label: 'ירקות הגליל', fields: { nameHebrew: 'ירקות הגליל', phone: '0501234567' } }` — e2e/ui/1007-1.spec.ts, e2e/ui/1007-2.spec.ts
- [x] A8: Record the new pieces — one row each in the folder maps for the page folder and the service; in the registry add `OperatorChatService` under `kitchen-state` and the assistant page as a user of `chat-thread` ("third user: `src/app/pages/assistant/`, plan 1007: user lines inbound, assistant lines outbound with author `ai`"); regenerate the inventory with `node scripts/inventory.mjs` — src/app/pages/breadcrumbs.md, src/app/core/services/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md

## Technical Considerations
- Dependencies: `GeminiService` (two methods added), `app-chat-thread`, `app-page-header`, `app-empty-state`, `app-scroll-area`, `app-loader`, `DisabledWhyDirective`, `TranslationService`, `ai-error.util.ts` (read only), plan 1006's route and schema file.
- New files needed: `src/app/core/services/operator-chat.service.ts` and its spec, the four `assistant.page.*` files, `e2e/ui/1007-1.spec.ts`, `e2e/ui/1007-2.spec.ts`.
- Model changes: none for entities. Four new Zod schemas and one constant list in `shared/schemas/ai-operator.schema.ts`.
- Backend / API: none changed. The page calls plan 1006's `POST /api/v1/ai/operator/turn`; `POST /api/v1/ai/operator/confirm` is plan 1008's and does not exist until then; the card can only appear when the server sends a proposal, which only 1008 does, so the page never calls the confirm route before it exists.
- Auth and validation: the route needs `authGuard`; the server decides what the member may do and answers 404 when the assistant is off. The page never builds a proposal itself: it shows what the server sent and sends it back unchanged.
- Security surface: the proposal's values are text from the model and are drawn with interpolation (escaped), never as HTML. The card shows every value that will be written; 1008's server writes nothing else except fixed defaults it names. The member's token is the only credential; no key and no business id leave the browser besides the token.
- Model option (plan check): the model does the understanding and the answers (plan 1006); this plan has no model step of its own. Cost on Dandan's key: one page turn is 2 to 5 calls on the free tier (see 1006); the client counts one use per turn in its own usage bar, the server's ledger is exact.
- Data / migration: none. The conversation is not stored; a reload starts a new one.
- Project checks: `pnpm exec ng build`; the two `ng test --include` specs; `pnpm run build:schemas`; `pnpm run test:server`; `node scripts/log-query.mjs --since=plan-start --level=error`; folder maps (`src/app/pages/breadcrumbs.md`, `src/app/core/services/breadcrumbs.md` in scope); Reuse Check rows with families; Page recipe line; the page is in `docs/qa/styleqa-pages.json`; Hebrew only through `translatePipe` and `dictionary.json`; lucide icons already registered (`bot`, `send`, `sparkles`, `circle-x`, `alert-triangle`, `rotate-ccw`: grep each in `src/app/app.config.ts` before the task is ticked).

## Out of Scope
- A link or button that opens the page (comes with the module key plan).
- Voice input, WhatsApp, an MCP server.
- Storing conversations on the server, a history list, a conversation id.
- A module key or a price for the feature.
- Any server change: the tools that create and change items, and the confirm route, are plan 1008.
- A paid model; the Hebrew eval set; a server-side text filter.
- A floating or docked panel on every page.
- Streaming the answer word by word.

## Critical Questions
- Q: A routed page or a floating panel on every page? A: a routed page `/assistant` (decided by Claude: no overlay, focus-trap or z-index rules to get right, it works at every width, and a panel can be built on the same service later).
- Q: Where is the way in? A: none yet; the page is opened by its address (decided by Claude: in production the server answers 404 unless `AI_OPERATOR=1`, so a visible link would lead every member to a page that says "not switched on"; the link comes with the module key that decides who sees it).
- Q: Is the conversation kept? A: in the browser's memory while the app is open, lost on reload (decided by Claude: storing conversations is out of scope; a root service keeps it when the member leaves the page and comes back).
- Q: What happens to a card when the member asks something new? A: the card is dropped and nothing is saved (decided by Claude: a card left open under a new question is easy to press by mistake).
- Q: Does the model know a change was saved or cancelled? A: yes, the page adds an assistant line to the thread (`נוסף: …`, `בוטל. …`) that goes with the next turn's history (decided by Claude: the server keeps no state between turns).
- Q: What is sent when the thread is long? A: the last 40 messages, starting with a user line (decided by Claude: `OPERATOR_MAX_MESSAGES` is 40 on the server and a model turn that starts with its own line is refused by Gemini).
- Q: Enter sends or makes a new line? A: Enter sends, Shift+Enter makes a new line, at every width, and the send button is always there (decided by Claude: the simplest chat rule; a phone user taps the button for a long text).
- Q: The delivery tick under the assistant's bubbles? A: accepted for now (decided by Claude: hiding it needs a change in `app-chat-thread`, which is used by two other screens; one input later if the Human dislikes it).
- Q: Who defines the proposal shape, this plan or 1008? A: this plan (decided by Claude: the card needs the shape to be built and tested now; 1008 builds the server to it and may only narrow it, for example to the types it supports).
- Q: Does the client keep a second copy of the "what may be written" rules? A: no; the page shows what the server sent and sends it back; the server validates and decides (decided by Claude: INV-1 and INV-4).

## Execution Notes

- `ng test` with the includes `operator-chat.service.spec.ts` and `assistant.page.spec.ts` -> exit 0, TOTAL: 21 SUCCESS.
- `ng test` over the 41 frontend specs of builder-tests -> 878 of 879; the one failure was a 5 s timeout in recipe-export.service.spec.ts, which run alone -> exit 0, 25 SUCCESS.
- `vitest run` over the 11 server specs of builder-tests -> exit 0, 329 passed.
- kit-checks -> `KIT_CHECKS: ok (9 checks)`; the Reuse Check rows now name the service file and the page's classes.
- Card buttons use `[appDisabledWhy]` (key `why_busy`) while a save runs, not `[disabled]` (default disabled-explains-why).
- `[ui]` 1007-1 and 1007-2: written, not run.
- `node scripts/reuse-lint.mjs --check-registry` -> exit 1 on the run branch's registry too (11 short paths); wrote them in full in `docs/brain/component-families.md` -> exit 0, `REUSE: registry ok (164 families, 500 paths)`.
- behaviour: while a confirm is being saved, cancel does nothing (the save cannot be called back) — reverse: drop the `isConfirming` test in `cancel()`.
- behaviour: a reply over 4,000 characters shows in full and is cut to 4,000 only in the history sent back — reverse: send it uncut.
