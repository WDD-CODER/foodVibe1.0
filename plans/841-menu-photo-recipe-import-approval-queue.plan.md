# Plan 841 — Setup from a menu photo: bulk recipe import with an approval queue

Status: draft
Depends-on: 827
Snapshot: 35ccfbad

## Problem Statement
A new customer (a private chef, a caterer or a restaurant) arrives with a menu and no recipes in the app. Today every dish is typed or generated one at a time through the AI recipe window, which takes an afternoon for a 30-dish menu and is the first thing a pilot customer would judge the app by. The pitch is: photograph your menu, and the app sets itself up. The pieces exist (a text-to-recipe route, ingredient matching against the customer's own products, a recipe save), but nothing reads a whole menu, and nothing lets a chef review many drafts quickly. This plan adds a "menu photo → list of dishes → draft recipes → approve one by one or all" screen. Nothing is saved until the chef approves it, every draft shows what is missing (ingredients that match no product, units the app does not know — plan 827's marker), and the AI calls are counted in the business's monthly AI allowance. Setup from supplier invoices is a follow-up (see Out of Scope).

## Goals & Success Criteria
**Primary:** from one menu photo (or pasted menu text) a chef gets a checkable list of dishes, drafts recipes for the chosen ones, and saves each draft only after approving it; the whole path costs a known, shown number of AI calls.

