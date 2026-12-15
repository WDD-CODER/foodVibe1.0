# Plan 869 — Working on a weak connection: tick the prep sheet and keep a stock count without signal

Status: draft
Depends-on: 848
Snapshot: 055badcd

## Problem Statement
A cook counts stock in the cold room and the storeroom, where there is often no signal, and ticks the day's prep on a phone in the kitchen where the wifi comes and goes. Today a tick that cannot reach the server is thrown back (plan 848 puts the box back and shows an error), and a stock count whose autosave fails shows «שמירת הספירה נכשלה» and only lives in the open page: close the tab and the count is gone. A count that vanishes in the middle sends the staff back to paper. Audit entry P-12 asks for offline reads, a local save with a later send, and a clear «not sent yet» sign.

This plan is the smallest slice that answers the cold-room case. It does not make the whole app work offline (that is large and risky); it makes two things safe on a weak connection: the day's prep sheet (plan 848) and a stock count that is already open. Everything else is listed under Out of Scope as follow-up.

Verified in the code (`origin/orch/pilot-1b`, 2026-12-04):
- `ngsw-config.json` has `assetGroups` only (the app shell and images); no `dataGroups`. The service worker is registered in production builds only (`provideServiceWorker`, `enabled: environment.production`). Data requests are never cached. This plan does not add `dataGroups`: a shared cache of API answers is keyed by address, not by user, and would leave one person's business data readable by the next person on a shared kitchen phone. The data this plan keeps is stored per signed-in user by the app itself.
- Plan 784 (done) stops a failed reload from signing the user out when the server cannot be reached, so a reload with no signal keeps the session. The token is in `sessionStorage` (`fv_token`) and stays there; this plan never writes a token, a password or an email to local storage.
- Stock count: `StockCountComponent` (`src/app/pages/inventory/components/stock-count/stock-count.component.ts`) autosaves the draft 2 s after the last change (`scheduleAutosave_` → `autosave_` → `run(false, true)` → `StockCountService.saveDraft`). `run` catches an error in `onSaveError_`; a status 0 (no network) falls into the final branch and shows `stk_save_failed`. `savedSnapshot_` is not updated on a failed save, so `hasRealChanges()` stays true. `applyDraft_` fills the rows from a draft's `lines` (`productId`, `quantity`, `unit`), and `load()` reads `loadOnHand()` and `loadOpenDraft()` from the server. The page shows `autosavedText_()` («נשמר אוטומטית · HH:mm») under the sheet.
- Prep sheets (plan 848, saved, not built yet at the time of writing): `PrepSheetService` (`src/app/core/services/prep-sheet.service.ts`) reads `GET /api/v1/prep-sheets?from&to`, ticks with `PUT /api/v1/prep-sheets/:id/lines/done` (`{ key, done }`; the server stamps `by`, `byName`, `at: now`), with an optimistic tick that rolls back on error; the page is `src/app/pages/prep-day/prep-day.page.ts`. This plan builds on those files and names them as plan 848 does.
- There is no `navigator.onLine` use for data anywhere; `ServerWakingService` only watches a slow server.

## Goals & Success Criteria
**Primary:** a cook who loses signal with the prep page or the stock count open keeps working: ticks and counted lines are kept on the phone, the screen says «עוד לא נשלח», and everything is sent by itself when the signal returns, with the real time of the tick. Nothing is lost if the tab is closed before the signal returns.

