# Plan 1018 — The member can attach a photo to the assistant chat, and the assistant reads it, fills what it can and asks once for the rest

Status: draft
Depends-on: 1017
Snapshot: 9508623c

> Size note for the Planner: about 19 paths in scope, but 5 are not real writing: 3 are the existing specs the photo change extends (`src/app/core/services/gemini.service.spec.ts`, `src/app/core/services/operator-chat.service.spec.ts`, `src/app/core/components/operator-widget/operator-widget.component.spec.ts`) and 2 are records (family registry, inventory). The builder writes one new test file and one browser spec, adds one optional field to the turn request, one tool (`show_link`) to the tool file of plan 1017, one section to the products skill and an attach button with its service methods. There is no natural cut inside the plan; A1 (server) and A3 (browser) can be built apart because A1 is proved by tests without a browser.

## Problem Statement

After plan 1017 the assistant can prepare and send, but its turn request is text only and the model request has no image part. The owner's list of 2026-12-25 adds: **from a picture** — the member can attach a photo (a product, an invoice, a menu); the assistant reads it, fills what it can and asks once for the rest ("Which unit and quantity, supplier and price?"), following the ask-once rule of the list (one short question for everything missing, required and optional together; a required slot is asked again, an optional one never twice).

What the code shows (read on 2026-12-25, branch `orch/run-1006`):

- **Images** — four routes already send a picture to the model as `inlineData` and ask for a vision model: `needsVision: true` or `needsMedia: 'image'` in `callGemini` filters the chain with `modelTakes(model, 'image')` (`VISION_MODEL_PATTERN` = `/^gemini-[\d.]+-flash/`, `server/services/gemini-client.js:73`). The browser sends the picture **inline in the JSON body** as `{ imageBase64, mimeType }` after `downscaleImage` (`GeminiService.encodeImage_`); the picture is never stored (receipt, menu, product routes). The body limit is 2 MB. The operator turn calls `callGemini` in `askOperatorModel` without `needsMedia`.
- **The operator turn** — `askOperatorModel` (`server/routes/ai/operator.js`) calls `callGemini` with no `needsMedia`; the request schema is `messages` (at most 40 of at most 4,000 characters) and `model`; the body limit of the app is 2 MB.
- **Links** — plan 1014 shows a link button under the assistant's bubble for each tool answer `{ error: 'action_off', page }`; there is no tool that answers a link by itself, which a photo of an invoice or a menu needs (those are more than one product and belong to the existing import pages).

This plan keeps the program's rule: **the model never writes.** A photo only helps the model prepare a card the member confirms; the picture is not stored and not logged.

## Goals & Success Criteria

**Primary:** the member attaches a photo of a product to the chat (paperclip, camera or file, one picture) and types "תוסיף את המוצר הזה"; the assistant says what it read, asks one question for what is missing and then shows a card; a photo of an invoice, a price list or a menu gets one sentence and a link button to the import page, not a card.

