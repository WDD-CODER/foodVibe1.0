# Plan 838 — Guests' dietary needs on an event: allergies, vegetarian, vegan, kosher

Status: draft
Depends-on: 837
Snapshot: 35ccfbad

## Problem Statement

A private chef cooking for a table of ten needs to know "two guests cannot have gluten, one is vegan, four eat kosher" before the menu is fixed and before the first pan is hot. Today the only trace is the reserved client tag "allergy" (a red chip on the client list) and the event notes: there is no structured place on an event for guests' needs, so nothing warns the chef when a dish on the menu contains what a guest cannot eat, and the printed prep sheets say nothing about it. This plan adds a "Guests' dietary needs" card to the event page: the chef lists each need with how many guests have it (an allergy picked from the kitchen's own allergen list, or vegetarian, vegan, kosher, or any other need typed in), sees a warning for every menu dish that contains a flagged allergen, and gets the needs and the warning printed at the top of every prep sheet.

Verified in the code (audit entry E-08 is accurate, with these corrections): the client tag `allergy` is a reserved tag only; allergens live on products (`allergens: string[]` of registered allergen keys, `product.schema.ts`) and are rolled up for a recipe by `resolveRecipeAllergens` in `src/app/core/utils/recipe-allergens.util.ts` (sub-recipes to depth 5; used today only by the recipe-book list); the event schema (`shared/schemas/entities/menu-event.schema.ts`) has no field for it; the printed prep sheets are `app-prep-sheets` (plan 437) with a meta line under each group title (`prepSheetMetaLine`). Recipes and dishes carry no vegetarian, vegan or kosher marking, so for those three diets this plan records the count and prints it, but cannot warn per dish (see Out of Scope). The audit's third item (show it on the client document) needs plan 829's quote, which is built on this run's base branch: it is a small follow-up (see Out of Scope) so this plan stays one builder's size. Plan 837 (recipe fixes, audit C-08) adds rolled-up allergens in the recipe builder and on prep sheets; this plan does not touch the recipe builder or `recipe-allergens.util.ts` and takes the allergens of a dish through one function the caller passes in, so it works with either version.

## Goals & Success Criteria

**Primary:** on an event the chef adds "גלוטן — 2 סועדים" and "טבעוני — 1 סועדים", the card lists both; when a dish in the menu contains gluten the card names that dish in a warning; the needs are still there after a reload; the printed prep sheets show a line with the needs and the warning on every page; a consultant cannot change them; a finished event is read-only.

