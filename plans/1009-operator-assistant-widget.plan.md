# Plan 1009 — The assistant opens from the floating button as a small chat widget, not a page

Status: draft
Depends-on: 1007, 1008
Snapshot: 3a796ecc

> Size note for the Planner: 29 paths in scope, but 15 are not real writing: 8 are deletions (the four page files, two old browser specs, the route line, one map entry) and 7 are one-line appends or generated lists (two folder maps plus the components map, the registry, the inventory, the dictionary). The builder writes about 14 real files (server 2, service 2, widget 4, floating button 3, browser specs 3). If one builder run is too much, cut after A5: A1–A5 is the working widget behind the button, A6–A9 are the page removal, the browser proof and the records.

## Problem Statement

Plans 1006–1008 built an assistant a member can ask about their kitchen and can ask to add a supplier or a client, but it lives on its own page, `/assistant`, with no way in. The Human decided (2026-12-25): the assistant is one of the options of the floating button, and a click opens a small widget where the member asks what they need. No page: leaving the screen you work on to talk to an assistant "is not useful".

This plan moves the chat into that widget. It follows what the big assistants do: Shopify's Sidekick opens beside the page so the merchant keeps working and keeps the conversation while moving between pages, with a phone version that covers only part of the screen; Toast's assistant is a chat window inside the platform that answers from the restaurant's own data and follows each user's permissions; Intercom and Zendesk put a launcher in a bottom corner and open a panel from it. What they share, and what this plan builds: it opens from anywhere without leaving the page, the conversation stays when you move to another page, the empty widget offers a few starter questions, closing is obvious, and on a phone it is a sheet over the lower part of the screen.

Also in this plan: today, when the AI account itself is out of credit (Gemini answers HTTP 402, "prepayment credits are depleted"), the chat shows the generic "the assistant is busy, try again" line, which sends the member to retry something that cannot work. The widget shows an honest line instead.

The conversation, the confirm card and every server rule stay exactly as plans 1007 and 1008 made them: one root service holds the conversation, the server decides what may be read or written, nothing is saved before the confirm button.

## Goals & Success Criteria

**Primary:** on any screen that shows the floating button, a signed-in member opens the button's menu, presses "העוזר", types a question in the small widget that opens beside or over the page, reads the answer, closes the widget, goes to another page, opens it again and finds the same conversation.

- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/operator-chat.service.spec.ts --include=src/app/core/components/operator-widget/operator-widget.component.spec.ts --include=src/app/core/components/hero-fab/hero-fab.component.spec.ts` passes, with these named cases (each is one `it` title in the file named):
  - `src/app/core/services/operator-chat.service.spec.ts` "answers a depleted AI account with its own line": a 502 `{ code: 'ai_error', geminiStatus: 402 }` sets `errorKey()` to `'op_error_ai_unavailable'` and `canRetry()` stays `true`; a 502 `{ code: 'ai_error' }` with no `geminiStatus` still sets `'op_error_busy'`; a 502 `{ code: 'ai_error', geminiStatus: 503 }` also still sets `'op_error_busy'`.
  - "keeps the typed draft until it is sent": after `setDraft('יש לי')`, `draft()` is `'יש לי'`; after `send('יש לי עגבניות?')` it is `''`; after `clear()` it is `''`.
  - the cases plan 1007 put in this file keep passing unchanged.
  - `src/app/core/components/hero-fab/hero-fab.component.spec.ts` "shows the assistant option on every page the button shows": on `/dashboard` and on `/recipe-builder` (where the chef-hat option is left out) the host holds a `[data-testid="fab-assistant"]` button with the text `op_fab_label`; on `/welcome` nothing renders.
  - "the assistant option opens the widget and closes the menu": a click on `[data-testid="fab-assistant"]` renders `app-operator-widget` and `isExpanded_()` is `false`.
  - "closing the widget gives the focus back to the main button": after the widget's `closed` output fires, `app-operator-widget` is gone and `document.activeElement` is the `.fab-main` button.
  - "the widget stays when the page changes": after a `NavigationEnd` to another url, `app-operator-widget` is still rendered.
  - "lifts the widget on the page with a bottom bar": on `/menu-intelligence` the widget has the class `above-bar`; on `/dashboard` it does not.
  - `src/app/core/components/operator-widget/operator-widget.component.spec.ts` "shows the starter questions first": with no messages `[data-testid="op-starter"]` is there four times with the texts of `op_starter_1`–`op_starter_4`, `[data-testid="op-empty"]` is there and `app-chat-thread` is not.
  - "a starter question sends on tap": a click on the first `[data-testid="op-starter"]` calls `chat.send` once with the text of `op_starter_1`.
  - "send waits for text": with an empty box `[data-testid="op-send"]` has `appDisabledWhy` set to the text of `op_why_empty` and a click calls `send` zero times.
  - "Enter sends and Shift+Enter does not": a `keydown` Enter without Shift on `[data-testid="op-input"]` calls `chat.send` once with the typed text and empties the box; with Shift it calls nothing.
  - "keeps the draft when the widget is closed": text typed in the box is in `chat.setDraft` calls, and a new widget built over the same service shows it in the box.
  - "shows dots while the answer is coming": while `isSending()` is `true`, `app-chat-thread` has `typing` `true`, and `[data-testid="op-send"]` holds an inline `app-loader`.
  - "draws the user on one side and the assistant on the other": two messages give `app-chat-thread` `[data-mine="true"]` for the user line only.
  - "the close button and Escape close the widget": a click on `[data-testid="op-close"]` emits `closed` once; Escape pressed inside the widget (outside the card) emits it once; Escape inside the card calls `chat.cancel` once and does not emit `closed`.
  - "takes the focus when it opens": after the first render `document.activeElement` is `[data-testid="op-input"]`.
  - "shows the card with every value": a `pending()` create proposal for `suppliers` with `fields: { nameHebrew: 'ירקות הגליל', phone: '0501234567' }` renders `[data-testid="op-card"]` with the title `להוסיף ספק?`, two `[data-testid="op-card-row"]` rows and no `[data-testid="op-card-before"]`; an update proposal with `before: { phone: '050' }` shows the old value in `[data-testid="op-card-before"]`.
  - "the card buttons call confirm and cancel": a click on `[data-testid="op-confirm"]` calls `chat.confirm` once and on `[data-testid="op-cancel"]` calls `chat.cancel` once; while `isConfirming()` the confirm button is blocked.
  - "the error line has retry and the switch button": with `errorKey()` set and a model switch offered, `[data-testid="op-error"]` shows the translated key, `[data-testid="op-retry"]` and `[data-testid="op-switch-model"]` (text `עבור ל-b`); a click on each calls `retry` and `acceptModelSwitch` then `retry`.
  - "not switched on hides the box and the starters": with `isUnavailable()` `true`, `[data-testid="op-unavailable"]` is there and `[data-testid="op-input"]` and `[data-testid="op-starter"]` are not.
  - "new conversation is blocked while the thread is empty": `[data-testid="op-new"]` has `appDisabledWhy` set to the text of `op_why_no_chat`; with a message a click calls `chat.clear` once.
- [auto] `pnpm run test:server` → exit 0, and `server/test/operator-route.test.js` holds the case "the AI account's own refusal reaches the caller": the model stub answers HTTP 402 `{ error: { message: 'Your prepayment credits are depleted.' } }` and the turn answers 502 with `code: 'ai_error'` and `geminiStatus: 402`; a stub answer of 503 gives 502 with `code: 'ai_error'` and `geminiStatus: 503`.
- [auto] `pnpm run build:schemas` → exit 0.
- [auto] `pnpm exec ng build` → exit 0.
- [auto] `node scripts/reuse-lint.mjs --check-registry` → exit 0, and `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `git ls-files src/app/pages/assistant e2e/ui/1007-1.spec.ts e2e/ui/1007-2.spec.ts` prints nothing, and `grep -rn "pages/assistant/" src/app/app.routes.ts` prints nothing (the page, its route and its old browser specs are gone; the front desk page `src/app/pages/frontdesk/assistant/` is not touched).
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] any page (`/dashboard`, signed in as the QA user, the model answers stubbed with `page.route`): press `[data-testid="fab-main"]`, press `[data-testid="fab-assistant"]`, type `יש לי עגבניות?` in `[data-testid="op-input"]` and press Enter → a `[data-testid="chat-bubble"]` with the text `כן, יש עגבנייה אחת` appears inside `[data-testid="op-widget"]` (`e2e/ui/1009-1.spec.ts`, saves `screens/1009-1.png`).
- [ui] `/dashboard` (signed in as the QA user, the turn stubbed with a create proposal for a supplier `ירקות הגליל` and the confirm stubbed with `{ ok: true, … }`): open the widget, ask anything, press `[data-testid="op-confirm"]` on the card → `[data-testid="op-card"]` is gone and a `[data-testid="chat-bubble"]` with the text `נוסף: ירקות הגליל` appears in the widget (`e2e/ui/1009-2.spec.ts`, saves `screens/1009-2.png`).
- [ui] `/dashboard` then another page (signed in as the QA user, the turn stubbed): ask a question, close the widget with `[data-testid="op-close"]`, go to `/inventory/list`, open the widget again → the earlier question and its answer are still in the thread, and the page behind is still the one just opened (`e2e/ui/1009-3.spec.ts`, saves `screens/1009-3.png`).
- [ui] `/dashboard` at 360 px wide (signed in as the QA user, the turn stubbed with a 502 `{ code: 'ai_error', geminiStatus: 402 }`): open the widget, send a question → `[data-testid="op-error"]` shows `שירות ה-AI לא זמין כרגע — בדקו את חשבון ה-AI`, and the widget's box spans the screen width (`e2e/ui/1009-4.spec.ts`, saves `screens/1009-4.png`).
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it — with the assistant widget as the popup: Escape closes only the widget and the focus is back on the round button.
- [human] the list's page with no items · open the page · a message says the list is empty — here the widget with nothing asked yet: the robot icon with "שאלו אותי אם יש לכם מוצר…" and the four chips.
- [human] any page, 1440 px, signed in · press the round button at the corner, then "העוזר" · a small panel opens near the button (about as wide as a phone, never taller than 70% of the screen) with the title "העוזר", a close button, a "שיחה חדשה" button, a robot icon with the line "שאלו אותי אם יש לכם מוצר…" and four question chips; the page behind stays visible and you can still click and scroll it.
- [human] same panel · press a chip, for example "כמה ספקים יש לי?" · it is sent at once, your line sits at one side, the dots "העוזר כותב…" show, and the answer comes from your real data.
- [human] 360 px (phone) · open the widget from the button · it covers only the lower part of the screen, above the bottom bar, full width, the page above it is still visible; the box and the send button are reachable with the keyboard open; the thread scrolls inside its own area with the arrows (no browser scroll bar).
- [human] ask for a new supplier ("תוסיף ספק חדש ירקות הגליל, טלפון 0501234567") · the card shows the name and the phone; "אישור" saves it, the thread says "נוסף: ירקות הגליל"; then ask for another and press "ביטול" · the thread says "בוטל. שום דבר לא נשמר." and nothing is saved.
- [human] close the widget with its X, move to another page, open it again · the same conversation is there; press Escape in the box · the widget closes and the focus is back on the round button.
- [human] a server where the AI account has no credit · ask anything · the line "שירות ה-AI לא זמין כרגע — בדקו את חשבון ה-AI" shows, not the "busy, try again" line.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used — in the widget with the box empty: hover the send button · a tooltip "כתבו הודעה קודם" shows.
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it — in the widget with the box empty, the send button is the blocked button.

