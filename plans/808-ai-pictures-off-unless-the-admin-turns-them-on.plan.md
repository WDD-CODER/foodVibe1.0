# Plan 808 — AI pictures are off for everyone unless the platform admin turns them on for a user

Status: draft
Depends-on: none
Snapshot: 1ed22216

## Problem Statement

The menu designer has two actions that ask Google's image model for a picture: "מהתפריט שלי" (the chef's own menu picture with its text removed, `POST /api/v1/ai/menu-design/from-image`, plan 773) and "תיארו במילים" (two empty menu pages drawn from words, `POST /api/v1/ai/menu-design/from-words`, plan 775). Both go through `callGemini({ imageOutput: true })` in `server/services/gemini-client.js`, which calls `IMAGE_OUTPUT_MODELS` (`gemini-3.1-flash-lite-image`). Google gives that model no free tier: every picture is paid, outside the free-tier budget the product runs on (Human, 2026-12-01: free tier only).

The Human wants these calls switched off for now: no user may cause a paid picture call. Anyone who tries gets a toast saying it is turned off on purpose and to contact the admin. The platform admin can turn pictures on for one user at a time, in the users list where the AI allowance already lives.

Everything else in the designer stays as it is, including the text-only AI refine ("שינוי במילים", a free text model) and reading the look of a picture with a text model.

## Goals & Success Criteria

**Primary:** no request reaches a paid image model unless the platform admin has turned pictures on for that user. A user who tries sees a clear toast.

- [auto] `pnpm run test:server` → exit 0, including these new cases:
  - a user without `imageAiEnabled` gets 403 `IMAGE_AI_OFF` from `/from-image` and `/from-words`, the Gemini fetch stub is never called, and `aiCallsUsed` is unchanged;
  - a user with `imageAiEnabled: true` reaches the model as today;
  - `callGemini({ imageOutput: true })` without `imageAllowed: true` returns the failure `IMAGE_AI_OFF` and never calls `fetch`;
  - `PUT /admin/users/:id/image-ai` sets and clears the flag, writes one history row, refuses a non-admin with 403 and a bad body with 400;
  - `GET /admin/users` returns `imageAiEnabled` (false when the field is missing).
- [auto] `pnpm run test:ci` → exit 0, including the user-management spec (the toggle calls the service and flips) and the designer error-key spec (`IMAGE_AI_OFF` → `menu_design_ai_image_off`).
- [auto] `pnpm run build` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [human] On a business with the menu design module on, signed in as a user whose pictures are off: Menu designer → "עיצוב בעזרת AI" → "תיארו במילים" → type words → "הצעת עיצובים". The toast "יצירת תמונות ב-AI כבויה כרגע בכוונה. לפרטים פנו למנהל המערכת." shows and no picture appears. The same happens for "מהתפריט שלי" with a photo. "שינוי במילים" still works.
- [human] As platform admin: Dashboard → מטא-דאטה → "ניהול משתמשים". Each user row shows the chip "תמונות AI: כבוי". Pressing it shows "תמונות AI: פעיל" and the existing settings-saved toast. That user's "תיארו במילים" now returns pictures. Pressing the chip again turns it off. After a refresh the state is kept.