- [auto] `pnpm run test:server` → exit 0 (the new route test, the schema, collection and invariant tests pass)
- [auto] `pnpm run test:ci` → exit 0
- [auto] `pnpm run build` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] On the menu page of a throwaway QA event, add an allergy need for 2 guests (`e2e/ui/838-1.spec.ts`) → the card lists "× 2" and the same list is shown again after a reload.
- [human] the page with the delete button (the dietary card's trash icon on an event page) · press the trash icon on a need · the row disappears from the list and is gone for good only after "שמירה"
- [human] the list's page with no items (the dietary card of an event with no needs) · open the page · a message says the list is empty ("עוד לא נרשמו צרכים תזונתיים")
- [human] the screen's page with the data request failing (the dietary card with the server stopped) · press save · a readable error appears and the typed needs stay on screen
- [human] any list page with row actions (the need rows of the dietary card) · look at a row's actions · they are icon buttons like the other lists (trash), with no text button
- [human] On an event whose menu has a dish with gluten (a product with the gluten allergen in its recipe), the Human adds a gluten allergy for 1 guest: the card shows a warning naming the dish; then opens the prep sheets: every page shows the needs line and the same warning.

## Execution Mode
- Parallel: yes — shares files with open plans, listed under Technical Considerations; every edit is additive.
- Concurrent plans: 827–834 (this run's base), 835–842 (siblings of run 1c; 837 edits the prep sheets and allergen helper)
- Isolated DB: no — one new optional field is added to events; no stored data is reshaped.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/event-dietary.ts
shared/schemas/entities/menu-event.schema.ts
shared/schemas/entities/event-stage.ts
server/routes/events.js
server/test/events-dietary.test.js
src/app/core/models/menu-event.model.ts
src/app/core/utils/event-dietary.util.ts
src/app/core/utils/event-dietary.util.spec.ts
src/app/core/services/event-pipeline.service.ts
src/app/core/services/event-pipeline.service.spec.ts
src/app/pages/menu-intelligence/components/event-dietary-panel/**
src/app/pages/menu-intelligence/menu-intelligence.page.ts
src/app/pages/menu-intelligence/menu-intelligence.page.html
src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.ts
src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.html
public/assets/data/dictionary.json
e2e/ui/838-1.spec.ts
docs/brain/component-families.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the new route sits behind `verifyToken` and `requireModule('events')`, finds the event with `scopeOf(req)` (the caller's business only, never named by the request) and refuses a user who may not edit that event through `assertCan(req, res, 'edit', …)`.
- INV-4: preserves — the new field is one Zod shape in `shared/schemas/entities/event-dietary.ts`, part of `menuEventSchema`; the server checks the merged event with `checkStoredDoc` before it writes, and the generic data API cannot write the field (it is added to `EVENT_SERVER_FIELDS`).

## Reuse Check

- `src/app/core/utils/event-dietary.util.ts` — family: helpers — rung: 3 — why: pure helpers for labels, the summary line and the allergen conflict list; `resolveRecipeAllergens` is used through a function the caller passes in, never copied.
- `app-event-dietary-panel` — family: none — rung: 4 — why: no family covers a small editable list card on the event page; its siblings (`event-notes-log`, `event-logistics-panel`) are single-use panels of the same kind, so this one is too.
- `EventPipelineService.saveDietary` — family: http — rung: 2 — why: one more call beside `saveLogistics`, same error handling and store update.
- `PermissionService.can` — family: edit-gate — rung: 1 — why: used as it is.
- `MetadataRegistryService.allAllergens_` — family: taxonomy — rung: 1 — why: used as it is for the allergen list.
- `KitchenStateService` recipe and product maps — family: kitchen-state — rung: 1 — why: used as they are for the allergen lookup.

- `event-dietary-panel` (component) and its local classes (component scss only, no `.c-*` class): `.event-dietary-panel`, `.dietary`, `.dietary-title`, `.dietary-readonly`, `.dietary-hint`, `.dietary-saving`, `.dietary-warning`, `.dietary-error`, `.dietary-rows`, `.dietary-row`, `.dietary-chip`, `.is-allergy`, `.dietary-name`, `.dietary-note`, `.dietary-remove`, `.dietary-add`, `.dietary-kind`, `.dietary-allergen`, `.dietary-guests`, `.dietary-other`, `.dietary-note-input`, `.dietary-summary`, `.dietary-actions` — family: none — rung: 4 — why: layout of this one card; the guest count uses the shared counter, the buttons the shared button classes.

## Adopt Check

- app-event-dietary-panel — verdict: skip — why: a short list card of this product's own data; no package sells it. No npm package is added: comparing two string lists is domain logic of this product.

## Defaults

- confirm-destructive-action — exception — why: removing a row only changes the unsaved list in the card; nothing is stored until "שמירה", and a row that was already saved is restored by leaving the card without saving (the card says so in a tooltip).
- hints-in-tooltips — applies — how: every explained control uses `[appTooltip]` and every disabled one `[appDisabledWhy]`, never a browser `title`.
- loading-and-error-states — applies — how: the card shows the shared loading state while saving and the shared error text if the save fails, keeping the typed rows.
- empty-state-on-list — applies — how: with no need the card shows the shared empty state "עוד לא נרשמו צרכים תזונתיים".
- row-action-icons — applies — how: src/styles.scss .c-icon-btn with the Lucide icon trash-2 (danger tone) on each row; the add button is the same `c-btn-ghost` the notes card uses.
- unsaved-changes-on-leave — exception — why: the card has its own "שמירה" and keeps its draft apart from the event form; leaving the page with unsaved needs asks nothing new (the event form's own guard is unchanged).
- app-list-container — exception — why: the list is a few rows inside a card on the event page, not a page or a list screen.
- one-breakpoint-set — applies — how: the panel's own `.scss` uses only the shared breakpoint names at the top of src/styles.scss ($break-phone-max, $break-tablet-max).
- modal-centered — exception — why: no modal is added.
- modal-scrollable — exception — why: no modal is added.
- house-keyboard-focus — applies — how: native buttons, inputs and the shared select keep the one house focus ring; Enter in the guest-count box adds the row.
- house-sideways-row — exception — why: nothing scrolls sideways; rows wrap on a phone.
- live-summary — applies — how: the summary line and the warning above the rows recompute as the chef edits rows, before saving.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol (do not re-run the whole reality check from scratch) and print one line per commit: `ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol, line or file this plan names was removed, renamed or rewritten). Symbols to check: `resolveRecipeAllergens` in `src/app/core/utils/recipe-allergens.util.ts` (plan 837 may extend it or add a rolled-up helper beside it: if a new exported helper that takes a recipe and returns its allergen keys exists, A5 and A6 use it instead of calling `resolveRecipeAllergens` directly; either is fine); `prepSheetMetaLine` in `src/app/core/utils/prep-sheet-groups.util.ts`; `EVENT_SERVER_FIELDS` in `shared/schemas/entities/event-stage.ts`; `saveLogistics` in `src/app/core/services/event-pipeline.service.ts`; `loadEvent`, `validMerged`, `writeConditional`, `finishedLocked` in `server/routes/events.js`; `<app-event-logistics-panel>` in the menu page template; `createQaEvent` in `e2e/helpers/qa-session.ts`. If 837 changed `prep-sheets.component.*`, add the new paragraph (A6) without touching its lines.

## User Stories
- As a private chef, I want to write down at the first call that two guests cannot eat gluten and one is vegan, on the event itself, so that I do not rely on a WhatsApp message I might lose.
- As a private chef, I want a warning when a dish on the menu contains an allergen one of my guests must avoid, so that I change the dish before I buy or cook it.
- As a cook on the day, I want the guests' needs printed on top of every prep sheet so that I see them at the station without opening the app.
- As an owner, I want only people who may edit the event to change the list, and a finished event to keep its record, so that nothing changes by accident afterwards.

## Functional Requirements

### Must Have (P0)
- [ ] A list of dietary needs on the event; each need has a kind (allergy, vegetarian, vegan, kosher, other), a number of guests, an optional short note, and for an allergy the allergen picked from the kitchen's own allergen list (for "other" a typed name).
- [ ] The list is saved by its own route, so a normal save of the event form never erases it and the generic data API cannot overwrite it.
- [ ] A warning on the event page naming every menu dish (including sub-recipes' allergens) that contains a flagged allergen, with the number of guests affected.
- [ ] The needs line and the warning are printed at the top of every prep sheet page.
- [ ] A consultant and a staff member who may not edit the event see the card read-only; a finished event is read-only for everyone.

### Should Have (P1)
- [ ] A hint when a need names more guests than the event has.
- [ ] A need that is not an allergy shows a short reminder that dishes carry no diet marking yet, so the chef checks them by hand.

### Nice to Have (P2)
- [ ] none (see Out of Scope).

## UI/UX Notes
- Page recipe: none — the card sits inside the existing menu page, after the logistics panel (`<app-event-logistics-panel>`), shown only for a saved event (`editingId_()` set).
- Card title "צרכים תזונתיים של הסועדים". Rows, one per need: kind chip (the allergy chip is red, like the client tag), the name ("גלוטן", "טבעוני", "כשר", or the typed name), "× 4 סועדים", the note, a trash icon button. An add row below: a select for the kind (the shared select, not a native one), for "allergy" a second select listing `MetadataRegistryService.allAllergens_()` shown through `TranslationService.translate(key)`, for "other" a text box (max 60 characters), a number box for guests (min 1, default 1), an optional note box (max 200), and a button "הוספה". Under the rows a summary line ("גלוטן ×2 · טבעוני ×1") and a "שמירה" button, disabled with `[appDisabledWhy]` "אין שינויים לשמור" until a row changed.
- The warning, above the rows, in the warning tone: "שימו לב: במנה 'פסטה' יש גלוטן — לסועד אחד/שניים עם אלרגיה". One line per allergen listing the dishes. It never blocks saving the event.
- Read-only view (no edit right, or a finished event): rows and warning without the add row, the trash buttons and the save button.
- Prep sheets: under the existing meta line of every page, one line "צרכים תזונתיים: גלוטן ×2 · טבעוני ×1" and, when there is a conflict, one line "אזהרת אלרגן: פסטה — גלוטן". Nothing is printed when the event has no needs.
- New dictionary keys, all `event_dietary_*`: card title, kind names, labels, hints, button texts, empty state, warning text, disabled reason, error text, prep-sheet line labels. Hebrew values only; no key is reused with another meaning.
- Logical CSS properties only; the panel's styles live in its own `.scss`; no `.c-*` class is added.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: One stored shape for the guests' needs so server and browser agree — new `shared/schemas/entities/event-dietary.ts` exporting `DIETARY_KINDS = ['allergy', 'vegetarian', 'vegan', 'kosher', 'other']`, `DIETARY_NEEDS_MAX = 30`, and `dietaryNeedSchema` (strict): `{ _id: string, kind: enum, allergenKey?: string ≤80 (an allergy), label: string 1–60 (the shown name: the allergen's Hebrew name, or the typed name; for vegetarian, vegan and kosher the fixed Hebrew word), guests: integer 1–100000, note?: string ≤200 }`; `dietaryNeedsSchema = z.array(dietaryNeedSchema).max(30)`; a refine: an `allergy` need must have `allergenKey`. Add `dietaryNeeds: dietaryNeedsSchema.optional()` (comment: plan 838, server-owned) to `menuEventSchema`, and add `'dietaryNeeds'` to `EVENT_SERVER_FIELDS`. Add `dietaryNeeds?: DietaryNeed[]` to the browser model (the type comes from the schema's inferred type through `@schemas/entities`, like the logistics phase type). — `shared/schemas/entities/event-dietary.ts` (new), `shared/schemas/entities/menu-event.schema.ts`, `shared/schemas/entities/event-stage.ts`, `src/app/core/models/menu-event.model.ts`.
- [x] A2: A route that saves the whole list — in `server/routes/events.js` add `PUT /:id/dietary` with body `{ needs: [...] }` behind `verifyToken, requireModule('events')`: `loadEvent` (404 when missing or hidden), `finishedLocked` when the stage is `finished`, `assertCan(req, res, 'edit', { type: TYPE, doc: event })`; `needs` must be an array of at most 30 or `400 BAD_DIETARY`; each item is checked with `dietaryNeedSchema` minus `_id` (a missing or invalid `_id` is replaced by `newId()`, duplicates replaced too), a failure is `400 BAD_DIETARY`; the list replaces the stored one (an empty list stores `[]`); the merged event passes `validMerged`; the write goes through `writeConditional(req, res, event, { $set: { dietaryNeeds, updatedAt: now } }, 'events.dietary.saved')` and the answer is the stored event like the other event routes. The log line carries the event id and the number of needs only, never a note or a name. Add the route's line to the header comment of the file. — `server/routes/events.js`.
- [x] A3: The route's tests — new `server/test/events-dietary.test.js` in the style of the existing loading-route test: the owner saves two needs and the stored event has them with ids; a second save replaces the list; an empty list clears it; a normal data-API save of the event (`PUT /api/v1/data/menuEvents/:id` with the same body plus `dietaryNeeds: [{…}]`) does not change the stored needs and a form-style update that omits the field keeps them; an allergy without `allergenKey`, a 31st need, guests 0, guests 1.5 and a note of 201 characters each answer 400 `BAD_DIETARY`; a consultant is refused (403); the creator-staff member of the event may save, a staff member of the same business who is not the creator and may not edit is refused; another business's owner gets 404; a `finished` event answers its locked error; the log output holds no note text. — `server/test/events-dietary.test.js` (new).
- [x] A4: The browser call — in `src/app/core/services/event-pipeline.service.ts` add `saveDietary(eventId: string, needs: DietaryNeed[]): Promise<PipelineResult>` beside `saveLogistics`, calling `PUT ${EVENTS_URL}/${eventId}/dietary` with `{ needs }` through the same `run('dietary.save', 'server_error', …)` helper (the returned event lands in the store). Extend its spec with one case for the URL and body and one for the error code path. — `src/app/core/services/event-pipeline.service.ts`, `src/app/core/services/event-pipeline.service.spec.ts`.
- [x] A5: The pure helpers — new `src/app/core/utils/event-dietary.util.ts` and its spec: `dietaryNeedText(need, t)` ("אלרגיה: גלוטן" for an allergy, the label otherwise); `dietarySummaryLine(needs, t)` ("גלוטן ×2 · טבעוני ×1", empty string for none, needs of the same kind and label are summed); `findAllergenConflicts(event, allergensOfRecipe, nameOfItem)` returns `{ allergenKey, label, guests, dishes: string[] }[]`: for each `allergy` need (needs with the same `allergenKey` are summed) it lists, in menu order and without repeats, the name of every section item whose `allergensOfRecipe(item.recipeId)` contains the key; items with an empty `recipeId` (a dish not built yet) are skipped; `allergensOfRecipe` and `nameOfItem` are parameters, so the module does no injection and does not import `resolveRecipeAllergens` itself; `guestsOverCount(needs, guestCount)` returns the needs naming more guests than the event. The spec covers: summing, empty list, a dish with two flagged allergens, a sub-recipe's allergen (through the passed function), an unlinked dish skipped, two needs with the same allergen. — `src/app/core/utils/event-dietary.util.ts`, `src/app/core/utils/event-dietary.util.spec.ts` (new).
- [x] A6: The card on the event page — `app-event-dietary-panel` in `src/app/pages/menu-intelligence/components/event-dietary-panel/` (ts, html, scss, spec) built per the UI notes: inputs `event` (the stored event), `canEdit` (true when `PermissionService.can('edit', { type: 'menuEvents', doc: event })` and the stage is not `finished`); it keeps a draft copy of the needs in a signal, adds and removes rows locally, shows the live summary and the warning (conflicts from A5 with `allergensOfRecipe` = `resolveRecipeAllergens(recipe, kitchenState.recipesById_(), kitchenState.productsById_())` or plan 837's helper when Step 0 found one, `nameOfItem` = the dish's name the way the menu list shows it), saves with `EventPipelineService.saveDietary`, and on success resets the draft to the stored list; on failure keeps the draft and shows the shared error text. The allergen label stored with a need is `TranslationService.translate(key)` at the moment it is added; kinds vegetarian, vegan and kosher store their fixed Hebrew words from the dictionary. The spec covers: add and remove a row, the save button's disabled reason with no change, the warning text for a conflict, read-only mode hides the add row, the save error keeps the draft. — `src/app/pages/menu-intelligence/components/event-dietary-panel/**`.
- [x] A7: Mount the card — in `menu-intelligence.page.html` place `<app-event-dietary-panel [event]="…" [canEdit]="…">` after `<app-event-logistics-panel>` inside the saved-event branch, passing the stored event from the event store (not the form's draft) and the edit right; in `menu-intelligence.page.ts` add the component to `imports`. — `src/app/pages/menu-intelligence/menu-intelligence.page.html`, `src/app/pages/menu-intelligence/menu-intelligence.page.ts`.
- [x] A8: Print the needs on the prep sheets — in `prep-sheets.component.ts` add two computed values from `event().dietaryNeeds`: the summary line and the conflicts (same inputs as A6, through the injected `KitchenStateService` maps); in `prep-sheets.component.html` under the `prep-meta` paragraph of each page add the needs line and the warning line, each only when not empty, using the existing `prep-meta` text style so no new stylesheet is needed. — `src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.ts`, `src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.html`.
- [x] A9: The words and one browser check — append every `event_dietary_*` key (Hebrew) to `public/assets/data/dictionary.json`; `e2e/ui/838-1.spec.ts`: sign in with `signInQa`, create a throwaway event with `createQaEvent`, open `/menu-intelligence/<id>`, in the dietary card choose the kind "אלרגיה", pick the first allergen, set guests to 2, press "הוספה", press "שמירה", expect the text "× 2", reload the page, expect "× 2" again, save a screenshot `screens/838-1.png`. — `public/assets/data/dictionary.json`, `e2e/ui/838-1.spec.ts` (new).

## Technical Considerations
- Dependencies: plan 837 (allergen helper and recipe fixes; read its final shape in Step 0), plan 827–834 files on the base branch (the menu page and its dictionary keys), `KitchenStateService`, `MetadataRegistryService`, `PermissionService`, `EventPipelineService`.
- New files needed: `shared/schemas/entities/event-dietary.ts`, `server/test/events-dietary.test.js`, `src/app/core/utils/event-dietary.util.ts` (+ spec), `src/app/pages/menu-intelligence/components/event-dietary-panel/` (ts, html, scss, spec), `e2e/ui/838-1.spec.ts`.
- Model changes: one optional field `dietaryNeeds` on `menuEvents`; no migration, old events simply have none. Server-owned so the form save never erases it.
- Backend / API: new `PUT /api/v1/events/:id/dietary`. A dedicated route, not the generic contract, because the form's own save must not be able to wipe or overwrite the list and the edit right is checked per event.
- Auth and validation: `verifyToken`, `requireModule('events')`, `assertCan('edit')` on the event, strict Zod check of every need and of the merged event; business scope through `scopeOf(req)`.
- Security surface: guests' health information (allergies) is sensitive: it stays inside the business's own event, is never logged (only counts), never sent anywhere outside the app and never reaches the public booking or quote pages in this plan; the card text is rendered through Angular bindings (escaped).
- Data / migration: none to run.
- Project checks: Reuse Check, Defaults and Architecture Impact filled above; no new top-level folder under `pages/` or `core/` (no `breadcrumbs.md` change); `[auto]` log-query, build and tests present; `[ui]` spec in scope. Files shared with this run's base plans (all edits additive): `menu-intelligence.page.ts` and `.html` (828, 829, 830, 832, 833), `public/assets/data/dictionary.json` (every plan), `server/routes/events.js` (831, 832, 833 may add routes), `shared/schemas/entities/menu-event.schema.ts` and `src/app/core/models/menu-event.model.ts` (828, 830, 832, 833). Siblings of run 1c: 837 (prep sheets and allergen helper; `prep-sheets.component.*`), 835–842 (dictionary, possibly the menu page).

## Out of Scope
- Showing the guests' needs on the client price quote (plan 829): follow-up, about four files: add an optional `dietary` list to the quote snapshot, filled by the server from the event (never from the browser), and one block in the quote document.
- Marking dishes and recipes as vegetarian, vegan, kosher or gluten-free (a diet tag on recipes, and a per-dish warning for those diets): follow-up; until then these needs are counted and printed only.
- Dietary needs per named guest, or a guest list: the event keeps counts.
- Dietary needs asked on the public booking or inquiry form, and on the client record (the client tag "allergy" stays as it is).
- Blocking a save or a stage move because of a conflict: the warning never blocks.
- Cross-contamination ("may contain traces") and AI suggestions of substitute dishes.
- The rolled-up allergens in the recipe builder and the allergen helper changes: plan 837.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1c. Source: audit-E.md E-08. Decisions: Human 2026-12-01 / 2026-12-03.
- behaviour: a conflict is a warning only; it never blocks saving the event or moving its stage (the simplest option; the Human may overrule).
- behaviour: the list is saved with its own "שמירה" button in the card, separate from the event form's save, because the field is server-owned.
- behaviour: vegetarian, vegan and kosher are counted and printed but not matched against dishes, because recipes carry no diet marking; the card says so.
- decision: `shared/schemas/entities/index.ts` is not in scope, so the model imports the type from `@schemas/entities/event-dietary` directly (no barrel export).
- behaviour: the route also refuses a consultant (403) even though the shared `edit` right allows one; the plan says a consultant cannot change the needs. Reverse: drop the consultant line in `PUT /:id/dietary`.
- behaviour: the page passes the saved needs to the prep sheets (the form copy lacks the server-owned field). Reverse: drop the `dietaryNeeds` spread in `onViewChecklist`.
- Evidence: `pnpm run build` → 0; `pnpm run lint` → 0 errors; `pnpm run test:ci` → 4263 of 4263 SUCCESS; `vitest run test/events-dietary.test.js` → 10 passed.
- [ui] 838-1: written, not run.
