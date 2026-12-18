# Plan 954 — Front desk, the rest of the request's life: change a booking, keep a real guest real, show a cancelled booking as cancelled, keep the hours from the AI import, find a client at once

Status: draft
Track: fix
Depends-on: 931
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-05 (findings F-030, F-031, F-032, F-033, F-034; F-020 is plan 931)

## Problem Statement

Five gaps in the front-desk day of a restaurant, private chef or caterer, from the readiness run:

- F-031 ([F-031](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-031.md), Major): an approved 4-person booking cannot be changed to 5. The request card has only "ביומן", the day list (`/bookings`) has "הגיעו / לא הגיעו / ביטול". `PUT /api/v1/bookings/:id/when` exists (plan 685) but only answers a business with the `tables` module (the default restaurant set has none: 403 `MODULE_OFF`) and no screen calls it (`BookingDataService.setWhen` has no caller). The truth rows RS-D05-08 and -09: the diners strip reads 6 before and 7 after the edit.
- F-032 ([F-032](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-032.md), Major): a test guest made in the simulator takes the phone 052-5551234; later the real guest דנה ברק with the same phone writes through the public form and `upsertClientByPhone` (`server/utils/client-upsert.js`) hands back the test client (tag `test`). The clients list hides test clients (`isTestClient`), her request and booking are attached to it, and "ניקוי נתוני בדיקה" (`DELETE /sim/test-data`, `server/routes/sim.js`) deletes every client tagged `test`, so it would delete her record.
- F-033 ([F-033](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-033.md), Major): the owner cancels the booking (`moveBookingStatus`, `server/services/table-bookings.js`); the booking becomes `cancelled`, the request it came from stays `approved`. The guest's page therefore still reads "הבקשה אושרה" and the owner's "אושרו" tab still shows the card with "ביומן". A guest's own cancel already moves the request to `cancelled` (`cancelByGuest`); the owner's cancel does not.
- F-030 ([F-030](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-030.md), Major): the knowledge-import prompt (`server/services/knowledge-import-prompt.js`) says "Do not restate the weekly opening hours, the address or the phone number: they come from the business profile". The owner pastes her hours, address and phone, gets 5 drafts without them and no word why; the assistant then answers "העברתי את השיחה לצוות" to "מה שעות הפתיחה ביום שישי?". Expected RS-D05-01: 6 to 9 drafts with every fact, RS-D05-03 an item with שישי 12:00–16:00, RS-D05-05 the assistant says שישי 12:00–16:00.
- F-034 ([F-034](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-034.md), Minor): in "בקשה חדשה" the client box offers only `הוסף "גולן"` after a page reload, because the picker reads `allClients_()` and the client list is loaded only when the clients page was opened once.

## Goals & Success Criteria

