# Plan 859 — Daily prep sheet by station: what to make today from the par levels

Status: draft
Depends-on: 848, 858
Snapshot: 055badcd

## Problem Statement
A restaurant's prep is not an event. Every morning the cook asks "what do I have to make today?", and the answer is the par level of each prep (plan 858) minus what is already on the shelf, rounded up to a whole batch. Today FoodVibe has no such sheet: prep sheets exist only for a catering event and are print-only (plan 437), and the saved, ticked sheet of plan 848 is tied to an event and needs the `events` module, which a restaurant does not get (the restaurant module set is `frontdesk`, `ai_create`, `dish_analysis`, `monthly_plan`). Audit entry R-02 asks for a daily sheet generated from par and on-hand, grouped by station, with done / who / when marks, carry-over of what was not finished, and a link to the recipe.

Verified in the code (`origin/orch/pilot-w2`, 2026-12-04):
- `Recipe.defaultStation` and `Recipe.recipeType` (`'dish' | 'preparation'`) exist in `src/app/core/models/recipe.model.ts`; a prep's station is its own `defaultStation`. `yieldAmount` / `yieldUnit` give the batch of a prep.
- The restaurant's module key is `dish_analysis` (`shared/schemas/modules-pure.ts`); the restaurant chips group is `restaurant` in `src/app/core/components/tab-chips/tab-chips.component.ts` (`CHIPS_BY_GROUP.restaurant`, prefix map `GROUP_BY_PATH_PREFIX`). The `list-checks` icon is registered.
- Plan 848 (saved prep sheets, same run line) adds the pattern this plan copies: `server/routes/prep-sheets.js` (guard chain, atomic tick `PUT /:id/lines/done` stamping `done: { by, byName, at }`, merge on update), `PrepSheetService` and the `prep-day` page. Its collection `prepSheets` is unique per business and event and its routes need `events`, so it cannot hold a sheet with no event; this plan adds its own server-only collection and leaves 848's files alone.
- Plan 858 (par levels) is not saved yet when this plan is written. This plan needs from it only three facts, read through ONE function: for a date, the list of preps with their par quantity, unit and (optional) batch size, from the day type of that date. Step 0 reads the saved 858 and confirms the names; only `daily-prep.service.ts` (one mapping function `parLinesFor(date)`) may need adapting.
- The Israel-calendar day is computed the same way plan 848 does it (Step 0 confirms the helper); otherwise `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' })`.

## Goals & Success Criteria
**Primary:** in the morning a cook opens «הכנה יומית», presses «יצירת דף להיום», sees the preps grouped by station with "make N" per line (par minus on-hand, rounded up to a batch), types what is on the shelf, ticks lines as they are made, and the line shows who ticked it and when, on every device, after a reload. What was not finished yesterday shows up today marked «נשאר מאתמול».