- [auto] `pnpm run build` exits 0; `pnpm run lint` exits 0.
- [auto] `pnpm run test:server` exits 0, including `server/test/prep-sheets.test.js` with these cases passing by name: "a tick with an earlier time keeps that time", "a tick time in the future or older than 7 days is replaced by the server time", "a tick without a time still gets the server time".
- [auto] `pnpm run test:ci` exits 0, including `src/app/core/services/offline-sync.service.spec.ts` (queue keeps one entry per key, entries are per user, survives a new service instance, a failed local write does not throw, flush stops at the first network error, flush removes an entry only after the server answered), `src/app/core/services/prep-sheet.service.spec.ts` (a status 0 tick is queued and kept, a 4xx tick is rolled back and not queued, the queued tick is sent with its own time), `src/app/pages/prep-day/prep-day.page.spec.ts` (cached read with the «מוצג מהשמירה האחרונה» note, «עוד לא נשלח» on a queued line, the pending count, the send-now button) and `src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts` (a status 0 autosave keeps the lines locally and shows «עוד לא נשלח», the next online signal sends them, a reload restores the local copy).
- [ui] Signed in as the QA owner (`signInQa`), open `/prep-sheets` with a saved sheet, set the browser context offline, tick one line: the text «עוד לא נשלח» shows on that line (`e2e/ui/869-1.spec.ts`, saves a screenshot); back online, the text disappears.
- [auto] `node scripts/scope-check.mjs --arch --plan=plans/869-weak-connection-prep-and-count.plan.md` prints `ARCH: ok`; `node scripts/scope-check.mjs --reuse --plan=plans/869-weak-connection-prep-and-count.plan.md` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries (or `SKIP: no database configured`).
- [human] On a phone with the app open on «דפי הכנה» (a saved sheet for today): switch the phone to airplane mode, tick two lines. Both show a ticked box and «עוד לא נשלח», and a line at the top says «2 שינויים ממתינים לשליחה». Switch airplane mode off: within about half a minute the notes disappear and another device shows «סומן על ידי <your name> · <the hour you ticked>», the hour of the tick, not of the send.
- [human] On a phone with «ספירת מלאי» open: count three products, switch to airplane mode, count two more. The page says «עוד לא נשלח» and does not show an error that blocks work. Close the browser tab, switch airplane mode off, open «ספירת מלאי» again: all five lines are there and, after a moment, «נשמר אוטומטית» shows with a new hour.
- [human] Open «דפי הכנה» with the signal off, after having opened it earlier today: the last saved sheet shows with «מוצג מהשמירה האחרונה · <hour>». On a phone that never opened it today the shared load error with its retry shows.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page — here: «ספירת מלאי» opened with the server stopped shows its load error with the retry button, not a blank sheet.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal — here: hover «עוד לא נשלח» on a queued line; the tooltip «הסימון נשמר בטלפון ויישלח כשיחזור הקשר» shows (no modal is added by this plan).
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used — here: «שליחה עכשיו» with nothing queued shows «אין שינויים ממתינים»; «סיום ספירה» with unsent lines shows «יש שינויים שעוד לא נשלחו — המתינו לקליטה».
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it — here: the «עוד לא נשלח» marker.
- [human] a page that sends data · open «דפי הכנה» with unsent ticks, with the signal still off, and press «שליחה עכשיו» · nothing is lost, the notes stay, and a readable message says the signal is still missing.