## Execution Mode
- Parallel: yes — shares files with open plans; all edits here are additive and listed under Technical Considerations.
- Concurrent plans: 796, 803 (`gemini-client.js`, `admin.js`), 798, 789 (`admin.js`), 801, 714, 786 (`user-management/**`), 773, 778 (`server/routes/ai/menu-design.js`), 730, 754, 760 (`gemini-client.js`)
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/middleware/require-image-ai.js
server/routes/ai/menu-design.js
server/services/gemini-client.js
server/scripts/menu-background-trial.js
server/routes/admin.js
server/models/user.model.js
shared/schemas/ai-allowance.schema.ts
server/test/require-image-ai.test.js
server/test/menu-design-from-image.test.js
server/test/menu-design-from-words.test.js
server/test/gemini-client-image-off.test.js
server/test/admin-image-ai.test.js
server/breadcrumbs.md
src/app/core/models/admin-user.model.ts
src/app/core/services/user-admin.service.ts
src/app/core/services/user-admin.service.spec.ts
src/app/pages/metadata-manager/components/user-management/**
src/app/shared/menu-designer/ai-panel/menu-design-ai-error.ts
src/app/shared/menu-designer/ai-panel/menu-design-ai-error.spec.ts
public/assets/data/dictionary.json
docs/brain/inventory.md
server/test/ai-allowance.test.js
server/test/ai-cap.test.js
server/test/ai-diag-menu.test.js
server/test/ai-frontdesk-fix.test.js
server/test/ai-frontdesk-suggest.test.js
server/test/ai-invoice-read.test.js
server/test/ai-key.test.js
server/test/ai-logistics-extract.test.js
server/test/ai-match-product-names.test.js
server/test/ai-menu-design.test.js
server/test/ai-menu.test.js
server/test/ai-receipt-photo.test.js
server/test/ai-shots-saved.test.js
server/test/ai-shots-shared.test.js
server/test/ai-shots.test.js
server/test/ai-stock-extract.test.js
server/test/ai-usage.test.js
server/test/ai-voice-transcribe.test.js
server/test/assistant-runs-router.test.js
server/test/frontdesk-eval.test.js
server/test/frontdesk-guardrails.test.js
server/test/frontdesk-one-run.test.js
server/test/frontdesk-suggested.test.js
server/test/frontdesk-tables.test.js
server/test/frontdesk-turn.test.js
server/test/gemini-client.test.js
server/test/gemini-fallback.test.js
server/test/generate-from-url.test.js
server/test/knowledge-import.test.js
server/test/price-list-prompt.test.js
server/test/product-import-route.test.js
src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts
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

- INV-1: preserves — the flag is on the user record and is read on the server from the token's user id. The browser never decides. The admin write sits behind `requirePlatformAdmin`, as the AI allowance does.
- INV-2: preserves — the flag is per user and read by the user's own id; no business-scoped query changes and no data crosses businesses.
- INV-3: preserves — one admin route updates one user document. No loop over documents and no write from the browser beyond that one call.
- INV-4: preserves — the new admin body is a Zod schema in `shared/schemas/ai-allowance.schema.ts`, validated on the server.
- INV-6: preserves — AI calls stay on the server; this plan only adds a refusal before the image model is called.

## Reuse Check

- Picture on/off chip on each user row — family: chip — rung: 1 — why: the existing `.c-chip--toggle` with `aria-pressed`. No new `.c-*` class and no new component.

## Adopt Check

- none — why: no npm package is added.

## Defaults

- house-tooltip — applies — how: the chip's explanation "תמונות AI עולות כסף ואינן בתקציב החינמי" uses `[appTooltip]`, never the browser title.
- tooltip-tap-dismiss — applies — how: the shared `[appTooltip]` directive already handles tap. Nothing new.
- disabled-explains-why — applies — how: the chip is disabled only while its own save runs, with `[appDisabledWhy]` "שומר…" (`saving`).
- loading-and-error-states — exception — why: nothing new is loaded. A failed save shows the existing `server_error` toast and the chip returns to its old state.
- unsaved-changes-on-leave — exception — why: the chip saves on press. Nothing is left unsaved.
- app-list-container — exception — why: no list is built. One chip is added to the rows of the existing users list.
- empty-state-on-list — exception — why: no new list.
- one-breakpoint-set — exception — why: no new media query.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `callGemini` and its `imageOutput` option, `IMAGE_OUTPUT_MODELS`, `askAboutPicture` and `gate` in `server/routes/ai/menu-design.js`, `aiAllowanceUpdateSchema`, the `PUT /users/:userId/ai-allowance` handler, `menuDesignAiErrorKey`, `UserAdminService.setAiAllowance`, `AdminUser`.

## User Stories
- As the owner of the platform, I want no customer to cause a paid picture call so that the free-tier AI budget is never exceeded without my say.
- As a chef who presses a picture button, I want to be told plainly that it is off on purpose and whom to ask, so that I don't think the app is broken.
- As the platform admin, I want to turn pictures on for one user (for a demo, or a paying customer) and off again in one press.

## Functional Requirements

### Must Have (P0)
- [ ] The server refuses both picture routes, before any model call, for a user without `imageAiEnabled: true`.
- [ ] `callGemini` refuses `imageOutput` unless the caller passes `imageAllowed: true`, so a future caller cannot reach the paid model by mistake.
- [ ] The designer shows the "turned off on purpose, contact the admin" toast.
- [ ] The platform admin turns pictures on and off per user in the users list, with a history row.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: none. No new page. One chip on each row of the existing users list (Dashboard → מטא-דאטה → "ניהול משתמשים"), next to the AI allowance block, before the delete button.
- The chip is `c-chip c-chip--toggle` with `aria-pressed`. Its text is "תמונות AI: כבוי" or "תמונות AI: פעיל", with the tooltip `admin_image_ai_hint`. A press saves at once: success shows the existing toast `settings_saved`. A failure shows `server_error` and puts the chip back.
- The designer buttons stay as they are. They are not hidden or disabled, because the server is the gate and the toast explains. The toast uses the panel's existing failure path (`showFailure_` → `userMsg.onSetErrorMsg`), which also shows the panel's inline error line.
- RTL; logical CSS properties only.
- Dictionary keys to append to `public/assets/data/dictionary.json` (grep first and reuse an existing key with the same text):
  - `menu_design_ai_image_off` — "יצירת תמונות ב-AI כבויה כרגע בכוונה. לפרטים פנו למנהל המערכת."
  - `admin_image_ai_off` — "תמונות AI: כבוי"
  - `admin_image_ai_on` — "תמונות AI: פעיל"
  - `admin_image_ai_hint` — "תמונות AI עולות כסף ואינן בתקציב החינמי. הפעילו רק למשתמש שצריך."

## Atomic Sub-tasks

These are the plan's milestones. A Worker does them in order and ticks each one after it is checked.

- [x] A1: Let only users the admin allowed reach the picture model on the server.
  - New `server/middleware/require-image-ai.js`, exporting `requireImageAi(req, res, next)`:
    - reads `col('users').findOne({ _id: req.user.userId }, { projection: { imageAiEnabled: 1 } })` fresh on every request (not from the token, so a change works at once);
    - when `imageAiEnabled === true`: sets `req.imageAiAllowed = true` and calls `next()`;
    - otherwise: answers `403 { error: 'IMAGE_AI_OFF', code: 'IMAGE_AI_OFF' }` and logs `info` `ai.image_off.refused` with the user id only;
    - a database error answers 500 and logs `error`.
  - In `server/routes/ai/menu-design.js`:
    - `/from-image` and `/from-words` use a second gate `[verifyToken, requireModule('menu_design'), requireImageAi, menuDesignLimiter, configured]`. A refusal uses no rate-limit slot and no allowance call;
    - `/refine` keeps the old gate;
    - `askAboutPicture` passes `imageAllowed: req.imageAiAllowed === true` on the picture steps.
  - In `server/services/gemini-client.js`, `callGemini` gets the option `imageAllowed = false`. When `imageOutput && !imageAllowed` it returns `{ kind: 'error', code: 'IMAGE_AI_OFF' }` (the failure shape `callGemini` already returns — match it) before any `fetch`, any reservation or any usage row, and logs `warn` `<eventPrefix>.image_off`.
  - `respondFromGeminiFailure` (in `server/routes/ai.js`, read-only here) needs no change: the route refuses first. If its default turns this into a 500, the middleware's 403 is what users see.
  - `server/scripts/menu-background-trial.js` (a local trial script) passes `imageAllowed: true` with a comment that it is run by hand on purpose.
  - `user.model.js` gets `imageAiEnabled: { type: Boolean }` (no default: missing = off) and `imageAiHistory: { type: [Schema.Types.Mixed], default: undefined }`.
  - Tests:
    - `server/test/require-image-ai.test.js` covers off, missing, on and a DB error;
    - `server/test/gemini-client-image-off.test.js` covers no `fetch` without `imageAllowed`;
    - extend `server/test/menu-design-from-image.test.js` and `server/test/menu-design-from-words.test.js`: the existing success cases set `imageAiEnabled: true` on the test user; the new off case asserts 403, no fetch and `aiCallsUsed` unchanged.
  - Add the middleware to `server/breadcrumbs.md`.
  - Files: `server/middleware/require-image-ai.js`, `server/routes/ai/menu-design.js`, `server/services/gemini-client.js`, `server/scripts/menu-background-trial.js`, `server/models/user.model.js`, `server/test/**` (the four files in scope), `server/breadcrumbs.md`.
- [x] A2: Let the platform admin turn pictures on or off for one user.
  - In `shared/schemas/ai-allowance.schema.ts`, add `imageAiUpdateSchema = z.object({ imageAiEnabled: z.boolean() }).strict()` and its type. Run `pnpm run build:schemas` so the server's generated copy exists.
  - In `server/routes/admin.js`:
    - `GET /users` adds `imageAiEnabled` to the projection and `imageAiEnabled: u.imageAiEnabled === true` to each row;
    - new `PUT /users/:userId/image-ai` (`verifyToken, requirePlatformAdmin`) is copied in shape from the ai-allowance handler. It validates, gives 404 for no user, and `$set`s the flag. It `$push`es `{ at, by, byName, from, to }` into `imageAiHistory` with `$slice: -20`, logs `info` `admin.image_ai.updated` with userId, from and to, and answers `{ ok: true, imageAiEnabled }`.
  - Tests in `server/test/admin-image-ai.test.js`: set, clear, history row, 403 for a non-admin, 400 for a bad body, 404, and the list field.
  - Files: `shared/schemas/ai-allowance.schema.ts`, `server/routes/admin.js`, `server/test/admin-image-ai.test.js`.
- [x] A3: Show the toggle to the admin and the toast to the user.
  - In `admin-user.model.ts`, `AdminUser` gets `imageAiEnabled: boolean` (and the raw row type `imageAiEnabled?: boolean`).
  - `UserAdminService.setImageAi(userId, imageAiEnabled): Observable<{ ok: boolean; imageAiEnabled: boolean }>` calls `PUT API.admin('users/<id>/image-ai')`.
  - In user-management, each row gets the chip described under UI/UX Notes:
    - it shows the new state at once;
    - it is busy and disabled (with `[appDisabledWhy]` `saving`) while its own request runs;
    - on failure it reverts and shows `server_error`.
  - Specs: the service call, and the chip flipping and reverting.
  - In `menu-design-ai-error.ts`, add `IMAGE_AI_OFF: 'menu_design_ai_image_off'` to `KEY_OF_CODE`. Spec: a 403 with `error: 'IMAGE_AI_OFF'` maps to that key.
  - Append the dictionary keys. Regenerate `docs/brain/inventory.md` with `node scripts/inventory.mjs` if kit-checks asks for it.
  - Files: `src/app/core/models/admin-user.model.ts`, `src/app/core/services/user-admin.service.ts`, `src/app/core/services/user-admin.service.spec.ts`, `src/app/pages/metadata-manager/components/user-management/**`, `src/app/shared/menu-designer/ai-panel/menu-design-ai-error.ts`, `src/app/shared/menu-designer/ai-panel/menu-design-ai-error.spec.ts`, `public/assets/data/dictionary.json`, `docs/brain/inventory.md`.

## Technical Considerations
- Dependencies: none. It can run at once, before the pilot plans that share files.
- The `requireImageAi` middleware copies the shape of `requireModule` (`server/middleware/require-module.js`): read the record, answer 403 with a code. It is a separate file because modules are per business and this flag is per user.
- New files needed: `server/middleware/require-image-ai.js`, the three new server test files, `menu-design-ai-error.spec.ts` if it does not exist.
- Model changes: `users.imageAiEnabled` (Boolean, missing = off) and `users.imageAiHistory`.
- Backend / API: new `PUT /api/v1/admin/users/:userId/image-ai`. `GET /admin/users` gains a field. `/ai/menu-design/from-image` and `/from-words` gain a 403 `IMAGE_AI_OFF`.
- Auth and validation: the picture gate reads the user record on the server. The admin route needs a platform admin and a strict Zod body.
- Security surface: cost control only. No secret or personal data is added or logged (the log lines carry the user id only).
- Data / migration: none. Every existing user, the platform admin included, reads as off until turned on.
- Shared files (additive edits): `gemini-client.js` with 796 and 803 (one option and one early return here); `admin.js` with 796, 798 and 803 (one new handler and one list field here); `user-management/**` and `user-admin.service.ts` with 801 (one more control and one method here).

## Out of Scope
- Hiding or disabling the designer's picture buttons for users who are off (the toast explains; a later plan may hide them).
- A per-business switch, or a monthly picture count (plans 796 and 803 handle the regular calls and the invoice scans).
- Plan 778 (cleaner AI pictures). It uses the same routes, so it is covered by this gate when it runs.
- Turning off image INPUT (recipe or product from a photo, invoice scans). Those use free text models with vision and stay on.

## Critical Questions
- none

## Execution Notes
- Source: Human, 2026-12-02 — "disable the call to Gemini's expensive image API, a toast that it is disabled by choice and to contact the admin … an option the admin can change in a user's settings."
- behaviour: the switch is per user (the Human said "a user's settings"), in the platform admin's users list beside the AI allowance; the default for everyone, the admin included, is off.
- behaviour: the designer buttons stay visible and the server refuses with the toast (simplest; no flag sent to the browser).
- behaviour: `callGemini` also refuses `imageOutput` without an explicit `imageAllowed: true`, as a second lock for any future caller.
- behaviour: `callGemini` answers the refusal as `{ kind: 'image_off', code: 'IMAGE_AI_OFF' }` (no `error` kind exists); `respondFromGeminiFailure` is untouched — reverse: add an `image_off` case there.
- behaviour: `AdminUser.imageAiEnabled` is optional like the other allowance fields, so existing fixtures stay valid — reverse: make it required.
- behaviour: the chip's tooltip sits on a wrapping span, since `appTooltip` and `appDisabledWhy` cannot share one element (NG0309) — reverse: drop the span.
- `server/test/ai-menu-design.test.js` (in scope): its `post` helper now sets `imageAiEnabled` on the test user, so the from-words cap test still reaches the cap.
- Evidence: `pnpm run build` → 0; `pnpm run lint` → 0 errors; `pnpm run test:server` → 209 files, 3219 passed; `pnpm run test:ci` → 4065 SUCCESS (two earlier runs each had one unrelated failure, QrCode then SettingsTable, and passed on rerun); kit-manifest-check, kit-checks, override-check, plan-ledger-check, breadcrumbs-check, lint:icons, lint:no-native-select → ok.
- The two `[human]` Done-when items are left for the Human; no `[ui]` items.