- [auto] `pnpm run test:server` → exit 0, including the new `server/test/ai-menu-import.test.js`: photo in → dishes out; text in → dishes out; unreadable model answer → 502 `Gemini returned invalid JSON`; duplicates, empty names and more than 40 dishes cleaned (`truncated: true`); no key → 503; wrong body → 400 `INVALID_REQUEST`; module `ai_create` off → 403; the usage ledger records feature `menu_import_dishes` once per request.
- [auto] `pnpm run test:ci` → exit 0, including the new specs `src/app/pages/recipe-book/components/menu-import/menu-import.util.spec.ts` (name matching, draft-to-recipe mapping, gap counts) and `src/app/pages/recipe-book/components/menu-import/menu-import.component.spec.ts` (queue states, the 10-per-round limit, stop on a spent allowance).
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Card — a real menu photo: open `/recipe-book`, press "ייבוא מתפריט", choose a photo of a menu (any restaurant menu, Hebrew or English) and press "קראו את התפריט"; a list of the dishes printed on it appears with the line "נמצאו N מנות", and drinks, prices and phone numbers are not in the list.
- [human] Card — draft and approve: tick three dishes, press "הכינו טיוטות"; each row shows a small loader, then "מוכן לבדיקה"; open one row, read its ingredients, press "אשרו ושמרו"; the row turns to "נשמר" and the recipe is in `/recipe-book` as not approved (the recipe's own "approved" mark stays off).
- [human] Card — what is missing is shown: in a draft with an ingredient you do not stock, that line shows "לא מקושר למוצר"; after saving, the line "N חוסרים — בדיקת נתונים" opens `/inventory/quality` (plan 827) and lists it.
- [human] Card — the allowance: with the business near its monthly AI limit, the queue stops at the call that is refused, the remaining rows return to "ממתין", and the sentence about the AI limit appears; the drafts already made stay and can still be approved.
- [human] the list's page with no items · open the page · a message says the list is empty (check `/recipe-book/import` before choosing a photo: "עוד לא נבחר תפריט")
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (check `/recipe-book/import` with the server stopped, then reloaded)
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (no dialog is added; check the disabled 11th checkbox: hover shows "עד 10 מנות בכל סבב")
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own (check the panel while the menu is being read)

## Model option (plan-checks rule)
- Script only: a menu photo needs text recognition and layout reading (columns, section headers, prices beside names); a script would need an OCR package and many special cases, and still could not tell a dish from a drink or a slogan. No.
- Model + code checks (recommended, and the plan): one free-tier vision call reads the photo and lists dish names with their printed one-line description; code then cleans the answer (Zod shape, trim, drop empty or very long names, drop repeats, cap at 40). A second free-tier text call per chosen dish drafts the recipe through the existing `/api/v1/ai/generate` route (same prompt, few-shot examples and validation as the recipe window today). Code, not the model, links ingredients to the business's products and checks units. Cost: 1 call to read the menu + 1 per drafted dish, all free-tier models, counted in the business's monthly allowance (plan 796/797): a 10-dish round costs 11 calls of the 300 default.
- Before building: the builder tries the new prompt on one real menu photo and records in Execution Notes how many dishes it found and how many were wrong (the `[human]` first card repeats it).

## Execution Mode
- Parallel: yes
- Concurrent plans: 827 (units; this plan builds on `isUnitRecognised`), sibling run 1c plans 835–840 and 842 (may also append to `public/assets/data/dictionary.json`, `src/app/app.routes.ts` and `src/app/pages/breadcrumbs.md`, all append-only), run 1b plans 828–834 (do not touch the recipe book list).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/ai-menu-import.schema.ts
server/routes/ai/menu-import.js
server/routes/ai.js
server/constants/ai-features.js
server/test/ai-menu-import.test.js
server/breadcrumbs.md
src/app/core/services/gemini.service.ts
src/app/pages/recipe-book/components/menu-import/**
src/app/pages/recipe-book/components/recipe-book-list/recipe-book-list.component.ts
src/app/pages/recipe-book/components/recipe-book-list/recipe-book-list.component.html
src/app/app.routes.ts
public/assets/data/dictionary.json
src/app/pages/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
server/test/ai-usage.test.js
src/app/pages/recipe-book/recipe-book.page.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-6: preserves — the menu photo goes to Gemini only through the new server route `/api/v1/ai/menu-import/dishes` (mounted in `server/routes/ai.js`), and each recipe draft goes through the existing `/api/v1/ai/generate`; no key reaches the browser.
- INV-1: preserves — saving a recipe uses the existing `RecipeDataService.addRecipe`, so ownership (`businessId`, `createdBy`) is set by the server exactly as for a recipe typed by hand; the new route reads and writes no business data.
- INV-4: preserves — the new request/answer shapes are Zod schemas in `shared/schemas/`; the recipe itself is the existing recipe schema, validated by the server on save.
- INV-3: preserves — each approve is one recipe write; nothing writes across documents.
- INV-5: preserves — units stay registry terms; an unknown unit is saved as the draft gave it and flagged by plan 827's check, never invented or converted here.

## Reuse Check

- `MenuImportComponent` (the page, with the queue) — family: list-page — rung: 3 — why: built from `app-page-header`, `app-empty-state`, `app-loader` and existing `.c-*` classes inside `.c-glass-panel` sections; no new engine class.
- `menu-import.util.ts` (pure: dish cleaning on the client, name match against existing recipes, draft-to-recipe mapping, gap counts) — family: helpers — rung: 3 — why: wraps `findIngredientMatch` (`src/app/core/utils/ingredient-match.util.ts`) and `isUnitRecognised` (plan 827) rather than a second matcher; the recipe shape is the one `RecipeFormService.buildRecipeFromForm` produces.
- `server/routes/ai/menu-import.js` (sub-router) — family: stock-ai-draft — rung: 3 — why: the same sub-router pattern as `server/routes/ai/stock.js`, with `callGemini` and the shared limiter from `server/routes/ai.js`.
- `shared/schemas/ai-menu-import.schema.ts` — family: entity-schemas — rung: 3 — why: the same shape of file as `ai-stock-extract.schema.ts`.

- Page-local classes of `MenuImportComponent` (own layout of the page, no engine class): `.menu-import__panel`, `.menu-import__panel-head`, `.menu-import__head-actions`, `.menu-import__actions`, `.menu-import__row-actions`, `.menu-import__text`, `.menu-import__file`, `.menu-import__error`, `.menu-import__list`, `.menu-import__row-main`, `.menu-import__name`, `.menu-import__state`, `.menu-import__desc`, `.menu-import__preview`, `.menu-import__ingredients`.

## Adopt Check
- none — why: no npm package is added; the model reads the photo and Node and the existing helpers do the rest.

## Defaults

- empty-state-on-list — applies — how: `app-empty-state` "עוד לא נבחר תפריט" before a photo is read, and "לא מצאנו מנות בתמונה" when the read finds none.
- loading-and-error-states — applies — how: `app-loader` while the menu is read; `app-empty-state` with `load_failed` and a retry when the read fails; a draft that fails shows a failed row with its own retry.
- loader-centered — applies — how: the default `app-loader` variant, centred in the panel while the menu is read; the small inline loader sits inside the row whose draft is being made.
- hints-in-tooltips — applies — how: every explained control uses `[appTooltip]` and every disabled one `[appDisabledWhy]` ("עד 10 מנות בכל סבב", "אין קריאות AI החודש"), never a browser `title`.
- disabled-explains-why — applies — how: the "קראו את התפריט" and "הכינו טיוטות" buttons, the 11th checkbox and "אשרו ושמרו" while a save runs each say why they are disabled through `[appDisabledWhy]`.
- unsaved-changes-on-leave — applies — how: the page implements `hasRealChanges()` (true while a draft is ready and not yet approved or skipped) and the route has `canDeactivate: [pendingChangesGuard]`; reload and tab close use `warnBeforeUnload`.
- house-tooltip — applies — how: hints use `[appTooltip]`, never a browser title.
- one-breakpoint-set — applies — how: the component's media queries use only `$break-phone-max` and `$break-tablet-max`.
- row-action-icons — applies — how: the per-row approve, skip and open-in-builder actions are icon buttons (`.c-icon-btn` with `check`, `x`, and the existing builder icon) with `[appTooltip]` labels.
- house-keyboard-focus — applies — how: native buttons, checkboxes and inputs so the one house focus ring applies; Enter on the name field of a row confirms the rename.
- confirm-destructive-action — exception — why: skipping a draft only drops an unsaved suggestion that can be made again; nothing saved is deleted.
- unit-dropdown-add — exception — why: the page has no unit dropdown; units come from the draft and are checked, never picked.
- app-list-container — exception — why: the queue is a short review list of at most 40 rows inside a panel, not a searchable table of records.
- anchored-popup — exception — why: the page adds no popup.
- modal-centered — exception — why: no modal is added.
- modal-scrollable — exception — why: no modal is added.
- house-column-carousel — exception — why: the rows have no table columns.
- house-sideways-row — exception — why: nothing scrolls sideways; rows wrap on a phone.
- live-summary — exception — why: the counters ("נבחרו N · N קריאות AI") are computed from the list on screen, not from an open form.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef who just signed up, I want to photograph my menu and get my dishes listed so that I do not type thirty dish names.
- As a chef, I want a draft recipe for each dish I choose, shown before anything is saved, so that I stay in charge of what enters my recipe book.
- As a chef, I want each draft to show which ingredients matched my products and which did not so that I know what to fix before I trust a cost.
- As an owner, I want to see how many AI calls a round will use and what is left this month so that I never run out by surprise.
- As a chef, I want to stop the queue, skip a dish, or open a draft in the full recipe builder so that I can correct what the model got wrong.
- As a consultant setting up a customer's account, I want the same screen so that I can load the customer's menu in one sitting.

## Functional Requirements

### Must Have (P0)
- [ ] Server route `POST /api/v1/ai/menu-import/dishes` takes either one picture (`{ imageBase64, mimeType }`, JPEG, PNG or WebP, at most 7,000,000 base64 characters) or pasted text (`{ text }`, at most 20,000 characters) — exactly one of the two — and returns `{ dishes: [{ nameHebrew, description? }], truncated }`. It uses the free text/vision model chain only (no image-output model), one call per request, counted like every regular AI call (feature `menu_import_dishes`). Code cleans the answer: trims, drops empty names and names over 80 characters, keeps the first of repeated names, caps at 40 dishes (`truncated: true` when more were found).
- [ ] The prompt asks for dishes only: no drinks, no prices, no phone numbers, no section headings, no invented dishes; keep each name as printed (Hebrew or English); the description is the printed one-line text under the name, or absent.
- [ ] A page `/recipe-book/import` ("ייבוא מתפריט") with two steps in panels: (1) choose a photo (or paste the menu text) and press "קראו את התפריט"; (2) the queue.
- [ ] The queue lists the dishes found, each row with a checkbox, an editable name, the printed description, and a chip "כבר בספר המתכונים" when a recipe with the same name exists (those rows start unticked). At most 10 rows can be ticked per round; the 11th checkbox is disabled with the tooltip "עד 10 מנות בכל סבב". A line shows "נבחרו N · יידרשו N קריאות AI" and, from the shared usage cache, how many AI calls are left this month (`aiCallsLeftLine`).
- [ ] "הכינו טיוטות" drafts the ticked dishes one after another through `GeminiService.generateRecipe` (the existing `/api/v1/ai/generate` route), one at a time, never in parallel. Row states: ממתין, מכין…, מוכן לבדיקה, נכשל (with "נסו שוב", one more call), נשמר, דולג, נשלח לבונה. A "עצרו" button stops after the current draft; the rest return to ממתין.
- [ ] A refused call stops the queue at once: a spent business or user allowance (code `AI_BUDGET_EXHAUSTED`, read with `isAiBudgetExhausted` / `aiBudgetMessage`) or the per-user rate limit (HTTP 429) puts the current and the remaining rows back to ממתין and shows the sentence; drafts already made stay. Any other failure marks only that row נכשל and the queue goes on to the next row.
- [ ] A ready row opens to show the draft: its ingredients with amount and unit, each with one badge — "מקושר: <product or recipe name>", "לא מקושר למוצר", or "יחידה לא מוכרת" (plan 827's `isUnitRecognised`, applied to lines linked to a product) — and the steps. Three actions: "אשרו ושמרו", "דלגו", "ערכו בבונה".
- [ ] "אשרו ושמרו" saves one recipe through `RecipeDataService.addRecipe`, in the shape `RecipeFormService.buildRecipeFromForm` produces for a draft (`isApproved: false`; a dish: `yieldUnit` 'מנה', portions from the draft, steps as prep items; a preparation: steps as steps and the draft's yield; `calculatedCost` 0; unlinked lines keep their text as `nameSnapshot`). On a failed save the row stays מוכן לבדיקה with the shared error toast and the draft is kept.
- [ ] "ערכו בבונה" hands the draft to the existing recipe builder through `AiRecipeDraftService.set` and navigates to `/recipe-builder`; the row becomes נשלח לבונה and is not saved by this page.
- [ ] "אשרו את כל המוכנות" saves every ready row one after another and reports "נשמרו N מתכונים · M חוסרים — בדיקת נתונים", the last part a link to `/inventory/quality` (plan 827). The same summary line shows after single approvals.
- [ ] The page works for every role that can use the `ai_create` module; the entry button "ייבוא מתפריט" (icon `camera`) is added next to "add" in the recipe book header; the route needs `authGuard` and `moduleGuard(['ai_create'])`.

### Should Have (P1)
- [ ] Pasted menu text as the second way in (a "הדביקו טקסט" toggle on step 1), for menus that arrive as a message or a PDF the chef copies from.
- [ ] A picture over the size limit shows "התמונה גדולה מדי — צלמו שוב או הדביקו טקסט" before any call is made.

### Nice to Have (P2)
- [ ] Keep the unapproved drafts after a reload — follow-up (see Out of Scope).

## UI/UX Notes
- Page recipe: recipe-detail — `/recipe-book/import` (header with the back button to `/recipe-book`, then titled `.c-glass-panel` sections: "1 · התפריט", "2 · המנות והטיוטות").
- RTL; the queue is a list of rows inside the second panel; a row on a phone keeps its name and state on one line and opens downward. The "עצרו" and "אשרו את כל המוכנות" buttons sit in the panel's header line; the primary button is the next sensible step only (read → draft → approve).
- Empty (before a photo), read-failed, loading, no-dishes-found and queue-finished all use `app-empty-state` / `app-loader`.
- New keys in `public/assets/data/dictionary.json` (near the other `ai_*` keys): `menu_import_title` "ייבוא מתפריט", `menu_import_panel_menu`, `menu_import_panel_queue`, `menu_import_choose_photo`, `menu_import_paste_text`, `menu_import_read` "קראו את התפריט", `menu_import_found` "נמצאו {n} מנות", `menu_import_none_found` "לא מצאנו מנות בתמונה", `menu_import_empty` "עוד לא נבחר תפריט", `menu_import_too_large`, `menu_import_selected`, `menu_import_max_ten` "עד 10 מנות בכל סבב", `menu_import_exists_chip` "כבר בספר המתכונים", `menu_import_draft_all` "הכינו טיוטות", `menu_import_stop` "עצרו", `menu_import_state_waiting|drafting|ready|failed|saved|skipped|sent`, `menu_import_approve` "אשרו ושמרו", `menu_import_approve_all`, `menu_import_skip` "דלגו", `menu_import_open_builder` "ערכו בבונה", `menu_import_badge_linked`, `menu_import_badge_unlinked` "לא מקושר למוצר", `menu_import_badge_unit` "יחידה לא מוכרת", `menu_import_summary` "נשמרו {n} מתכונים · {m} חוסרים — בדיקת נתונים", `menu_import_paused_budget`, `menu_import_paused_rate`, and `ai_feature_menu_import_dishes` "קריאת תפריט".
- The icon `camera` is registered in `src/app/app.config.ts` already; the other icons used (`check`, `x`, `upload`, `square`) are registered too, so `app.config.ts` is not touched.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Define the menu-reading request and answer shapes — Zod schemas for the body (exactly one of picture or text, the size limits), the model's answer (`{ dishes: [{ nameHebrew, description? }] }`) and the response (`dishes`, `truncated`), plus the constants for 40 dishes and 80 characters — shared/schemas/ai-menu-import.schema.ts
- [x] A2: Add the menu-reading route — sub-router `POST /dishes` after `verifyToken` and `requireModule('ai_create')` and the shared AI limiter (read lazily from `require('../ai')`, as `stock.js` does); 503 without a key; 400 `INVALID_REQUEST` on a bad body; one `callGemini` with the picture as `inlineData` (`needsMedia: 'image'`) or the text, `temperature` 0, usage feature `menu_import_dishes`; parse with `extractJsonPayload`; clean (trim, drop empty or over-80, drop repeats, cap 40 and set `truncated`); 502 `Gemini returned invalid JSON` when the answer cannot be read; failures answered by `respondFromGeminiFailure`; log counts only, never the menu text or the picture — server/routes/ai/menu-import.js
- [x] A3: Register the route and the usage feature — mount `router.use('/menu-import', require('./ai/menu-import'))` next to the other sub-routers (append only) and add `menu_import_dishes` to the closed feature list — server/routes/ai.js, server/constants/ai-features.js
- [x] A4: Test the route against a faked model — fetch stubbed the way the stock-count route test does it: photo and text in, the cleaning cases (repeats, empty names, 41 dishes → 40 + `truncated`, drinks not asked for), a garbage answer, no key, a bad body, module off, unauthenticated, one usage row with the right feature, and that the log has no menu text — server/test/ai-menu-import.test.js
- [x] A5: Add the client call — `GeminiService.readMenuDishes({ imageBase64, mimeType } | { text })` posting to `menu-import/dishes`, with the shared retry and `incrementGeminiUsage()` like the other calls, returning the typed response — src/app/core/services/gemini.service.ts
- [x] A6: Build the pure import helpers with specs — `cleanDishNames` (client-side trim and rename check), `findExistingRecipe` (exact trimmed name, reusing the rule of `findDuplicateName`), `draftToRecipe(draft, { products, recipes, units })` that maps an `AiRecipeDraft` to the recipe shape described above, links each ingredient with `findIngredientMatch`, and returns `{ recipe, gaps: { unlinked, unitUnknown } }` using plan 827's `isUnitRecognised` for lines linked to a product; specs for: exact and variant product match, ambiguous match stays unlinked, unknown unit counted, a dish versus a preparation, empty ingredients and steps, a name already in the book — src/app/pages/recipe-book/components/menu-import/menu-import.util.ts, src/app/pages/recipe-book/components/menu-import/menu-import.util.spec.ts
- [x] A7: Build the import page — standalone component with step 1 (photo picker or pasted text, the size check, "קראו את התפריט"), the queue (ticks with the limit of 10, editable names, the counters and calls-left line, row states, one-at-a-time drafting through `generateRecipe`, "עצרו", the refusal handling described under Must Have, retry on a failed row), the ready-row preview with its three actions and badges, approve through `RecipeDataService.addRecipe`, approve-all, the summary line with the `/inventory/quality` link, `hasRealChanges()` for the leave guard and `warnBeforeUnload`; data comes from `KitchenStateService` (products, recipes) after the route's `kitchenDataEnsureLoadedResolver`; spec for the queue states, the 10 limit, stopping on `AI_BUDGET_EXHAUSTED` and on 429, a failed save keeping the draft — src/app/pages/recipe-book/components/menu-import/**
- [x] A8: Add the route and the entry button — child entry `recipe-book/import` (lazy `MenuImportComponent`, `authGuard`, `moduleGuard(['ai_create'])`, `canDeactivate: [pendingChangesGuard]`, `kitchenDataLoaded: kitchenDataEnsureLoadedResolver`), appended before the `recipe-book` entry; a secondary button "ייבוא מתפריט" with icon `camera` beside "add" in the recipe book header, hidden when the module is off, with an `onImportMenu()` that navigates to the route — src/app/app.routes.ts, src/app/pages/recipe-book/components/recipe-book-list/recipe-book-list.component.ts, src/app/pages/recipe-book/components/recipe-book-list/recipe-book-list.component.html
- [x] A9: Add the Hebrew texts, the folder maps and the registry lines — every key named in UI/UX Notes in `dictionary.json`; the new route file in `server/breadcrumbs.md` and the new folder in `src/app/pages/breadcrumbs.md`; the new page and util under their family headings in `docs/brain/component-families.md` and `docs/brain/inventory.md` — public/assets/data/dictionary.json, server/breadcrumbs.md, src/app/pages/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md

## Technical Considerations
- Dependencies: plan 827 (`isUnitRecognised` in `shared/schemas/units/to-base.ts`, the `/inventory/quality` screen); plans 796/797/803 on the run branch (monthly business allowance; invoice scans have their own allowance and are not used here); `GeminiService`, `AiRecipeDraftService`, `RecipeDataService`, `KitchenStateService`, `UnitRegistryService`, `findIngredientMatch`, `findDuplicateName`, `pendingChangesGuard`, `aiCallsLeftLine`, `isAiBudgetExhausted`.
- New files needed: `shared/schemas/ai-menu-import.schema.ts`, `server/routes/ai/menu-import.js`, `server/test/ai-menu-import.test.js`, and in `src/app/pages/recipe-book/components/menu-import/`: `menu-import.component.ts/.html/.scss/.spec.ts`, `menu-import.util.ts/.spec.ts`. About 17 files in all, counting the small edits to existing files.
- Backend / API: one new route, `POST /api/v1/ai/menu-import/dishes` (new request/response schemas; the per-recipe drafts use the existing `/api/v1/ai/generate`). Rate limit: the shared AI limiter allows 20 requests per user per 15 minutes, so a round is capped at 10 drafts + 1 read, and a 429 pauses the queue rather than failing rows.
- Auth and validation: `verifyToken` and `requireModule('ai_create')` like `/generate`; the body is validated with Zod; the picture is held in memory and never stored or logged; saving goes through the generic recipe contract, where the server validates the recipe.
- Security surface: user-supplied picture and text go to the model — the prompt asks for dish names only and the answer is parsed as data (a name is plain text, never HTML or an instruction); no new secret; `GEMINI_API_KEY` stays server-side; the route returns 503 when it is missing, and the page then shows the error state.
- Data / migration: none. No new collection; the drafts live only in the page (see Out of Scope). Saved recipes are ordinary recipes with `isApproved: false`.
- Project checks: Reuse Check, Defaults, Architecture Impact and Model option filled above; `server/breadcrumbs.md` and `src/app/pages/breadcrumbs.md` in scope; `docs/brain/component-families.md` and `docs/brain/inventory.md` in scope because new pieces are listed; `[auto]` log-query and build items present; `[human]` cards cover the page. Files shared with other plans (all edits additive): `server/routes/ai.js` and `server/constants/ai-features.js` (run 1a plans on `orch/pilot-w2` that add features, and any sibling AI plan of run 1c), `public/assets/data/dictionary.json`, `src/app/app.routes.ts`, `src/app/pages/breadcrumbs.md`, `server/breadcrumbs.md`, `recipe-book-list.component.*` (open plans 824, 825, 826 edit list pages' empty states and links; keep this edit to one button).

## Out of Scope
- Setup from supplier invoices (read invoice lines into products, prices and suppliers in bulk, then suggest recipes): follow-up plan; it uses the invoice-scan allowance of plan 803 and the existing invoice reader.
- Keeping the unapproved queue after a reload or on another device (a saved "import batch"): follow-up; today the leave guard warns before drafts are lost.
- Reading more than one picture or a PDF per round: follow-up (paste the text, or run the page again).
- Excel/CSV import of products, suppliers or prices (audit P-08): separate plan.
- Creating the missing products for unlinked ingredients automatically: the data-quality screen (plan 827) lists them, and the chef adds them through the existing product AI window.
- Prices, dish photos and course/category on the imported recipe; the model's section headings are not kept.
- Any paid service or paid model: the route uses the free model chain only.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1c. Source: audit-P.md P-08 (pulled forward as program-plan A11). Decisions: Human 2026-12-01 / 2026-12-03.
- Run 1c builds on `orch/pilot-1c` (cut from `orch/pilot-1b`); this plan needs plan 827 (units) from run 1b and the AI allowance of plans 796/797 from run 1a.
- Chosen without asking (behaviour): a round is at most 10 drafts, so one round plus the menu read stays under the shared limit of 20 AI requests per 15 minutes; an approved import is saved with the recipe's own "approved" mark off (the chef signs it off in the builder); names that already exist start unticked rather than blocked; the queue lives in the page only and the leave guard warns before drafts are lost; an unknown unit is saved as the draft gave it and flagged by plan 827 instead of being rewritten here.
- Builder notes: approve saves through KitchenStateService.saveRecipe (routes a dish to DishDataService and a preparation to RecipeDataService, with the shared error toast) instead of RecipeDataService.addRecipe alone, because dishes live in their own collection. Server tests: ai-menu-import + ai-usage pass (39). Client specs: 21 of 21 pass. Not done: the one real-menu-photo prompt trial (no photo or key in this folder) — the [human] first card covers it. scope extended: server/test/ai-usage.test.js (approved, ask 841-1).
- Open: src/app/pages/recipe-book/recipe-book.page.spec.ts (RecipeBookPage should create) fails because its icon pick list lacks Camera, which the new entry button renders; fixing it needs that path in scope (asked as ESCALATE). The sibling recipe-book-list spec was fixed (ModuleService stub + Camera).