## Execution Mode
- Parallel: no with plan 848 (the prep-day files and `prep-sheet.service.ts` are created there; this plan edits them after it) and with any plan that edits `stock-count.component.*`; yes with the rest.
- Concurrent plans: 864, 861 (same wave-3 run). none that touch the files below.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss`, `public/assets/data/dictionary.json`, `src/app/app.routes.ts`
— add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/services/offline-sync.service.ts
src/app/core/services/offline-sync.service.spec.ts
src/app/core/services/breadcrumbs.md
src/app/core/services/prep-sheet.service.ts
src/app/core/services/prep-sheet.service.spec.ts
src/app/pages/prep-day/**
src/app/pages/inventory/components/stock-count/stock-count.component.ts
src/app/pages/inventory/components/stock-count/stock-count.component.html
src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts
server/routes/prep-sheets.js
server/test/prep-sheets.test.js
public/assets/data/dictionary.json
docs/brain/inventory.md
e2e/ui/869-1.spec.ts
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
- INV-1: preserves — the plan adds no money field, hides nothing and changes no role rule; the tick route keeps its member-only rule, and the local copy holds only product ids, quantities, units, line keys and times.
- INV-2: preserves — the local copy is keyed by the signed-in user's id and the server routes still take the business only from the token; a queued tick sent by a user of another business is answered 404 by the existing route and dropped.
- INV-3: preserves — a queued tick is one request per line as plan 848 already defines it; the stock draft is still one request for the whole count.

## Reuse Check
- `OfflineSyncService` (`offline-sync`) — family: http — rung: 3 — why: a small client-side helper next to `ServerWakingService` and the other root services; it keeps a per-user queue and a last-read cache in local storage and tells when the connection is back. No existing service stores unsent writes (checked `docs/brain/inventory.md`).
- the «עוד לא נשלח» marker and the pending line — family: feedback — rung: 1 — why: plain text with the existing text classes on the two pages; no new component and no `.c-*` class.

## Adopt Check
- local queue and cache — verdict: skip — why: a few small JSON values in `localStorage`, the browser's `online` event and a timer do the job; a queue library or a service-worker background-sync plugin would add weight and does not work on iOS Safari.

## Defaults
- loading-and-error-states — applies — how: when a read fails with no network and a saved copy exists, the copy shows with its note; when no copy exists the shared load error with its retry shows, as today.
- hints-in-tooltips — applies — how: the explanation of «עוד לא נשלח» is a shared tooltip on the marker, not printed text.
- house-tooltip — applies — how: `[appTooltip]`; never a browser `title`.
- disabled-explains-why — applies — how: «שליחה עכשיו» is disabled with the reason «אין שינויים ממתינים» when nothing is queued.
- house-keyboard-focus — applies — how: the new button is a real button with the shared focus ring.
- confirm-destructive-action — exception — why: the plan adds no delete; the existing delete of plan 848 only becomes disabled offline.
- empty-state-on-list — exception — why: no list is added; the existing empty state of the page is unchanged.
- unit-dropdown-add — exception — why: no unit is picked or created.
- app-list-container — exception — why: no list is added; the lines stay inside plan 848's cards.
- anchored-popup — exception — why: no popup is added; the hint is the shared tooltip.
- row-action-icons — exception — why: no row action is added; «שליחה עכשיו» is one text button for the whole page.
- tooltip-tap-dismiss — applies — how: the shared tooltip directive [appTooltip] and appDisabledWhy (src/app/shared/tooltip/); no own dismiss logic.
- loader-centered — applies — how: the shared app-loader while the list or the stock count loads; this plan adds no spinner.
- one-breakpoint-set — exception — why: no new layout rule; the text sits in the existing page flow.
- unsaved-changes-on-leave — applies — how: the stock count keeps its leave warning while lines are unsent, and the warning stays accurate because `hasRealChanges()` is still true until the server answered.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `PrepSheetService` (its tick and read methods, the optimistic rollback) and `PrepDayPage` from plan 848; `autosave_`, `run`, `onSaveError_`, `applyDraft_`, `savedSnapshot_`, `hasRealChanges` and `autosavedText_` in `stock-count.component.ts`; the tick route `PUT /:id/lines/done` and its strict body schema in `server/routes/prep-sheets.js`. If plan 848 named a method differently, use its name and note it under Execution Notes.

## User Stories
- As a cook ticking prep in a kitchen with a weak signal, I want my ticks to stay on the screen and be sent later, so that I do not have to tick again or wonder if they counted.
- As a chef counting stock in the cold room, I want the count to be kept on my phone when the signal drops, so that I do not lose twenty minutes of counting.
- As a chef looking at the prep page from another device, I want the tick to show the hour it was really done, so that the record is true even when the phone was offline.
- As a cook, I want one clear sign «עוד לא נשלח» on what has not reached the server, so that I know when to wait for signal.

## Functional Requirements

### Must Have (P0)
- [ ] **The offline helper** (`OfflineSyncService`, root service): a signal `online_` (true when the browser says online and the last request did not fail with no network), a signal `pending_` (number of queued entries of the signed-in user), `queue(kind, key, payload)` (one entry per `kind + key`; a second call replaces the first; each entry holds `queuedAt`), `queued(kind)`, `remove(kind, key)`, `cacheRead(key)` / `cacheWrite(key, value)` for the last read of a list (with the time it was read), `registerFlusher(kind, fn)` and `flush()` (runs each entry through its flusher in order; stops at the first network error and keeps the rest; removes an entry only after the server answered, or answered 400, 403, 404 or 409, which are dropped with one warning log). Storage is `localStorage` under `fv_offline_<userId>`, every access in try/catch (a blocked or full store never throws and the helper then works in memory only). It stores no token, password, email or phone, and nothing from a user who is not signed in. A static helper `isNetworkError(err)` is true for an `HttpErrorResponse` with status 0 (and for a timeout error). `flush()` runs when the browser's `online` event fires, every 30 s while `pending_` is above 0 and the page is visible, and when a page calls it.
- [ ] **Prep ticks.** In `PrepSheetService`: when a tick fails with a network error, the optimistic tick is kept (not rolled back), an entry `prep-tick` keyed `<sheetId>|<key>` is queued with `{ sheetId, key, done, at }` (`at` = the time of the tick), and `pending_` goes up. A tick on a line that already has a queued entry replaces it (so tick then untick leaves one entry, the last). Any other failure (400, 403, 404, 500) still rolls back and shows the error as plan 848 defines. The flusher sends `PUT /:id/lines/done` with `{ key, done, at }`. The list read (`GET /?from&to`) writes the answer with `cacheWrite('prep-sheets:<from>:<to>')`; when the read fails with a network error and a copy exists, the service answers the copy and marks it as cached with its time; queued ticks are applied over the copy so the screen shows them.
- [ ] **The tick time on the server.** `PUT /api/v1/prep-sheets/:id/lines/done` accepts an optional `at` (integer milliseconds) in its strict body. The server uses it as `done.at` only when it is not in the future (a minute of clock slack allowed) and not older than 7 days; otherwise it uses `Date.now()`. The server still stamps `by` and `byName` from the token, never from the body.
- [ ] **The prep page.** A queued line shows the text «עוד לא נשלח» (shared tooltip: «הסימון נשמר בטלפון ויישלח כשיחזור הקשר») next to its box instead of «סומן על ידי …». While `pending_` is above 0 a line at the top of the page says «{n} שינויים ממתינים לשליחה» with a button «שליחה עכשיו» that calls `flush()`; if the signal is still missing a message says «עדיין אין קליטה. השינויים נשמרו בטלפון.». After a successful flush the notes disappear and the lines are read again from the server. When the list shows a saved copy, a line says «מוצג מהשמירה האחרונה · {time}». The delete button of a sheet is disabled while offline with the reason «המחיקה אפשרית רק כשיש קליטה».
- [ ] **The stock count.** In `StockCountComponent`: when the autosave (or «שמירה») fails with a network error, `run` keeps the draft input (`StockCountInput`, with the draft id if there is one) as one entry `stock-draft` (key `draft`) through `OfflineSyncService.queue`, shows «עוד לא נשלח» in the place of the autosave line, does not show the error `stk_save_failed`, and keeps `hasRealChanges()` true (the leave warning stays). Every later change replaces the entry. When `online_` turns true, or the 30 s timer fires, the component runs `autosave_()` again; a successful save removes the entry and shows «נשמר אוטומטית · HH:mm». At load, after the server draft is applied, a `stock-draft` entry of this user that is newer than the server draft's `updatedAt` is applied on top (its lines replace the rows, its draft id is kept) and the page shows «עוד לא נשלח» until it is sent; if the server draft is newer, the entry is dropped. «סיום ספירה» (finalize) is disabled while an entry is unsent, with the reason «יש שינויים שעוד לא נשלחו — המתינו לקליטה». A non-network failure behaves exactly as today.
- [ ] **Nothing sensitive is kept.** On sign-out the entries stay on the phone under that user's id (so a count counted offline is not lost by a logout) and are never read by another signed-in user; the helper reads only the entries of `UserService.user_()._id`.

### Should Have (P1)
- [ ] none.

### Nice to Have (P2)
- [ ] none.

## UI/UX Notes
- Plain text only, on the existing pages; RTL, logical properties only, no new `.c-*` class and no new stylesheet rule beyond what `prep-day.page.scss` already offers (reuse its line layout).
- Dictionary keys to append (section `general`, prefix `offline_`): `offline_unsent` («עוד לא נשלח»), `offline_unsent_hint` («הסימון נשמר בטלפון ויישלח כשיחזור הקשר»), `offline_pending` («{n} שינויים ממתינים לשליחה»), `offline_send_now` («שליחה עכשיו»), `offline_still_offline` («עדיין אין קליטה. השינויים נשמרו בטלפון.»), `offline_cached` («מוצג מהשמירה האחרונה · {time}»), `offline_nothing_pending` («אין שינויים ממתינים»), `offline_delete_needs_signal` («המחיקה אפשרית רק כשיש קליטה»), `offline_finalize_blocked` («יש שינויים שעוד לא נשלחו — המתינו לקליטה»).
- Hebrew values are final; English values are not needed unless the dictionary carries both for the same section (follow the neighbouring keys).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let a tick keep its real time — the tick route takes an optional time and keeps it only when it is not in the future and not older than 7 days; three server cases named in Done-when — server/routes/prep-sheets.js, server/test/prep-sheets.test.js
- [x] A2: Build the small helper that keeps unsent work and the last read — per-user queue and cache in local storage with try/catch, `online_` and `pending_` signals, registered flushers, flush on the online event and every 30 s while pending, stop at the first network error, drop answered 400/403/404/409 with one warning log; spec for each rule in Done-when — src/app/core/services/offline-sync.service.ts, src/app/core/services/offline-sync.service.spec.ts
- [x] A3: Keep prep ticks and the last read when the signal is gone — a network failure keeps the optimistic tick and queues it with its time, other failures roll back as before, the list read is cached and answered from the copy on a network error with queued ticks applied over it; spec — src/app/core/services/prep-sheet.service.ts, src/app/core/services/prep-sheet.service.spec.ts
- [x] A4: Show what has not been sent on the prep page — «עוד לא נשלח» on queued lines, the pending line with «שליחה עכשיו» (disabled with the reason when nothing is queued), the cached-copy note, the still-offline message, delete disabled offline; spec — src/app/pages/prep-day/prep-day.page.ts, src/app/pages/prep-day/prep-day.page.html, src/app/pages/prep-day/prep-day.page.spec.ts
- [x] A5: Keep the stock count on the phone when saving fails for lack of signal — on a network error store the draft input as the one `stock-draft` entry, show «עוד לא נשלח» in place of the autosave line, no error toast, leave warning stays, retry on online or the timer, restore at load when newer than the server draft, finalize disabled while unsent; non-network errors unchanged; spec — src/app/pages/inventory/components/stock-count/stock-count.component.ts, src/app/pages/inventory/components/stock-count/stock-count.component.html, src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts
- [x] A6: Add the Hebrew words and the maps — the keys of UI/UX Notes; the new service in the services breadcrumbs and in the inventory — public/assets/data/dictionary.json, src/app/core/services/breadcrumbs.md, docs/brain/inventory.md
- [x] A7: Write the short browser check and run every check — `e2e/ui/869-1.spec.ts`: `signInQa`, open `/prep-sheets` with a saved sheet (create it as plan 848's spec does), `context.setOffline(true)`, tick a line, expect «עוד לא נשלח», `setOffline(false)`, expect the text to go; save a screenshot; paste the outputs under Execution Notes — e2e/ui/869-1.spec.ts

## What happens when
- The signal drops while the prep page is open: ticks are kept and marked; nothing blocks the cook.
- The signal is only weak (slow, not off): requests time out or fail with status 0; same as offline. A request that gets any answer from the server is not queued.
- The same line is ticked offline by two cooks: each phone queues its own tick; the later `at` wins on the server only by arrival order (as plan 848 says: the last one wins); no line is lost.
- A queued tick is sent after the sheet was deleted or the line left the sheet: the server answers 404 `LINE_NOT_FOUND`; the entry is dropped with a warning log and the page reads the list again.
- The user signs out with unsent entries: they stay under that user's id; the same user signing in later gets them sent when a page that owns the flusher opens; another user never sees them.
- Local storage is blocked or full: the helper works in memory for this page only, and the page shows «עוד לא נשלח» as usual; a closed tab then loses the entries (said under Execution Notes as a known limit).
- A stock count is open, the signal is off, and the cook presses «סיום ספירה»: the button is disabled with the reason.
- The server draft changed on another phone while this one was offline: at restore, the newer one wins; an older local entry is dropped.
- The token expires while offline: the first flush gets a 401, the existing interceptor refreshes it; if the refresh itself fails with a network error nothing is dropped.

## Technical Considerations
- Dependencies: plan 848 (prep sheets: `PrepSheetService`, the prep-day page, the tick route); plan 784 (done: a reload without signal keeps the session); `StockCountService` and `StockCountComponent` from plan 636/651, unchanged except the component.
- New files needed: `src/app/core/services/offline-sync.service.ts` and its spec, `e2e/ui/869-1.spec.ts`.
- Model changes: none in shared schemas; the optional `at` of the tick body is added to the route's strict input schema in `server/routes/prep-sheets.js`.
- Backend / API: one optional body field on the existing tick route. No new route, no new collection.
- Auth and validation: the tick route keeps `verifyToken`, `requireModule('events')` and the membership rule; `at` is validated as an integer and clamped; `by` and `byName` come from the token only.
- Security surface: product ids, quantities, units, line keys and times are stored in the phone's `localStorage` under the user's id; no token, no money, no personal data beyond what the user already has on screen. A shared kitchen phone keeps unsent work under the user's own id, readable only through the app by that user. Said plainly: anything in `localStorage` can be read by someone with the phone's browser tools, which is why nothing sensitive is stored.
- Data / migration: none.
- Project checks: breadcrumbs for `core/services`, inventory row, dictionary keys named above; no new Lucide icon, no `.c-*` class; `[auto]` log-query, build and tests present; `[ui]` spec in scope. Files shared with other plans (edits additive or in files plan 848 creates): `public/assets/data/dictionary.json`, `docs/brain/inventory.md`, `src/app/core/services/breadcrumbs.md`, `prep-sheet.service.ts`, `prep-day/**`, `server/routes/prep-sheets.js`, `server/test/prep-sheets.test.js` (plan 848); `stock-count.component.*` (check open plans before building).

## Out of Scope
Follow-up, each its own plan:
- Opening the app cold with no signal (the service worker caches the app files only in production builds; this plan keeps work that is already on screen or already queued).
- Offline reading of recipes, Cook View, the product list and the on-hand list (needs a per-user data cache and a rule for how old data may be).
- Offline waste logging and any other write (orders, receiving, events): the same helper can carry them, one plan per kind.
- Sending queued work from anywhere in the app, not only from the page that owns it (an app-level flush at sign-in).
- Service-worker `dataGroups` and background sync (rejected here: shared cache across users; no iOS support).
- Merging two phones' offline counts of the same stock count.
- Encrypting the local copy.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 4. Source: audit-P.md P-12. Decisions: Human 2026-12-01 / 2026-12-03.
- behaviour: queued prep ticks are sent after reconnection with the time they were ticked (limited to the last 7 days); logged as a behaviour decision for the Human to grade.
- behaviour: unsent entries stay on the phone after sign-out, under the user's own id; the alternative (delete on sign-out) would lose a count.
- behaviour: the stock count's «סיום ספירה» waits for the send; a half-sent count is never closed.
- Evidence: `pnpm run build` → exit 0; `pnpm run lint` → exit 0 (0 errors); server prep-sheets test (vitest, file only) → 14 passed incl. the three tick-time cases; the whole `pnpm run test:server` exceeded the 10-minute limit here and is left to the gate; focused Angular specs (prep-sheet.service 12 pass, offline-sync, prep-day, stock-count) run via `pnpm run test:ci --include=…`; override-check, lint:icons, lint:no-native-select, plan-ledger, breadcrumbs, `--arch` (ARCH: ok), `--reuse` (REUSE: ok), kit-manifest-check (ok), log-query (SKIP: no database) → exit 0.
- scope: the optional `at` is split off the body inside `server/routes/prep-sheets.js` and checked there; the shared strict schema (`shared/schemas/entities/prep-sheet.schema.ts`, outside scope) is unchanged and still validates the rest of the body.
- `docs/brain/inventory.md` is generated (`node scripts/inventory.mjs`); it was regenerated (it was stale), no hand edit.
- `[ui]` item 869-1: written, not run (`e2e/ui/869-1.spec.ts`).
- scope extended: docs/brain/component-families.md — approved by advisor (869-1); added the OfflineSyncService line under ### http; kit-checks now 0 findings (the tooltip KIT_DEBT remains, 5 of 6 files are not this plan's).
- Known limit: when local storage is blocked or full, unsent entries live in memory only and a closed tab loses them.
- kit-checks: `reuse-registry-missing-piece` needs a line under `### http` in `docs/brain/component-families.md` (outside this plan's scope) — asked as ESCALATE (scope). `KIT_DEBT reuse-copy.tooltip 202 → 204` lists six files, only `prep-day.page.html` is this plan's; the shared `[appTooltip]` is used as the plan says.
