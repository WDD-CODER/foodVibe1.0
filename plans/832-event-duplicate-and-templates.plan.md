# Plan 832 — Event duplication that starts clean, and menu templates

Status: draft
Depends-on: none
Snapshot: e4fadd8f

## Problem Statement
A caterer repeats the same event again and again (the same wedding menu for a new couple, the same corporate lunch for
the same company next month). Today the copy button on an event row clones the whole event: the new event keeps the
old date, the old deposit and the old "move this product to another supplier" choices, and it always keeps the old
client. The chef must clear each of these by hand, and a forgotten deposit or date makes a wrong number look right.
There is also no way to keep a menu as a reusable template and start a new event from it.

## Goals & Success Criteria
**Primary:** duplicating an event gives a clean new event (no date, no deposit, no supplier moves, starts as an
inquiry) and asks which client it is for; an owner can save an event as a template and start a new event from a
template in two clicks.

- [auto] `pnpm run test:ci` → exit 0, including the new `event-copy.util`, `event-template-data.service`, `event-copy-dialog` and menu-library list specs
- [auto] `pnpm run test:server` → exit 0, `server/test/event-template.test.js` and `server/test/cross-business.test.js` pass
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run lint:icons` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/832-1.spec.ts`: events list (`/menu-library`) · press the duplicate icon on the first event row · the popup shows the title "שכפל אירוע" with the choices "אותו לקוח", "לקוח אחר" and "בלי לקוח"
- [ui] `e2e/ui/832-2.spec.ts`: events list (`/menu-library`) · press the "שמור כתבנית" icon on the first event row, then Save · the toast "התבנית נשמרה" shows, and the header button "מתבנית" opens a popup listing that template
- [human] the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed (open the template popup, pick a template, press the delete icon, then cancel: the template stays)
- [human] any form with a dropdown on a field near the bottom of the screen, and any popup with a dropdown · open the dropdown · the page or the popup scrolls down a little and the whole list shows right under the field, as wide as the field, long names wrapping; it shows at most 5 rows and scrolls inside; in a popup it floats over the content below and nothing hangs outside the popup; nothing opens above the field or to its side (the template select in the "מתבנית" popup)
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own (the template list while it loads)
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (a signed-out user on the events list: the duplicate icon)
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons (the events list row, now with the extra bookmark icon)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
- [human] the list's page with no items · open the page · a message says the list is empty
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line
- [human] any page with a small floating box · open it on a row near the top and on a row near the bottom of the screen · it is as wide as its text, sits right above or below the row, and is never cut off
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it
- [human] Duplicate an event that has a date, a deposit and a client: the new event has no date, no deposit, no supplier moves, stage "פנייה", and the client you chose. Then make a new event from a template and check its dishes and guest count match the template.

