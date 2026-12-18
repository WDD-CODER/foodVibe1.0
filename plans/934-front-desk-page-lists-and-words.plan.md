# Plan 934 — The front-desk page works the moment it is on: event types are there, every word is Hebrew, past dates are refused, the guest sees hours and phone

Status: draft
Track: fix
Depends-on: 922, 931, 954
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-13 (findings F-046, F-021, F-023, F-035)

## Problem Statement

A client's front-desk page (the page a guest opens at `/book/<slug>`) has four small breaks that share one cause: the page and its request card show what the stored profile holds, with no step that makes it readable.

- A catering page asks the required question "סוג האירוע" but its list has no options, so a guest cannot send a wedding request until the owner types the types.
  ([F-046](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-046.md))
- The guest page shows `fd_opt_yes` and `fd_opt_no` in the "יש מטבח במקום?" list; the owner's request card, the client note, the event note and the requests CSV carry `fd_q_kitchen_on_site: fd_opt_yes`.
  ([F-021](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-021.md))
- A stranger can send a request for yesterday, and the time the owner types in "עריכה לפני אישור" is lost: the new event has an empty start time.
  ([F-023](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-023.md))
- The guest page shows the street but not the opening hours or the phone the server already sends; the cancel-booking box answers "ביטול" and "שמור" the wrong way round for a reader.
  ([F-035](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-035.md))

Code today: `shared/schemas/front-desk-templates.ts` stores `q('event_type', 'fd_q_event_type', 'choice', true, [])` for a catering profile, and a profile keeps what its template gave at creation. `public-request.page.ts` builds the choice list with `label: o` (the key itself) and `[translateLabels]="false"`. `request-card.component.html` prints `answer.label` and `answer.value` as stored. `server/routes/requests.js` `answersSummary` writes `${a.label}: ${a.value}` into the event note, and `eventOutcome` does not pass the wanted time to `buildNewEventDoc`. `server/routes/public.js` validates the answers but never the date. `bookings.page.ts` `setStatus('cancelled')` opens `confirmModal.open('bk_cancel_confirm')` with the default buttons.

## Goals & Success Criteria