Goal: an owner can change an approved booking to 5 diners, a real guest is never merged into a test client, a cancelled booking reads as cancelled on both sides, the assistant knows the hours the owner pasted, and a regular client is found at once. Findings: [F-030](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-030.md), [F-031](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-031.md), [F-032](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-032.md), [F-033](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-033.md), [F-034](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-034.md).

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/bookings-router.test.js`, `server/test/client-upsert.test.js`, `server/test/sim-router.test.js` and `server/test/knowledge-import.test.js`) → all tests pass on the in-memory database: (F-031) a business without the `tables` module: `PUT /bookings/:id/when` `{ partySize: 5 }` on a confirmed 4-diner table booking answers 200 with `partySize` 5, `updatedAt` moved, the covers of that hour 5 in `GET /bookings/day`, and `{ tableKeys: [...] }` answers 400; a date or time change moves `startAt`/`endAt` by the same wall clock in Jerusalem time; a seated, cancelled or other-business booking answers 409 / 404; a business with `tables` still goes through the engine (`changeWhen`) and a full hour still answers 409 `NO_TABLE` with alternatives (INV-7 case already in `server/test/bookings-tables.test.js` keeps passing); (F-032) `upsertClientByPhone` on a phone held by a client tagged `test` returns that client with the tag removed and `created: false`, and with `forTest: true` leaves the tag; after a simulator guest 052-5551234 and a public-form request with the same phone the client list has no `test` tag on her, `DELETE /sim/test-data` leaves her client, request and booking in place, and a new simulator message from that phone answers 409 `REAL_CLIENT`; (F-033) `PUT /bookings/:id/status` `{ status: 'cancelled' }` on a booking made from an approved request leaves the request `cancelled` with a history row `via: 'member'`, and `GET /public/:slug/requests/:token` answers `status: 'cancelled'`; a booking with no request (phone booking) changes nothing else; (F-030) the import prompt no longer contains "Do not restate" and tells the model to keep opening hours (topic `hours`), the address and the phone (topic `location`); items of those topics from a mocked model reply are stored as drafts.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/bookings/components/edit-booking-dialog/edit-booking-dialog.component.spec.ts` → passes: the dialog opens on the booking's date, time and diners (4); changing the counter to 5 enables "שמירה"; saving calls `setWhen(id, { partySize: 5 })` and only the changed fields; a `NO_TABLE` answer shows "אין שולחן פנוי בשעה הזאת" and keeps the dialog open; with nothing changed "שמירה" is disabled with its reason.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/bookings/bookings.page.spec.ts` → passes with a new case: a confirmed booking row has the pencil button `bk-edit`; a cancelled row has none.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/client-picker/client-picker.component.spec.ts` → passes with a new case: creating the picker with an unloaded client list asks the client data service to load it, and typing `גולן` then lists `משפחת גולן · 050-6660001` first.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/bookings`, a restaurant without tables, an approved booking of 4 for today 20:00 · press the pencil on its row, change the diners to 5, press "שמירה" · the row reads 5 and the day's diners at 20:00 add up with the other booking (6 before, 7 after when a 2-diner booking is there).
- [human] Signed-out guest page `/book/<slug>/r/<token>` of an approved booking · the owner presses "ביטול" on `/bookings` and confirms · reloading the guest page reads "הבקשה בוטלה", and the card has left the owner's "אושרו" tab on `/requests`.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons
- [human] `/frontdesk/knowledge` > "ייבוא מאתר או טקסט" > tab "טקסט" · paste the restaurant text with "ראשון עד חמישי 12:00–23:00, שישי 12:00–16:00" and press "יצירת טיוטות" · among the drafts an item answers "שישי 12:00–16:00"; then the simulator question "מה שעות הפתיחה ביום שישי?" is answered with those hours, not handed to staff (one real AI call each).

