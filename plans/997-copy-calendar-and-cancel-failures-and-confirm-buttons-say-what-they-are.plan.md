# Plan 997 — On the front-desk settings page and the two public booking pages, a failed copy, a failed calendar add and a failed cancel say so, and the discard and cancel confirms name their action

Status: draft
Track: fix
Depends-on: 995
Caused-by: unknown
Snapshot: 5546796c
Source: Human 2026-12-23 — messages match the action (part 2 of plan 995)

## Problem Statement

The Human's rule (2026-12-23, plan 995): save, delete and load each have their own wording everywhere. A confirm button names the action it confirms, and a failure notice says which action failed — a failed copy, calendar add or cancel is never "השמירה נכשלה" (`save_failed`) and never "the request was not sent".

Plan 995 fixes 36 of the 45 mismatches its audit found (`995-message-audit.md`, rows M6–M8 and C3 for the files below). The other **9 call sites** sit in three pages that plans 931 and 932 also wrote; both are merged on main now (their plan files still say `draft`), so the files are free and this plan, **997** (the "995b" part), fixes them. Read on main `5546796c`:

**1. Copy a link says "save failed" (2 call sites).** `copyLink()` in `src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.ts` (line 297, the owner's "העתקת הקישור" button) and in `src/app/pages/public-request/public-request.page.ts` (line 467, the guest's "העתקת קישור" button) catch a refused clipboard write and show `save_failed` ("השמירה נכשלה"). Nothing was saved or lost; the copy did not happen.

**2. Add-to-calendar says "save failed" (2 call sites).** `addToCalendar()` in `public-request.page.ts` (line 319) and in `public-request-status/public-request-status.page.ts` (line 185) show `save_failed` when `bookingIcs(...)` returns `null` (the calendar file could not be built). The guest pressed "הוספה ליומן".

**3. A failed cancel says "the request was not sent" (2 call sites).** `cancel()` (line 139) and `cancelBooking()` (line 170) in `public-request-status.page.ts` show `pb_send_failed` ("הבקשה לא נשלחה — נסו שוב") when the cancel call fails. The guest asked to cancel; "not sent" can read as "I never asked for anything", and a failed cancel is a different thing from a failed send. (`confirmArrival()` at line 154 is a real send of "I am coming" and keeps `pb_send_failed`.)