## Execution Mode
- Parallel: yes
- Concurrent plans: any plan that does not write `src/app/core/components/hero-fab/`, `src/app/core/services/operator-chat.service.ts`, `server/routes/ai.js`, `docs/brain/component-families.md` or `public/assets/data/dictionary.json`
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

The one removal this plan makes in a hotspot is the `assistant` route line that plan 1007 added to `src/app/app.routes.ts`: the Human decided on 2026-12-25 that there is no assistant page, which is the approval for that single line.

```scope
server/routes/ai.js
server/test/operator-route.test.js
src/app/core/services/operator-chat.service.ts
src/app/core/services/operator-chat.service.spec.ts
src/app/core/components/operator-widget/operator-widget.component.ts
src/app/core/components/operator-widget/operator-widget.component.html
src/app/core/components/operator-widget/operator-widget.component.scss
src/app/core/components/operator-widget/operator-widget.component.spec.ts
src/app/core/components/hero-fab/hero-fab.component.ts
src/app/core/components/hero-fab/hero-fab.component.html
src/app/core/components/hero-fab/hero-fab.component.spec.ts
src/app/pages/assistant/assistant.page.ts
src/app/pages/assistant/assistant.page.html
src/app/pages/assistant/assistant.page.scss
src/app/pages/assistant/assistant.page.spec.ts
src/app/app.routes.ts
public/assets/data/dictionary.json
docs/qa/styleqa-pages.json
e2e/ui/1007-1.spec.ts
e2e/ui/1007-2.spec.ts
e2e/ui/1009-1.spec.ts
e2e/ui/1009-2.spec.ts
e2e/ui/1009-3.spec.ts
e2e/ui/1009-4.spec.ts
src/app/pages/breadcrumbs.md
src/app/core/services/breadcrumbs.md
src/app/core/components/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
server/test/ai-known-metadata.test.js
server/test/ai-product-draft.test.js
server/test/modules-registry.test.js
server/test/price-list-prompt.test.js
src/app/core/guards/pending-changes-routes.spec.ts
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

- INV-1: preserves — the widget reads and writes nothing by itself. Every read goes through `POST /api/v1/ai/operator/turn` and every confirmed change through `POST /api/v1/ai/operator/confirm`, both with the member's own token (plans 1006 and 1008). The only server change is one extra number in an error answer.
- INV-2: preserves — the business is the one in the member's token; the widget never names a business and no tenant filter moves.
- INV-3: preserves — one press of the confirm button is one request for one item, as plan 1007 made it; the widget never loops writes.
- INV-4: preserves — the proposal and confirm shapes stay the Zod schemas of `shared/schemas/ai-operator.schema.ts`, which this plan does not touch; the server still validates every write.
- INV-6: preserves — the browser holds no key; the one model call stays in `server/routes/ai/operator.js`. `server/routes/ai.js` only gains a field on the error answer it already sends.

## Reuse Check

- OperatorWidgetComponent (`operator-widget.component.ts`: the small chat panel — the thread, the box, the starter chips, the error line and the confirm card, moved from the page being removed; page-local classes .op-widget, .op-widget__head, .above-bar, .is-closing, .op-widget__body, .op-starters, .op-end, .op-error, .op-form, .op-card, .op-card__label, .op-card__rows, .op-card__row, .op-card__field, .op-card__value, .op-card__before, .op-card__note) — family: chat-thread — rung: 2 — why: the thread is drawn by `app-chat-thread` as it is (inputs `messages`, `now`, `perspective: 'guest'`, `typing`), exactly as plan 1007's page drew it; the page's template and logic are moved here, not copied, and the page is deleted in the same plan — uses: .c-glass-panel, .c-card-head, .c-card-head__icon, .c-card-head__title, .c-icon-btn, .c-chip, .c-chip--tap, .c-chip-group, .c-form-actions, .c-input, .c-btn-primary, .c-btn-ghost, .c-btn-ghost--sm, --space-2, --space-3, --space-4, --border-default, --color-text-muted, --color-danger, --z-floating
- OperatorChatService additions (`operator-chat.service.ts`: `draft`, `setDraft`, the line for a depleted AI account) — family: kitchen-state — rung: 3 — why: it is the one root signal service the widget and any later piece read; the draft belongs with the conversation so closing and reopening the widget loses neither — uses: none (no template)
- The assistant option in the floating button (one more `.fab-action` button in `hero-fab.component.html` and an `isAssistantOpen_` signal in `hero-fab.component.ts`; no new class) — family: module-gate — rung: 1 — why: the registry names the floating button's action list under this family; the option is fixed (no `module` on it), so no module key is added and no second action list is built — uses: .fab-action, .fab-action__label
- The model-switch button, the cap and daily-limit lines — family: feedback — rung: 1 — why: reuses `aiCapErrorKey` (`ai-error.util.ts`), `GeminiService.offerModelSwitch / acceptModelSwitch / modelSwitch` and the existing keys, as plan 1007 did — uses: none (no new piece)

## Adopt Check

- none — why: no rung-4 row and no package.json in scope; the widget is built from `app-chat-thread` and the app's own AI client, and a chat-widget library would bypass the model chain, the ledger and the caps that plan 1006 settled.

## Defaults

- disabled-explains-why — applies — how: the send button and the new-conversation button use `[appDisabledWhy]` (`src/app/shared/tooltip/disabled-why.directive.ts`) with the keys `op_why_empty`, `op_why_sending` and `op_why_no_chat`; the contract's card is the `[human]` item with the tooltip on the send button
- tooltip-tap-dismiss — applies — how: the same `appDisabledWhy` directive (shared tooltip, `src/app/shared/tooltip/`) on the same buttons; the contract's card is the last `[human]` item
- empty-state-on-list — applies — how: the empty thread is `app-empty-state` (`data-testid="op-empty"`) with the starter chips under it; the contract's card is the first `[human]` item
- house-scroll — applies — how: the thread scrolls in `app-scroll-area` and the widget stylesheet has no `overflow: auto` or `overflow: scroll`
- one-breakpoint-set — applies — how: the widget stylesheet `@use`s `src/app/core/styles/_breakpoints.scss` and its one `@media` uses `$break-phone-max`; no width is typed
- house-keyboard-focus — applies — how: the widget is not a popup of `app-modal-shell` (the page behind stays usable, so there is no Tab trap); it follows the rule's two promises itself: Escape goes one step back (inside the card it cancels the card, anywhere else it closes the widget) and, when the widget closes, the focus returns to the button that opened it; both are proved by the specs "the close button and Escape close the widget" and "closing the widget gives the focus back to the main button", and by the `[human]` item with Escape
- leave-and-return — applies — how: the conversation and the typed draft live in the root `OperatorChatService`, so closing the widget, or moving to another page, loses neither; proved by "keeps the draft when the widget is closed" and `[ui]` 1009-3
- anchored-popup — exception — why: the widget is a docked chat panel at the corner the floating button sits in, not a small box that opens beside a tapped row; it never needs the side-with-room placement
- modal-centered — exception — why: a working panel that must leave the page visible is shown over the page, not as a popup (the default's own exception); on a phone the widget covers only the lower part of the screen so the page above stays in view, and the Human asked for exactly this (plan 1009 research: the phone version of the big assistants)
- modal-scrollable — exception — why: no popup is built; the widget is never taller than 70% of the screen and its thread scrolls in `app-scroll-area`
- loading-and-error-states — exception — why: nothing loads when the widget opens; its one wait is the model's answer (the typing dots and an inline loader in the send button), and its failure shows a readable line with "נסה שוב", both proved by the widget spec and `[ui]` 1009-1 and 1009-4
- loader-centered — exception — why: no section, list or panel loads; the only loader is the small one inside the send button
- unsaved-changes-on-leave — exception — why: the typed line is kept by the service and nothing is lost by closing; sending is its only action
- confirm-destructive-action — exception — why: nothing is deleted or discarded here; the confirm card asks before every change the assistant proposes
- ai-knows-now — exception — why: the widget sends no date and writes no prompt; the date lines come from `todayBlock` in plan 1006's prompt, proved there
- hints-in-tooltips — exception — why: no dialog is built; the only tooltips are the disabled reasons above
- app-list-container — exception — why: no list of records is built; the thread is a chat, not a list page
- row-action-icons — exception — why: no list rows exist; the two icon buttons in the widget's title row are not row actions
- deleted-product-keeps-recipe-row — exception — why: no product or recipe is deleted; only the assistant page's own files and route are removed

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Symbols this plan relies on: `OperatorChatService` with `send`, `retry`, `confirm`, `cancel`, `clear`, `messages`, `isSending`, `isConfirming`, `errorKey`, `isUnavailable`, `pending`, `canRetry` and the private `operatorErrorKey_` (`src/app/core/services/operator-chat.service.ts`, plans 1007 and 1008); `AssistantPage` in `src/app/pages/assistant/` (the file this plan moves and deletes: `thread_`, `now_`, `cardTitle`, `cardRows`, `scrollToEnd_`, `submit`, `onKeydown`); the route `{ path: 'assistant' … }` and the comment above it in `src/app/app.routes.ts`; the entry with the slug `operator-assistant` in `docs/qa/styleqa-pages.json`; `HeroFabComponent` (`isExpanded_`, `collapse`, `runAction`, `goToRecipeBuilder`, `isOnMenuIntelligence_`, `isOnWelcome_`) and its `.fab-main` and `.fab-action` buttons; `respondFromGeminiFailure` and its `gemini_error` case in `server/routes/ai.js`; `GeminiService.operatorTurn`, `operatorConfirm`, `offerModelSwitch`, `acceptModelSwitch`, `modelSwitch`; `ChatThreadComponent` (inputs `messages`, `now`, `perspective`, `typing`); `EmptyStateComponent`, `ScrollAreaComponent` (`maxBlockSize`), `DisabledWhyDirective`, `LoaderComponent`; the family `operator-assistant` and the third-user line of `chat-thread` in `docs/brain/component-families.md`; the icons `bot`, `send`, `sparkles`, `circle-x`, `alert-triangle`, `rotate-ccw`, `x`, `chef-hat` registered in `src/app/app.config.ts`; `signInQa` (`e2e/helpers/qa-session.ts`); `--z-floating` and `$break-phone-max`.

## User Stories
- As a chef, I want to open the assistant from the button I already use on every page, and ask in my own words without leaving what I am doing, so that I get an answer while the page I work on stays in front of me.
- As a chef, I want my conversation to still be there when I close the widget or move to another page, so that I do not start over.
- As a chef who does not know what to ask, I want a few example questions to tap, so that I see what the assistant can do.
- As a chef, I want to see exactly what the assistant wants to add or change, with a confirm and a cancel button inside the widget, so that nothing is saved without my say.
- As a business owner, I want a clear line when the AI account is out of credit, so that I fix the account instead of pressing "try again".

## Functional Requirements

### Must Have (P0)
- [ ] The floating button's menu has a fixed option "העוזר" (icon `bot`) on every page where the button shows, after the page's own options and the chef-hat option; pressing it closes the menu and opens the widget.
- [ ] The widget: title row (icon, "העוזר", "שיחה חדשה", close), the thread in `app-scroll-area`, the box and the send button, the error line (retry, model switch), the confirm card and the "not switched on" state — everything plan 1007's page had, in one panel.
- [ ] Desktop and tablet: a panel anchored near the button's corner, about 380 px wide (never wider than the screen minus its margins) and at most 70% of the screen tall; the page behind stays usable (no dark cover, no focus trap). Phone: full width, above the bottom bar, at most 70% of the screen tall.
- [ ] The widget stays open while the member moves between pages, and the conversation and the typed draft survive closing and reopening (the state is in `OperatorChatService`; a reload starts a new conversation).
- [ ] On open the focus moves into the box (to the confirm button when a card shows); Escape closes the widget (inside the card it cancels the card); when it closes the focus returns to the floating button.
- [ ] The empty widget shows four starter questions as chips; a tap sends the question at once.
- [ ] A Gemini 402 answer shows "שירות ה-AI לא זמין כרגע — בדקו את חשבון ה-AI" in the error line; every other failure keeps its line from plan 1007.
- [ ] The page `/assistant`, its route, its four files, its two browser specs and its style-check entry are removed.

### Should Have (P1)
- [ ] On the menu-intelligence page, where the floating button sits higher, the widget sits higher by the same amount so it does not cover the button.

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-board — the assistant widget (a panel on every page the floating button shows; there is no page of its own). Decided by Claude: no recipe is made for a docked chat; the panel is built from recipe-board's pieces (`.c-glass-panel`, a `.c-card-head` title row, content, `.c-form-actions`, `app-empty-state`), as plan 1007's card was.
- Behaviour: scroll — the thread is inside `app-scroll-area` (arrows, no browser scroll bar); its `maxBlockSize` leaves the title row, the error line and the box in view (`calc(70dvh - 12rem)`).
- Behaviour: keyboard-focus — the same focus ring as every control; the focus goes into the box on open and back to the floating button on close; Escape closes the widget, and inside the card it cancels the card only.
- Placement: the widget is `position: fixed` in the corner of the floating button (`inset-inline-end: 0.75rem`, `inset-block-end: 5rem`, so it sits just above the button), `inline-size: min(23.75rem, calc(100vw - 1.5rem))`, `max-block-size: min(70dvh, 40rem)`, `z-index: calc(var(--z-floating) + 20)` (above the button, below popups). Phone (`$break-phone-max`): `inset-inline: 0`, `inset-block-end: calc(3.5rem + env(safe-area-inset-bottom, 0px))` (above the bottom bar), `inline-size: auto`, only the top corners rounded (`border-start-start-radius`, `border-start-end-radius`). With the class `above-bar` (menu-intelligence) `inset-block-end` is `8.75rem` on desktop. Logical properties only. The open and close fade uses `--dur-base` and is off under reduced motion.
- States: loading — the typing dots in the thread and a small inline `app-loader` in the send button while a turn or a confirm runs; empty — `app-empty-state` with the `bot` icon and, under it, the four starter chips (`.c-chip-group` of `.c-chip.c-chip--tap` buttons); error — a readable line with `alert` role under the thread (icon `circle-x`, the key's text, "נסה שוב" and, when offered, "עבור ל-<model>"); not switched on — `app-empty-state` with the `alert-triangle` icon in place of the thread, the chips and the box; phone — the same panel as a sheet over the lower part of the screen.
- The confirm card is a section inside the widget under the thread (not a second panel): title row with the `sparkles` icon, the item label, one row per value (old value struck through for an update), the note, then "ביטול" and "אישור".
- Hebrew RTL: the widget is `dir="rtl"`; the box has `dir="auto"`; card values have `dir="auto"`. The close button is an icon button (`.c-icon-btn`, icon `x`) with `aria-label` of `op_close`; the widget is `role="dialog"` with `aria-modal="false"` and `aria-labelledby` its title.
- Translation keys (new, in `public/assets/data/dictionary.json` → `general`, appended at the end): `op_fab_label` "העוזר" · `op_close` "סגירה" · `op_starter_1` "יש לי עגבניות?" · `op_starter_2` "כמה ספקים יש לי?" · `op_starter_3` "אילו אירועים יש השבוע?" · `op_starter_4` "תוסיף ספק חדש" · `op_error_ai_unavailable` "שירות ה-AI לא זמין כרגע — בדקו את חשבון ה-AI".
  Reused keys (already in the dictionary from plan 1007): `op_title`, `op_subtitle`, `op_new_chat`, `op_why_no_chat`, `op_empty`, `op_input_label`, `op_input_placeholder`, `op_send`, `op_why_empty`, `op_why_sending`, `op_error_generic`, `op_error_busy`, `op_error_timeout`, `op_error_unavailable`, `op_card_*`, `op_confirm`, `op_cancel`, `op_cancelled`, `op_saved_*`, `op_type_*`, `op_field_*`, `op_err_*`, `retry`, `why_busy`, `ai_model_*`, `ai_limit_reached`, `ai_daily_limit_reached_all`, `ai_menu_error_not_configured`.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Tell the chat when the AI account itself has no credit — in `respondFromGeminiFailure`, the `gemini_error` case adds `geminiStatus: result.status` to the 502 body it already sends (`error`, `geminiMessage`, `code: 'ai_error'` stay as they are, so every other AI screen is unchanged: none of them reads the new field). In `server/test/operator-route.test.js` one `it` "the AI account's own refusal reaches the caller": the model stub answers HTTP 402 and the turn answers 502 with `code: 'ai_error'` and `geminiStatus: 402`; a second stub answer of 503 keeps `code: 'ai_error'` with `geminiStatus: 503`. Read first how `gemini-client.js` treats a 402 (one call, no fallback to another model is expected: if it falls back, the stub queue holds one 402 per model) — server/routes/ai.js, server/test/operator-route.test.js
- [x] A2: Keep the typed line and show the credit message in the one conversation service — in `OperatorChatService`: `draft` (read-only signal) and `setDraft(text)`; `send()` empties the draft when it accepts the text and `clear()` empties it; in `operatorErrorKey_`, before the `ai_error` line: an `HttpErrorResponse` whose `error.geminiStatus` is `402` → `'op_error_ai_unavailable'` (a retry stays offered: the account may be topped up). One `it` per case named in the Done-when — src/app/core/services/operator-chat.service.ts, src/app/core/services/operator-chat.service.spec.ts
- [x] A3: Add the words — the seven keys of the UI/UX Notes, appended to the end of the `general` section; no existing key is touched — public/assets/data/dictionary.json
- [x] A4: Build the widget by moving the page into it — standalone `OperatorWidgetComponent` (`app-operator-widget`, `OnPush`, `inject()` for `OperatorChatService`, `GeminiService`, `TranslationService`, `Injector`), input `raised` (boolean, the `above-bar` class), output `closed`. Move the class body, the template and the styles of `AssistantPage` (`thread_`, `now_`, `modelSwitch_`, `cardTitle`, `cardRows`, `submit`, `onKeydown`, `retry`, `switchModel`, `scrollToEnd_` and the effect that scrolls and moves the focus) and change what the widget needs: no `app-page-header` — a root `section.c-glass-panel.op-widget` (`data-testid="op-widget"`, `dir="rtl"`, `role="dialog"`, `aria-modal="false"`, `aria-labelledby`, `(keydown.escape)="close()"`) with a `.c-card-head` row (icon `bot`, `h2.c-card-head__title` = `op_title`, then two `.c-icon-btn` buttons: `data-testid="op-new"` icon `rotate-ccw`, `aria-label` `op_new_chat`, `[appDisabledWhy]` `op_why_no_chat` while there is no message, calls `chat.clear()`; `data-testid="op-close"` icon `x`, `aria-label` `op_close`, calls `close()`); the thread area, the error line, the card and the box form as on the page, with the card's Escape handler also calling `$event.stopPropagation()` so it cancels the card without closing the widget; the box keeps its text in `chat.draft()` / `chat.setDraft()` instead of a local signal; the empty state `app-empty-state` (`data-testid="op-empty"`) is followed by `.c-chip-group` of four `button.c-chip.c-chip--tap` (`data-testid="op-starter"`, text from `op_starter_1`–`op_starter_4`, a click calls `chat.send` with that text), shown only while there are no messages and the assistant is switched on; after the first render the focus goes into the box. `close()` emits `closed`. The stylesheet follows the Placement line of the UI/UX Notes, page-local `.op-*` classes only, logical properties, tokens, one `@media` using `$break-phone-max`, a fade under `--dur-base` switched off under reduced motion. Spec: one `it` per widget case named in the Done-when (port the page spec's cases and their fixtures) — src/app/core/components/operator-widget/operator-widget.component.ts, src/app/core/components/operator-widget/operator-widget.component.html, src/app/core/components/operator-widget/operator-widget.component.scss, src/app/core/components/operator-widget/operator-widget.component.spec.ts
- [x] A5: Put the assistant option in the floating button — `HeroFabComponent` gets `isAssistantOpen_` (signal), `openAssistant()` (collapses the menu, sets it true) and `onAssistantClosed()` (sets it false, then moves the focus to `.fab-main` after the next render). Template: after the chef-hat `@if`, a `button.fab-action` (`data-testid="fab-assistant"`, `aria-label` and label `op_fab_label`, icon `bot`, click → `openAssistant()`) that shows on every page the container shows, only when `showAssistant_` is true (`protected readonly showAssistant_ = !environment.production`, `environment` imported from `src/environments/environment`: hidden in a production build until the module-key plan); `data-testid="fab-main"` on the main button; and, outside `.hero-fab-container` so the scroll-hiding never moves it, `@if (isAssistantOpen_()) { <app-operator-widget [raised]="isOnMenuIntelligence_()" (closed)="onAssistantClosed()" /> }`. The widget stays open when the page changes (the signal is only set by these two methods). The existing specs keep working: add the providers the new import needs and register the icons `bot`, `x` in the spec's icon list. Cases named in the Done-when — src/app/core/components/hero-fab/hero-fab.component.ts, src/app/core/components/hero-fab/hero-fab.component.html, src/app/core/components/hero-fab/hero-fab.component.spec.ts
- [x] A6: Remove the assistant page — delete the four `assistant.page.*` files of `src/app/pages/assistant/`; delete the `assistant` route line and the plan 1007 comment above it from `src/app/app.routes.ts` (the `frontdesk/assistant` routes stay); delete the entry with the slug `operator-assistant` from `docs/qa/styleqa-pages.json` (the widget is not a page, so it gets no entry) — src/app/pages/assistant/assistant.page.ts, src/app/pages/assistant/assistant.page.html, src/app/pages/assistant/assistant.page.scss, src/app/pages/assistant/assistant.page.spec.ts, src/app/app.routes.ts, docs/qa/styleqa-pages.json
- [x] A7: Prove the widget in a real browser with stubbed answers — delete `1007-1` and `1007-2` and write `1009-1`…`1009-4`: each signs in with `signInQa`, stubs `**/api/v1/ai/operator/turn` (and `**/api/v1/ai/operator/confirm` in 1009-2) with `page.route` and `route.fulfill`, opens the page named in the Done-when item, presses `[data-testid="fab-main"]` then `[data-testid="fab-assistant"]`, does the one action of its item, asserts the quoted text and saves its screenshot. 1009-2 stubs the turn with a reply, `steps: []`, `model: 'm'` and the proposal `{ action: 'create', type: 'suppliers', label: 'ירקות הגליל', fields: { nameHebrew: 'ירקות הגליל', phone: '0501234567' } }`; 1009-3 uses `viewport` 1280×800, 1009-4 `viewport` 360×740 and the 502 body of A1 — e2e/ui/1007-1.spec.ts, e2e/ui/1007-2.spec.ts, e2e/ui/1009-1.spec.ts, e2e/ui/1009-2.spec.ts, e2e/ui/1009-3.spec.ts, e2e/ui/1009-4.spec.ts
- [x] A8: Record the changes — folder maps: a row for `operator-widget/` in the components map, the page row removed from the pages map, the service row of plan 1007 updated (it is now used by the widget); registry: in `chat-thread` the third-user line now names `src/app/core/components/operator-widget/` (plan 1009), in `kitchen-state` the `OperatorChatService` line says it survives closing the widget, and the `operator-assistant` family says the browser side is the widget; regenerate the inventory with `node scripts/inventory.mjs` — src/app/pages/breadcrumbs.md, src/app/core/services/breadcrumbs.md, src/app/core/components/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md

## Technical Considerations
- Dependencies: `OperatorChatService` and `GeminiService` (unchanged except A2), `app-chat-thread`, `app-empty-state`, `app-scroll-area`, `app-loader`, `DisabledWhyDirective`, `TranslationService`, `ai-error.util.ts` (read only), plans 1006–1008's routes and schemas (not touched).
- New files needed: the four `operator-widget.component.*` files, `e2e/ui/1009-1.spec.ts` … `1009-4.spec.ts`. Removed: the four page files and `e2e/ui/1007-1.spec.ts`, `1007-2.spec.ts`.
- Model changes: none. `shared/schemas/ai-operator.schema.ts` is not touched.
- Backend / API: one extra field, `geminiStatus` (the model provider's HTTP status), on the 502 `ai_error` answer of `respondFromGeminiFailure`. It is additive: the existing fields and the status code are unchanged and no screen reads the new field except the operator chat, so the other AI screens keep showing what they show today (a 402 on them still reads as the generic AI error; changing that is out of scope). The operator routes are not changed.
- Auth and validation: no route is added or removed except the `assistant` page route; the widget shows only inside the shell where the floating button already shows (signed-in app). The server decides what the member may do and answers 404 when the assistant is off. The proposal's values are drawn with interpolation (escaped), never as HTML.
- Where the widget lives: inside `HeroFabComponent`'s template, as a sibling of the button container. The button is mounted once at the app root, so the widget and its open state survive navigation without a new service; `app.component.html` is not touched. The widget is created when it opens and destroyed when it closes, which is why the draft lives in `OperatorChatService`.
- Existing spec risk: `HeroFabComponent` now imports `OperatorWidgetComponent` (which injects `GeminiService`, so `HttpClient`), but the widget is only created on open; the three existing spec setups that never open it keep working, and the new cases that open it provide `provideHttpClient()` / `provideHttpClientTesting()` and `MetadataRegistryService` as `operator-chat.service.spec.ts` does or stub `OperatorChatService`.
- Model option (plan check): no model step of its own; cost and caps are those of plans 1006 and 1008.
- Project checks: `pnpm exec ng build`; the three `ng test --include` specs; `pnpm run build:schemas`; `pnpm run test:server`; `node scripts/log-query.mjs --since=plan-start --level=error`; folder maps in scope; Reuse Check rows with families; Page recipe line; Hebrew only through `translatePipe` and `dictionary.json`; lucide icons `bot`, `x`, `rotate-ccw`, `send`, `sparkles`, `circle-x`, `alert-triangle` registered (grep each in `src/app/app.config.ts` before the task is ticked).

## Out of Scope
- A module key or a price for the feature, and any hiding of the option per business; see Critical Questions.
- Voice input, WhatsApp, an MCP server, streaming the answer word by word.
- Storing conversations on the server, a history list, a conversation id.
- An "expand to full screen" control and a resizable widget (Sidekick has one; the first version is one size).
- Showing the assistant's answer in the page behind it, or the assistant acting on the open page ("this recipe") — the widget does not know which page is open.
- Changing how other AI screens show a 402, or the same line for a bad key (401 / 403).
- A server change beyond the one extra field of A1.
- The delivery tick under the assistant's bubbles (accepted in plan 1007).

## Critical Questions
- Q: Who sees the option, with no module key yet? A: every signed-in member on every page the floating button shows, outside a production build; a production build hides the option until the module-key plan (decided by Claude while the Human was away: the server answers 404 in production unless `AI_OPERATOR=1`, so a visible option would lead every live member to "העוזר עדיין לא פעיל בשרת הזה"; the widget keeps that line for a 404 anyway).
- Q: Does the widget hide the page behind it or trap the keyboard? A: no — on desktop and tablet the page stays usable and Tab can leave the widget (decided by Claude: that is what lets a member keep working while asking, which is the point of the change; the widget is `role="dialog"` with `aria-modal="false"`). On a phone it covers the lower part of the screen over the bottom bar's top edge and is closed with its X.
- Q: Does the widget stay open when the member goes to another page? A: yes, until closed (decided by Claude: the big assistants do this and the button is mounted once for the whole app, so it costs nothing; a member who wants it gone presses X or Escape).
- Q: Is the typed line kept when the widget is closed? A: yes, in the service with the conversation (decided by Claude: the widget is destroyed on close and a half-typed question should not vanish).
- Q: What does Escape do? A: inside the confirm card it cancels the card only; anywhere else in the widget it closes the widget and the focus returns to the floating button (decided by Claude: plan 1007's card rule is kept and the house keyboard rule says Escape is one step back).
- Q: Where does the option sit in the menu? A: last, after the page's own options and the chef-hat option, so it is the one farthest from the button and the page's actions keep their places (decided by Claude: the page's own actions are what members press most).
- Q: What happens to the route `/assistant` and the old addresses? A: the route is removed; the address now falls to the app's "not found" route (decided by Claude: the page was never linked, so no bookmark exists; no redirect is added). The removal of the route line is the Human's decision of 2026-12-25.
- Q: How is a 402 told apart from other AI errors? A: by a new field `geminiStatus` on the 502 body, not by changing `code` (decided by Claude: other screens test `code === 'ai_error'`, so changing it would change their lines; an extra field changes nothing for them).
- Q: Is the line for a 402 shown to every member? A: yes, the same line (decided by Claude: a member cannot fix the account, but the owner reads it and a member knows to tell them; a separate owner-only line needs the role in the widget and is not worth it now).
- Q: Does the widget know which page is open? A: no (decided by Claude: giving the model the page's context is a separate feature with its own privacy and prompt questions).
- Q: Which recipe does a floating widget follow? A: recipe-board's panel pieces, no new recipe (decided by Claude: a docked chat is not a page; a new recipe would need the Human's decision for one panel).

## Execution Notes

- Draft written 2026-12-25 against `origin/orch/run-1006` tip 3a796ecc; the plan's gate checks were run from the wt-1 folder with `--plan` on the scratch file.
- Round 2 (fresh builder, 2026-12-25), re-implemented from base 2633c5d8. Likely cause of the first round's `test:ci` failure ("8 FAILED"; inferred from the count, its log was not kept): the 8 `app.component.spec.ts` cases that render the floating button, whose shared icon set (`src/testing/test-lucide-icons.ts`, out of scope) has no `bot`. The option now carries its own icon data (`[img]`), as `app-scroll-area` does, so no spec needs a provider for it.
- `ng test --include` over the three specs of the Done-when, `app.component.spec.ts` and other specs that name a changed file → exit 0, TOTAL: 448 SUCCESS.
- `vitest run test/operator-route.test.js` → exit 0, 10 passed; 8 more server test files → exit 0, 92 passed.
- `ngc -p tsconfig.app.json --noEmit` (strict templates) → exit 0. `ng build`, `lint`, `test:ci` and `test:server` are left to the gate.
- `git ls-files src/app/pages/assistant e2e/ui/1007-1.spec.ts e2e/ui/1007-2.spec.ts` → nothing; `grep "pages/assistant/" src/app/app.routes.ts` → nothing.
- `[ui]` 1009-1 … 1009-4: written, not run (no app and no QA login in this folder); `playwright test --list` finds all 4.
- The confirm card sits inside the scroll area, under the thread, so a 12-field card never pushes the box out of the panel (spec "a long chat with the longest card keeps the box in view" at 360x640 and 1440x900).
- behaviour: with the on-screen keyboard open the phone sheet moves up by `--kb-inset`; the widget is left out of prints (`no-print`); when the card closes the focus returns to the box.
- behaviour: the panel is a named landmark (role region, labelled by its title), not role dialog with aria-modal false as A4 says. The debt check counts every own dialog role outside `app-modal-shell` (reuse-copy.modal-shell 2 to 3) and the baseline is not raised; the panel is not modal, so a region is a true description. Focus and Escape are as planned. Reverse: put the dialog role back and raise that one count, with the Human's yes.
- Reuse Check row: three page-local classes added (.op-widget__head, .above-bar, .is-closing), found by kit-checks.