Proved later by (Phase 3, run by the loop, not the builder): kept script rs-d05 (truth rows RS-D05-01 between 6 and 9 drafts, RS-D05-03 an item with שישי 12:00–16:00, RS-D05-05 the assistant says שישי 12:00–16:00, RS-D05-08 diners strip 6, RS-D05-09 diners strip 7, RS-D05-12 the clients the guests asked for, and the guest page after the cancel), kept script pc-d04. New check row F-034: `/requests` after a full reload > "בקשה חדשה" > סוג בקשה "שולחן" > click the box "שם או טלפון" and type `גולן` → expected `משפחת גולן · 050-6660001` listed first.

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/routes/bookings.js
server/services/table-bookings.js
server/utils/client-upsert.js
server/services/inbound.js
server/services/knowledge-import-prompt.js
server/test/bookings-router.test.js
server/test/bookings-tables.test.js
server/test/client-upsert.test.js
server/test/sim-router.test.js
server/test/knowledge-import.test.js
src/app/shared/client-picker/client-picker.component.ts
src/app/shared/client-picker/client-picker.component.spec.ts
src/app/pages/bookings/bookings.page.ts
src/app/pages/bookings/bookings.page.html
src/app/pages/bookings/bookings.page.spec.ts
src/app/pages/bookings/components/edit-booking-dialog/edit-booking-dialog.component.ts
src/app/pages/bookings/components/edit-booking-dialog/edit-booking-dialog.component.html
src/app/pages/bookings/components/edit-booking-dialog/edit-booking-dialog.component.spec.ts
src/app/pages/breadcrumbs.md
docs/brain/inventory.md
docs/brain/component-families.md
server/test/assistant-engine-settings.test.js
server/test/assistant-runs-router.test.js
server/test/booking-buttons.test.js
server/test/conversations-router.test.js
server/test/erase-client.test.js
server/test/frontdesk-guardrails.test.js
server/test/frontdesk-one-run.test.js
server/test/frontdesk-suggested.test.js
server/test/frontdesk-tables.test.js
server/test/frontdesk-turn.test.js
server/test/inbound.test.js
server/test/invariants.test.js
server/test/public-availability.test.js
server/test/requests-approve-tables.test.js
server/test/waitlist.test.js
docs/workflow-kit/manifest.json
_shared/debt-baseline.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — every route keeps `assertCan(req, res, 'manageRequests', ...)` and the business scope from the token; the guest still reads only what her token names; the client promotion changes a tag of a client of the same business only.
- INV-2: preserves — all reads and writes stay scoped by the caller's `businessId`.
- INV-4: preserves — the edited booking and the cancelled request are checked with `checkStoredDoc` before they are written.
- INV-6: preserves — the only AI file touched is the import prompt text; the call stays in `server/routes/ai.js`.
- INV-7: preserves — a business with the `tables` module still changes a booking only through `changeWhen` (`rebookTable`: engine assigns, `holds.move` claims, the unique index on `tableHolds` is the only guard); the new plain edit runs only when the business has no `tables` module AND the booking holds no table, so it can never move, free or take a table; a booking that holds tables always goes through the engine, even when the module was switched off later.

## Reuse Check

- edit-booking-dialog — family: booking-dialogs — rung: 3 — why: a small sibling of the phone-booking dialog (`app-new-booking-dialog`) built from the same pieces (`app-modal-shell`, `app-date-field`, `app-time-field`, `app-counter`, `BookingDataService.setWhen`); the new-booking dialog is tied to a client picker, a floor map and slot loading and cannot be reused as it is.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — applies — how: the edit dialog passes `hasChanges` to `app-modal-shell`, which asks before a changed dialog is dismissed
- confirm-destructive-action — exception — why: changing a booking is not destructive and the existing cancel confirm is unchanged
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — applies — how: the dialog shows a failed save as `nb_save_failed` and a full hour as `nb_no_table`, and keeps its values
- hints-in-tooltips — exception — why: this plan adds no hint
- unit-dropdown-add — exception — why: this plan does not change a unit dropdown
- leave-and-return — exception — why: the dialog is a popup on the same page and returns to it
- app-list-container — exception — why: the bookings list container is unchanged; one button is added to each row
- one-breakpoint-set — exception — why: this plan adds no breakpoint
- anchored-popup — exception — why: this plan adds no anchored popup
- modal-centered — applies — how: the dialog is an `app-modal-shell`
- modal-scrollable — applies — how: the dialog body uses `c-modal-body` of `app-modal-shell`
- disabled-explains-why — applies — how: "שמירה" is disabled with `appDisabledWhy` while nothing changed
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan adds no hint
- row-action-icons — applies — how: the new edit button on a booking row is the pencil icon button of the products list (icon only, with the label `bk_edit` as its tooltip and aria-label); the existing text chips of the row are not touched
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: the import prompt gets no date; its answer contains no relative date
- show-source-file — exception — why: no uploaded file is involved (pasted text only)

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As an owner, I want to change a booking from 4 to 5 diners so that I can answer a phone call "we will be five" without cancelling.
- As an owner, I want a real guest to stay a real client even when a test guest had her phone so that clearing test data never deletes her.
- As a guest, I want my page to say my booking was cancelled so that I do not turn up for a table that is gone.
- As an owner, I want the opening hours I paste to reach the assistant so that it can answer a guest instead of handing over.
- As an owner, I want my regular client to be listed as soon as I type her name.

## Functional Requirements