Goal: a new front-desk page can take a wedding request at once, every question and answer reads in Hebrew on the guest page and for the owner, a past date cannot be sent, the time the owner approves lands on the event, and the guest sees the hours and phone.

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/front-desk-profile.test.js`, `server/test/public-router.test.js`, `server/test/public-requests.test.js`, `server/test/requests-approve.test.js` and `server/test/fixed-text.test.js`). It reproduces the findings: the public view of a catering profile whose stored `event_type` options are `[]` lists the seven default types (חתונה, בר/בת מצווה, ברית, מסיבה, עסקי, כנסים, פרטי) and a request with the answer "חתונה" is stored (201), while a profile whose owner typed her own two options lists only those two (F-046); a request for `2026-12-14` sent on 2026-12-15 returns 400 `PAST_DATE` and writes nothing, a request for today at a time already passed does the same, and a request for tomorrow is stored (F-023); a request answered `fd_q_kitchen_on_site` = `fd_opt_yes` approved into an event writes the note line "יש מטבח במקום?: כן" (not `fd_q_kitchen_on_site: fd_opt_yes`), and a request edited to date 2027-01-14 time 19:00 and approved makes an event with `eventDate` 2027-01-14 and `startTime` 19:00 (F-021, F-023); `fixedText`'s new fallback returns the key itself for a key the dictionary does not have and the Hebrew text for one it has.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/public-request/public-request.page.spec.ts --include=src/app/pages/requests/components/request-card/request-card.component.spec.ts --include=src/app/pages/frontdesk/frontdesk-settings/components/data-export-card/data-export-card.component.spec.ts --include=src/app/pages/frontdesk/frontdesk-settings/components/request-kind-card/request-kind-card.component.spec.ts --include=src/app/pages/bookings/bookings.page.spec.ts` passes. It reproduces: the guest page's "יש מטבח במקום?" list reads "כן" and "לא" and sends the value `fd_opt_yes`; a date before today shows "התאריך הזה כבר עבר — בחרו תאריך עתידי" and "המשך" does not go on; a profile with phone 04-8123456 and hours "א-ה 12:00–23:00", "ו 12:00–16:00" shows both on the guest page; the request card reads "יש מטבח במקום?" and "כן"; the requests CSV "תשובות" column reads "סגנון הגשה: בופה | העדפות ומגבלות תזונה: …"; the settings card of a catering profile with an empty list shows the default types as a hint and does not block saving; pressing "ביטול" on a booking opens the box "לבטל את ההזמנה?" whose confirm button reads "כן, לבטל את ההזמנה".
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/book/<slug>` of a catering page that was switched on and never edited · signed out, choose "אירוע", open "סוג האירוע" · the list shows חתונה, בר/בת מצווה, ברית … and "שדה חובה" is gone once one is picked.
- [human] `/book/<slug>` of a private-chef page · open "יש מטבח במקום?" · the two options read "כן" and "לא", and the page shows the street, the opening hours and the phone under the name.
- [human] `/bookings` · press "ביטול" on a confirmed booking · the box asks "לבטל את ההזמנה?" and its buttons read "ביטול" (keep it) and "כן, לבטל את ההזמנה".

Proved later by (Phase 3, run by the loop, not the builder): the kept scripts ct-d04 (F-046, F-021, F-023 catering) and pc-d04 (F-021, F-023 private chef). New check row F-035: Front desk settings > type phone 04-8123456 and hours א-ה 12:00–23:00, ו 12:00–16:00 > save > signed out open the guest page of the restaurant → expected the page shows "04-8123456" and "א-ה 12:00–23:00" under the name; then Bookings > press "ביטול" on a confirmed booking → expected the confirm button reads "כן, לבטל את ההזמנה".

## Execution Mode
- Parallel: no — plans 931, 954 and 922 change the same public page, route, bookings page and export card; run them in that order first.
- Concurrent plans: none.
- Isolated DB: no
- No stored-data change (not a hold): the default event types are a code fallback read when a stored list is empty, so profiles that already exist (stored with `options: []`) are fixed at once without a migration; a profile whose owner typed options keeps them. Writing the types into every stored profile would be a data change and is not done.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/front-desk-templates.ts
server/utils/public-profile.js
server/utils/fixed-text.js
server/routes/public.js
server/routes/requests.js
server/test/front-desk-profile.test.js
server/test/public-router.test.js
server/test/public-requests.test.js
server/test/requests-approve.test.js
server/test/fixed-text.test.js
src/app/pages/public-request/public-request.page.ts
src/app/pages/public-request/public-request.page.html
src/app/pages/public-request/public-request.page.spec.ts
src/app/pages/requests/components/request-card/request-card.component.ts
src/app/pages/requests/components/request-card/request-card.component.html
src/app/pages/requests/components/request-card/request-card.component.spec.ts
src/app/pages/requests/components/new-request-dialog/new-request-dialog.component.ts
src/app/pages/frontdesk/frontdesk-settings/components/data-export-card/data-export-card.component.ts
src/app/pages/frontdesk/frontdesk-settings/components/data-export-card/data-export-card.component.spec.ts
src/app/pages/frontdesk/frontdesk-settings/components/request-kind-card/request-kind-card.component.ts
src/app/pages/frontdesk/frontdesk-settings/components/request-kind-card/request-kind-card.component.html
src/app/pages/frontdesk/frontdesk-settings/components/request-kind-card/request-kind-card.component.spec.ts
src/app/pages/bookings/bookings.page.ts
src/app/pages/bookings/bookings.page.spec.ts
server/test/frontdesk-guardrails.test.js
server/test/frontdesk-one-run.test.js
server/test/frontdesk-tables.test.js
server/test/frontdesk-turn.test.js
src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the public door still writes only through `server/routes/public.js`; the new date check only refuses a request earlier, it adds no write and no read of another business.
- INV-2: preserves — no query changes; the business still comes from the slug and the member's session.
- INV-4: preserves — no schema field is added; the stored profile and request shapes are unchanged (the default types are read, never written) and the event the approve route builds already allows `startTime` in `menu-event.schema.ts`.
- INV-7: preserves — table assignment, holds and availability in `public.js` and `requests.js` are untouched; the past-date refusal runs before any table logic and decides nothing about tables.
- INV-5: preserves — the default event types are plain words used as the answer; no taxonomy term is written, and a type the business has as a term keeps its coefficient through the existing name match.

## Reuse Check

- none — two small exports are added to the existing `front-desk-templates` module (`DEFAULT_EVENT_TYPES`, `choiceOptionsOf`) and one function to the existing `server/utils/fixed-text.js`; no new component, pipe, service, util file or `.c-*` class.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- confirm-destructive-action — applies — how: cancelling a booking keeps its confirm box; only the confirm button gets a plain label ("כן, לבטל את ההזמנה") so the two buttons cannot be mixed up.
- disabled-explains-why — applies — how: when "המשך" is held back by a past date the date field shows the reason "התאריך הזה כבר עבר — בחרו תאריך עתידי" in its error line, not a dead button.
- ai-knows-now — exception — why: this plan makes no AI request
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a caterer, I want my page to take a wedding request the day I switch it on, so that I do not lose the first guest.
- As a guest, I want the form in plain Hebrew with the hours and phone in view, so that I know I am in the right place.
- As an owner, I want the request, the client note and the event note to read the way the guest answered, so that I do not decode keys.
- As an owner, I want the time I approve to land on the event, so that I do not type it twice.

## Functional Requirements

### Must Have (P0)
- [ ] `choiceOptionsOf(question)` returns the stored options of a choice question; when the question key is `event_type` and the stored list is empty it returns `DEFAULT_EVENT_TYPES`. The public view, the answer check of `POST /:slug/requests`, the owner's new-request dialog and the settings card read options through it.
- [ ] The guest form shows each choice option through the dictionary (`fd_opt_yes` → "כן"), sends the key as the value, and a word that is not in the dictionary (a default event type, an owner's own option) is shown as typed.
- [ ] The request card, the requests CSV, and the first note of an event made from a request show each answer as "<question in Hebrew>: <answer in Hebrew>"; a text the dictionary does not know shows as stored. Stored answers are not changed.
- [ ] `POST /:slug/requests` answers 400 `PAST_DATE` for a requested date earlier than today in Israel, or today with a time that has passed; the guest form shows the same rule before sending. A request inside the notice period is still accepted (the existing "too soon" note and the owner's verdict stay).
- [ ] Approving a request whose wanted time is set puts it on the event as `startTime`.
- [ ] The guest page lists the profile's opening hours (one line per stored row) and the phone as a call link, under the street.
- [ ] The booking-cancel confirm button reads "כן, לבטל את ההזמנה".

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no page gains or loses a section; the guest page gets two lines under the existing street line, the rest are texts.
- New keys in `public/assets/data/dictionary.json` (append, `general`): `pb_date_past`: "התאריך הזה כבר עבר — בחרו תאריך עתידי"; `pb_hours`: "שעות פעילות"; `pb_call`: "התקשרו אלינו"; `bk_cancel_yes`: "כן, לבטל את ההזמנה"; `fd_q_options_default`: "אם לא תוסיפו אפשרויות, האורחים יראו: {list}".
- The guest page lines: street (existing), then "שעות פעילות" with one line per hours row (`row.days` + space + `row.time`), then the phone as a link with the phone icon (the same call link the "unavailable" state uses).
- The settings card hint appears under the options box of `event_type` only while the list is empty.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Give an empty event-type list its default words in one shared place — `DEFAULT_EVENT_TYPES` (חתונה, בר/בת מצווה, ברית, מסיבה, עסקי, כנסים, פרטי) and `choiceOptionsOf(question)`; unit cases in the profile test — `shared/schemas/front-desk-templates.ts`, `server/test/front-desk-profile.test.js`
- [x] A2: Let a guest's wedding request through on a page that never had its types typed — the public view and the answer check read options through `choiceOptionsOf`; tests for an empty list, an owner's own list and a request with "חתונה" — `server/utils/public-profile.js`, `server/routes/public.js`, `server/test/public-router.test.js`, `server/test/public-requests.test.js`
- [x] A3: Refuse a request for a day that has passed — in `POST /:slug/requests`, 400 `PAST_DATE` when the date is before today in Israel, or today with a time already passed (`jerusalemDateTime` from `@schemas/front-desk/local-time`); tests for yesterday, a passed time today and tomorrow — `server/routes/public.js`, `server/test/public-requests.test.js`
- [x] A4: Put the approved time and Hebrew answers on the event — `eventOutcome` passes `startTime: wanted.time` when set; `answersSummary` reads each label and value through a new `textOrKey(key)` of `fixed-text.js` (the dictionary text, else the stored text); tests with the F-021 and F-023 numbers — `server/routes/requests.js`, `server/utils/fixed-text.js`, `server/test/requests-approve.test.js`, `server/test/fixed-text.test.js`
- [x] A5: Show the guest form in Hebrew and refuse a past date before sending — option labels through the translation service, `pb_date_past` error on the date field and "המשך" held back; spec — `src/app/pages/public-request/public-request.page.ts`, `src/app/pages/public-request/public-request.page.html`, `src/app/pages/public-request/public-request.page.spec.ts`
- [x] A6: Show the opening hours and the phone on the guest page — hours lines and the call link under the street line; spec with phone 04-8123456 and the two hours rows — same three files as A5
- [x] A7: Read every answer in Hebrew for the owner — request card (label and value), requests CSV "תשובות" column, owner's new-request dialog option labels and event-type options through `choiceOptionsOf`; specs — `src/app/pages/requests/components/request-card/request-card.component.ts`, `src/app/pages/requests/components/request-card/request-card.component.html`, `src/app/pages/requests/components/request-card/request-card.component.spec.ts`, `src/app/pages/requests/components/new-request-dialog/new-request-dialog.component.ts`, `src/app/pages/frontdesk/frontdesk-settings/components/data-export-card/data-export-card.component.ts`, `src/app/pages/frontdesk/frontdesk-settings/components/data-export-card/data-export-card.component.spec.ts`
- [x] A8: Tell the owner what the guest will see when her event-type list is empty — `choiceNeedsOptions` is false for a question with default options, and a hint `fd_q_options_default` lists them; spec — `src/app/pages/frontdesk/frontdesk-settings/components/request-kind-card/request-kind-card.component.ts`, `src/app/pages/frontdesk/frontdesk-settings/components/request-kind-card/request-kind-card.component.html`, `src/app/pages/frontdesk/frontdesk-settings/components/request-kind-card/request-kind-card.component.spec.ts`
- [x] A9: Make the cancel-booking box say what its button does — `confirmModal.open('bk_cancel_confirm', { saveLabel: 'bk_cancel_yes', variant: 'danger' })`; spec — `src/app/pages/bookings/bookings.page.ts`, `src/app/pages/bookings/bookings.page.spec.ts`
- [x] A10: Add the new texts — the five keys named in UI/UX Notes, appended — `public/assets/data/dictionary.json`

## Technical Considerations
- Dependencies: `jerusalemDateTime` / `jerusalemEpoch` (`shared/schemas/front-desk/local-time.ts`), `ConfirmModalService` option `saveLabel` (exists), `TranslationService.translate` (returns the key when the dictionary has none), `server/generated/schemas/*` is rebuilt from `shared/` by the server test run.
- New files needed: none.
- Model changes: none (`startTime` already exists on the event schema).
- Backend / API: `POST /api/v1/public/:slug/requests` gains one 400 code `PAST_DATE`; `GET /api/v1/public/:slug` lists default options for an empty `event_type`.
- Auth and validation: the date check is server-side; the form check is only a hint.
- Security surface: the public door answers one more 400; nothing new is read or written.
- Data / migration: none (see Execution Mode).
- Project checks: dictionary keys named, log-query item, no breadcrumbs file (no file is added).

## Out of Scope
- The raw `buffet_familycc` serving-style term of the starter catalog and the buffet multiplier (F-021's catalog part, F-045 — plan 915).
- The owner's own "פנייה חדשה" dialog on the event list accepting a past date (an owner may log an event that already happened).
- Linking the hall the guest typed to a venue, and the 14-day notice wording of the catering rules.
- The owner's switch for the front-desk page (plan 932) and a guest who writes words with the request (plan 931).

## Critical Questions
- Q: Fill the default types into every stored profile, or read them in code? A: decided by Planner (recommended): in code — existing profiles hold `options: []` and a migration would touch every business; the code fallback fixes old and new pages alike and an owner's own list always wins.
- Q: Which words are the default event types? A: decided by Planner (recommended): חתונה, בר/בת מצווה, ברית, מסיבה, עסקי, כנסים, פרטי — the five the starter event-type terms already use plus ברית and בר/בת מצווה; the word itself is the answer, so it matches a term of the same name.
- Q: Block a request that is inside the notice period? A: decided by Planner (recommended): no — only a day that has passed is refused; the existing note and the owner's red verdict handle "too soon".
- Q: Change the stored answer keys? A: decided by Planner (recommended): no — keys stay stored (so a later translation change updates old requests) and are translated when shown.

## Execution Notes
- behaviour: an empty `event_type` list shows seven default words on the guest page and in the owner's dialog; the owner's settings box stays empty and shows a hint.
- behaviour: a past date is refused for guests only (server `PAST_DATE` and the form); inside the notice period a request is still accepted.
- behaviour: a text the dictionary does not know (an owner's own option) is shown as typed, never as an error.
- behaviour: the approved time is copied to the event's `startTime` only when the request has one.
- behaviour: the cancel-booking box keeps the generic "ביטול" button and gets a plain confirm label rather than a new button pair.
- size: 24 scope files (11 code, 10 specs and server tests, the dictionary and 2 server utils) — over the usual 8 because four findings share one cause (stored words reach the screens unread); no spare number to split.
- open plans sharing files: draft plans 931 (public page and route), 954 (bookings page, `inbound.js`), 922 (data-export card) and 932 (settings page); run 922, 931 and 954 before this one.
- evidence: server — `pnpm --dir server exec vitest run` on front-desk-profile, public-router, requests-approve, fixed-text, public-availability, frontdesk-suggested → passed; public-requests.test.js → 29 passed (after giving the past-date cases their own slug).
- evidence: `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=…` (the five plan specs, frontdesk-settings.page, requests.page) → TOTAL: 107 SUCCESS.
- evidence: `pnpm run build` → Application bundle generation complete.
- note: `choiceNeedsOptions` needed no change: `event_type` fills a request field, so it never blocked saving; A8 adds the hint only.
- note: the owner's new-request dialog keeps storing the translated word it stored before; only its option source changed.

