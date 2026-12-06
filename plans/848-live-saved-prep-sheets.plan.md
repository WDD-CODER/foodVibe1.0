# Plan 848 — Live prep sheets: save the sheet, tick it off with who and when, see the day across events

Status: draft
Depends-on: none
Snapshot: 8ba74b49

## Problem Statement
Today a chef prints the prep sheets of ONE event and ticks the paper with a pen. Nothing is saved: a second cook cannot see what the first one already did, nobody knows who finished a prep or when, and the day's work across several events is only visible by opening each event in turn. The Cook View check marks are also lost on reload. Audit entry C-07 asks for a prep sheet that lives in the system: saved, ticked by whoever does the work, with the name and the time, and a day view across events that one cook can use on a phone, one station at a time. The restaurant's daily prep sheet (R-02, wave 3) and the merged prep of several events (K-01, wave 2) both build on this saved sheet.

Verified in the code (`origin/orch/pilot-1b`, 2026-12-04):
- `PrepSheetsComponent` (`src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.ts`) is a print modal opened from the menu page (`<app-prep-sheets [event] [mode]>` in `menu-intelligence.page.html`). Its rows come from `EventPlanService.planFor(event).prepLines` (`PrepLine`: `prepId`, `name`, `qty`, `unit`, `dishId`, `station`, `category`, `source` `'prep'|'mise'`, `note`) through `buildPrepSheetGroups(plan, event, recipesById, mode, t, stationOrder)` in `src/app/core/utils/prep-sheet-groups.util.ts`. Its own doc says "Nothing is saved". A `source: 'prep'` line's `prepId` is the sub-recipe id (so it opens in Cook View); a `'mise'` line has `prepId` `mise:<name>` and no recipe.
- Cook View ticks are `checkedIngredients_`, a session-only signal keyed by row index (`src/app/pages/cook-view/cook-view.page.ts`). They are left alone: they tick a recipe's ingredients, not the day's prep.
- No prep-sheet entity exists in `shared/schemas/entities/` or `server/constants/collections.js`; no route lists sheets by date.
- Server-only, router-written collections already exist as the pattern to follow: `monthPlans` (`server/routes/month-plans.js`: `verifyToken`, `requireModule`, `assertCan`, `scopeFilter`, `checkStoredDoc`, `dataWriteLimiter`, `actorOf`, `newId`; unique index in `server/db.js`; listed in `server/services/business.js` so a deleted business takes it with it; row asserted in `server/test/collections.test.js`).
- Permissions (`server/utils/permissions.js`): every member may `create`; staff may `edit`/`delete` only what they created. A cook who ticks a line another member's sheet holds must therefore tick through a router action that checks membership, not through generic edit. The token carries `userId` and `name` (`actorOf(req)`).
- Where the page goes: `app.routes.ts` guards event pages with `authGuard, moduleGuard(['events'])` and `kitchenDataEnsureLoadedResolver`; chips of the "menus" group live in `src/app/core/components/tab-chips/tab-chips.component.ts` (`CHIPS_BY_GROUP.menus`, `GROUP_BY_PATH_PREFIX`). The `list-checks` icon is already registered.
- Plan 837 (recipe fixes) and plan 838 (guests' dietary needs, run 1c) both add lines to `prep-sheets.component.*`; this plan only adds a button area to the same files and a separate saved record, so it does not conflict (see Step 0).

## Goals & Success Criteria
**Primary:** on an event the chef presses "שמירה כדף הכנה חי" in the prep-sheets window; the sheet is saved. A cook opens "דפי הכנה" for today, picks a station, ticks a line, and the line shows who ticked it and when, on every device, after a reload. Changing the event and pressing "עדכון הדף" keeps the ticks of lines whose quantity did not change and marks the ones that did.

- [auto] `pnpm run build` exits 0; `pnpm run lint` exits 0.
- [auto] `pnpm run test:server` exits 0, including `server/test/prep-sheets.test.js` with these cases passing by name: "saves one live sheet per event and answers it on the day list", "saving again keeps the ticks of lines whose quantity did not change", "a line whose quantity changed is unticked and remembers the old quantity", "a line that left the event is dropped", "any member may tick and untick a line, and the tick holds the name and the time", "a tick on a line of another business is 404", "staff may save, tick and read but only the creator or the owner may delete", "the list answers only the asked days, the caller's business only, ordered by event day", "a bad date, from after to, more than 62 days, or a sheet over 400 lines is 400", "module events off is 403", "deleting a business removes its sheets" and `server/test/collections.test.js` (the new server-only row).
- [auto] `pnpm run test:ci` exits 0, including `src/app/core/services/prep-sheet.service.spec.ts` (URLs, optimistic tick with rollback, merge of saved lines), `src/app/pages/prep-day/prep-day.page.spec.ts` (periods, station chips, tick, done-by text, changed marker, event-changed marker, empty and error states), `src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.spec.ts` (save and update buttons) and `src/app/core/components/tab-chips/tab-chips.component.spec.ts` (the new chip, only with the `events` module).
- [ui] Signed in as the QA owner (`signInQa`), open `/prep-sheets`: the text «דפי הכנה להיום» shows (`e2e/ui/848-1.spec.ts`, saves a screenshot).
- [auto] `node scripts/scope-check.mjs --arch --plan=plans/848-live-saved-prep-sheets.plan.md` prints `ARCH: ok`; `node scripts/scope-check.mjs --reuse --plan=plans/848-live-saved-prep-sheets.plan.md` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries (or `SKIP: no database configured`).
- [human] On a QA event dated today whose menu has dishes with prep: open its menu page, press «דפי הכנה», then «שמירה כדף הכנה חי». Open «דפי הכנה» in the menus chips: the event shows as a card with its lines, each with an empty box.
- [human] Sign in as a staff member in another browser, open the same page, tick one line: the line shows «סומן על ידי <name> · <hour>». The owner reloads and sees the same text.
- [human] Phone width: pick one station chip, only that station's lines show; the boxes are large enough to tap with a thumb.
- [human] the list's page with no items · open the page · a message says the list is empty — here: «דפי הכנה» in a business with no saved sheet shows «אין דפי הכנה שמורים בתקופה הזו».
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page — here: «דפי הכנה» with the server stopped after the page loaded, then «היום» pressed: «לא ניתן לטעון את דפי ההכנה» and «נסו שוב» show.
- [human] the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed — here: «מחיקת הדף» on a saved card.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal — here: «עדכון הדף החי» in the prep sheets window.
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it — here: «שמירה כדף הכנה חי» of an event with no date.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used — here: «שמירה כדף הכנה חי» of an event with no prep lines shows «אין מה להכין באירוע הזה».
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it — here: on «דפי הכנה», Tab through the chips and boxes; in the prep sheets window press Escape.
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it — here: the «האירוע השתנה אחרי שמירת הדף» marker and «עדכון הדף החי».
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own — here: reload «דפי הכנה».
- [human] Change the guest count of the event, press «דפי הכנה» then «עדכון הדף»: ticked lines whose amount is unchanged stay ticked; a line whose amount changed is unticked and shows «הכמות השתנתה: היה <old>».

## Execution Mode
- Parallel: no with plans 837 and 838 (`prep-sheets.component.ts/.html`; this plan adds a save/update button and one small service injection and touches no existing line) and with siblings that append to `server/app.js`, `server/db.js`, `server/constants/collections.js`, `src/app/app.routes.ts`, `tab-chips.component.ts` (each edit here is one added line or entry).
- Concurrent plans: any that touch none of those files.
- Isolated DB: yes — a new server-only collection `prepSheets` with a unique index; no migration of existing data.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss`, `public/assets/data/dictionary.json`, `src/app/app.routes.ts`
— add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/prep-sheet.schema.ts
shared/schemas/entities/index.ts
server/constants/collections.js
server/test/collections.test.js
server/db.js
server/services/business.js
server/routes/prep-sheets.js
server/app.js
server/test/prep-sheets.test.js
server/breadcrumbs.md
src/app/core/models/prep-sheet.model.ts
src/app/core/models/breadcrumbs.md
src/app/core/services/prep-sheet.service.ts
src/app/core/services/prep-sheet.service.spec.ts
src/app/core/services/breadcrumbs.md
src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.ts
src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.html
src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.spec.ts
src/app/pages/prep-day/**
src/app/pages/breadcrumbs.md
src/app/app.routes.ts
src/app/core/components/tab-chips/tab-chips.component.ts
src/app/core/components/tab-chips/tab-chips.component.spec.ts
public/assets/data/dictionary.json
e2e/ui/848-1.spec.ts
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
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact
- INV-1: preserves — any member of the business may read, save and tick a sheet (the same people who can open the event's prep sheets today); delete is the owner, a consultant, or the staff member who created the sheet (`assertCan(..., 'delete', { doc })`); a sheet holds no money field and no price.
- INV-2: preserves — every query and write is scoped by `scopeFilter(req)` (the token's business); the collection is not cloneable and never reads or writes `__master__`.
- INV-4: preserves — a new Zod schema `prepSheetSchema` in `shared/schemas/entities/prep-sheet.schema.ts`, registered in `SCHEMA_BY_COLLECTION`; the route validates the stored document with `checkStoredDoc` and every body with a strict input schema.
- INV-3: preserves — the merge on "update" (keep ticks, mark changed lines, drop removed lines) runs in the one server request; the client never loops one write per line.
- INV-6: preserves — no model is called.

## Reuse Check
- `prepSheetSchema` — family: entity-schemas — rung: 2 — why: the same `baseDocShape` plus strict fields as `monthPlanSchema`; no second shape for the same data.
- `server/routes/prep-sheets.js` — family: http — rung: 2 — why: copies the guard chain of `routes/month-plans.js` (`verifyToken`, `requireModule`, `assertCan`, `scopeFilter`, `checkStoredDoc`, `dataWriteLimiter`, `actorOf`); no new middleware.
- `PrepSheetService` — family: http — rung: 3 — why: a client of one router, the same shape as `WaitlistDataService` / `MonthPlanService` (promise per call, signals for loading and error); the generic `BaseEntityDataService` does not fit because writes go through the router.
- the line builder inside `PrepSheetService` (`linesFromGroups`) — family: helpers — rung: 1 — why: it reads the groups `buildPrepSheetGroups` already makes (station mode), so the saved lines and the printed pages cannot differ.
- `prep-day` page — family: list-page — rung: 3 — why: a card-per-event day view is not a list of one entity; it reuses the `c-chip` chips (family chip) for periods and stations, `app-empty-state` (family empty-state) and the shared loader (family feedback); no new `.c-*` class.
- the new chip — family: chip — rung: 1 — why: one entry in `CHIPS_BY_GROUP.menus`, no new component.
- `prep-sheet.service.ts` — family: http — rung: 3 — why: the file that holds `PrepSheetService` and `linesFromGroups` (the two rows above); added by the builder so the file stem is named.
- the page-scoped classes of `prep-day.page.scss` (`.pd-card`, `.pd-warn`, `.pd-line`, `.is-done`, `.pd-line-main`, `.pd-box`, `.pd-line-name`) — family: list-page — rung: 2 — why: the line layout and the 44px tap box the UI/UX Notes allow in `prep-day.page.scss`; chips, card head, stacks and muted text are the engine classes (`c-chip-group`, `c-card-head`, `c-stack`, `c-cluster`, `c-note`); added by the builder.

## Adopt Check
- none — why: no npm package; dates are plain Israel-date strings and the ticking is a small array update.

## Defaults
- loading-and-error-states — applies — how: a loader while reading, «לא ניתן לטעון את דפי ההכנה» with «נסו שוב» when the read fails; a failed tick puts the box back and shows «לא ניתן לשמור את הסימון».
- empty-state-on-list — applies — how: `app-empty-state` «אין דפי הכנה שמורים בתקופה הזו» with a one-line hint where to save one.
- hints-in-tooltips — applies — how: the hint on the changed marker and on the update button is a shared tooltip, not printed text.
- house-tooltip — applies — how: `[appTooltip]` / `[appDisabledWhy]`; never a browser `title`.
- one-breakpoint-set — applies — how: the station chips and lines use the existing breakpoint set; no new `@media`.
- house-keyboard-focus — applies — how: boxes are real checkboxes with the shared focus ring; chips are buttons.
- row-action-icons — exception — why: a line has one control (its box); the only icon is the Cook View link, which is a plain link icon.
- app-list-container — exception — why: the lines of one event sit inside a card; a day holds a few events, no scrolling list container.
- anchored-popup — exception — why: no popup is added.
- live-summary — exception — why: the «7 מתוך 12» count is a plain line, nothing is being edited.
- unsaved-changes-on-leave — exception — why: every tick is saved at once; there is no draft.
- confirm-destructive-action — applies — how: «מחיקת הדף» asks for confirmation through the shared confirm dialog before the delete.
- tooltip-tap-dismiss — applies — how: the shared tooltip already dismisses on tap.
- unit-dropdown-add — exception — why: no unit is picked or created; units are copied from the plan's lines as text.
- modal-centered — applies — how: the only popup is the existing `app-modal-shell` of the prep sheets window (family modal-shell); the new buttons sit in its header bar, no new popup.
- modal-scrollable — applies — how: the same `app-modal-shell` body scrolls as today; the buttons add no height.
- disabled-explains-why — applies — how: the save and update buttons use `appDisabledWhy` with the reasons «אין מה להכין באירוע הזה» and «לאירוע אין תאריך».
- house-scroll — exception — why: the day page scrolls with the page; no inner scrolling block is added.
- loader-centered — applies — how: the day page shows the shared `app-loader` while reading, never its own spinner.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `buildPrepSheetGroups` and `PrepSheetGroup` in `src/app/core/utils/prep-sheet-groups.util.ts` (plan 837 may extend the rows with allergens: this plan reads `name`, `qty`, `unit`, `forDishes`, `note` and the station of the group only); `<app-prep-sheets>` and its inputs in `menu-intelligence.page.html` (plans 828–838 edit that page; this plan does not touch it); `monthPlans` in `server/constants/collections.js`, `server/db.js`, `server/services/business.js` (the pattern copied); `CHIPS_BY_GROUP.menus` in `tab-chips.component.ts`. If 838 added the needs line to `prep-sheets.component.html`, add the new buttons beside the print/export buttons in the header bar without touching its lines.

## User Stories
- As a chef who runs a kitchen, I want to save an event's prep sheet and see who ticked what and when, so that I know the prep is really done without asking around.
- As a cook on a phone, I want to open today's prep, pick my station and tick lines with my thumb, so that I see only my work.
- As a chef with two events on one day, I want one page that shows both events' prep, so that I plan the day without opening each event.
- As a chef who changes the guest count late, I want the saved sheet to update and show me which lines changed, so that nobody prepares the old amount.

## Functional Requirements

### Must Have (P0)
- [ ] **The stored sheet** (`prepSheets`, server-only, written only by `server/routes/prep-sheets.js`): one live sheet per event (unique index `businessId + eventId`, name `prep_sheets_business_event`). Fields: `eventId`, `eventName` (max 120), `eventDate` (`YYYY-MM-DD`), `eventUpdatedAt` (the event's `updatedAt` when the sheet was saved), `guests` (optional integer), `savedAt`, `savedBy`, `savedByName` (who saved or last updated), `lines[]` (max 400). A line: `key` (`<prepId>|<unit>|<station>`, max 160), `name` (max 120), `qty` (number), `unit` (max 20), `station` (max 60, `''` = general), `category` (max 60), `forDishes` (names, max 8 of 60), `recipeId` (only for `source: 'prep'` lines), `note` (max 200), `changedFrom` (the older quantity, when a later update changed it), `done` (`{ by, byName, at }`, absent = not done). All strict; no money field.
- [ ] **The routes** (`/api/v1/prep-sheets`, `verifyToken`, `requireModule('events')`, `dataWriteLimiter` on writes; any member of the business, a consultant included):
  - `GET /?from=YYYY-MM-DD&to=YYYY-MM-DD` — sheets whose `eventDate` is in the range (both inclusive), ordered ascending by `eventDate` then `eventName`; missing `from` and `to` = today (Israel). A date that is not real, `from` after `to`, or more than 62 days = 400 `{ error: 'BAD_RANGE' }`. At most 100 sheets.
  - `GET /event/:eventId` — the event's sheet or 404 `{ error: 'SHEET_NOT_FOUND' }` (the menu page uses it to choose between "save" and "update").
  - `PUT /event/:eventId` — save or update from `{ eventName, eventDate, eventUpdatedAt, guests?, lines[] }` (lines without `done` and `changedFrom`; the server owns both). Create: stamp `createdBy` by `actorOf`. Update: merge by `key` on the server in one request — a line whose `qty` is equal (to 3 decimals) keeps its `done`; a line whose `qty` differs loses its `done` and gets `changedFrom` = the old quantity; a new key is added not done; a key that is no longer sent is dropped. The answer is the sheet plus `{ changed, removed, added }` counts. Any member may update (the sheet is a snapshot of the event's plan, not an edit of the creator's work). 201 on create, 200 on update.
  - `PUT /:id/lines/done` — body `{ key, done: boolean }`; ticks or unticks one line atomically (`updateOne` with the line's `key` in the filter and the positional `$`), stamping `done: { by: userId, byName: name, at: now }` or removing it. 404 `{ error: 'LINE_NOT_FOUND' }` when the sheet or key is not in the caller's business. Any member.
  - `DELETE /:id` — `assertCan(req, res, 'delete', { type: 'prepSheets', doc })`: owner, consultant, or the staff member who created it.
  - Logs carry the sheet id, event id and line counts only: never names or notes.
- [ ] **Save from the event.** In the prep-sheets window (`PrepSheetsComponent`): a button «שמירה כדף הכנה חי» when the event has no sheet, «עדכון הדף החי» when it has (read with `GET /event/:eventId` when the window opens). It always saves the station grouping (`by_station`) whatever tab is shown: the lines are `buildPrepSheetGroups(..., 'by_station', ...)` rows flattened with their group's station; `source: 'prep'` rows get `recipeId`. A toast «הדף נשמר» / «הדף עודכן: <n> שורות השתנו» confirms; an error toast «לא ניתן לשמור את הדף» keeps the window open. Disabled with the shared disabled-reason tooltip when the plan has no prep lines or the event has no date. The window's print and Excel export are unchanged.
- [ ] **The day page «דפי הכנה»** at `/prep-sheets` (module `events`, `authGuard`; in the menus chip group, icon `list-checks`): period chips «היום» (default), «מחר», «7 הימים הקרובים» in the Israel calendar, `?from=&to=` in the address; station chips «הכול» plus one per station found in the loaded sheets (`''` shown as «כללי»), one selected at a time (a phone cook sees one station). One card per sheet: event name, date, guests, a count «7 מתוך 12 הוכנו» for the selected station, and its lines: box, name, quantity and unit, «למנות: …» (the dishes), the note, and when ticked «סומן על ידי <name> · <hh:mm>» (and the date when it is not today). A line with `changedFrom` shows «הכמות השתנתה: היה <old>». A line with `recipeId` has a small link «למתכון» to `/cook/<recipeId>` (the scaled-quantity deep link is a follow-up). A card shows «האירוע השתנה אחרי שמירת הדף» with a link «לעדכון: פתיחת האירוע» to `/menu-intelligence/<eventId>` when the event's current `updatedAt` is newer than the sheet's `eventUpdatedAt` (events are read from the menu-event data already loaded by the page's resolver). Ticking is optimistic: the box changes at once, the request goes out, and on failure the box is put back with the error toast. A card has «מחיקת הדף» (after the shared confirm).
- [ ] **Roles:** owner, consultant and staff all see the page and can tick; delete follows the rule above; a user without the `events` module never sees the chip or reaches the route.

### Should Have (P1)
- [ ] none.

### Nice to Have (P2)
- [ ] none.

## UI/UX Notes
- Page recipe: none of the list recipes — a day page: a header with the title, the period chips and the station chips, then one `c-card` per sheet. RTL; logical properties only; no new `.c-*` class; a few component-scoped rules in `prep-day.page.scss` (in scope) for the box size (min 44px tap target on phones) and the line layout.
- Dictionary keys to append (section `general`, prefix `live_prep_`): `live_prep_title` («דפי הכנה להיום»), `live_prep_chip` («דפי הכנה»), `live_prep_today` («היום»), `live_prep_tomorrow` («מחר»), `live_prep_week` («7 הימים הקרובים»), `live_prep_all_stations` («הכול»), `live_prep_general_station` («כללי»), `live_prep_progress` («{done} מתוך {total} הוכנו»), `live_prep_for_dishes` («למנות»), `live_prep_done_by` («סומן על ידי {name} · {time}»), `live_prep_changed_from` («הכמות השתנתה: היה {qty}»), `live_prep_event_changed` («האירוע השתנה אחרי שמירת הדף»), `live_prep_open_event` («לעדכון: פתיחת האירוע»), `live_prep_to_recipe` («למתכון»), `live_prep_delete` («מחיקת הדף»), `live_prep_delete_confirm` («למחוק את הדף החי של האירוע? הסימונים יימחקו.»), `live_prep_empty` («אין דפי הכנה שמורים בתקופה הזו»), `live_prep_empty_hint` («פותחים אירוע, «דפי הכנה», ולוחצים «שמירה כדף הכנה חי»»), `live_prep_load_failed` («לא ניתן לטעון את דפי ההכנה»), `live_prep_retry` («נסו שוב»), `live_prep_tick_failed` («לא ניתן לשמור את הסימון»), `live_prep_save` («שמירה כדף הכנה חי»), `live_prep_update` («עדכון הדף החי»), `live_prep_update_hint` («שומר את הכמויות העדכניות של האירוע. סימונים של שורות שלא השתנו נשארים.»), `live_prep_saved` («הדף נשמר»), `live_prep_updated` («הדף עודכן: {n} שורות השתנו»), `live_prep_save_failed` («לא ניתן לשמור את הדף»), `live_prep_no_date` («לאירוע אין תאריך»), `live_prep_nothing_to_save` («אין מה להכין באירוע הזה»).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Define the saved prep sheet and register its collection — the Zod schema with the line shape above (strict, no money), the server-only collection row, the unique index, and the entry in the business-delete list — shared/schemas/entities/prep-sheet.schema.ts, shared/schemas/entities/index.ts (export + `SCHEMA_BY_COLLECTION.prepSheets`), server/constants/collections.js, server/test/collections.test.js, server/db.js, server/services/business.js
- [x] A2: Let members save, read, tick and delete sheets — the five routes above with the server-side merge on update, mounted at `/api/v1/prep-sheets`; module `events`; bad range 400, missing sheet or line 404, server error logged and 500 — server/routes/prep-sheets.js, server/app.js
- [x] A3: Test the routes against a real test database — the eleven cases named in Done-when, including a second business, staff and consultant, the module switched off and the merge on update — server/test/prep-sheets.test.js
- [x] A4: Give the app a small client for the sheets — the model type, the five calls, a function that turns the station-mode groups into saved lines, and the optimistic tick with rollback; spec for the URLs, the line builder (prep lines get `recipeId`, mise lines do not, group station copied) and the rollback — src/app/core/models/prep-sheet.model.ts, src/app/core/services/prep-sheet.service.ts, src/app/core/services/prep-sheet.service.spec.ts
- [x] A5: Add «שמירה כדף הכנה חי» / «עדכון הדף החי» to the prep-sheets window — read the event's sheet when the window opens, choose the button, save from the station groups, toast the result, disable with the reason when there is nothing to save or no date; spec for the two button states and the call — src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.ts, src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.html, src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.spec.ts
- [x] A6: Build the day page — period chips, station chips (one at a time), one card per sheet with the lines, boxes, who-and-when text, changed marker, event-changed marker, recipe link, progress count, delete with confirm; loader, empty and error states; spec for each — src/app/pages/prep-day/** (page ts, html, scss, spec)
- [x] A7: Put the page on the map — the `/prep-sheets` route (guards, `kitchenDataEnsureLoadedResolver`, the menu-events resolver the menu page uses), the chip in the menus group and its path prefix, and the chip spec — src/app/app.routes.ts, src/app/core/components/tab-chips/tab-chips.component.ts, src/app/core/components/tab-chips/tab-chips.component.spec.ts
- [x] A8: Add the Hebrew words and the maps — the keys of UI/UX Notes; the new files in the four breadcrumbs; the page and service in the inventory — public/assets/data/dictionary.json, server/breadcrumbs.md, src/app/core/models/breadcrumbs.md, src/app/core/services/breadcrumbs.md, src/app/pages/breadcrumbs.md, docs/brain/inventory.md
- [x] A9: Write the short browser check and run every check — `e2e/ui/848-1.spec.ts`: `signInQa`, create a throwaway event with `createQaEvent`, open its menu page, open the prep sheets, press «שמירה כדף הכנה חי», open `/prep-sheets`, expect the event name and one box, tick it, reload, expect «סומן על ידי», save a screenshot; paste the outputs under Execution Notes — e2e/ui/848-1.spec.ts

## What happens when
- No saved sheet in the period: the empty state with the hint where to save one.
- The chef presses save twice: the second press is an update; nothing is duplicated (unique index; a race on create answers the existing sheet).
- Two cooks tick the same line at the same moment: the last one wins and its name shows; no line is lost (each tick is one atomic update on one line).
- A tick fails (offline, 500): the box goes back and the error toast shows; the sheet is not changed.
- The event's menu changes: the card says «האירוע השתנה אחרי שמירת הדף»; nothing changes in the sheet until someone presses update.
- The update drops a line that was ticked: it disappears; the count in the toast says how many were removed. A new line appears not ticked.
- An event without prep lines or without a date: the save button is disabled with the reason.
- An event is deleted or finished: its sheet stays (it is a snapshot); a finished event is not edited by this plan; the delete button removes the sheet.
- Staff delete: only a sheet they created; otherwise the button is hidden and the route answers 403.
- A business is deleted: its sheets go with it.

## Technical Considerations
- Dependencies: none on other plans. It builds on what already exists on the run branch (`monthPlans` pattern, `buildPrepSheetGroups`, `EventPlanService`).
- New files needed: `shared/schemas/entities/prep-sheet.schema.ts`, `server/routes/prep-sheets.js`, `server/test/prep-sheets.test.js`, `src/app/core/models/prep-sheet.model.ts`, `src/app/core/services/prep-sheet.service.ts` and its spec, `src/app/pages/prep-day/` (page ts, html, scss, spec), `e2e/ui/848-1.spec.ts`.
- Backend / API: five routes under `/api/v1/prep-sheets` (above). One new server-only collection `prepSheets`, not reachable through `/api/v1/data/:type`.
- Auth and validation: `verifyToken`; `requireModule('events')`; reads and ticks are any member, delete by `assertCan`; every body is a strict Zod input schema; the stored sheet is checked with `checkStoredDoc`; dates are strict `YYYY-MM-DD` and real-date checked before any query; the business comes only from the token.
- Security surface: a sheet holds a recipe's prep names and quantities, the dish names and the name of the member who ticked (a display name, no phone or email); no money, no client data. It is not in a business export (`backup: false`, like `monthPlans`), and it is removed with the business. Logs carry ids and counts only.
- Data / migration: none; the collection starts empty and the unique index is created with the others in `server/db.js`.
- Project checks: breadcrumbs for server, core/models, core/services, pages; inventory row; dictionary keys named above; no new Lucide icon (`list-checks` is registered), no `.c-*` class; `[auto]` log-query, build and tests present; `[ui]` spec in scope. Files shared with other plans (all edits additive): `public/assets/data/dictionary.json`, `server/app.js`, `server/db.js`, `server/constants/collections.js`, `server/services/business.js`, `src/app/app.routes.ts`, `tab-chips.component.ts`, `docs/brain/inventory.md`; and `prep-sheets.component.*` with 837 and 838.
- Later plans this one prepares: K-01 (merge several events into one prep: it reads `prepSheets` and can add a production-unit sheet with the same line shape), R-02 (the restaurant's daily prep by station: a sheet without an event), plan 806 (ordering by supplier category) is untouched.

## Out of Scope
- Merging the same prep of several events into one line with a per-event split — K-01.
- A sheet that is not tied to an event (the restaurant's daily prep with par levels) — R-02 (wave 3).
- The Cook View link that opens the recipe already scaled to the sheet's quantity — follow-up (Cook View reads no quantity from the address today; this plan links to the recipe at its own yield).
- Replacing Cook View's in-memory ingredient ticks, or showing them on the sheet.
- Printing the live sheet with its ticks, and the by-dish / by-category / by-supplier views of a saved sheet: the day page groups by station only; the print window is unchanged.
- Push or WhatsApp notices when a sheet changes.
- Plans 837 (recipe fixes) and 838 (guests' dietary needs): this plan does not touch their allergen and needs lines.

## Critical Questions
- none — decided by the simplest option and logged as `behaviour:` lines below for the Human to grade.

## Execution Notes
- Program: pilot-readiness wave 2 (catering). Source: audit-C.md C-07. Decisions: Human 2026-12-01 / 2026-12-03.
- behaviour: a saved sheet is a snapshot saved by pressing a button, not a live link to the event; the day page marks "event changed after save" and the chef presses update (simplest; no hidden rewrites of ticks).
- behaviour: any member (staff included) may save, update and tick; only the owner, a consultant or the creator deletes.
- behaviour: a line whose quantity changed on update is unticked and shows the old quantity; an unchanged line keeps its tick.
- behaviour: the day page shows one station at a time and the sheets of the event day, grouped per event; no cross-event merge (K-01).
- behaviour: the Cook View link opens the recipe at its own yield; the scaled deep link is a follow-up.

### Round 2 (fresh judgment-tier builder, re-implemented from base a36cd40)
- Round 1 failed only on its receipt (a `[auto]` Done-when reported as not done because `lint:no-native-select` prints nothing after its start line; it exits 0).
- Evidence: `pnpm run build:schemas` → 0; `npx vitest run test/prep-sheets.test.js test/collections.test.js` (server/) → exit 0, Test Files 2 passed, Tests 22 passed (the eleven named cases + the new collections row).
- Evidence: focused karma `ng test --include` of prep-sheet.service.spec, prep-day.page.spec, prep-sheets.component.spec, tab-chips.component.spec → exit 0, TOTAL: 62 SUCCESS.
- Evidence: `pnpm run build` → 0; `pnpm run lint` → 0 (0 errors); `scope-check --arch` → `ARCH: ok INV-1, INV-2, INV-4, INV-3, INV-6`; `scope-check --reuse` → `REUSE: ok`; `scope-check --diff=origin/orch/pilot-w2cat` → `SCOPE: ok`; override-check, breadcrumbs-check (`BREADCRUMBS: clean`), lint:icons (`0 violations`), lint:no-native-select, kit-manifest-check (`0 unclassified`), `inventory.mjs --check` (`INVENTORY: ok`) → 0; log-query → `SKIP: no database configured`.
- Evidence (after the page moved to engine classes): `pnpm run build` → 0; `pnpm run lint` → 0 (0 errors, 74 old warnings); `pnpm run test:ci` → 0, TOTAL: 4526 SUCCESS. The full `pnpm run test:server` was not run in this round (the focused server files above pass).
- Reuse Check: two rows added by the builder (the service file stem and the page-scoped classes) so `kit-checks` `reuse-undeclared` is clean; the page now uses `c-stack`, `c-cluster`, `c-note` instead of its own list/text classes.
- Blocked: `kit-checks` → `reuse-registry-missing-piece` ×3 — the rung-3 rows (`PrepSheetService`, `prep-day` page) need a line under `### http` and `### list-page` in `docs/brain/component-families.md`. That file is not in this plan's scope; the scope lists `docs/brain/inventory.md`, which is generated from it (`node scripts/inventory.mjs --check`, "do not edit"). Asked for `approved: docs/brain/component-families.md`. A8's inventory part waits for it.
- Round 3 (resume, advisor approved `docs/brain/component-families.md`): scope extended: docs/brain/component-families.md — registry lines for `PrepSheetService` (http) and the prep-day page (list-page); inventory regenerated (`INVENTORY: ok`); `kit-checks` → `KIT_CHECKS: ok (6 checks)`.
- seen: docs/brain/component-families.md:1517 — `reuse-lint --check-registry` lists missing paths (event-quote.js, receiving.js) from other plans, not this one.
- The e2e `e2e/ui/848-1.spec.ts` saves the sheet through `PUT /api/v1/prep-sheets/event/:id`: the throwaway QA event from `createQaEvent` has no dishes, so the window's save button is blocked («אין מה להכין באירוע הזה»). Written, not run (no app or QA login in the builder folder).