### Must Have (P0)
- [x] `PUT /bookings/:id/when` also serves a business without the `tables` module: a confirmed booking with no table changes date, time and diners directly; any other case is as before (engine path, INV-7).
- [x] A pencil icon button (tooltip "עריכה") on a confirmed booking row opens a small dialog (date, time, diners) that calls it.
- [x] A real guest who matches a test client's phone promotes that client to real (the `test` tag is removed); the simulator keeps refusing a real client's phone (`REAL_CLIENT`).
- [x] Cancelling a booking made from an approved request cancels the request, so the guest page and the owner's tabs agree.
- [x] The import prompt keeps opening hours, address and phone as items.
- [x] The client picker loads the client list when it opens.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame change; one button on an existing row and one popup (`app-modal-shell`, size `md`).
- New dictionary keys (append-only): `bk_edit` "עריכה", `bk_edit_title` "שינוי הזמנה", `bk_edit_saved` "ההזמנה עודכנה". Existing keys reused: `date`, `fd_q_party_size`, `nb_time`, `nb_no_table`, `nb_save_failed`, `bk_bad_status`.
- The dialog reads right to left, logical CSS only, existing `c-*` classes (no new SCSS).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let the owner change a booking's time or diners on a business without tables — in `PUT /:id/when` drop the `tables` module gate, and when the business has no `tables` module and the booking holds no table run a plain checked update (`changeWhenPlain`: recompute `startAt` and `endAt` from the wall clock, keep `durationMinutes`, conditional on status `confirmed`, `tableKeys` in the body answers 400); every other case calls `changeWhen` as today and a business without `tables` whose booking holds tables answers 403 `MODULE_OFF` — server/routes/bookings.js, server/services/table-bookings.js
- [x] A2: Make a cancelled booking cancel its request too — in `moveBookingStatus`, when the new status is `cancelled` and the booking has a `requestId`, move that request from `approved` to `cancelled` with a history row, conditional on `approved` — server/services/table-bookings.js
- [x] A3: Never merge a real guest into a test client — `upsertClientByPhone` takes `forTest` (default false); a found client tagged `test` loses the tag unless `forTest` is true; `handleInbound` passes `forTest: test` — server/utils/client-upsert.js, server/services/inbound.js
- [x] A4: Keep the hours, address and phone in the AI import — rewrite the prompt line so the model returns them as items (topics `hours` and `location`) when the text states them — server/services/knowledge-import-prompt.js
- [x] A5: Prove the server side — the cases of the first Done-when item — server/test/bookings-router.test.js, server/test/client-upsert.test.js, server/test/sim-router.test.js, server/test/knowledge-import.test.js
- [x] A6: Add the booking edit dialog and its button — new `app-edit-booking-dialog` (inputs `booking`, outputs `closed` and `saved`; date, time, diners; sends only changed fields; shows `nb_no_table` and `nb_save_failed`); the row button `bk-edit` on confirmed bookings; the three new keys; the family and inventory lines and the folder map — src/app/pages/bookings/components/edit-booking-dialog/edit-booking-dialog.component.ts, src/app/pages/bookings/components/edit-booking-dialog/edit-booking-dialog.component.html, src/app/pages/bookings/bookings.page.ts, src/app/pages/bookings/bookings.page.html, public/assets/data/dictionary.json, docs/brain/inventory.md, docs/brain/component-families.md, src/app/pages/breadcrumbs.md
- [x] A7: Load the client list when the client picker opens — the picker constructor calls `ensureLoaded()` on the client data service — src/app/shared/client-picker/client-picker.component.ts
- [x] A8: Cover the screens with specs — the dialog, the row button and the picker cases of the Done-when items — src/app/pages/bookings/components/edit-booking-dialog/edit-booking-dialog.component.spec.ts, src/app/pages/bookings/bookings.page.spec.ts, src/app/shared/client-picker/client-picker.component.spec.ts