- [auto] `pnpm run build` exits 0; `pnpm run lint` exits 0.
- [auto] `pnpm run test:server` exits 0, including `server/test/daily-prep.test.js` with these cases passing by name: "creates one sheet per day from the sent lines and answers it", "make is par minus on hand rounded up to the batch and never below zero", "typing on hand recomputes make and unticks a ticked line", "updating keeps on hand and ticks of lines whose make did not change", "a line that left the par list is dropped", "unticked lines of the last seven days carry over once and are marked", "any member may tick and type on hand and the tick holds the name and the time", "a tick on a line of another business is 404", "staff may not delete another member's sheet", "a bad date, a day more than 7 days ahead, or a sheet over 300 lines is 400", "module dish_analysis off is 403", "deleting a business removes its sheets" and `server/test/collections.test.js` (the new server-only row).
- [auto] `pnpm run test:ci` exits 0, including `src/app/core/utils/daily-prep-lines.util.spec.ts` (make formula table, line keys, station grouping and order), `src/app/core/services/daily-prep.service.spec.ts` (URLs, optimistic tick with rollback, the par mapping), `src/app/pages/daily-prep/daily-prep.page.spec.ts` (day chips, station chips, tick, on-hand input, done-by text, carried marker, changed marker, empty, no-par and error states) and `src/app/core/components/tab-chips/tab-chips.component.spec.ts` (the new chip, only with `dish_analysis`).
- [ui] Signed in as the QA owner (`signInQa`) with the day request answered by a mock of the exact URL `/api/v1/daily-prep`, open `/daily-prep`: the text «דף ההכנה היומי» shows (`e2e/ui/859-1.spec.ts`, saves a screenshot).
- [auto] `node scripts/scope-check.mjs --arch --plan=plans/859-daily-prep-sheet-by-station.plan.md` prints `ARCH: ok`; `node scripts/scope-check.mjs --reuse --plan=plans/859-daily-prep-sheet-by-station.plan.md` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries (or `SKIP: no database configured`).
- [human] In a restaurant business with par levels set (plan 858) for today's day type: open «הכנה יומית» in the restaurant chips, press «יצירת דף להיום»: preps appear under their station, each with a box and «להכין: <n> <unit>».
- [human] Type a shelf amount in «במלאי» on one line: «להכין» changes at once (par minus shelf, up to a whole batch); with a shelf amount at or above par the line shows «להכין: 0» and is greyed.
- [human] A second member signs in on another device, ticks one line: the line shows «סומן על ידי <name> · <hour>» for both after a reload.
- [human] Leave one line unticked, open the page the next day (or pick «מחר» after creating its sheet): the line shows «נשאר מאתמול».
- [human] Phone width: pick one station chip, only that station's lines show; the boxes can be tapped with a thumb.
- [human] the list's page with no items · open the page · a message says the list is empty — here: «הכנה יומית» on a day with no sheet shows «אין עדיין דף הכנה ליום הזה» and the button «יצירת דף להיום».
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page — here: «הכנה יומית» with the server stopped after the page loaded, then «היום» pressed: «לא ניתן לטעון את דף ההכנה» and «נסו שוב» show.
- [human] the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed — here: «מחיקת הדף» on the day's sheet.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used — here: «יצירת דף להיום» in a business with no par levels shows «עדיין לא הוגדרו רמות פאר».
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it — here: «יצירת דף להיום» with no par levels.
- [human] any page · press Tab through the buttons · every control shows the same ring, and the focus order is chips, then boxes and shelf fields line by line — here: «הכנה יומית».
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own — here: reload «הכנה יומית».