## Execution Mode
- Parallel: yes
- Concurrent plans: 827–831, 833 (same run, other files); see Read-Write Scope for shared append-only files
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/event-template.schema.ts
shared/schemas/entities/index.ts
shared/schemas/staff-fields.ts
shared/schemas/modules-pure.ts
server/constants/collections.js
server/utils/permissions.js
server/test/cross-business.test.js
server/test/event-template.test.js
src/app/core/models/event-template.model.ts
src/app/core/services/event-template-data.service.ts
src/app/core/services/event-template-data.service.spec.ts
src/app/core/services/menu-event-data.service.ts
src/app/core/utils/event-copy.util.ts
src/app/core/utils/event-copy.util.spec.ts
src/app/shared/event-copy-dialog/**
src/app/pages/menu-library/components/menu-library-list/**
public/assets/data/dictionary.json
src/app/app.config.ts
src/app/core/breadcrumbs.md
src/app/core/services/breadcrumbs.md
src/app/core/models/breadcrumbs.md
src/app/shared/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
e2e/ui/**
server/test/modules-schema.test.js
server/test/restaurant-schema.test.js
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — `eventTemplates` joins `OWNER_ONLY_TYPES` (only an owner creates, edits or deletes one) and
  `STAFF_READ_FIELDS` with an empty list (staff read no template content, so no price leaks); the duplicate path
  still goes through the generic `menuEvents` POST, which keeps the staff money-field strip.
- INV-2: preserves — the new collection is business-scoped by the same generic route (`businessId` stamped on write,
  every read filtered); `server/test/cross-business.test.js` gets a body for it and proves business Y cannot reach business X.
- INV-4: preserves — the template shape is one Zod schema in `shared/schemas/entities/`, registered in
  `SCHEMA_BY_COLLECTION`; the server validates every write against it.

## Reuse Check

- EventCopyDialogComponent (`src/app/shared/event-copy-dialog/`) — family: modal-shell — rung: 3 — why: one more popup on `app-modal-shell`, with `app-client-picker` for the client and `app-custom-select` for the template; no popup of this shape exists (the new-inquiry dialog creates a blank inquiry, not a copy).
- EventTemplateDataService — family: entity-data-service — rung: 1 — why: extends `BaseEntityDataService<T>` for the new `eventTemplates` collection.
- event-copy.util.ts (`buildEventCopy`, `buildTemplateFromEvent`, `buildEventFromTemplate`, `OCCURRENCE_FIELDS`) — family: helpers — rung: 3 — why: a new pure-function file in `src/app/core/utils/`, the one place that decides what a copy keeps and what it resets.
- event-template-data (src/app/core/services/event-template-data.service.ts) — family: entity-data-service — rung: 1 — why: the same piece as EventTemplateDataService above, named by its file.
- eventTemplateSchema — family: entity-schemas — rung: 1 — why: one `z.strictObject` in `shared/schemas/entities/`, built from `menuEventSchema.pick(...)` so the menu shape is not copied.

## Adopt Check
- none — why: no npm package is added; plain TypeScript and the existing modal, picker and entity base cover it.

## Defaults

- confirm-destructive-action — applies — how: deleting a template in the popup asks through `ConfirmModalService` and does nothing on cancel.
- dropdown-opens-down — applies — how: revealBelow in src/app/core/utils/viewport-placement.util.ts, called by app-scrollable-dropdown (src/app/shared/scrollable-dropdown/) when its list opens (plan 781); the list is capped at 5 rows by app-scrollable-dropdown (plan 811); inside app-modal-shell it floats over the body's content and the body (app-scroll-area) scrolls so it stays inside the popup (plan 811)
- house-scroll — applies — how: family scroll-area — app-scroll-area (src/app/shared/scroll-area/), used by app-modal-shell
- loader-centered — applies — how: the shared app-loader (src/app/shared/loader/, family loader): its default variant has no own box and fills and centres in its container; a screen shows that loader, never its own spinner
- tooltip-tap-dismiss — applies — how: the shared tooltip directive [appTooltip] and appDisabledWhy (src/app/shared/tooltip/, family tooltip; reaches main with orch/biz-house, plan 762)
- row-action-icons — applies — how: src/styles.scss .c-icon-btn with Lucide icons inside app-row-actions-menu; the new bookmark icon joins the existing pencil, copy and trash-2 in the events row
- house-tooltip — applies — how: the shared tooltip [appTooltip] and [appDisabledWhy] (src/app/shared/tooltip/, family tooltip); the new icon buttons use aria-label plus appTooltip, never the browser title
- empty-state-on-list — applies — how: the shared empty-state piece
- loading-and-error-states — applies — how: the shared loading and error pieces
- hints-in-tooltips — applies — how: the shared tooltip [appTooltip] (src/app/shared/tooltip/, family tooltip) on the control, with an aria-label on the control when it has no visible name; never the browser title
- app-list-container — applies — how: app-list-shell (src/app/shared/list-shell/) with app-page-header (src/app/shared/page-header/), family list-page in docs/brain/component-families.md
- one-breakpoint-set — applies — how: the shared breakpoint names at the top of src/styles.scss ($break-phone-max, $break-tablet-max), used in every @media; plan 656 makes them the only set
- anchored-popup — applies — how: placeInViewport in src/app/core/utils/viewport-placement.util.ts, measured and re-placed on scroll and resize as in src/app/shared/nutrition-badge/nutrition-badge.component.ts; the box takes its content's width (max-content, capped by the screen)
- modal-centered — applies — how: app-modal-shell (src/app/shared/modal-shell/, family modal-shell): it has no sheet input and the engine keeps .c-modal-overlay at align-items: center (the plan 720 block in src/styles.scss); the full proof is scripts/lib/modal-guard.mjs (bottom-sheet, top-sheet, sheet-binding) run by scripts/test/style-720.test.mjs
- modal-scrollable — applies — how: app-modal-shell (src/app/shared/modal-shell/, family modal-shell) with the engine height limit --modal-max-block on .c-modal-card (dvh, safe areas, keyboard; the plan 720 block in src/styles.scss): put the title, .c-modal-body and .c-modal-actions straight inside the shell and the body scrolls; a card sized through cardClass keeps max-block-size at or under var(--modal-max-block) and a part that scrolls; the full proof is scripts/lib/modal-guard.mjs (modal-no-scroll) and the engine values, both in scripts/test/style-720.test.mjs
- disabled-explains-why — applies — how: the appDisabledWhy directive (src/app/shared/tooltip/, family tooltip), which keeps the control reachable, blocks its action and shows the reason in the shared tooltip; never a bare disabled attribute when a reason exists
- house-keyboard-focus — applies — how: the one `:where(…):focus-visible` ring in src/styles.scss (`outline: 2px solid var(--border-focus)`, fields `--shadow-focus`); family modal-shell (app-modal-shell owns Escape, the Tab trap and the return of focus); src/app/core/utils/list-controls.util.ts for search fields; app-row-actions-menu closes on Escape
- unsaved-changes-on-leave — exception — why: the popups are short modal forms on `app-modal-shell` (its `hasChanges` already asks before Escape or the backdrop discards typing), not a routed page.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want a duplicated event to come out clean (no old date, deposit or supplier moves) so that I never quote a new client with last month's numbers.
- As a chef, I want to choose at duplication time whether the copy is for the same client, another client or nobody yet, so that repeat clients and new ones are both one step.
- As an owner, I want to save a finished menu as a template and start a new event from it so that my standard weddings and lunches take two clicks instead of rebuilding the menu.
- As a staff member, I want to keep duplicating events I may already edit, without seeing template prices.

## Functional Requirements

### Must Have (P0)
- [ ] Duplicate resets everything that belongs to one occasion: date, deposit, supplier moves, pricing cache, planning snapshot, closing, site logistics answers, the stage (the server starts it at "פנייה"), notes. It keeps the menu: name (as "<name> (עותק)"), event type, serving type, guest count, sections and dishes, price per guest, extra costs, targets override, tags, design, subtitle and bottom note, logistics.
- [ ] Duplicate asks which client: same client (default when the source has one; hidden when it has none), another client (picker, add-client allowed for an owner), or no client.
- [ ] An owner saves an event as a template (name prefilled with the event name, 1 to 200 characters); a template holds the menu only (no client, date, deposit, supplier moves, stage or notes).
- [ ] A new event from a template: pick a template, set a name (prefilled), optionally a client and a date, then the new event opens in the menu builder at stage "פנייה". Its `createdFromTemplateId` is the template id.
- [ ] An owner deletes a template from the same popup after a confirm.

### Should Have (P1)
- [ ] A template popup with no templates shows the empty state and a hint where to save one.

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-list — events list (`/menu-library`): the duplicate and save-as-template icons sit in the existing row actions menu; the header gets one extra ghost button "מתבנית" beside "פנייה חדשה" (owner only).
- Page recipe: none — the three popups are one dialog on `app-modal-shell` (a popup, no page of its own), centred, body scrolls (`modal-centered`, `modal-scrollable` defaults).
- One dialog, three modes: `duplicate` (title "שכפל אירוע": name, client choice), `save_template` (title "שמור כתבנית": name), `from_template` (title "אירוע מתבנית": template select with a delete icon beside it, name, client picker, date). All hints on disabled buttons use `[appDisabledWhy]`, never `title`.
- Dictionary keys to add (append-only): `event_duplicate` "שכפל אירוע", `event_copy_suffix` "עותק", `event_copy_client_same` "אותו לקוח", `event_copy_client_other` "לקוח אחר", `event_copy_client_none` "בלי לקוח", `event_save_as_template` "שמור כתבנית", `event_template_saved` "התבנית נשמרה", `event_from_template` "מתבנית", `event_from_template_title` "אירוע מתבנית", `event_template_pick` "בחרו תבנית", `event_template_name` "שם התבנית", `event_template_empty` "אין עדיין תבניות. שמרו אירוע כתבנית משורת האירוע.", `event_template_delete` "מחק תבנית", `event_template_deleted` "התבנית נמחקה", `event_copy_failed` "השכפול נכשל. נסו שוב."
- Icons: `bookmark` (save as template) and `layout-template` is not needed; register `bookmark` in `src/app/app.config.ts`. `copy` and `trash-2` are already registered.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Store event templates in their own collection — a `eventTemplates` entry in `server/constants/collections.js` (userData true, cloneable false, backup true, searchable false, softDelete false); `eventTemplateSchema` built as `z.strictObject({ ...baseDocShape, name: nameField, sourceEventId: z.string().optional() }).extend(menuEventSchema.pick({ eventType, servingType, eventTypeSnapshot, servingTypeSnapshot, guestCount, sections, pricePerGuest, extraCosts, targetsOverride, cuisineTags, designId, subtitle, bottomNote, logistics }).shape)` registered in `SCHEMA_BY_COLLECTION` and exported with its inferred type; `MODULE_OF_TYPE` maps it to `['events']`; add `eventTemplates` to `OWNER_ONLY_TYPES` and `eventTemplates: []` to `STAFF_READ_FIELDS` — `shared/schemas/entities/event-template.schema.ts`, `shared/schemas/entities/index.ts`, `shared/schemas/modules-pure.ts`, `shared/schemas/staff-fields.ts`, `server/constants/collections.js`, `server/utils/permissions.js`
- [x] A2: Prove the template store is safe on the server — add a `eventTemplates` body to the `BODY` map of the cross-business test (the "covers every type" check fails without it); `server/test/event-template.test.js` checks: an owner POST works and stamps `businessId`; a staff POST answers 403 `OWNER_ONLY_TYPE`; a staff GET returns the doc with base fields only (no `sections`, no `pricePerGuest`); a body with an unknown key answers 400; DELETE removes the doc for good (no Trash entry) — `server/test/cross-business.test.js`, `server/test/event-template.test.js`
- [x] A3: Write the one copy rule as pure functions — `OCCURRENCE_FIELDS` (the fields that belong to one occasion: `eventDate`, `deposit`, `supplierMoves`, `pricing`, `planSnapshot`, `closing`, `siteLogistics`, `latestExport`, `stage`, `stageHistory`, `closedAt`, `notClosedAt`, `notClosedReason`, `notClosedText`, `notes`, `legacy`, `createdAt`, `updatedAt`, `_id`, `_masterId`, `_userModified`, `userId`, `businessId`, `createdBy`, `schemaVersion`, `clientId`, `clientName`, `clientPhone`); `buildEventCopy(source, client: Client | 'same' | null, copySuffix)` returns the new event body (spread of the source minus `OCCURRENCE_FIELDS`, name "<name> (<suffix>)" cut to 200 characters, client fields from the choice, `createdFromTemplateId` = the source id); `buildTemplateFromEvent(event, name)`; `buildEventFromTemplate(template, { name, client, date })` (sets `createdFromTemplateId` = the template id, `eventDate` only when a date is given). A later plan that adds a per-occasion field (payments, event time) adds it to `OCCURRENCE_FIELDS`; the spec asserts every key of `menuEventSchema.shape` is either in `OCCURRENCE_FIELDS` or in a `KEPT_FIELDS` list, so a new field cannot slip through unclassified — `src/app/core/utils/event-copy.util.ts`, `src/app/core/utils/event-copy.util.spec.ts`
- [x] A4: Add the client model and data service for templates — `EventTemplate` interface; `EventTemplateDataService extends BaseEntityDataService<EventTemplate>` with deferred load (`ensureLoaded()` when the popup opens), `addTemplate(body)` and `deleteTemplate(id)`; a failed load sets `loadFailed_` and the popup shows the retry empty state; 401 rethrown like `MenuEventDataService` — `src/app/core/models/event-template.model.ts`, `src/app/core/services/event-template-data.service.ts`, `src/app/core/services/event-template-data.service.spec.ts`
- [x] A5: Make duplicate use the clean copy — replace `cloneMenuEventAsNew(_id)` with `duplicateMenuEvent(_id, client)` that loads the source, builds the body with `buildEventCopy` and saves it with `addMenuEvent`; the old method has one caller (the library list), which A6 switches — `src/app/core/services/menu-event-data.service.ts`
- [x] A6: Build the one popup for duplicate, save-as-template and from-template — `EventCopyDialogComponent` (`mode` input, `source` input for the event, outputs `done` (the new event or saved template) and `cancelled`); in `duplicate` mode: name field and a three-way radio group (same client / another client / none) where "same client" is hidden and "none" is the default when the source has no client, and the client picker shows only for "another client"; in `from_template` mode: `app-custom-select` of templates, name, client picker (optional), `app-date-field` (optional), a delete icon next to the select behind `ConfirmModalService`; on a failed save the popup stays open with the typed values and shows the toast `event_copy_failed`; the buttons are disabled while saving; Escape and the backdrop ask before discarding typing (`hasChanges`); `dir` and logical CSS only; copy the structure of `NewInquiryDialogComponent` — `src/app/shared/event-copy-dialog/event-copy-dialog.component.ts`, `.html`, `.scss`, `.spec.ts`
- [x] A7: Wire the events list — the existing duplicate icon opens the popup in `duplicate` mode (then navigates to `/menu-intelligence/<new id>`); a new row icon `bookmark` (aria-label `event_save_as_template`) opens `save_template` mode and shows `event_template_saved` on success; the header button `event_from_template` opens `from_template` mode and navigates to the new event; the two template controls show for an owner only (`PermissionService.isOwner_`), the duplicate icon stays for everyone who can create events; not signed in → `RequireAuthService` as today — `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.ts`, `.html`, `.spec.ts`
- [x] A8: Add the keys, the icon, the maps and the registry rows — the dictionary keys under UI/UX Notes (Hebrew, append-only), the `bookmark` icon in `app.config.ts`, one row each in the four breadcrumbs files, and the family and inventory entries for the new dialog, service and util — `public/assets/data/dictionary.json`, `src/app/app.config.ts`, `src/app/core/breadcrumbs.md`, `src/app/core/services/breadcrumbs.md`, `src/app/core/models/breadcrumbs.md`, `src/app/shared/breadcrumbs.md`, `docs/brain/component-families.md`, `docs/brain/inventory.md`
- [x] A9: Write the two UI specs against the seeded QA account — `832-1` opens `/menu-library`, presses the first row's duplicate icon, asserts the title "שכפל אירוע" and the three choices, saves a screenshot to `screens/832-1.png`; `832-2` saves the first event as a template, asserts the toast "התבנית נשמרה", opens "מתבנית" and asserts the template name is listed, saves `screens/832-2.png`; both sign in with `signInQa` and use no `page.route` mock — `e2e/ui/832-1.spec.ts`, `e2e/ui/832-2.spec.ts`

## Technical Considerations
- Dependencies: `MenuEventDataService`, `BaseEntityDataService`, `ModalShellComponent`, `ClientPickerComponent`, `CustomSelectComponent`, `DateFieldComponent`, `ConfirmModalService`, `PermissionService`, `UserMsgService`; the events list from `origin/orch/pilot-1b`.
- New files needed: `event-template.schema.ts`, `event-template.model.ts`, `event-template-data.service.ts` (+spec), `event-copy.util.ts` (+spec), `event-copy-dialog/` (ts, html, scss, spec), `server/test/event-template.test.js`, two e2e specs.
- Model changes: new `EventTemplate`; `MenuEvent` unchanged (`createdFromTemplateId` already exists and now also means "made from a template").
- Backend / API: no new route; `eventTemplates` is served by the generic entity API (`/api/v1/data/eventTemplates`). The duplicate still posts to `/api/v1/data/menuEvents`, where `buildNewEventDoc` already resets stage, history, notes, closing and the snapshot server-side.
- Auth and validation: owner-only create/edit/delete for templates (`OWNER_ONLY_TYPES`); staff read base fields only; Zod strict schema validates every write.
- Security surface: template bodies carry prices, so the staff projection is empty; no secrets, no new inputs beyond a name (max 200) and a date.
- Data / migration: new collection, no migration; existing events are untouched.
- Project checks: reuse check, breadcrumbs, dictionary keys, logical CSS, `[appDisabledWhy]` for disabled hints, `log-query` check.

## Out of Scope
- Renaming or editing a template, a template manager screen, template categories (follow-up if owners ask).
- Resetting payments or an event time on duplicate: those fields do not exist yet. Plan E-02 (payments) and E-06 (event time) add theirs to `OCCURRENCE_FIELDS`; the spec in A3 fails until they do.
- Copying the staff lineup or role-rate costs: sibling plan 830 (event profitability) owns that data and decides whether a duplicate keeps it.
- Duplicating from the event page itself (only the events list for now).
- Template sharing between businesses, and platform-provided starter templates.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1b. Source: audit-E.md E-05. Decisions: Human 2026-12-01 / 2026-12-03 (role rates).
- Audit correction: duplicate does not copy planning snapshot, closing or stage today (the server's `buildNewEventDoc` resets them); the real leaks are date, deposit, supplier moves, the client, and the stale `pricing` cache.
- Round 2 (fresh builder, from base cabcb308): base `pnpm run test:ci` → exit 0, 4234 SUCCESS; with this plan → exit 0, 4262 SUCCESS. The round-1 failure (`supplier-picker.component.spec.ts:248`, "within 12 px", plan 811) also failed in plan 834's worktree with no 832 code: an order/timing-flaky spec outside this scope (the box stays at the popover's default centre because `place_()` has not placed it yet when the spec measures).
- `OCCURRENCE_FIELDS` also lists `deletedAt` and `deletedBy` (base fields of the schema, so the classification spec passes).
- `duplicateMenuEvent(_id, client, copySuffix, name?)` takes the translated suffix from the caller: `MenuEventDataService` does not inject `TranslationService` (it would make every service that injects it fetch the dictionary).
- The popup's Cancel, Save and delete-template buttons are blocked while a save or delete runs through `[appDisabledWhy]="busyWhy_()"` ("שומר..."), not a bare `[disabled]` (kit-checks counted three new `[disabled]` as tooltip debt); the delete icon's hint moved to `[disabledWhyTip]`.
- Evidence (round 2, after the last code change): `pnpm run build` → 0; `pnpm run lint` → 0 errors; `pnpm run test:ci` → 0, TOTAL 4263 SUCCESS; `pnpm run test:server` → 0, 226 files / 3408 tests passed (the first try crashed: mongo-memory-server exit 0xC0000142 and 57 vitest worker start failures — environment, rerun once); kit-checks → ok (6 checks); `node scripts/scope-check.mjs --diff=origin/orch/pilot-1b` → SCOPE: ok.
- `docs/brain/inventory.md` is generated (`node scripts/inventory.mjs` → no change): the dialog, service and util join existing families (modal-shell, entity-data-service, helpers), recorded in `docs/brain/component-families.md`.
- Reuse Check gained a line naming `event-template-data` (the kit check wants the file named). `[ui]` items 832-1 and 832-2: written, not run.
- scope extended (human-approved, ask 832-1): server/test/modules-schema.test.js, server/test/restaurant-schema.test.js now expect `eventTemplates: ['events']`.
- The audit lists "Depends on E-02 (payments reset)": not needed now; the `OCCURRENCE_FIELDS` classification test makes the later payments plan add its reset.
