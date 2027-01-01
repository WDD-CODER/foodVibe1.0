# Plan 1050 — Bookings, supplier orders, receiving, prep sheets and waste update in every open window without a reload

Status: active
Track: feature
Depends-on: none
Snapshot: 0dbcb7c7ae4c834ed68b399d2ad6f9fd1f8f2434

## Problem Statement

Plan 1048 made event changes show in every open window. Five more areas still show old data until a reload:

- **Bookings:** no write in `server/routes/bookings.js` or `server/routes/waitlist.js` sends a notice, nor does a change
  made by a guest in chat or by the automatic no-show. The day and week lists could already take one
  (`BookingDataService` extends `BaseEntityDataService`); the floor view only polls every 45 seconds.
- **Supplier orders:** create and edit are live through the generic router. Mailing an order and receiving goods change the
  order's status with no notice. The reorder screen reads receipts and stock once, on opening.
- **Receiving, prep sheets, waste:** no notice from the server, and their pages hold their own data, outside
  `BaseEntityDataService`, so they could not hear one.

## Goals & Success Criteria

**Primary:** a saved change in these five areas shows in the business's other open windows within a few seconds, with no
reload, no loader flash and no loss of anything typed or ticked.

- [auto] `pnpm --dir server exec vitest run test/live.test.js` passes, with the new cases of A2, A3 and A4.
- [auto] `pnpm --dir server exec vitest run test/booking-buttons.test.js test/scheduler.test.js test/frontdesk-tables.test.js` passes, with the new cases of A3.
- [auto] `pnpm run test:server` → exit 0; `pnpm run test:ci` → exit 0, with the new client cases of B1 to B7; `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [auto] `node scripts/app-guide.mjs --check` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `e2e/ui/1050-1.spec.ts`: page `/prep-sheets` in two signed-in windows · the first ticks a line of a throwaway event's sheet · the same line is ticked in the second window within 10 seconds, with no reload.
- [ui] `e2e/ui/1050-2.spec.ts`: page `/receiving/<order id>` in two signed-in windows, an order with two lines · the second window types 3 in the first line, then a partial receipt for the second line is saved through the API · the second window shows "ההזמנה התעדכנה בחלון אחר", still shows 3 in the first line and shows the new amount still expected on the second, with no reload.
- [ui] `e2e/ui/1050-3.spec.ts`: page `/inventory/waste` in two signed-in windows · an entry is saved through the API while the second window has a note typed · the second window lists the entry within 10 seconds and the note is still there.

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/routes/bookings.js
server/routes/waitlist.js
server/routes/purchase-orders.js
server/routes/receiving.js
server/routes/prep-sheets.js
server/routes/waste.js
server/services/booking-buttons.js
server/services/frontdesk-tables.js
server/jobs/no-show.js
server/test/live.test.js
server/test/booking-buttons.test.js
server/test/scheduler.test.js
server/test/frontdesk-tables.test.js
src/app/core/services/base-entity-data.service.ts
src/app/core/services/prep-sheet.service.ts
src/app/pages/prep-day/prep-day.page.ts
src/app/pages/bookings/components/floor-view/floor-view.component.ts
src/app/pages/bookings/components/waitlist-drawer/waitlist-drawer.component.ts
src/app/pages/inventory/components/waste/waste.component.ts
src/app/pages/inventory/components/reorder/reorder.component.ts
src/app/pages/receiving/receiving.page.ts
public/assets/data/dictionary.json
docs/app-guide/receiving.md
docs/brain/component-families.md
docs/brain/inventory.md
e2e/ui/1050-1.spec.ts
e2e/ui/1050-2.spec.ts
e2e/ui/1050-3.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — a notice carries an entity name and ids only and goes only to the writer's own business; every window re-reads through the normal routes, which still check the role and hide money from staff. No permission check changes.
- INV-2: preserves — each notice sent from a service or job uses the changed booking's own `businessId`; no query changes.
- INV-6: preserves — no AI call is added or changed; only the waiting-list drawer matches the file pattern by its name.
- INV-7: preserves — notices are sent after the table engine's write succeeded; no table is offered, claimed, moved or released differently.

## Reuse Check

- onLiveChange (a listener for pages that hold their own data) — family: live-service — rung: 3 — why: the live registry only knows `BaseEntityDataService` lists; this adds a second kind of listener to the same registry instead of a second channel — uses: none (no template or stylesheet)

## Adopt Check

- none — why: no new capability and no package change

## Defaults

- unsaved-changes-on-leave — applies — how: the receiving page keeps its `useUnsavedChanges` guard; typed values kept after a remote change still count as unsaved
- empty-state-on-list — exception — why: no list is added; the existing empty states follow the refreshed data
- loading-and-error-states — exception — why: no first load changes; a remote refresh is quiet and a failed one keeps what is on screen
- app-list-container — exception — why: no list is added
- one-breakpoint-set — exception — why: no stylesheet changes
- row-action-icons — exception — why: no row action is added or changed
- loader-centered — exception — why: no loader is added or changed
- confirm-destructive-action — exception — why: no delete is added or changed
- unit-dropdown-add — exception — why: no unit dropdown is added or changed
- modal-centered — exception — why: no popup is added or changed; the waiting-list drawer only re-reads its data
- modal-scrollable — exception — why: no popup is added or changed
- house-keyboard-focus — exception — why: no control is added or changed; a refresh moves no focus
- house-scroll — exception — why: no scroll area is added or changed
- deleted-product-keeps-recipe-row — exception — why: no product or recipe is touched

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a host, I want a booking my colleague seated to show on my floor at once so that I never offer a taken table.
- As a cook, I want a line my colleague ticked to show as done on my screen so that nobody prepares it twice.
- As a chef receiving goods, I want to know that someone else received part of the same order, and keep what I typed.

## Functional Requirements

### Must Have (P0)
- [ ] Every successful write in the five areas sends ids-only notices; a refused or failed write sends none.
- [ ] A booking changed by a guest or by the automatic no-show sends the same notice.
- [ ] Every page in the table below refreshes quietly: no loader, no scroll jump, no lost typing; a failed refresh keeps the screen as it is.
- [ ] Human decision 2026-12-31 (option A): on the receiving page typed numbers stay, the amounts still expected update, and a message says the order changed.
- [ ] After a reconnect these pages refresh once, as the shared lists do.

## UI/UX Notes
- Page recipe: none — no screen: no page or frame is added or changed; existing pages re-read their data and one existing toast is used
- New keys in `public/assets/data/dictionary.json`: `receiving_changed_elsewhere` = "ההזמנה התעדכנה בחלון אחר. מה שהקלדת נשאר, כדאי לבדוק מה עוד צפוי." and `receiving_closed_elsewhere` = "ההזמנה נסגרה בחלון אחר, ואי אפשר לקלוט אליה עוד סחורה."

## Mockups
- none — nothing is drawn differently; the message is the app's existing warning toast

## Atomic Sub-tasks

Write each test first and see it fail on the old code.

- [x] A1: Let a page that holds its own data hear that something changed — export `onLiveChange(entities: readonly string[], run: (ids: string[]) => void): void`, called in an injection context and removed through `DestroyRef`. `routeLiveChange` also calls the listeners of that entity, and `reloadAllLive` calls every listener. Notices within `LIVE_DEBOUNCE_MS` join into one `run` with all their ids; an empty list means "anything may have changed", and one empty notice makes the whole call empty. A pending timer is cleared on destroy. Cases in `base-entity-data.service.spec.ts`: joined ids, empty wins, other entity ignored, reconnect calls it, nothing after destroy. Register the piece under the `live-service` family — `src/app/core/services/base-entity-data.service.ts`, `docs/brain/component-families.md`, `docs/brain/inventory.md`
- [x] A2: Tell every open window when a member changes a booking or the waiting list — `router.use(publishAfterWrite(...))` next to `router.use(dataWriteLimiter)`. Bookings: POST `/` and `/walk-in` → `bookings` create with `body._id`; PUT `/:id/…` → `bookings` update with the id from the path; add `requests` with `ids: []` when a status answer is `cancelled` and has a `requestId`; add `clients` with `ids: []` for a POST with `req.body.guest`. Waiting list: `waitlistEntries` with the entry's id (create on POST, else update); a seat also sends `bookings` create with `body.bookingId`. `live.test.js`: a status move reaches a second member exactly once with `by: 'other'`, the mover's tab gets `by: 'self'`, another business gets nothing, a refused move sends nothing, and the raw stream holds no guest name or phone — `server/routes/bookings.js`, `server/routes/waitlist.js`, `server/test/live.test.js`
- [x] A3: Tell every open window when a guest or the server changes a booking — import the bus as an object (`const liveBus = require('./live-bus')`, `'../services/live-bus'` in the job) and call `liveBus.publish(businessId, { entity: 'bookings', ids: [id], kind }, '')` only after success: in `booking-buttons.js` after `confirm` really wrote (`modifiedCount`) and after `cancel` moved; in `frontdesk-tables.js` after `cancelByGuest`, `changeWhen` and `bookTable` (create); in `no-show.js` `markOne` when `r.ok`. A cancel of a booking with a `requestId` also publishes `requests` with `ids: []`. Do not publish inside `table-bookings.js`: the member routes call it too and would send twice. Each test file spies on `publish`: one call on success, none on a refusal — `server/services/booking-buttons.js`, `server/services/frontdesk-tables.js`, `server/jobs/no-show.js`, `server/test/booking-buttons.test.js`, `server/test/frontdesk-tables.test.js`, `server/test/scheduler.test.js`
- [x] A4: Tell every open window about mailed orders, received goods, prep sheets and waste — same middleware. Orders: `purchaseOrders` update with the path id, only when `body.order` exists (an unsent mail answers 200 too). Receiving: POST `/` → `goodsReceipts` create with `body.receipt._id` and `purchaseOrders` update with `req.body.orderId`; `/:id/credit-received` → `goodsReceipts` update. Prep sheets: `prepSheets` update with `body._id` for PUT `/event/:eventId`, update with the path id for a tick, delete with the path id for DELETE (it answers 204 with no body). Waste: `wasteEntries` create with `body._id`, update with the path id for a void. `live.test.js`: one case per area with the exact notices, no price, note or name in the raw stream, and nothing after a refused write — `server/routes/purchase-orders.js`, `server/routes/receiving.js`, `server/routes/prep-sheets.js`, `server/routes/waste.js`, `server/test/live.test.js`
- [x] B1: Refresh the floor and its waiting list as soon as a booking changes — `onLiveChange(['bookings', 'waitlistEntries'], …)` calls `refresh()`. Today `refresh()` drops a call while a load runs, so remember it and run once more when that load ends. Keep the 45-second timer as the fallback, and keep move mode, the open table sheet and dialogs untouched. The drawer listens to `waitlistEntries` and calls `load(false)`, which leaves the add form alone. The day and week lists need no client change — `src/app/pages/bookings/components/floor-view/floor-view.component.ts`, `src/app/pages/bookings/components/waitlist-drawer/waitlist-drawer.component.ts`
- [x] B2: Give prep sheets a quiet refresh that never undoes a tick — add `refresh()` to `PrepSheetService`: reads `lastRange_` without touching `loading_` or `loadFailed_`, writes the same offline cache, lays the unsent ticks over the answer with `withQueued_`, and keeps the list when it fails. Drop the answer when a `load`, `tick` or `remove` started or ended after the read began, and read once more when no tick or removal is still running. Cases: a tick during the read survives, an unsent tick survives, a changed period wins, a failure keeps the list — `src/app/core/services/prep-sheet.service.ts`
- [x] B3: Show a colleague's prep ticks on the open prep page — `onLiveChange(['prepSheets'], () => void this.prepSheets_.refresh())` in the page, not in the root service, so nothing is read while the page is closed. The picked station stays — `src/app/pages/prep-day/prep-day.page.ts`
- [x] B4: Show a colleague's waste entry without touching the form — `onLiveChange(['wasteEntries'], …)` re-reads the last 30 days into `entries_` only, never `loadState_`; ignored unless the state is `ready`. Drop an answer that began before an own save or cancel finished and read again after it. `save()` must not add an entry the refresh already brought (compare `_id`) — `src/app/pages/inventory/components/waste/waste.component.ts`
- [x] B5: Keep "still on the way" and stock true on the reorder screen — an effect on the ids and `updatedAt` of the `partially_received` orders in `allOrders_()` re-runs `loadRemaining_` once `ordersState_` is `ready` (an effect, so it runs after the order list itself was re-read). `onLiveChange(['goodsReceipts', 'stockCounts', 'wasteEntries'], …)` re-reads the stock. Both get a quiet mode: no `loading` state, and a failure keeps the last values instead of clearing them; only the newest answer is used. Typed quantities and supplier picks stay — `src/app/pages/inventory/components/reorder/reorder.component.ts`
- [x] B6: Keep what was typed when someone else receives the same order — `onLiveChange(['purchaseOrders', 'goodsReceipts'], …)`; go on only when the ids are empty, hold this order's id or hold one of its receipts' ids, the page is `ready` and nothing is being saved (a notice during a failed save is handled after it). Read `loadReceipts` quietly; same order `updatedAt` and same receipts → do nothing. Otherwise set the order and receipts, then: nothing typed → fresh values from the new remaining amounts, no message. Something typed → a line the person did not touch gets its new remaining amount, a touched line, the note and the close tick stay, `savedSnapshot_` becomes the fresh values so the leave question still works, and `onSetWarningMsg` shows `receiving_changed_elsewhere` only if the order or its amounts changed (a credit mark is silent). A line whose product, name or unit changed starts fresh. An order now `received` or `cancelled` clears the form, marks it saved and shows `receiving_closed_elsewhere` if something was typed — `src/app/pages/receiving/receiving.page.ts`, `public/assets/data/dictionary.json`
- [x] B7: Never save a receipt built on old amounts — `save()` collects its lines before the confirm question. Note the order's `updatedAt` first; if it changed while the question was open, do not send, and leave the page with the B6 message so the person checks and saves again. Case in `receiving.page.spec.ts` — `src/app/pages/receiving/receiving.page.ts`
- [x] C1: Prove it with two open windows and update the guide — follow `e2e/ui/1048-1.spec.ts` (two contexts, wait for `/api/v1/live?ticket=`, count page loads, one screenshot each). Make the data through the API with unique names. Use throwaway events, and delete the event and its sheet; orders, receipts and waste have no clean delete, so void the waste entry and close the order by receiving it. Add one line to "Good to know" in the receiving guide — `e2e/ui/1050-1.spec.ts`, `e2e/ui/1050-2.spec.ts`, `e2e/ui/1050-3.spec.ts`, `docs/app-guide/receiving.md`

## Technical Considerations
- Dependencies: the live channel of plan 872 (`live-bus`, `LiveService`), unchanged.
- New files needed: the three e2e specs only.
- Model changes: none.
- Backend / API: no request or response changes.
- Auth and validation: none.
- Security surface: ids only, same business only. A staff window may get an entity name it cannot read; the read refuses as today.
- Data / migration: none.
- Load: one extra read per open page per burst of changes; notices within 300 ms join.
- A notice marked `self` is ignored by `LiveService`, so the window that made the change does not read again.

### Approaches considered
- **Chosen by the Human 2026-12-31:** one small listener on the existing live channel. Smallest change, and pages keep their own data.
- Timers on every page: slower, and constant load even when nothing changes.
- Move the pages onto `BaseEntityDataService`: a large rewrite. Prep sheets, waste and receipts are read by period or by order, not as one full list.

## Out of Scope
- Daily prep (same gap, a candidate for the next plan), the floor plan editor and the monthly plan.
- The stock variance report, the prep-sheet print window, the approve-table dialog and the new-booking dialog.
- Two people pressing save on the same order at the same instant: the server accepts both when the order stays partly received, as today.
- The public pages, and any change to the live channel itself.

## Critical Questions
- Q: What happens on the receiving page when a colleague receives the same order while you type? A: option A — typed numbers stay, the expected amounts update, a message says the order changed (Human 2026-12-31).

## Execution Notes
- origin: Human 2026-12-31, "plan live updates for the other pages", the follow-up offered when plan 1048 closed.
- `next-plan-number.mjs` answers 1000 because it reads three-digit numbers only (noted in plan 1048); 1050 follows 1049.
- decision: behaviour: a change that arrives while the waste page, the receiving page, the reorder stock or the waiting-list drawer still loads is remembered and read once when the page is ready; the text of B4 and B6 said to ignore it (Human 2026-12-31, "go A") — reverse: drop the "read later" flag in the four components.
- decision: behaviour: the floor view runs once more only for a live notice that came during a load, not for its 45-second timer or a window focus — reverse: set `changedMeanwhile` for every dropped call.
- decision: behaviour: an open "problem" panel with nothing filled in does not count as typing on the receiving page, and stays open — reverse: compare `problemOpen` too in `takeRemote_`.
- decision: behaviour: the waiting-list drawer reads again after an own write only when a read was running — reverse: remove `rereadAfterWrite`.
- tests: the server cases and the four "while loading" cases were seen failing before their code; the other page specs were written with the code and never run against the old version.
- checks 2026-12-31: test:server 3,045 passed, test:ci 6,440 passed (one receiving case was added after that count; the final gate exit 0), build and lint exit 0, 1050-1 to 1050-3 passed on 4203/3003 with screenshots in `screens/`.
- left in the local `foodvibe` database: one closed test order per run of 1050-2 ("E2E 1050 ...", no clean delete).
- decision: behaviour: after the "save receipt?" question the receiving page reads the order once more and does not send when it changed; found by two checkers, because old amounts would count the goods twice — reverse: call `saveReceipt` directly in `save()`.
- decision: seen: server/jobs/waitlist-expire.js:7 — entries that expire by themselves send no notice, so a window on an earlier date keeps showing them as waiting.
- decision: seen: src/app/core/services/base-entity-data.service.ts:134 — a shared list ignores a notice that arrives while it loads.
- decision: seen: boolean fields without an `is`/`has` prefix (rule R7) — the eight new ones follow their neighbours.
- review: checkers kept 0 dropped 0 rechecked 0 minutes 3 models plan=claude-sonnet-5-6,bugs=claude-sonnet-5-6,rules=claude-sonnet-5-6 (no blocker or major, verifier skipped; two minors fixed: the receipt re-read and `getByTestId` in the browser tests)
- ship: minutes 207 (first commit → ship) gate 479s review 3min tokens ?