## Execution Mode
- Parallel: no with plan 848 (builds first: this plan copies its route, service and page patterns and its `done` shape) and 858 (builds first: par data). Shares only append-only files with siblings: `server/app.js`, `server/db.js`, `server/constants/collections.js`, `server/services/business.js`, `shared/schemas/entities/index.ts`, `src/app/app.routes.ts`, `tab-chips.component.ts`, `public/assets/data/dictionary.json`, the three `breadcrumbs.md`, `docs/brain/inventory.md` (each edit is one added line or entry).
- Concurrent plans: 864, 869 (same wave-3 run). any that touch none of those files.
- Isolated DB: yes — a new server-only collection `dailyPrepSheets` with a unique index; no migration.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss`, `public/assets/data/dictionary.json`, `src/app/app.routes.ts`
— add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/daily-prep-sheet.schema.ts
shared/schemas/entities/index.ts
server/constants/collections.js
server/test/collections.test.js
server/db.js
server/services/business.js
server/routes/daily-prep.js
server/app.js
server/test/daily-prep.test.js
server/breadcrumbs.md
src/app/core/utils/daily-prep-lines.util.ts
src/app/core/utils/daily-prep-lines.util.spec.ts
src/app/core/services/daily-prep.service.ts
src/app/core/services/daily-prep.service.spec.ts
src/app/core/services/breadcrumbs.md
src/app/pages/daily-prep/**
src/app/pages/breadcrumbs.md
src/app/app.routes.ts
src/app/core/components/tab-chips/tab-chips.component.ts
src/app/core/components/tab-chips/tab-chips.component.spec.ts
public/assets/data/dictionary.json
e2e/ui/859-1.spec.ts
docs/brain/inventory.md
server/test/admin-business-delete.test.js
server/test/admin-platform.test.js
server/test/business-data.test.js
server/test/cross-business.test.js
server/test/frontdesk-runs.test.js
server/test/generic-lineage.test.js
server/test/helpers/app.js
server/test/invoice-memory.test.js
server/test/menu-design-schema.test.js
server/test/restaurant-registry.test.js
src/app/core/guards/pending-changes-routes.spec.ts
src/app/pages/frontdesk/assistant/assistant-settings.data.spec.ts
docs/workflow-kit/manifest.json
docs/brain/component-families.md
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
- INV-1: preserves — a sheet holds quantities, stations and names only, no price and no money field; any member of the business may read, type on-hand and tick (the people who cook); delete is the owner, a consultant, or the staff member who created the sheet (`assertCan(..., 'delete', { doc })`).
- INV-2: preserves — every query and write is scoped by `scopeFilter(req)`; the collection is not cloneable and never reads or writes `__master__`.
- INV-4: preserves — a new Zod schema `dailyPrepSheetSchema` in `shared/schemas/entities/daily-prep-sheet.schema.ts`, registered in `SCHEMA_BY_COLLECTION`; strict input schemas on every body; stored documents checked with `checkStoredDoc`.
- INV-3: preserves — generate, update, carry-over and the make formula run in one server request; the client never loops one write per line.
- INV-6: preserves — no model is called.

## Reuse Check
- `dailyPrepSheetSchema` — family: entity-schemas — rung: 2 — why: same `baseDocShape` plus strict fields as `monthPlanSchema` and plan 848's `prepSheetSchema`; the `done` shape is the same `{ by, byName, at }`.
- `server/routes/daily-prep.js` — family: http — rung: 2 — why: copies the guard chain of `routes/month-plans.js` and plan 848's `routes/prep-sheets.js` (`verifyToken`, `requireModule`, `assertCan`, `scopeFilter`, `checkStoredDoc`, `dataWriteLimiter`, `actorOf`); no new middleware. The module gate is `dish_analysis`, so it cannot be a mode of 848's route.
- `DailyPrepService` — family: http — rung: 3 — why: a client of one router, the same shape as `PrepSheetService` (promise per call, signals for loading and error, optimistic tick with rollback).
- `daily-prep-lines.util.ts` — family: helpers — rung: 3 — why: the make formula, line keys and station grouping are new pure functions; `buildPrepSheetGroups` works from an event plan and does not fit a par list.
- `daily-prep` page — family: list-page — rung: 3 — why: a day card with station chips is not a list of one entity; it reuses the `c-chip` chips, `app-empty-state`, `app-loader` and the shared confirm dialog; no new `.c-*` class.
- the new chip — family: chip — rung: 1 — why: one entry in `CHIPS_BY_GROUP.restaurant`, no new component.
- The daily prep page's page-local layout classes `.dp-card`, `.dp-line`, `.dp-line--idle`, `.dp-line--done`, `.dp-line-main`, `.dp-box`, `.dp-line-name`, `.dp-on-hand`, `.dp-mark` — family: list-page — rung: 3 — why: the padding of the day card, a line's divider, the grey of a line with nothing to make, the 44px tap target of the box and the width of the shelf field on this one page; every look comes from the shared `c-chip`, `c-card-head`, `c-input`, `c-note` and `c-btn-ghost` classes, and the shelf field sits in `appNumberBox` (family number-box).

## Adopt Check
- none — why: no npm package; dates are plain Israel-date strings and the make formula is arithmetic.

## Defaults
- loading-and-error-states — applies — how: a loader while reading, «לא ניתן לטעון את דף ההכנה» with «נסו שוב» when the read fails; a failed tick puts the box back and shows «לא ניתן לשמור את הסימון».
- empty-state-on-list — applies — how: `app-empty-state` «אין עדיין דף הכנה ליום הזה» with the create button.
- hints-in-tooltips — applies — how: the hint on the carried and changed markers and on the refresh button is a shared tooltip.
- house-tooltip — applies — how: `[appTooltip]` / `[appDisabledWhy]`; never a browser `title`.
- one-breakpoint-set — applies — how: existing breakpoints only; no new `@media`.
- house-keyboard-focus — applies — how: boxes are real checkboxes, shelf fields real number inputs, chips buttons, all with the shared focus ring.
- row-action-icons — exception — why: a line has a box, a shelf field and one plain recipe link; no icon-button row.
- app-list-container — exception — why: the lines sit in one day card; no scrolling list container.
- anchored-popup — exception — why: no popup is added.
- live-summary — exception — why: the «7 מתוך 12» count is a plain line.
- unsaved-changes-on-leave — exception — why: every tick and shelf amount is saved at once; there is no draft.
- confirm-destructive-action — applies — how: «מחיקת הדף» asks through the shared confirm dialog.
- tooltip-tap-dismiss — applies — how: the shared tooltip already dismisses on tap.
- unit-dropdown-add — exception — why: no unit is picked or created; units are copied from the par data as text.
- modal-centered — exception — why: no modal is added.
- modal-scrollable — exception — why: no modal is added.
- disabled-explains-why — applies — how: «יצירת דף להיום» uses `appDisabledWhy` with «עדיין לא הוגדרו רמות פאר».
- house-scroll — exception — why: the page scrolls with the page; no inner scrolling block.
- loader-centered — applies — how: the shared `app-loader` while reading.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Always, before A1: open the saved `plans/858-*.plan.md` and name in Execution Notes the exact service and method that return a preps' par quantity, unit and batch size for a date; write `parLinesFor(date)` in `daily-prep.service.ts` as the only place that knows those names. If 858 stores par per day type, `parLinesFor` asks it for the day type of the date; if 858 has no day types, par is the same every day. Also confirm: plan 848's `server/routes/prep-sheets.js` (guard chain, `PUT /:id/lines/done`) and `src/app/pages/prep-day/` exist as pattern; `CHIPS_BY_GROUP.restaurant` in `tab-chips.component.ts`; `monthPlans` in `server/constants/collections.js`, `server/db.js`, `server/services/business.js`. If 858 already ships a "make = par − on hand rounded to batch" function, call it from the util instead of writing a second formula and keep the spec table.

## User Stories
- As a restaurant cook, I want to open one page in the morning and see what to make today at my station, so that I do not need the chef to tell me.
- As a cook, I want to type what is on the shelf and have the amount to make worked out, rounded to a full batch, so that I neither run out nor over-make.
- As a chef, I want to see who made each prep and when, so that I know the station is ready for service without asking.
- As a chef, I want unfinished prep from yesterday to show up today, so that nothing is forgotten.

## Functional Requirements

### Must Have (P0)
- [ ] **The stored sheet** (`dailyPrepSheets`, server-only, written only by `server/routes/daily-prep.js`): one sheet per business and day (unique index `businessId + sheetDate`, name `daily_prep_business_date`). Fields: `sheetDate` (`YYYY-MM-DD`), `savedAt`, `savedBy`, `savedByName`, `lines[]` (max 300). A line: `key` (`<recipeId>|<unit>|<station>`, max 160), `recipeId`, `name` (max 120), `station` (max 60, `''` = general), `unit` (max 20), `par` (number ≥ 0), `batch` (number > 0, optional), `onHand` (number ≥ 0, optional), `make` (number ≥ 0, set by the server), `carriedFrom` (a `YYYY-MM-DD`, optional), `changedFrom` (older `make`, optional), `done` (`{ by, byName, at }`, absent = not done). All strict; no money field.
- [ ] **The make formula** (one rule, server and client util with the same spec table): `need = max(0, par − (onHand ?? 0))`; with `batch` set, `make = ceil(need / batch) × batch`, else `make = need`; rounded to 3 decimals. `par` 0 or `need` 0 gives `make` 0.
- [ ] **The routes** (`/api/v1/daily-prep`, `verifyToken`, `requireModule('dish_analysis')`, `dataWriteLimiter` on writes; any member, a consultant included):
  - `GET /?date=YYYY-MM-DD` — the day's sheet or 404 `{ error: 'SHEET_NOT_FOUND' }`; missing `date` = today (Israel). A date that is not real is 400 `{ error: 'BAD_DATE' }`.
  - `PUT /:date` — create or update from `{ lines: [{ recipeId, name, station, unit, par, batch?, note? }] }` (the client sends the pars of that day; no `onHand`, `make`, `done` or `carriedFrom` — the server owns them). A date more than 7 days after today (Israel) or in the past is 400 `{ error: 'BAD_DATE' }`. Create (201): `make` from the formula with no `onHand`; then CARRY-OVER: look at the newest sheet dated within the 7 days before `sheetDate`; each of its lines that is not done and has `make` > 0 — if its key is in the new sheet the line gets `carriedFrom` = that date, otherwise it is added as a line with its old `par`, `batch` and `make`, `carriedFrom` set. Update (200): merge by `key` in one request — a kept line keeps `onHand`, `carriedFrom` and its `done` when its new `make` equals the old one; a different `make` loses `done` and gets `changedFrom` = the old `make`; a new key is added; a key no longer sent is dropped unless it is `carriedFrom`. Answer: the sheet plus `{ changed, removed, added }`.
  - `PUT /:id/lines/on-hand` — body `{ key, onHand: number | null }`; sets or clears the shelf amount, recomputes `make` in the same update, and removes `done` when `make` changed. Atomic on the line (`updateOne`, positional `$`). 404 `{ error: 'LINE_NOT_FOUND' }` when the sheet or key is not in the caller's business.
  - `PUT /:id/lines/done` — body `{ key, done: boolean }`; ticks or unticks one line atomically, stamping `done: { by: userId, byName: name, at: now }` or removing it. 404 as above.
  - `DELETE /:id` — `assertCan(req, res, 'delete', { type: 'dailyPrepSheets', doc })`.
  - Logs carry the sheet id, date and line counts only: never names.
- [ ] **The page «הכנה יומית»** at `/daily-prep` (module `dish_analysis`, `authGuard`; chip in the `restaurant` group, icon `list-checks`): title «דף ההכנה היומי»; day chips «היום» (default) and «מחר» (`?date=` in the address); station chips «הכול» plus one per station on the loaded sheet (`''` shown as «כללי»), one at a time. No sheet: the empty state and the button «יצירת דף להיום» (it builds lines from `parLinesFor(date)` and sends them with `PUT /:date`). With a sheet: the count «7 מתוך 12 הוכנו» for the selected station, the button «רענון מהפארים» (sends the pars again = update), «מחיקת הדף» (after confirm), and the lines of the selected station: box, name, «להכין: <make> <unit>», «פאר: <par>», a number field «במלאי» (saved when the field loses focus or Enter; empty clears it), a small link «למתכון» to `/cook/<recipeId>` (the scaled deep link is a follow-up), and when ticked «סומן על ידי <name> · <hh:mm>». A line with `make` 0 is greyed. A line with `carriedFrom` shows «נשאר מאתמול» (with the date when older than yesterday). A line with `changedFrom` shows «הכמות השתנתה: היה <old>». Ticking is optimistic: the box changes at once, the request goes out, on failure the box is put back with the error toast. Stations sort in the order of plan 848's station chips (alphabetical when it has none), «כללי» last.
- [ ] **No pars yet:** when `parLinesFor(date)` returns nothing, «יצירת דף להיום» is disabled with the reason «עדיין לא הוגדרו רמות פאר».
- [ ] **Roles:** owner, consultant and staff all see the page, type on-hand and tick; delete follows the rule above; a business without the `dish_analysis` module never sees the chip and gets 403 from the routes.

### Should Have (P1)
- [ ] none.

### Nice to Have (P2)
- [ ] none.

## UI/UX Notes
- Page recipe: a day page like plan 848's `prep-day`: a header with the title, the day chips and the station chips, then one `c-card` for the day. RTL; logical properties only; no new `.c-*` class; a few component-scoped rules in `daily-prep.page.scss` (in scope) for the box size (min 44px tap target on phones) and the line layout.
- Dictionary keys to append (section `general`, prefix `daily_prep_`): `daily_prep_title` («דף ההכנה היומי»), `daily_prep_chip` («הכנה יומית»), `daily_prep_today` («היום»), `daily_prep_tomorrow` («מחר»), `daily_prep_all_stations` («הכול»), `daily_prep_general_station` («כללי»), `daily_prep_progress` («{done} מתוך {total} הוכנו»), `daily_prep_make` («להכין: {qty} {unit}»), `daily_prep_par` («פאר: {qty}»), `daily_prep_on_hand` («במלאי»), `daily_prep_to_recipe` («למתכון»), `daily_prep_done_by` («סומן על ידי {name} · {time}»), `daily_prep_carried` («נשאר מאתמול»), `daily_prep_carried_date` («נשאר מ-{date}»), `daily_prep_changed_from` («הכמות השתנתה: היה {qty}»), `daily_prep_create` («יצירת דף להיום»), `daily_prep_refresh` («רענון מהפארים»), `daily_prep_refresh_hint` («מחשב מחדש לפי רמות הפאר. סימונים ומלאי של שורות שלא השתנו נשארים.»), `daily_prep_no_par` («עדיין לא הוגדרו רמות פאר»), `daily_prep_delete` («מחיקת הדף»), `daily_prep_delete_confirm` («למחוק את דף ההכנה של היום? הסימונים יימחקו.»), `daily_prep_empty` («אין עדיין דף הכנה ליום הזה»), `daily_prep_load_failed` («לא ניתן לטעון את דף ההכנה»), `daily_prep_retry` («נסו שוב»), `daily_prep_tick_failed` («לא ניתן לשמור את הסימון»), `daily_prep_save_failed` («לא ניתן לשמור את הדף»), `daily_prep_created` («הדף נוצר»), `daily_prep_refreshed` («הדף עודכן: {n} שורות השתנו»).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Define the daily sheet and register its collection — the strict Zod schema with the line shape above (no money), the server-only collection row, the unique index, the business-delete entry — shared/schemas/entities/daily-prep-sheet.schema.ts, shared/schemas/entities/index.ts (export + `SCHEMA_BY_COLLECTION.dailyPrepSheets`), server/constants/collections.js, server/test/collections.test.js, server/db.js, server/services/business.js
- [x] A2: Let members create, read, fill in, tick and delete the day's sheet — the five routes above with the make formula, the merge on update and the carry-over, mounted at `/api/v1/daily-prep`; module `dish_analysis`; bad date 400, missing sheet or line 404, server error logged and 500 — server/routes/daily-prep.js, server/app.js
- [x] A3: Test the routes against a real test database — the twelve cases named in Done-when, including a second business, staff and consultant, the module off, the formula table, carry-over and the merge — server/test/daily-prep.test.js
- [x] A4: Give the app the pure pieces — the make formula (same table as the server), the line key, grouping by station in order with «כללי» last, and the Israel today/tomorrow; spec for each — src/app/core/utils/daily-prep-lines.util.ts, src/app/core/utils/daily-prep-lines.util.spec.ts
- [x] A5: Give the app a small client — the five calls, `parLinesFor(date)` (the one mapping from plan 858's par data, per Step 0), the optimistic tick and shelf-amount save with rollback; spec for the URLs, the mapping and the rollback — src/app/core/services/daily-prep.service.ts, src/app/core/services/daily-prep.service.spec.ts
- [x] A6: Build the page — day chips, station chips (one at a time), create / refresh, the lines with box, make, par, shelf field, recipe link, done-by text, carried and changed markers, progress count, delete with confirm; loader, empty, no-par and error states; spec for each — src/app/pages/daily-prep/** (page ts, html, scss, spec)
- [x] A7: Put the page on the map — the `/daily-prep` route (`authGuard`, `moduleGuard(['dish_analysis'])`, `kitchenDataEnsureLoadedResolver`), the chip in the restaurant group with its path prefix, the chip spec — src/app/app.routes.ts, src/app/core/components/tab-chips/tab-chips.component.ts, src/app/core/components/tab-chips/tab-chips.component.spec.ts
- [x] A8: Add the Hebrew words and the maps — the keys of UI/UX Notes; the new files in the three breadcrumbs; the page and service in the inventory — public/assets/data/dictionary.json, server/breadcrumbs.md, src/app/core/services/breadcrumbs.md, src/app/pages/breadcrumbs.md, docs/brain/inventory.md
- [x] A9: Write the short browser check and run every check — `e2e/ui/859-1.spec.ts`: `signInQa`, mock the exact URL `/api/v1/daily-prep` (never a wildcard), open `/daily-prep`, expect «דף ההכנה היומי», save a screenshot; paste the outputs under Execution Notes — e2e/ui/859-1.spec.ts

## What happens when
- No sheet for the day: the empty state and «יצירת דף להיום».
- The cook presses create twice: the second press is an update; nothing is duplicated (unique index; a race on create answers the existing sheet).
- A par is changed in plan 858's screen after the sheet exists: nothing changes until someone presses «רענון מהפארים».
- A shelf amount makes `make` 0: the line is greyed and counts as nothing to do; a ticked line whose `make` changes loses its tick.
- Two cooks tick the same line at once: the last one wins and its name shows; no line is lost (one atomic update per line).
- A tick or shelf save fails (offline, 500): the box or field goes back and the error toast shows.
- Yesterday had no sheet: nothing carries over. Yesterday's sheet had unticked lines: they carry once, at creation of today's sheet; refreshing later does not add them again.
- A prep recipe is deleted after the sheet was made: its line stays (it is a snapshot); the recipe link is hidden when the recipe no longer exists.
- Staff delete: only a sheet they created; otherwise the button is hidden and the route answers 403.
- A business is deleted: its sheets go with it.

## Technical Considerations
- Dependencies: plan 848 (route, service and page pattern, the `done` shape, the chips file) and plan 858 (par data, read only through `parLinesFor`). If 858 changes the par shape, only `daily-prep.service.ts` changes.
- New files needed: `shared/schemas/entities/daily-prep-sheet.schema.ts`, `server/routes/daily-prep.js`, `server/test/daily-prep.test.js`, `src/app/core/utils/daily-prep-lines.util.ts` and its spec, `src/app/core/services/daily-prep.service.ts` and its spec, `src/app/pages/daily-prep/` (page ts, html, scss, spec), `e2e/ui/859-1.spec.ts`.
- Backend / API: five routes under `/api/v1/daily-prep` (above). One new server-only collection `dailyPrepSheets`, not reachable through `/api/v1/data/:type`.
- Auth and validation: `verifyToken`; `requireModule('dish_analysis')`; reads, shelf amounts and ticks are any member, delete by `assertCan`; every body is a strict Zod input schema; the stored sheet is checked with `checkStoredDoc`; dates are strict `YYYY-MM-DD`, real-date checked before any query; the business comes only from the token.
- Security surface: a sheet holds prep names, quantities, stations and the display name of the member who ticked; no money, no client data, no phone or email. Not in a business export (`backup: false`, like `monthPlans`), removed with the business. Logs carry ids, dates and counts only.
- Data / migration: none; the collection starts empty and the unique index is created with the others in `server/db.js`.
- Project checks: breadcrumbs for server, core/services, pages; inventory row; dictionary keys named above; no new Lucide icon (`list-checks` is registered), no `.c-*` class; `[auto]` log-query, build and tests present; `[ui]` spec in scope. Files shared with other plans (all edits additive): `public/assets/data/dictionary.json`, `server/app.js`, `server/db.js`, `server/constants/collections.js`, `server/services/business.js`, `shared/schemas/entities/index.ts`, `src/app/app.routes.ts`, `tab-chips.component.ts`, `docs/brain/inventory.md`, the three breadcrumbs.
- Later plans this one prepares: R-03 (recurring supplier orders: raw need from the day's `make` through the recipe engine), R-10 (cook home screen shows this sheet), R-05 (waste logging beside the sheet).

## Out of Scope
- Setting par levels, batch sizes, day types — plan 858.
- The recipe link opening the recipe already scaled to `make` — follow-up (Cook View reads no quantity from the address today).
- Opening and closing count points, and counting preps into the stock count (R-06).
- Raw-product need and supplier orders from the day's make (R-03).
- Hiding quantities or money from cooks, a cook home screen (P-01, R-10).
- Printing the daily sheet; push or WhatsApp notices; a forecast of the par from sales (R-07).
- Event prep sheets and their saved version — plan 848 (untouched).

## Critical Questions
- none — decided by the simplest option and logged as `behaviour:` lines below for the Human to grade.

## Execution Notes
- Program: pilot-readiness wave 3. Source: audit-R.md R-02. Decisions: Human 2026-12-01 / 2026-12-03.
- behaviour: the daily sheet is its own collection and page under the `dish_analysis` module (the restaurant has no `events` module, so plan 848's sheet is unreachable for it).
- behaviour: the shelf amount ("on hand") is typed on the sheet by the cook; it is not read from the stock count.
- behaviour: a sheet is a snapshot created by a button and refreshed by a button; changing a par later does not rewrite it.
- behaviour: make is rounded UP to whole batches; a line without a batch size is not rounded.
- behaviour: unticked lines carry over from the newest sheet of the last 7 days, once, at creation; a day can be created for today and the next 7 days only.
- behaviour: any member, staff included, may type shelf amounts and tick; only the owner, a consultant or the creator deletes.
- behaviour: a ticked line whose make changes (shelf amount or refresh) is unticked.
- Round 2 (fresh builder, from base d016c3b; ask 859-1 answered `approved: docs/brain/component-families.md`).
- Step 0: plan 858 is built. Par data = `Recipe.par` (`ParLevel { base?, byWeekday? }`, per weekday 0–6) read with `parFor(par, weekday)` from `src/app/core/utils/par-level.util.ts`; batch = the recipe's `yieldAmount` in `yieldUnit`; a prep = `recipeType !== 'dish'` with no `prepItems` / `prepCategories` (same rule as the par page). `DailyPrepService.parLinesFor(date)` → `parLinesFromRecipes(KitchenStateService.recipes_(), date)` is the only place that knows these names. 858's `missing` / `makeAmount` are reused by the client `makeOf`; the server has `dailyPrepMake` in the shared schema with the same table. 848's `server/routes/prep-sheets.js`, `src/app/pages/prep-day/`, `CHIPS_BY_GROUP.restaurant` and `monthPlans` in collections / db / business all exist: ok.
- scope used (already in the block): `server/test/admin-business-delete.test.js` (adds `dailyPrepSheets` to its server-only list).
- `docs/brain/inventory.md` is generated: regenerated with `node scripts/inventory.mjs` (it was stale on the run branch).
- evidence: `npx vitest run test/daily-prep.test.js test/collections.test.js test/admin-business-delete.test.js` (server) -> exit 0, 3 files, 36 passed.
- evidence: `ng test --include` the util, service, page and tab-chips specs -> exit 0, Executed 53 of 53 SUCCESS.
- evidence: `pnpm run build` -> exit 0; `pnpm run lint` -> exit 0 (0 errors); `pnpm run lint:icons` -> 0 violations; `node scripts/breadcrumbs-check.mjs` -> BREADCRUMBS: clean.
- `e2e/ui/859-1.spec.ts`: written, not run (no app or QA login in the builder's folder).
- evidence (after the last code commit c9b83e6): `pnpm run test:server` -> exit 0, 249 files, 3667 passed; `pnpm run test:ci` -> exit 0, Executed 4695 of 4695 SUCCESS; `kit-manifest-check` -> ok; scope-check --diff -> SCOPE: ok; --arch -> ARCH: ok; --reuse -> REUSE: ok; override-check, plan-ledger-check, breadcrumbs-check, ci-scope-check -> exit 0; log-query -> SKIP: no database configured; `pnpm run test:server` -> exit 0, 249 files, 3670 passed; `pnpm run test:ci` -> exit 0, TOTAL: 4744 SUCCESS.
- the shelf field sits in `appNumberBox` (the number-box family) and the page's `.dp-*` classes are declared in ## Reuse Check; kit-checks then has 0 findings.
- blocker: `kit-checks.mjs --base origin/orch/pilot-w3` exits 1 only on `KIT_DEBT: reuse-copy.tooltip 202 → 203`, which shows on the untouched base d016c3b too (before any change of this plan); the extra copy is in files outside this plan (product-import, prep-sheets, pricing-meter, monthly-plan, business-settings-tab). Clearing it needs `_shared/debt-baseline.json` (outside scope) raised to the run branch's count, or the copy removed where it was added.
- Resume (ask 859-2 answered `approved: _shared/debt-baseline.json`): after merging the run branch (a147d26), `_shared/debt-baseline.json` already holds `reuse-copy.tooltip` total 203 there, so no edit was needed; `kit-checks.mjs --base origin/orch/pilot-w3` -> exit 0, KIT_CHECKS: ok (6 checks).
- evidence (resume, HEAD 8024a06): prepare -> exit 0; `pnpm run build` -> exit 0; `pnpm run lint` -> exit 0; kit-manifest-check -> ok, 0 unclassified; `node scripts/scope-check.mjs --diff=origin/orch/pilot-w3` -> SCOPE: ok (the kit copy run by hand diffs from the main checkout's folder, not this worktree); --arch -> ARCH: ok; --reuse -> REUSE: ok; override-check, lint:icons, lint:no-native-select, plan-ledger-check, breadcrumbs-check, ci-scope-check -> exit 0; log-query -> SKIP: no database configured; `pnpm run test:server` -> exit 0, 249 files, 3670 passed; `pnpm run test:ci` -> exit 0, TOTAL: 4744 SUCCESS.