**4. Three confirm buttons say the default, not their action (3 call sites).** `ConfirmModalService` prints a button label from `saveLabel`; with none it falls back to a default (today "שמור", after plan 995 "אשר"). Three confirms have a clear verb and do not pass it:
- `discard()` in `frontdesk-settings.page.ts` (line 489, `fd_discard_confirm` "לבטל את כל השינויים מאז השמירה האחרונה?") — the button should read "בטל שינויים" (`undo_changes`, already used by the cook-view's discard).
- `cancel()` in `public-request-status.page.ts` (line 128, `pb_cancel_confirm` "לבטל את הבקשה?") — the button should read "ביטול הבקשה" (`pb_cancel`).
- `cancelBooking()` in `public-request-status.page.ts` (line 159, `pb_cancel_booking_confirm` "לבטל את ההזמנה?") — the button should read "ביטול ההזמנה" (`pb_cancel_booking`).

Not changed (the audit judged them correct): the other `save_failed` calls in `frontdesk-settings.page.ts` (create, confirm-mode switch, status switch, assistant level, save — all saves), the success notice `fd_link_copied`, `confirmArrival`'s `pb_send_failed`, and the `fd_assistant_level_confirm` confirm (a level change; it reads "אשר" after plan 995, which is true).

## Goals & Success Criteria

Goal: on the front-desk settings page and the two public booking pages, a failed copy says "ההעתקה נכשלה, נסו שוב", a failed calendar add says "ההוספה ליומן נכשלה, נסו שוב", a failed cancel says "הביטול לא הצליח — נסו שוב", and the three confirm buttons read "בטל שינויים", "ביטול הבקשה" and "ביטול ההזמנה". No `save_failed` is left on a copy or calendar path, and no `pb_send_failed` on a cancel path.
Source: the Human's rule of 2026-12-23 and rows M6, M7, M8, C3 of the audit (`drafts/995-message-audit.md`).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.spec.ts` passes. New cases: with `navigator.clipboard.writeText` refusing, pressing `[data-testid="copy-link"]` shows `copy_failed` and never `save_failed`; with it accepting, the notice is still `fd_link_copied`; after an edit, pressing `[data-testid="discard"]` opens the confirm exactly as `('fd_discard_confirm', { saveLabel: 'undo_changes' })`; a declined discard keeps the edit (`hasRealChanges()` stays true) and an accepted one removes it. The existing `save_failed` cases (confirm-mode switch, status switch) still pass unchanged.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/public-request/public-request.page.spec.ts` passes. New cases (in the `table mode (plan 670)` group, after a confirmed table booking): a refused clipboard write on `[data-testid="pb-copy"]` shows `copy_failed` and not `save_failed`; an accepted one still shows `fd_link_copied`; a booking whose date is not a date makes `[data-testid="pb-calendar"]` show `calendar_add_failed` and not `save_failed`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/public-request/public-request-status/public-request-status.page.spec.ts` passes. Changed and new cases: the request cancel opens the confirm as `('pb_cancel_confirm', { saveLabel: 'pb_cancel' })` and the booking cancel as `('pb_cancel_booking_confirm', { saveLabel: 'pb_cancel_booking' })`; a failed cancel answer (`{ ok: false, code: 'FAILED' }`) shows `pb_cancel_failed` for both and never `pb_send_failed`; a failed arrival confirm still shows `pb_send_failed`; a booking whose date is not a date makes `[data-testid="pb-calendar"]` show `calendar_add_failed`; `ALREADY_DECIDED`, `TOO_LATE` and `NOT_FOUND` answers still show no notice (their existing cases pass).
- [human] the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed (here: the front-desk settings discard dialog and the guest status page cancel dialog — press "ביטול" and nothing is discarded or cancelled).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Front-desk settings (`/frontdesk/settings`), 1440 px, signed in as the owner · change the business name box, then press "ביטול שינויים" at the bottom · a dialog asks "לבטל את כל השינויים מאז השמירה האחרונה?" and its two buttons read "ביטול" and "בטל שינויים" (before: "שמור" / "אשר"); press "ביטול" · the dialog closes and your edit is still in the box; press "ביטול שינויים" again and then "בטל שינויים" · the box shows the saved name again.
- [human] A guest's request page (`/book/<slug>/r/<token>`, 390 px; to get the link, open `/book/<slug>` — the slug is in the link shown on `/frontdesk/settings` — send a request with the box checked and press "מעקב אחרי הבקשה"), the page showing "ממתינה לאישור", then the API stopped · press "ביטול הבקשה" on the page · the dialog asks "לבטל את הבקשה?" and its buttons read "ביטול" and "ביטול הבקשה" (before: "שמור" / "אשר"); press "ביטול הבקשה" in the dialog · the notice reads "הביטול לא הצליח — נסו שוב" (before: "הבקשה לא נשלחה — נסו שוב") and the page still says "ממתינה לאישור"; restart the API afterwards.

Re-checked by (Phase 3, run by the loop, not the builder): none — this plan does not come from Style QA.

## Execution Mode
- Parallel: no — `Depends-on: 995`: plan 995 changes the confirm button's default (so these three confirms would otherwise read "אשר" until this plan) and its dictionary key lands first at the end of the last section. No other draft in this set (984–996) writes any of the six files below.
- Concurrent plans: none against the six files below; `public/assets/data/dictionary.json` is an append-only hotspot shared with 987, 994 and 995 (this plan appends three keys at the end of the last section, after plan 995's `waste_cancel_failed` once it has merged, else after the last existing entry).
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.ts
src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.spec.ts
src/app/pages/public-request/public-request.page.ts
src/app/pages/public-request/public-request.page.spec.ts
src/app/pages/public-request/public-request-status/public-request-status.page.ts
src/app/pages/public-request/public-request-status/public-request-status.page.spec.ts
public/assets/data/dictionary.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is the wording of three failure notices and the button text of three confirms on client pages, plus three appended dictionary keys; no server route, schema, permission, tenancy or storage rule changes, the public pages still need no sign-in and still call the same endpoints, and every confirm still blocks the action until the user answers.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the three confirms reuse `ConfirmModalService.open` with its existing `saveLabel` option (family `feedback`, `docs/brain/component-families.md`) and the notices reuse the existing message service. uses: `undo_changes`, `pb_cancel`, `pb_cancel_booking`, `pb_send_failed`, `fd_link_copied`; new dictionary keys: `copy_failed`, `calendar_add_failed`, `pb_cancel_failed`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- confirm-destructive-action — applies — how: the discard, request-cancel and booking-cancel confirms stay on `ConfirmModalService` and still do nothing on cancel; this plan only gives each its action's name as the button; the two [human] cards press "ביטול" once and see nothing changed.
- loading-and-error-states — exception — why: no screen loads differently and no retry is added; only the wording of three existing failure notices changes
- modal-centered — exception — why: the confirm modal's shell, position and size are not touched; only the text of its confirm button
- modal-scrollable — exception — why: the confirm modal's shell and body are not touched; only the text of its confirm button
- ai-knows-now — exception — why: no model call is added or changed
- deleted-product-keeps-recipe-row — exception — why: nothing is deleted; no recipe or product row is touched
- one-breakpoint-set — exception — why: no stylesheet or media query is touched
- hints-in-tooltips — exception — why: no hint or tooltip is touched
- dropdown-opens-down — exception — why: no dropdown is touched
- unsaved-changes-on-leave — exception — why: no form logic, route or guard changes; the discard confirm keeps its question and its effect, only its button text changes
- empty-state-on-list — exception — why: no list or empty state is touched
- unit-dropdown-add — exception — why: no unit dropdown is touched
- app-list-container — exception — why: no list page is touched
- row-action-icons — exception — why: no list row action is added or moved
- house-keyboard-focus — exception — why: no control gains or loses focus behaviour; the confirm modal keeps its markup
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-tooltip — exception — why: no hint or tooltip is touched
- house-scroll — exception — why: no scroll area is touched
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: no loader is added or changed

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a restaurant owner whose copy of the booking link was blocked by the browser, I want the notice to say the copy failed, so that I do not think my settings were not saved.
- As a guest whose calendar file could not be made, I want the notice to say the calendar add failed, so that I know to write the time down myself.
- As a guest cancelling a request or a booking, I want the dialog's button to say "ביטול הבקשה" or "ביטול ההזמנה" and a failure to say the cancel did not work, so that I know whether I am still booked.
- As an owner discarding my edits, I want the button to say "בטל שינויים", so that I know it is not a save.

## Functional Requirements

### Must Have (P0)
- [ ] Three keys are appended at the end of the last section (`general`) of `public/assets/data/dictionary.json`, in this order, Hebrew exactly: `copy_failed` = "ההעתקה נכשלה, נסו שוב"; `calendar_add_failed` = "ההוספה ליומן נכשלה, נסו שוב"; `pb_cancel_failed` = "הביטול לא הצליח — נסו שוב" (the dash is an em dash with a space each side, as in `pb_send_failed`). The only edit to an existing line is the comma that the old last line needs.
- [ ] `copyLink()` in `frontdesk-settings.page.ts` and in `public-request.page.ts`: the `catch` shows `translate('copy_failed')` (was `save_failed`); the success notice `fd_link_copied` is unchanged.
- [ ] `addToCalendar()` in `public-request.page.ts` and in `public-request-status.page.ts`: the `else` branch shows `translate('calendar_add_failed')` (was `save_failed`).
- [ ] `cancel()` and `cancelBooking()` in `public-request-status.page.ts`: the last `else` branch shows `translate('pb_cancel_failed')` (was `pb_send_failed`); the `ALREADY_DECIDED`, `TOO_LATE` and `NOT_FOUND` branches are unchanged. `confirmArrival()` keeps `pb_send_failed`.
- [ ] Confirm buttons: `this.confirm.open('fd_discard_confirm', { saveLabel: 'undo_changes' })`, `this.confirm.open('pb_cancel_confirm', { saveLabel: 'pb_cancel' })`, `this.confirm.open('pb_cancel_booking_confirm', { saveLabel: 'pb_cancel_booking' })`. No `variant` is added (the confirms keep their look).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen: wording of three notices and the button text of three confirms on existing pages; no page frame, list or section changes.
- RTL: no layout change; all texts are dictionary keys through `translatePipe` / `translate`.
- Hebrew values added: `copy_failed` "ההעתקה נכשלה, נסו שוב", `calendar_add_failed` "ההוספה ליומן נכשלה, נסו שוב", `pb_cancel_failed` "הביטול לא הצליח — נסו שוב". Reused Hebrew: `undo_changes` "בטל שינויים", `pb_cancel` "ביטול הבקשה", `pb_cancel_booking` "ביטול ההזמנה", `fd_link_copied` "הקישור הועתק", `pb_send_failed` "הבקשה לא נשלחה — נסו שוב", `cancel` "ביטול" (the confirm modal's own dismiss button).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Append the three dictionary keys in the order and with the Hebrew of Must Have, after the last entry of the last section (after `waste_cancel_failed` when plan 995 is merged); the page specs that show these notices prove the keys resolve (`pnpm run build` and the three spec runs of Done-when) — `public/assets/data/dictionary.json`
- [x] A2: Front-desk settings — `copyLink()` catch → `copy_failed`; `discard()` passes `{ saveLabel: 'undo_changes' }`; add the spec cases (clipboard stub that refuses and one that accepts, restored after each case; edit with `cmp().patch({ displayName: ... })`, click `[data-testid="discard"]`, check the confirm call, a declined confirm via `confirmOpen.and.resolveTo(false)` keeps `hasRealChanges()` true, an accepted one makes it false) — `src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.ts`, `src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.spec.ts`
- [x] A3: Public request page — `copyLink()` catch → `copy_failed`; `addToCalendar()` else → `calendar_add_failed`; add three spec cases to the `table mode (plan 670)` group using its `tableProfile()` and `toContact()` helpers (the page's `UserMsgService` is the spy object from `TestBed.inject(UserMsgService)`; a booking whose `date` is not a date, e.g. `'not-a-date'`, makes `bookingIcs` return `null`; pick a value the page renders without throwing) — `src/app/pages/public-request/public-request.page.ts`, `src/app/pages/public-request/public-request.page.spec.ts`
- [x] A4: Public request status page — `cancel()` and `cancelBooking()` last `else` → `pb_cancel_failed` and the two `confirm.open` calls get their `saveLabel`; `addToCalendar()` else → `calendar_add_failed`; update the two existing `toHaveBeenCalledWith('pb_cancel_confirm')` / `('pb_cancel_booking_confirm')` expectations to include the options object; add the cases: failed cancel (`{ ok: false, code: 'FAILED' }`) for both, failed arrival confirm still `pb_send_failed`, invalid-date calendar — `src/app/pages/public-request/public-request-status/public-request-status.page.ts`, `src/app/pages/public-request/public-request-status/public-request-status.page.spec.ts`
- [x] A5: Check no wrong key is left — search the three page files for `save_failed` on a copy or calendar path and `pb_send_failed` on a cancel path (`grep -n "save_failed\|pb_send_failed" <the three .ts files>`); the only hits left are the saves in `frontdesk-settings.page.ts` and `confirmArrival`; write the list in Execution Notes — no file

## Technical Considerations
- Dependencies: `ConfirmModalService.open(message, { saveLabel })` is `providedIn: 'root'` and already used with `saveLabel` elsewhere; the public pages inject it as `this.confirm`. Plan 995 changes only the default of a no-label confirm, so passing `saveLabel` here is right with or without it; `Depends-on: 995` keeps the order of the shared dictionary tail and of the notes below.
- The public pages are bare (no header, no sign-in); the dictionary is the same file for them, so the new keys reach the guest like `pb_send_failed` does.
- The `UserMsgService` in the public specs is a plain `jasmine.createSpyObj` registered in `providers`; the new cases read it with `TestBed.inject(UserMsgService)` instead of changing the shared `setup`.
- `navigator.clipboard` is a getter on `Navigator.prototype`; a spec stubs it with `Object.defineProperty(navigator, 'clipboard', { value, configurable: true })` and deletes the own property afterwards so other specs see the real one.
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query Done-when item present; no `any`, single quotes, no semicolons in `.ts`; Hebrew only through dictionary keys; no new `.c-*` class; three dictionary keys appended only.

## Out of Scope
- Everything plan 995 fixes (the shared confirm default, the interceptor's refused delete, metadata removes, daily-prep, waste, platform dashboard, invoices-list, onboarding) and plan 986 (the dashboard performance card, `moduleGuard`).
- The saves in `frontdesk-settings.page.ts` (`create`, `setConfirmMode`, `toggleStatus`, `chooseLevel`, `save`) that say `save_failed` — they are saves, so the word is right.
- Making the cancel confirms red (`variant: 'danger'`), and the dismiss button's "ביטול" sitting beside "ביטול הבקשה": not asked, left as is.
- A shared helper for failure notices, and the proposed default `message-matches-action` (plan 995 carries the proposal; it is turned on after 995, 997 and 986 are merged).

## Critical Questions
- Q: The confirm shows the dismiss button "ביטול" beside the confirm button "ביטול הבקשה" — two buttons that both start with "ביטול". Use a longer "yes" wording (as `bk_cancel_yes` "כן, לבטל את ההזמנה" does for the owner's booking sheet)? A: decided by Planner (recommended): no — keep the existing keys `pb_cancel` and `pb_cancel_booking`, the same words as the page's own buttons the guest just pressed, and the modal's dismiss label is the same on every confirm in the app; the card reads the dialog once.
- Q: Should the cancel confirms be red (`variant: 'danger'`)? A: decided by Planner (recommended): no — not asked, and the guest's cancel is reversible by sending a new request; a `behaviour:` decision logs it.
- Q: Do the failure keys stay public-page-only? A: decided by Planner (recommended): no — `copy_failed` and `calendar_add_failed` are generic keys, so the next copy or calendar notice can use them.

## Execution Notes
- behaviour (Planner, 2026-12-23, recommended answers; the Human grades them): the three new keys go at the end of `general` like 995's; the cancel dialogs keep the existing `pb_cancel` / `pb_cancel_booking` confirm keys even though the dismiss button also starts with "ביטול".
- Source of the 9 call sites: plan 995's Out of Scope and `995-message-audit.md` (rows M6, M7, M8 and C3 of these three files). The three files held no other plan's open work when this was written: plans 931 and 932 are merged on main (`b4dc8889` merged 932) though their plan files still say `draft`.
- behaviour: the three confirms get their action as the button (`undo_changes`, `pb_cancel`, `pb_cancel_booking`) and stay in the default (not red) variant — reverse: drop the `saveLabel` option from the three calls.
- behaviour: copy, calendar and cancel failures get their own generic keys (`copy_failed`, `calendar_add_failed`, `pb_cancel_failed`) instead of the save or send text.
- behaviour: `confirmArrival`'s failure keeps `pb_send_failed` — it is a real send.
- size: 3 source files, 3 spec files, 1 dictionary file.
- Overlap: only plan 995 (this one depends on it) and the append-only `dictionary.json` tail shared with 987, 994 and 995; no draft in 984–996 writes the six page files.
- cause note: Caused-by unknown — the wrong words come from the pages' first versions (plans 555, 670, 553).
- Not run here: the specs and the build (this is a draft); the plan checks (`--arch --reuse --adopt --defaults --deps`, name similarity) were run on the draft.
- build (orch-builder): `ng test --include=` the three page specs → TOTAL: 101 SUCCESS.
- build: the other Angular specs that `builder-tests.mjs` lists → TOTAL: 350 SUCCESS; its 10 `server/test` files with `vitest run` → 319 passed; `node --test scripts/test/style-708.test.mjs` and `style-888.test.mjs` → pass.
- A5: `save_failed` / `pb_send_failed` left in the three .ts files: `frontdesk-settings.page.ts` lines 284, 309, 353, 386, 480 (all saves) and `public-request-status.page.ts` line 154 (`confirmArrival`). None on a copy, calendar or cancel path.