## Technical Considerations
- Backend / API: no new route; `PUT /bookings/:id/when` loses its `requireModule('tables')` and gains one branch; `moveBookingStatus` gains one conditional request update; no schema change.
- INV-7 (table engine): the plain edit is only reachable when there is no `tables` module and the booking holds no table. With the module on, or with any held table, the request goes through `changeWhen` -> `rebookTable` -> `reserveTable({ existing: true })` exactly as before; the route never reads holds and trusts them.
- Auth and security: `assertCan(..., 'manageRequests', ...)` stays on the route; `tableKeys` still needs `editFrontDesk`; the guest page reads the request status, which now says `cancelled`.
- Validation: the new fields are checked with the route's existing `isDate`, `isTime`, `isParty`; the merged booking passes `checkStoredDoc('bookings', ...)` before the write.
- Data / migration: none. Bookings cancelled before this plan keep an `approved` request (they are not rewritten); the guest page already carries `booking.status` for them.
- Client promotion: only the tag changes; the old test conversation and messages keep their own `test: true` and are still removed by "ניקוי נתוני בדיקה", the client, her requests and her bookings stay.

## Out of Scope
- Telling the guest that the owner changed her booking (no message is sent).
- Editing a booking that is seated, finished, cancelled or no-show.
- Changing the table of a booking (that stays `PUT /:id/tables`).
- The guest page's date written as `2026-12-15` and "2 מספר סועדים" (a separate polish note in F-033).
- Editing a request that is already approved (the booking is the thing that is edited).
- A "Send it" reply path for web-form requests (plan 931).

## Critical Questions
- Q: Where does the edit live — the request card or the booking list? A: decided by Planner (recommended): the booking row on `/bookings` (the approved card already links there with "ביומן"); the booking is the stored thing the diners strip is computed from.
- Q: What does a real guest do to a test client with her phone? A: decided by Planner (recommended): the client is promoted to real (tag removed); a second client for the same phone is impossible (the unique live key on the phone), and the simulator keeps refusing a real client's phone.
- Q: Does the guest or the assistant get told about an owner's edit? A: decided by Planner (recommended): no, out of scope for the finding; the owner phones her.
- Q: Keep "Do not restate hours" and instead tell the owner? A: decided by Planner (recommended): no; the fix direction says keep them. The profile hours stay as they are; an imported hours item is one more fact and the assistant quotes facts exactly.

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-05, findings F-030 to F-034.
- behaviour: the edit changes date, time and diners only, and only a `confirmed` booking.
- behaviour: with no `tables` module the edit cannot assign a table; with the module on the engine decides and a full hour refuses with `NO_TABLE`.
- behaviour: cancelling a booking by the owner moves its request to `cancelled`, as a guest's cancel already did.
- behaviour: a test client is promoted to real by the first real contact with her phone; the sim route keeps answering 409 `REAL_CLIENT` afterwards.
- behaviour: the import keeps hours, address and phone as normal draft items; the owner approves them like the rest.
- behaviour: no message to the guest on an edit.
- size: 20 scope lines, 3 new files (dialog ts, html, spec), the rest changed; five findings of one cause; larger than 8 files because the five fixes are independent small ones and only one spare number exists. `server/services/inbound.js` is also changed by plan 931, hence `Depends-on: 931`.

Build (orch-builder):
- Step 0: drift lists commits since the snapshot; on this plan's files only 931 (`inbound.js`), its `clientId` path is kept: ok.
- behaviour: the pencil shows on a confirmed row of kind `table` only (the server refuses any other kind).
- behaviour: a stored request that fails the schema check stays `approved` when its booking is cancelled (a warn line); this also covers a guest's cancel from the chat.
- The client picker calls `ensureLoaded?.()`: the specs of its hosts stand in a data service without that method.
- The dialog's error uses `app-form-field` `[error]`, so `scripts/test/style-888.test.mjs` needs no new entry.
- Evidence: each server test file of the focused list, run alone with `pnpm exec vitest run` -> all pass; the focused `ng test` run -> TOTAL: 666 SUCCESS; edit dialog spec after the last change -> TOTAL: 3 SUCCESS; `node --test scripts/test/style-888.test.mjs` -> pass 10, fail 0.