Server tests run with `pnpm run test:server` (on a plan branch it runs the test files the plan's diff names, `scripts/test-server.mjs`); each named case is one `it` title in the file named. Tests never call a real model: the model is a stubbed global `fetch`.

- [auto] `pnpm run test:server` → exit 0, and the output names `server/test/operator-photo.test.js` with no failed test; the existing operator turn, route and send tests still pass unchanged.
- [auto] `server/test/operator-photo.test.js` "the turn request takes one image of the allowed kinds": `operatorTurnRequestSchema` accepts `image: { mimeType: 'image/jpeg', base64: 'AAAA' }` for `image/jpeg`, `image/png` and `image/webp` and no image at all; refuses `image/gif`, `image/svg+xml`, an empty `base64`, a `base64` longer than `OPERATOR_IMAGE_MAX_BASE64` (1,500,000), an `images` array and an unknown key inside `image`; `OPERATOR_IMAGE_MAX_BASE64 + OPERATOR_MAX_MESSAGES * OPERATOR_TEXT_MAX * 2` is below 2,097,152 (the body limit).
- [auto] `server/test/operator-photo.test.js` "the model request carries the photo on the last user message": `buildOperatorBody({ messages, image: { mimeType: 'image/png', base64: 'QUJD' }, … })` has in the last `contents` item (role `user`) one `inlineData` part `{ mimeType: 'image/png', data: 'QUJD' }` and the text part; no other `contents` item has an `inlineData` part; the system instruction holds the photo rules of A9 only when an image is given; without an image there is no `inlineData` anywhere.
- [auto] `server/test/operator-photo.test.js` "the photo rides in every round of the turn": a scripted `ask` that calls `find_items` in round one and answers in round two sees `inlineData` in the body of both rounds and in the closing body (`toolsAllowed: false`); the number of `ask` calls equals that of the same script without a photo.
- [auto] `server/test/operator-photo.test.js` "the route asks for a vision model, counts like any turn and keeps no picture": the real app with a stubbed global `fetch` as the model: the request body that reaches the stub has the `inlineData` part with the posted data; the model named in the request URL satisfies `modelTakes(model, 'image')`; the usage rows written for the turn all have `feature: 'operator_turn'` (none `product_from_image`, `invoice_read` or `menu_import_dishes`), their number equals the number of model calls, and the business's `aiMonthlyScans` is unchanged; every object passed to the app log during the turn has no value longer than 300 characters and none equal to the posted data, and the `operator.turn.ok` object has `hasImage: true`; the picture is in no collection (the `files` and `aiDrafts` collections are empty).
- [auto] `server/test/operator-photo.test.js` "a wrong or too large photo is refused before any model call": a body with `image/gif`, with a `base64` over the limit and with an `image` and no text each answers 400 `{ error: 'INVALID_REQUEST' }` and the stubbed `fetch` got no call.
- [auto] `server/test/operator-photo.test.js` "a chain with no vision model makes no call": with `GEMINI_MODEL_CHAIN` (or the chain helper the other media tests of the Gemini client use) set to models that do not take images, a turn with a photo answers the same exhausted answer as `callGemini` gives for `needsMedia: 'image'`, the stubbed `fetch` got no call and the log holds `ai.media.no_model`; the same turn without a photo still works.
- [auto] `server/test/operator-photo.test.js` "a link from show_link reaches the answer": a scripted model that calls `show_link { page: 'menu_import' }` gives a turn answer with `links` `[{ label: 'ייבוא תפריט מתמונה', page: '/recipe-book/import' }]`; the same link twice gives one; an `action_off` page and a `show_link` link together give both, at most 3 in all (the rule of plan 1014).
- [auto] `server/test/operator-photo.test.js` "a photo of a product reaches a card with what was read": a stubbed model that answers `load_skill` for `products`, then `propose_create { type: 'products', fields: { nameHebrew: 'חומוס', baseUnit: 'kg' } }` gives a turn `plan` of one create step and writes nothing; a model that answers `missing_fields` is asked once and its closing text is returned (the one question is the model's job and is judged in the `[human]` items).
- [auto] `server/test/operator-photo.test.js` "show_link names the two import pages": `show_link { page: 'price_import' }` answers `{ link: { label: 'ייבוא מחירון או חשבונית', page: '/inventory/import' } }`; `show_link { page: 'menu_import' }` answers `{ link: { label: 'ייבוא תפריט מתמונה', page: '/recipe-book/import' } }`; any other value answers `bad_args`; no API call is made.
- [auto] `server/test/operator-photo.test.js` "the products skill reads a photo": `loadSkill('products')` loads, its body is at most 40 lines, holds the heading `from-photo` and a line that says to ask once, and its `tools` include `show_link`; for a staff user the skill's from-photo text says that price and supplier are left out.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/gemini.service.spec.ts --include=src/app/core/services/operator-chat.service.spec.ts --include=src/app/core/components/operator-widget/operator-widget.component.spec.ts` passes, with these named cases (each is one `it` title in the file named; the cases of plans 1007, 1009, 1014 and 1017 in these files keep passing):
  - `src/app/core/services/gemini.service.spec.ts` "sends the photo with the turn": `operatorTurn(history, image)` posts `{ messages, image: { mimeType, base64 } }` once to `operator/turn`; without an image there is no `image` key; "shrinks a big photo and refuses what is not a picture": `encodeOperatorImage(file)` of a 3 MB image calls `downscaleImage` and returns a base64 of at most `OPERATOR_IMAGE_MAX_BASE64`, retries once smaller when it is over, throws `image_too_large` when it still is, and throws `image_type` for `image/gif` and for a text file.
  - `src/app/core/services/operator-chat.service.spec.ts` "keeps one photo and sends it once": `attach(file)` makes `attachment()` `{ name, mimeType }` (the data is not a signal); a second `attach` replaces it; `send('…')` posts the image with the turn and `attachment()` is `null` after the answer; "retry sends the same photo again": a failed turn keeps the photo and `retry()` posts it again; "sends a default text when the box is empty": `send('')` with a photo posts the text of `op_photo_default_text`; "shows why a photo was refused": `attach` of a gif sets `errorKey()` to `op_attach_err_type`, of a too large image `op_attach_err_size`, of an unreadable file `op_attach_err_read`, and `attachment()` stays `null`; "a new conversation drops the photo": `clear()` makes `attachment()` `null`.
  - `src/app/core/components/operator-widget/operator-widget.component.spec.ts` "has an attach button that takes only pictures": `[data-testid="op-attach"]` is a file input with `accept` `image/jpeg,image/png,image/webp`, no `capture` attribute, hidden, and `[data-testid="op-attach-button"]` (a button with the accessible name of `op_attach`) opens it; choosing a file calls `chat.attach` once.
  - "shows the chosen photo and lets it go": with `attachment()` set, `[data-testid="op-attachment"]` shows the file name and `[data-testid="op-attachment-remove"]` calls `chat.detach` once; the send button is enabled with a photo and an empty box; with a pending card the attach button is still there.
  - "the box keeps its place with a photo": at 360×640 and 1440×900 `[data-testid="op-input"]` and `[data-testid="op-attach-button"]` are inside the widget's box with a photo chosen.
- [auto] `pnpm run build:schemas` → exit 0.
- [auto] `pnpm exec ng build` → exit 0.
- [auto] `node scripts/reuse-lint.mjs --check-registry` → exit 0, and `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/operator-coverage.mjs` → exit 0 and its output has the line `COVERAGE: ok` (the products skill still lists its actions and pages).
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `/dashboard` (the turn stubbed with a short reply; a 1×1 PNG file prepared by the spec): open the widget, press `[data-testid="op-attach-button"]`, choose the file with the input `[data-testid="op-attach"]` → `[data-testid="op-attachment"]` shows the file name; type `מה זה?` and press `[data-testid="op-send"]` → the request body of the turn has `image.mimeType` `image/png` and the last message `מה זה?`, `[data-testid="op-attachment"]` is gone and the stubbed reply is shown; a second send has no `image` key (`e2e/ui/1018-1.spec.ts`, saves `screens/1018-1.png`).
- [human] Assistant widget (owner; dev server with the AI key; a photo of a packaged product on the phone or in a file) · press the paperclip, choose the photo, type "תוסיף את המוצר הזה" · the assistant's reply says what it read from the photo (name, brand, size) and asks **one** question for what is missing (for example the unit, the supplier and the price); answer in one line · a card to add the product shows the values read and the answers; press "אישור" · the product is in the list.
- [human] Assistant widget, a photo of an invoice and then a photo of a printed menu · type "תוסיף את זה" with each · the assistant says in one sentence that this is more than one item and shows a button that opens the invoice and price list import page, and the menu import page, and does not propose a card.
- [human] Assistant widget on the phone at 360 px · attach a photo with the phone's camera or gallery, send it · the photo's name shows above the box, the box and the send button stay in view, and the photo is gone from the box after the answer.

## Execution Mode
- Parallel: no
- Concurrent plans: none — it edits the files every operator plan touches (`shared/schemas/ai-operator.schema.ts`, `server/services/operator-*.js`, `server/routes/ai/operator.js`, `docs/brain/component-families.md`, the widget and the chat service)
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/ai-operator.schema.ts
server/operator/skills/products.md
server/services/operator-action-tools.js
server/services/operator-prompt.js
server/services/operator-turn.js
server/routes/ai/operator.js
server/test/operator-photo.test.js
src/app/core/services/gemini.service.ts
src/app/core/services/gemini.service.spec.ts
src/app/core/services/operator-chat.service.ts
src/app/core/services/operator-chat.service.spec.ts
src/app/core/components/operator-widget/operator-widget.component.ts
src/app/core/components/operator-widget/operator-widget.component.html
src/app/core/components/operator-widget/operator-widget.component.scss
src/app/core/components/operator-widget/operator-widget.component.spec.ts
public/assets/data/dictionary.json
e2e/ui/1018-1.spec.ts
docs/brain/component-families.md
docs/brain/inventory.md
server/test/operator-turn.test.js
server/test/operator-write-tools.test.js
src/app/core/components/hero-fab/hero-fab.component.spec.ts
src/app/core/services/product-name-matcher.service.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the photo adds no authority: the turn route keeps `verifyToken` and the operator limiter, the model still only prepares, every write is still the confirm route with the member's token; `show_link` answers a fixed page of the app and touches no data.
- INV-2: preserves — the new code holds no database call and no scoped query; the photo is in no collection.
- INV-4: preserves — the new request field `image` is a Zod schema in `shared/schemas/ai-operator.schema.ts` (type and size checked before any model call); no entity shape changes.
- INV-6: preserves — the photo reaches the model only through `askOperatorModel` → `callGemini` in `server/routes/ai/operator.js` (still the one model call of the operator, now with `needsMedia: 'image'`); the browser holds no key and calls no model; the browser sends the photo to the app's own route like the four existing image routes.

## Reuse Check

- `show_link` (`server/services/operator-action-tools.js`: declaration and runner of a closed two-page table) — family: operator-assistant — rung: 3 — why: the tool file of plan 1017 gets one more tool of the same shape, registered in the one `allDeclarations`; the pages are the app's existing import pages — uses: none (server, no template)
- the attach button and the photo chip of the widget (`.op-attach`, `.op-attachment` in `OperatorWidgetComponent`; `attach`, `detach`, `attachment` in `OperatorChatService`; `encodeOperatorImage` in `GeminiService`) — family: kitchen-state — rung: 3 — why: the photo belongs to the one conversation held by the root chat service (closing the widget keeps it, like the typed line); the picture is shrunk by the existing `downscaleImage` and encoded by the existing `encodeImage_` of `GeminiService` (rung 1, reused, not copied); the button uses `.c-btn-ghost` — uses: .c-btn-ghost, .c-btn-ghost--sm, .c-chip, --space-2

## Adopt Check

- none — why: no rung-4 row and no package.json in scope; the photo is shrunk and encoded by the app's existing image helpers and sent to the existing model proxy

## Defaults

- disabled-explains-why — exception — why: the attach and remove buttons are never disabled; the confirm and cancel buttons are plan 1014's
- loading-and-error-states — applies — how: a refused or unreadable photo shows a readable `op_attach_err_*` line in the existing `op-error` area, proved by the service cases
- one-breakpoint-set — applies — how: the widget stylesheet keeps its one `@use` of `src/app/core/styles/_breakpoints.scss`; the attachment chip types no width in a media query
- house-keyboard-focus — applies — how: the attach button, the remove button and the file input follow the widget's tab order with the shared focus ring
- leave-and-return — applies — how: the chosen photo lives in the root `OperatorChatService`, so closing the widget or moving to another page keeps it; the case "keeps one photo and sends it once"
- tooltip-tap-dismiss — exception — why: no new tooltip; the attach button has an accessible name and no hover hint
- confirm-destructive-action — exception — why: nothing is deleted or sent by a photo; it only helps prepare a card that waits for the member's confirm
- activity-log-on-write — exception — why: a photo writes nothing; the card's confirm is logged by plan 1012's log, and the picture is not part of any log row
- unit-dropdown-add — exception — why: no dropdown; a unit read from a photo goes through `resolve_key` and an unknown one is asked, never created (action J1)
- ai-knows-now — exception — why: `todayBlock` stays in the system instruction; a photo adds no date logic
- unsaved-changes-on-leave — exception — why: nothing typed is lost by closing; the draft and the photo are kept by the root service
- empty-state-on-list — exception — why: no list is built
- app-list-container — exception — why: no list page is built
- row-action-icons — exception — why: no list rows with actions exist
- live-summary — exception — why: no form with a summary is built
- deleted-product-keeps-recipe-row — exception — why: no product is deleted here
- house-scroll — exception — why: the chip sits in the form row, outside the scroll area, and adds no overflow rule
- modal-centered — exception — why: the widget stays a docked panel; no popup is built
- modal-scrollable — exception — why: no popup is built
- anchored-popup — exception — why: no small box that opens beside a tapped row is built
- loader-centered — exception — why: no section or panel loads
- hints-in-tooltips — exception — why: no dialog is built

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Symbols this plan relies on; the builder reads how they are really exported **before A1** and writes any difference into the Execution Notes: from plan 1017 `ACTION_TOOLS`, `actionDeclarations`, `runActionTool` (`server/services/operator-action-tools.js`) and the `links` list of the turn answer; from plans 1011–1014 `runOperatorTurn`, `buildOperatorBody`, `OPERATOR_SYSTEM_PROMPT`, `allDeclarations` (`server/services/operator-turn.js`, `operator-prompt.js`), `askOperatorModel` and the `POST /turn` handler with its `links` builder (`server/routes/ai/operator.js`), `operatorTurnRequestSchema`, `OPERATOR_MAX_MESSAGES`, `OPERATOR_TEXT_MAX` (`shared/schemas/ai-operator.schema.ts`), `loadSkill`, the skill file format of `server/operator/skills/suppliers.md` (header lines `key: <JSON>`, body of at most 40 lines) and `server/operator/skills/products.md`, `OperatorChatService` (`send`, `retry`, `clear`, `errorKey`, `pending`, `result`) and `GeminiService.operatorTurn`, the widget's template ids `op-input`, `op-send`, `op-error`, `op-link`; from the app `callGemini` with `needsMedia` (`server/services/gemini-client.js`), `modelTakes`, `VISION_MODEL_PATTERN`, `RECEIPT_IMAGE_MIME_TYPES` (`shared/schemas/ai-receipt-photo.schema.ts`), `downscaleImage` (`src/app/core/utils/downscale-image.util.ts`), `GeminiService.encodeImage_`; the page routes `/inventory/import` and `/recipe-book/import` (`src/app/app.routes.ts`); the family heading `operator-assistant` in `docs/brain/component-families.md` (it exists on the run branch only; on a checkout without it `scope-check --reuse` fails and that is expected).

## User Stories
- As a chef, I want to photograph a product and say "add this", so that I do not type the name, the brand and the size; and to be asked once for what the picture does not show.
- As a chef, I want a photo of an invoice or a menu to take me to the import page instead of a wrong card, so that the assistant never guesses at a list of items.

## Functional Requirements

### Must Have (P0)
- [ ] `show_link { page }` (`price_import`, `menu_import`) answers a link; the turn's `links` takes it as well as the `action_off` pages (at most 3, no duplicates).
- [ ] The turn request takes one optional `image { mimeType, base64 }` (jpeg, png, webp; at most 1,500,000 base64 characters); the model request carries it as `inlineData` on the last user message in every round; the route asks for a vision model (`needsMedia: 'image'`); nothing stores or logs the picture (the log has `hasImage` only).
- [ ] The `products` skill has a `from-photo` section: read the photo, say in the reply what was read (the next turn has text only), fill what it can, ask ONCE for what is missing (ask-once rule), price and supplier only for a role that may change money, an invoice, a price list or a menu photo, or more than one product, answers with `show_link`.
- [ ] The widget has an attach button and a photo chip; the chat service holds one photo, sends it with the next turn only, keeps it for a retry and drops it with a new conversation.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-board — the assistant widget (a panel on every page the floating button shows; there is no page of its own). Decided by Claude: as in plans 1009, 1014 and 1017, the photo chip is built from the recipe's pieces inside the existing form, not a new recipe.
- Behaviour: keyboard-focus — the attach button, the remove button and the send button are real buttons in the tab order with the shared ring.
- Layout: the attach button is a `.c-btn-ghost` icon button with the icon `paperclip` at the start of the form row, before the box; the chosen photo is a `.c-chip` above the box with the file name and a small remove button (`x` icon). Logical properties only, tokens only, no new `.c-*` class, no width typed in a media query. Icons `paperclip` and `x`: the builder greps `src/app/app.config.ts` and registers a missing one in the widget's own icon data as plan 1014 does.
- States: loading — the attach button is blocked while a turn is on its way; empty — as plan 1009; error — the existing `op-error` line with `op_attach_err_<kind>`; success — the chip goes after the answer; phone — the same panel, the chip and the box stack.
- Translation keys (new, in `public/assets/data/dictionary.json` → `general`, appended at the end): `op_attach` "צרפו תמונה" · `op_attach_remove` "הסירו את התמונה" · `op_attach_err_type` "אפשר לצרף רק תמונה (JPG, PNG או WEBP)." · `op_attach_err_size` "התמונה גדולה מדי. נסו תמונה קטנה יותר." · `op_attach_err_read` "לא הצלחתי לקרוא את התמונה. נסו שוב." · `op_photo_default_text` "תסתכלו על התמונה."

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let a turn carry one photo — schema: `OPERATOR_IMAGE_MAX_BASE64 = 1_500_000`, `OPERATOR_IMAGE_MIME_TYPES` taken from `RECEIPT_IMAGE_MIME_TYPES`, `image` (optional strict `{ mimeType: enum, base64: string 1–max }`) on `operatorTurnRequestSchema`; `buildOperatorBody({ …, image })` appends the `inlineData` part to the last user message and, only then, adds to the system instruction (English): "The member attached a photo to the last message. Read it and use only what you can read on it; never guess a value. If it shows one product, load the products skill and follow its from-photo section. If it shows an invoice, a price list, a menu or more than one product, call show_link and say so in one sentence; do not prepare a card. The photo is not kept: write in your reply what you read from it, because the next turns have text only."; `runOperatorTurn({ …, image })` passes it to every body of the turn (rounds and the closing body); `routes/ai/operator.js`: `askOperatorModel(req, body, { image })` adds `needsMedia: 'image'` when the turn has a photo, the handler passes `parsed.data.image`, `operator.turn.ok` logs `hasImage` and never the data; usage stays `feature: 'operator_turn'`, one row per model call as before (a photo adds no call and no scan count); and the tool `show_link { page }` in `server/services/operator-action-tools.js` (declared always, answers `{ link: { label, page } }` from a closed table: `price_import` → label "ייבוא מחירון או חשבונית", page `/inventory/import`; `menu_import` → "ייבוא תפריט מתמונה", `/recipe-book/import`; any other value `bad_args`), registered in `allDeclarations`, whose result (like the `action_off` pages of plan 1014) feeds the turn answer's `links` (at most 3, no duplicates) — shared/schemas/ai-operator.schema.ts, server/services/operator-prompt.js, server/services/operator-turn.js, server/services/operator-action-tools.js, server/routes/ai/operator.js
- [x] A2: Teach the products skill to read a photo — in `server/operator/skills/products.md` add `show_link` to `tools` and a short `from-photo` section inside the 40 lines (tighten the existing text if needed, never drop a rule): read the photo; fill what it shows among the product fields the registry lists (name, brand if the registry has it, base unit, pack size and unit, categories only when the member said so); say in the reply what was read; compare with the skill's slots and ask ONCE for everything missing, required and optional together (the ask-once rule of `docs/operator/actions.md`), for example "Which unit and quantity, supplier and price?"; price and supplier go in `sources` only for an owner or consultant (staff: leave them out and say so), the supplier resolved with `resolve_item`; a required slot is asked again, an optional one never twice; an invoice, a price list, a menu photo or more than one product → `show_link` (`price_import` or `menu_import`) and no card; the existing rule "never touch prices of an existing product, that is action A3" stays — server/operator/skills/products.md
- [x] A3: Let the member attach a photo in the chat — `GeminiService`: `encodeOperatorImage(file)` (type check against the three types → `image_type`; `downscaleImage` + `encodeImage_` with the helper's defaults, one retry at a smaller edge and quality when the base64 is over `OPERATOR_IMAGE_MAX_BASE64`, then `image_too_large`) and `operatorTurn(messages, image?)` posts `image` when given; `OperatorChatService`: `attach(file)`, `detach()`, `attachment()` (name and type only; the base64 is private), `send` posts the photo once with the next turn and clears it after the answer, `retry` keeps it, an empty box with a photo sends the text of `op_photo_default_text`, `clear()` drops it, errors set `op_attach_err_type`, `op_attach_err_size`, `op_attach_err_read`; the widget: a hidden `input type="file"` (`data-testid="op-attach"`, `accept="image/jpeg,image/png,image/webp"`, no `capture` so a phone offers the camera and the gallery), the button `op-attach-button` with the icon `paperclip`, the chip `op-attachment` with the file name and `op-attachment-remove`; the dictionary keys of "photo" appended — src/app/core/services/gemini.service.ts, src/app/core/services/gemini.service.spec.ts, src/app/core/services/operator-chat.service.ts, src/app/core/services/operator-chat.service.spec.ts, src/app/core/components/operator-widget/operator-widget.component.ts, src/app/core/components/operator-widget/operator-widget.component.html, src/app/core/components/operator-widget/operator-widget.component.scss, src/app/core/components/operator-widget/operator-widget.component.spec.ts, public/assets/data/dictionary.json
- [x] A4: Prove the photo — `server/test/operator-photo.test.js` (schema and body cases with plain calls; the route cases with `buildTestApp()` and a stubbed global `fetch` as the model, a Gemini-shaped answer with a tool call and then text; the log checked through a captured `req.log`), the cases of the Done-when in the three client specs, and the cases of the server photo file for `show_link` and the products skill, and the `[ui]` spec `1018-1` (a 1×1 PNG written by the spec; the turn stubbed and its request body read); one `it` per [auto] item of the photo that names the file — server/test/operator-photo.test.js, e2e/ui/1018-1.spec.ts
- [x] A5: Record the new piece — the `operator-assistant` family entry of `docs/brain/component-families.md` gets the pieces `show_link`, `encodeOperatorImage` and "Plan 1018: a photo rides in the turn as `inlineData` on the last user message in every round, is shrunk in the browser, is neither stored nor logged, and counts as ordinary `operator_turn` calls"; the `kitchen-state` family line of `OperatorChatService` gets "holds one attached photo"; regenerate the inventory with `node scripts/inventory.mjs` — docs/brain/component-families.md, docs/brain/inventory.md

## Technical Considerations
- Dependencies: plan 1017 (the action tool file, the `links` list, the card) and through it 1011–1014; the existing image helpers of `GeminiService` and `callGemini`'s `needsMedia`.
- New files needed: `server/test/operator-photo.test.js`, `e2e/ui/1018-1.spec.ts`.
- Model changes: none. The turn request gets the optional `image`.
- Backend / API: `POST /api/v1/ai/operator/turn` takes `image` and may answer `links` from `show_link`; no new route.
- Auth and validation: unchanged gates (`verifyToken`, the operator limiter); the image's type and size are checked by Zod before any model call; the model request is built by code.
- Security surface: the photo is the member's own; it is not stored, not logged and not written to `aiDrafts`; it goes to the model provider like the four existing image routes and counts as the same AI usage as a text turn. Known limit: the assistant cannot tell a photo of a product from a photo of a person; it reads what it can and the member sees the card.
- Data / migration: none.
- Model option (plan check): the model does the understanding (what a label or a picture shows) and code decides everything else: type and size, the vision-model filter, every value (registry, Zod, keys, the member's confirm). Cost on Dandan's key: a photo adds the image's tokens (about 1,000 for a photo shrunk to 1,280 pixels) to **every round** of that turn, 2 to 6 rounds, and no extra call. The usage counter counts model calls (plan 1006, `operator_turn`), so a photo turn is as many counts as it has rounds, not one — the Human's note "one allowance count per turn" does not match the code as read; this plan keeps the code's rule. The Claude stand-in of plan 1010 does not translate image parts (its Out of Scope), so the photo cases are proved with a stubbed `fetch` and the real model in the `[human]` items only.
- Known limits: a photo is sent once and later turns have only the assistant's text of what it read; one image per message; HEIC from a desktop browser that cannot decode it is sent as is and may be refused by the size or the model.
- Project checks: `pnpm run test:server`; `pnpm run build:schemas`; `pnpm exec ng build`; `node scripts/reuse-lint.mjs --check-registry`; `node scripts/breadcrumbs-check.mjs`; `node scripts/operator-coverage.mjs`; `node scripts/log-query.mjs --since=plan-start --level=error`; Reuse Check rows with a family; the widget recipe line; translation keys named and appended to `dictionary.json`.

## Out of Scope
- More than one photo per message, a photo kept across turns, voice, PDFs, a camera capture inside the widget (the phone's own picker is used).
- The model stand-in and evals for images (plans 1010 and 1015 do not translate image parts).
- Reading an invoice, a price list or a menu into items: the existing import pages do it.
- A module key or price for the feature.

## Critical Questions
- Q: How is the photo sent — inline or as an uploaded file id? A: inline as `{ mimeType, base64 }` in the turn request, after `downscaleImage` (decided by Claude: it is what the four existing image routes do, nothing is stored, no second request, no file ownership to check; the cap is 1.5 million base64 characters so the text history fits the 2 MB body limit).
- Q: Does the photo stay in the conversation? A: it rides in every round of the turn it is attached to and is then dropped; the assistant writes what it read into its reply, which is part of the text history (decided by Claude: keeping an image in the history of 40 messages would multiply tokens and the body size).
- Q: A photo with no typed text? A: the widget sends the text of `op_photo_default_text` (decided by Claude: the turn request needs a text of at least one character).
- Q: Camera or file? A: one file input without `capture`, so a phone offers both (decided by Claude: simplest; a forced camera blocks the gallery).
- Q: Does a photo count as an invoice scan? A: no; it is an `operator_turn` model call like any other (decided by Claude: the scan allowance belongs to the invoice read route; the assistant points to that page for an invoice).
- Q: Which pages do the links of `show_link` open? A: `/inventory/import` (price list, invoice, receipt photo) and `/recipe-book/import` (menu photo) (decided by Claude from `src/app/app.routes.ts`; Step 0 re-checks the routes).
- Q: "Quantity" in "which unit and quantity" — which product field? A: the products skill asks for what the registry lists (base unit, the pack size and unit) and the builder reads the registry for the exact names (decided by Claude: the registry is the one list of fields; the card shows what was filled).
- Q: Do the products and sends skills need `load_skill` before `propose_action`? A: yes, as every skill (plan 1013's two-stage turn); `show_link` is declared by the products skill so a photo of an invoice is answered after loading it (decided by Claude: no change to `STAGE_ONE_TOOLS`, which plan 1013 owns).

## Execution Notes

- Step 0 symbols: as named, but the turn answer's `links` are built by `turnLinks` in `server/services/operator-action-tools.js`, not in the route. `show_link` is declared by a new `linkDeclarations()` so `actionDeclarations` still answers only the sends.
- Done-when "a photo of a product reaches a card": the two-field call the item quotes (`nameHebrew`, `baseUnit`) answers `missing_fields` today, because only suppliers have create defaults (`server/operator/registry.js`, out of scope). The case sends those two read values with the empty values of rule 7 of the products skill, and uses the two-field call for the `missing_fields` half.
- Done-when "a chain with no vision model": every catalog model takes pictures, so no chain can be set without one; the case makes the model-to-media list of the client answer no.
- Products has no brand or pack size field: the skill puts name and base unit in the card and says brand and size in the reply. Rule 6 was narrowed to existing products and purchase units; `resolve_item` and two photo phrases in `useWhen` were added; skill version 2, prompt version 5.
- `node scripts/test-server.mjs` -> exit 0, 20 files, 243 tests, with `server/test/operator-photo.test.js`; the 11 other server files of FOCUSED_TESTS (vitest) -> exit 0, 353 tests; `node --test scripts/test/operator-coverage.test.mjs` -> exit 0.
- `ng test` with the 42 Angular spec files of FOCUSED_TESTS -> exit 0, `TOTAL: 900 SUCCESS`.
- `e2e/ui/1018-1.spec.ts` written, not run (no running app or QA login in this folder). Lint left to the gate.
- Retry round 1: `pnpm exec ng build` -> exit 0 (`Output location: .../dist/food-vibe1.0`; exit 0; warnings only: initial bundle 826.29 kB over the 820 kB budget, cook-view.page.scss 286 bytes over, CommonJS "is not ESM").
