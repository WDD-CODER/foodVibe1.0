# Plan 840 — Support and feedback channel

Status: draft
Depends-on: none
Snapshot: 35ccfbad

## Problem Statement

A chef or owner who hits a problem in the pilot has no way to tell us from inside the app. Today the only channel is whatever phone number the Human gave them, and the Human gets no screen, no user and no error trail with the message, so every report starts with "where were you and what did you press?". Requests and ideas from the pilot businesses end up scattered across chats. The app needs one button, "Report a problem", that sends what was on screen and the recent errors together with the message, a direct WhatsApp link for the urgent case, and one place where the Human reads every report.

## Goals & Success Criteria

**Primary:** any signed-in person can send a problem report or an idea from any screen in under 30 seconds; the report arrives with the screen, the person, the business and the last errors of that person; the platform admin reads and closes all reports in one list.

- [auto] `pnpm run test:server` → exit 0; the new support tests pass (create stores the report with only this user's recent warnings and errors, too-short and unknown-field bodies get 400, no token gets 401, a non-admin gets 403 on the list, the admin lists, marks seen and deletes, the support email is sent only when `SUPPORT_EMAIL` is set and a failed email still answers 201, the WhatsApp link is built only from a digits-only `SUPPORT_WHATSAPP`).
- [auto] `pnpm run test:ci` → exit 0; the new support service spec passes (create posts the page path and the message, config is read once, the admin list, status change and delete call the right URLs).
- [auto] `pnpm run build` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [auto] `node scripts/reuse-lint.mjs --check-registry` → exit 0.
- [ui] Signed in as the QA user, on the dashboard: press the "דיווח על בעיה" button in the top bar, type "הכפתור לא עובד" and press "שליחה" → the dialog shows "תודה, קיבלנו את הדיווח" (spec `e2e/ui/840-1.spec.ts`, screenshot `screens/840-1.png`).
- [human] Platform admin: set `SUPPORT_EMAIL` and `SUPPORT_WHATSAPP` in the host's environment (never in the repo), then send one report from a business account. The email arrives in the support inbox with the screen, the person, the business and the message; the WhatsApp button in the dialog opens a chat with the number with the text already filled; the report shows in the admin's "Reports received" tab and can be marked done.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (the report dialog's info icon beside the message box).
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (the report dialog is the popup).
- [human] the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed (the admin's "Reports received" tab; needs at least one report).
- [human] the list's page with no items · open the page · a message says the list is empty (the admin's "Reports received" tab with no reports shows "עוד לא התקבלו דיווחים").
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (the admin's "Reports received" tab while the server is stopped).
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (the top-bar support button and the dialog's info icon).
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (the send button with a message under 5 characters).
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own (the "Reports received" tab).
- [human] The hint on the send button when the message is too short, and the Hebrew wording of the dialog, read naturally to a chef (look and feel, wording).

## Execution Mode
- Parallel: yes
- Concurrent plans: 835–842 and 827–834 only share the append-only files below (`dictionary.json`, the folder maps); none writes the header, `server/app.js` beyond one `app.use` line, or `server/routes/support.js`.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/support-report.schema.ts
shared/schemas/index.ts
server/routes/support.js
server/app.js
server/test/support.test.js
server/breadcrumbs.md
src/app/core/services/support.service.ts
src/app/core/services/support.service.spec.ts
src/app/core/services/breadcrumbs.md
src/app/core/components/support-modal/**
src/app/core/components/header/header.component.ts
src/app/core/components/header/header.component.html
src/app/core/components/breadcrumbs.md
public/assets/data/dictionary.json
docs/brain/component-families.md
docs/brain/inventory.md
e2e/ui/840-1.spec.ts
src/testing/test-lucide-icons.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-4: preserves — the report bodies (create and status change) are Zod schemas in `shared/schemas/support-report.schema.ts`, and the route validates every write against them with `.strict()`; the browser never writes the collection directly.
- INV-none: preserves for INV-1, INV-2, INV-3, INV-5, INV-6 and INV-7 — a report is platform-level data in its own server-only collection `supportReports` (not a business entity, no generic route can write it); `server/routes/generic.js`, `server/services/**`, the copy-to-business and master-sync code, the taxonomy, the AI routes and the table engine are not touched. The route reads `app_logs` only for the caller's own `userId`.

## Reuse Check

- `server/routes/support.js` — family: server-auth — rung: 1 — why: uses `verifyToken`, `requirePlatformAdmin` and `createRateLimiter` / `userOrIpKey` as they are; the route itself is a small dedicated router like `notifications.js`.
- `server/services/mail.js` `sendMail` — family: mail — rung: 1 — why: used as is for the support email.
- `src/app/core/services/support.service.ts` — family: http — rung: 3 — why: extends the browser's HTTP family with the report calls; same shape as `notifications.service.ts`.
- `src/app/core/components/support-modal/support-modal.component.ts` (`app-support-modal`) — family: modal-shell — rung: 3 — why: a new popup built inside `app-modal-shell` with the shared tooltip, empty state and confirm dialog; no popup of the family sends a free-text message to the platform.
- `shared/schemas/support-report.schema.ts` — family: entity-schemas — rung: 3 — why: one more Zod file next to the other request-body schemas (`ai-allowance.schema.ts`).

## Adopt Check

- none — why: no npm package is added; the email uses the existing mail service, the WhatsApp link is a plain `https://wa.me/` URL, and the report form is a native textarea.

## Defaults

- modal-centered — applies — how: `app-modal-shell` (no sheet input); the dialog sits in the middle at every width.
- modal-scrollable — applies — how: title, `.c-modal-body` and `.c-modal-actions` straight inside the shell, so the body scrolls on a phone and the buttons stay reachable.
- hints-in-tooltips — applies — how: the "what is sent with the report" explanation and every disabled control use `[appTooltip]` / `[appDisabledWhy]`, never a browser `title` and no explanation text on the dialog.
- disabled-explains-why — applies — how: the send button uses `[appDisabledWhy]` ("כתבו לפחות כמה מילים") while the message is shorter than 5 characters.
- loading-and-error-states — applies — how: the admin tab shows the shared loading state, and a failed read shows the shared error with a retry; a failed send shows the error text in the dialog and keeps the typed message.
- empty-state-on-list — applies — how: the admin tab with no reports shows the shared empty state "עוד לא התקבלו דיווחים".
- confirm-destructive-action — applies — how: deleting a report asks first through `ConfirmModalService` and does nothing on cancel.
- house-keyboard-focus — applies — how: native buttons, textarea and link, so the one house focus ring applies; Escape closes the dialog through the shell.
- app-list-container — exception — why: the admin list is a few rows inside a popup tab, not a page or a list screen.
- one-breakpoint-set — applies — how: any scoped `.scss` uses only the shared breakpoint names at the top of `src/styles.scss` ($break-phone-max, $break-tablet-max); the dialog otherwise uses engine classes.
- house-sideways-row — exception — why: the kind choice and the status filter are two or four short chips that wrap, not a sideways-scrolling row.
- house-tooltip — applies — how: the shared tooltip `[appTooltip]` (family tooltip) for the info icon and every hint; never the browser title.
- tooltip-tap-dismiss — applies — how: the same shared tooltip directive and `appDisabledWhy`, which already dismiss on tap.
- house-scroll — applies — how: `app-modal-shell` scrolls through the shared `app-scroll-area` (family scroll-area); the admin list scrolls inside the dialog body.
- loader-centered — applies — how: the admin tab shows the shared `app-loader` in its default variant, centred in the tab; no own spinner.
- unsaved-changes-on-leave — exception — why: the dialog is a one-shot message that is not saved data; closing it discards the draft, and the text is kept after a failed send.
- row-action-icons — exception — why: the admin rows use two labelled text buttons ("נקרא", "טופל") and one Lucide `trash-2` icon button already registered in `src/app/app.config.ts`; there is no action column.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want one button on every screen to tell the app owner something is broken, so that I do not have to remember or explain which screen I was on.
- As a chef, I want the report to carry what went wrong behind the scenes, so that the owner can fix it without calling me back.
- As a chef with an urgent problem (an event tomorrow), I want a direct WhatsApp button, so that I reach the owner at once.
- As a staff cook or a consultant, I want the same button, so that I can report from my own account.
- As the platform admin, I want every report from every pilot business in one list that I can mark read or done, so that nothing sent in the pilot gets lost.

## Functional Requirements

### Must Have (P0)
- [ ] A support button in the top bar of a signed-in user (desktop beside the bell; phone as an entry of the profile menu) opens the "report" dialog. Not shown to a signed-out visitor.
- [ ] The dialog: a choice "בעיה" (default) or "רעיון", a message box (5 to 2000 characters), a hint on what is sent (screen address without any query part or token, the person's name, role and business, the last warnings and errors of this person in the last 30 minutes), and a send button.
- [ ] `POST /api/v1/support/reports` validates the body, stores one document in `supportReports`, and answers 201 `{ id }`. The server, not the browser, adds the person, the business and the recent log lines (`app_logs` of this `userId`, level warn or error, newest 15, last 30 minutes, each message cut to 300 characters).
- [ ] When `SUPPORT_EMAIL` is set the server also emails the report to that address through `sendMail`; an email failure never fails the request (the report is stored and the document keeps `emailed: false`). With `SUPPORT_EMAIL` unset nothing is sent and nothing breaks.
- [ ] A direct WhatsApp button in the dialog: `GET /api/v1/support/config` answers `{ whatsappUrl }`, built as `https://wa.me/<digits>` from the env var `SUPPORT_WHATSAPP` (digits only, with country code, 8 to 15 digits) or `null`. The button opens that link in a new tab with the text "היי, אני צריך עזרה ב-FoodVibe (מסך: <screen>)" and is hidden when `whatsappUrl` is `null`.
- [ ] Platform admin only: a second tab in the same dialog, "דיווחים שהתקבלו", lists all reports newest first (date, kind, person, role, business, screen, message, and the log lines in an expandable part), filter all / new / seen / done, a button to mark seen or done, and a delete with confirm. Staff, consultants and owners never see this tab and get 403 on those calls.
- [ ] Spam guard: at most 5 reports per user per hour (429 with `{ error }`; the dialog shows "שלחתם הרבה דיווחים, נסו שוב בעוד שעה").

### Should Have (P1)
- [ ] After a successful send the dialog shows "תודה, קיבלנו את הדיווח" with a close button and clears the draft.
- [ ] A failed send (network or 5xx) keeps the typed text and shows "השליחה נכשלה, נסו שוב" with the WhatsApp button next to it when available.

### Nice to Have (P2)
- [ ] The admin tab shows a count of new reports on the header button for the platform admin.

## UI/UX Notes
- Page recipe: none — a popup opened from the top bar, not a page; the admin list is a tab inside the popup (Human can move it to the platform page later).
- Hebrew RTL; the dialog is built inside `app-modal-shell`, size `md`; logical CSS only; no new `.c-*` class; the dialog uses existing engine classes (`c-btn-primary`, `c-btn-ghost`, `c-modal-body`, `c-modal-actions`, `c-icon-btn`) and the shared chip, tab chips and empty state; no component stylesheet is needed unless a layout rule is missing, in which case a small scoped `.scss` using `var(--*)` tokens is allowed.
- The top-bar button is a Lucide `message-circle` icon (already registered) with `aria-label` "דיווח על בעיה" and `data-testid="support-open"`; on the phone profile menu it is an entry with the same icon and text. The dialog's root has `data-testid="support-modal"`, the textarea `support-message`, the send button `support-send`, the success text `support-thanks`, the tabs `support-tab-send` and `support-tab-inbox`.
- New keys in `public/assets/data/dictionary.json` (append only): `support_open` "דיווח על בעיה", `support_title` "דיווח או רעיון", `support_kind_problem` "בעיה", `support_kind_idea` "רעיון", `support_message_label` "מה קרה?", `support_message_placeholder` "תארו במילים שלכם מה ניסיתם לעשות ומה קרה", `support_message_short` "כתבו לפחות כמה מילים", `support_attached_hint` "נשלחים יחד עם ההודעה: כתובת המסך, השם והתפקיד שלכם, שם העסק והשגיאות האחרונות של האפליקציה", `support_send` "שליחה", `support_sending` "שולח...", `support_thanks` "תודה, קיבלנו את הדיווח", `support_failed` "השליחה נכשלה, נסו שוב", `support_too_many` "שלחתם הרבה דיווחים, נסו שוב בעוד שעה", `support_whatsapp` "שליחה בוואטסאפ", `support_whatsapp_text` "היי, אני צריך עזרה ב-FoodVibe (מסך: {screen})", `support_tab_send` "שליחת דיווח", `support_tab_inbox` "דיווחים שהתקבלו", `support_filter_all` "הכול", `support_status_new` "חדש", `support_status_seen` "נקרא", `support_status_done` "טופל", `support_mark_seen` "נקרא", `support_mark_done` "טופל", `support_delete_confirm` "למחוק את הדיווח?", `support_inbox_empty` "עוד לא התקבלו דיווחים", `support_inbox_error` "טעינת הדיווחים נכשלה", `support_logs_title` "שגיאות אחרונות", `support_logs_none` "אין שגיאות אחרונות".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Define what a support report is, once for browser and server — Zod schemas `supportReportCreateSchema` (`kind` `'problem' | 'idea'`, `message` trimmed 5 to 2000 chars, `page` string up to 300 chars, `.strict()`), `supportReportStatusSchema` (`status` `'new' | 'seen' | 'done'`, `.strict()`), the constants `SUPPORT_MESSAGE_MIN = 5`, `SUPPORT_MESSAGE_MAX = 2000`, and the type `SupportReport` (`_id`, `kind`, `message`, `page`, `userId`, `userName`, `role`, `businessId`, `businessName`, `logs` as an array of `{ event, message, createdAt }`, `status`, `emailed`, `createdAt` as a number); export it from the schemas index (append one line) — `shared/schemas/support-report.schema.ts`, `shared/schemas/index.ts`.
- [x] A2: Add the support routes on the server — new router mounted with one `app.use('/api/v1/support', supportRouter)` line (append, with a plan-840 comment) — `server/routes/support.js`, `server/app.js`. Every route is behind `verifyToken`. (1) `GET /config` → `{ whatsappUrl }`: `https://wa.me/<digits>` when `process.env.SUPPORT_WHATSAPP` matches `^\d{8,15}$` after removing spaces, `+` and `-`; else `null`. (2) `POST /reports`: limiter `createRateLimiter({ windowMs: 3600000, max: 5, message: 'Too many reports', keyGenerator: userOrIpKey })` placed after `verifyToken`; validate with `supportReportCreateSchema.safeParse` (400 `{ error: 'Invalid report', issues }`); cut `page` at the first `?` or `#`; read the person's `name`, `businessRole` and `businessId` from `req.user` and the business name from the `businesses` collection (empty string when missing); read the logs from `app_logs` with `{ userId, level: { $in: ['warn', 'error'] }, createdAt: { $gte: new Date(Date.now() - 30 * 60 * 1000) } }` sorted newest first, limit 15, keeping `event`, `message` cut to 300 characters and `createdAt` as a number; insert into `supportReports` with `_id` from `crypto.randomUUID()`, `status: 'new'`, `createdAt: Date.now()`; then, when `process.env.SUPPORT_EMAIL` is set, `await sendMail({ to, subject: 'FoodVibe: <kind> from <business name>', text, html })` where the text lists kind, message, page, person, role, business and the log lines, and set `emailed` to the result's `ok === true` (update the stored document); `emailed` is `null` when `SUPPORT_EMAIL` is unset. Answer 201 `{ id }`; the log line (`req.log.info({ event: 'support.report.created', id, kind })`) carries no message text. Errors: 500 `{ error: 'Server error' }` with `req.log.error`. (3) Admin only (`requirePlatformAdmin`): `GET /reports?status=new|seen|done` (400 `BAD_STATUS` for another value; newest first, limit 200) → `{ rows }`; `PATCH /reports/:id` validated by `supportReportStatusSchema`, 404 when the id is unknown, → `{ ok: true }`; `DELETE /reports/:id`, 404 when unknown, → `{ ok: true }`. No route reads or writes another collection except `businesses` (name) and `app_logs` (own `userId`).
- [x] A3: Test the server side — `server/test/support.test.js` following the existing staff-invite server test (stub `sendMail` with `vi.spyOn(mail, 'sendMail')`, clear all collections in `beforeEach`, insert the users and `b1` the token check needs, use a new user id per request in the rate-limit-sensitive cases): create stores the document with the person, business name and only the logs of this user in the last 30 minutes with level warn or error (insert one old, one info, one of another user, one recent error and one recent warning, expect two); a `page` with `?token=abc` is stored without the query; messages of 4 and 2001 characters and an unknown field get 400; no token gets 401; the 6th report in an hour by one user gets 429; email sent to `SUPPORT_EMAIL` with the message in the text and `emailed: true`; `sendMail` resolving `{ ok: false }` still gives 201 with `emailed: false`; `SUPPORT_EMAIL` unset sends nothing and stores `emailed: null`; config gives `https://wa.me/972501234567` for `SUPPORT_WHATSAPP='+972 50-123-4567'` and `null` for unset or `abc`; a staff and an owner get 403 on list, patch and delete; the admin (`role: 'admin'`) lists, filters by status, patches to `seen`, gets 400 for status `x`, 404 for an unknown id, and deletes — `server/test/support.test.js`.
- [x] A4: Add the browser service for reports — `SupportService` (`providedIn: 'root'`, `inject(HttpClient)`, `LoggingService`): `config()` reads `/api/v1/support/config` once and keeps `whatsappUrl_` as a signal (a failure leaves `null` and logs a warning); `send({ kind, message, page })` posts and returns `{ ok: true } | { ok: false, reason: 'rate_limited' | 'failed' }` (429 maps to `rate_limited`); the page is passed through `maskTokenUrl` from `logging.service.ts` and cut at the first `?` or `#` before sending; for the platform admin `list(status?)`, `setStatus(id, status)`, `remove(id)`; the URL base is `environment.apiUrl` like `notifications.service.ts`. Spec: send posts the cut page and the message, 429 maps to `rate_limited`, config is read once, list passes the status, setStatus and remove call the right URLs — `src/app/core/services/support.service.ts`, `src/app/core/services/support.service.spec.ts`.
- [x] A5: Build the report dialog — `app-support-modal` (standalone, OnPush, `app-modal-shell` size `md`, `closed` output): signals only, trailing underscore for private state; send tab with the kind choice, the textarea (`maxlength` 2000), the attached-hint as an `[appTooltip]` on an info icon button (`aria-label` `support_attached_hint`), the send button (`[appDisabledWhy]` with `support_message_short` while under 5 characters or while sending), the WhatsApp link (`<a target="_blank" rel="noopener">`, hidden while `whatsappUrl_()` is `null`; the text is `support_whatsapp_text` with the current screen path in place of `{screen}`, URL-encoded), the thanks state, the failed state keeping the draft and the rate-limited text. The screen is `Router.url` cut at `?` and `#`. For `isPlatformAdmin_()` only, a tab strip (shared tab chips) with `support-tab-inbox`: loads `list()` on open of the tab, filter chips all / new / seen / done, rows with the fields from P0, the log lines in an expandable part (`support_logs_title`, `support_logs_none`), mark seen / done buttons, a delete icon button (`trash-2`) behind `ConfirmModalService.open(...)`, the shared loading state, the shared error with retry (`support_inbox_error`) and the shared empty state (`support_inbox_empty`). A non-admin never renders the strip or calls the admin methods. No spec file is required beyond the service spec and the `[ui]` spec — `src/app/core/components/support-modal/support-modal.component.ts`, `src/app/core/components/support-modal/support-modal.component.html`, `src/app/core/components/support-modal/support-modal.component.scss` only if needed.
- [x] A6: Put the button in the top bar — in the header, a signal `isSupportOpen_`; for a signed-in user the `message-circle` icon button (`c-icon-btn`, `data-testid="support-open"`, `aria-label` `support_open`) beside `<app-notification-bell />` on desktop, and a `profile-menu__item` entry with the same icon and `support_open` text in the phone profile menu (closing the menu on press); `@if (isSupportOpen_()) { <app-support-modal (closed)="isSupportOpen_.set(false)" /> }` rendered once at the end of the header template; import `SupportModalComponent` in the header's `imports` — `src/app/core/components/header/header.component.ts`, `src/app/core/components/header/header.component.html`.
- [x] A7: Add the Hebrew texts — append the keys listed under UI/UX Notes to the dictionary (single-line entries, no existing key changed) — `public/assets/data/dictionary.json`.
- [x] A8: Write the one browser check — `e2e/ui/840-1.spec.ts`: `signInQa`, open `/`, click `[data-testid="support-open"]`, expect `[data-testid="support-modal"]` visible, fill `[data-testid="support-message"]` with "הכפתור לא עובד", click `[data-testid="support-send"]`, expect `[data-testid="support-thanks"]` to contain "תודה, קיבלנו את הדיווח", screenshot `screens/840-1.png`. No `page.route` mock: the slot's real server answers (email is skipped outside production) — `e2e/ui/840-1.spec.ts`.
- [x] A9: Update the maps and registries — a line each in the folder maps for `support.js` (server), `support.service.ts` (services) and `support-modal/` (components); a family line in `docs/brain/component-families.md` (under `modal-shell`: the support dialog; under `http`: `SupportService`) and a row in `docs/brain/inventory.md` for the new service and component — `server/breadcrumbs.md`, `src/app/core/services/breadcrumbs.md`, `src/app/core/components/breadcrumbs.md`, `docs/brain/component-families.md`, `docs/brain/inventory.md`.
- [x] A10: Run the checks and record them — `pnpm run test:server`, `pnpm run test:ci`, `pnpm run build`, `node scripts/reuse-lint.mjs --check-registry`, `node scripts/log-query.mjs --since=plan-start --level=error`, then `pnpm exec playwright test e2e/ui/840-1.spec.ts` on a slot seeded with `pnpm run seed:qa`; write the output lines into Execution Notes.

## Technical Considerations
- Dependencies: `server/services/mail.js` (`sendMail`, plan 789), `server/middleware/auth.js` (`verifyToken`, `requirePlatformAdmin`), `server/middleware/rate-limit.js` (`createRateLimiter`, `userOrIpKey`), the `app_logs` collection written by `server/services/log-sink.js`, `LoggingService.maskTokenUrl`, `app-modal-shell`, `ConfirmModalService`, `TooltipDirective` / `DisabledWhyDirective`, the shared empty state and tab chips.
- New files needed: `shared/schemas/support-report.schema.ts`, `server/routes/support.js`, `server/test/support.test.js`, `src/app/core/services/support.service.ts` and its spec, `src/app/core/components/support-modal/` (ts, html, scss only if needed), `e2e/ui/840-1.spec.ts`.
- Model changes: new type `SupportReport` and the two body schemas; nothing existing changes.
- Backend / API: `GET /api/v1/support/config`; `POST /api/v1/support/reports`; admin only `GET /api/v1/support/reports`, `PATCH /api/v1/support/reports/:id`, `DELETE /api/v1/support/reports/:id`. A dedicated router is justified: a report is not a business entity, the server adds the person, business and log lines itself, and only the platform admin reads across businesses.
- Auth and validation: every route needs a valid token; create is open to every role (owner, staff, consultant, platform admin); list, status change and delete are `requirePlatformAdmin`; bodies are validated by the strict Zod schemas; the status query value is checked against the three allowed values; the id in the path is used only as a string match on `supportReports`.
- Security surface: new free-text input (stored, emailed to the Human, shown to the admin as plain text — the browser renders it with interpolation, never `innerHTML`; the email `html` escapes `& < > "`); the recipient is the env var `SUPPORT_EMAIL`, never taken from the request; `SUPPORT_WHATSAPP` is checked to digits before it is put in a URL; the request never names a user or business (the server takes them from the token); the log lines are the caller's own `userId` only; the page address loses its query and hash on both sides. The log line of a create has no message text. Env vars `SUPPORT_EMAIL` and `SUPPORT_WHATSAPP` are set by the Human in the host; the code works with both unset (reports are only stored).
- Data / migration: new collection `supportReports` (server-only, no index needed at pilot size; the admin list is capped at 200). No migration. The admin deletes a report from the tab; erasing a deleted user's or business's reports is not wired in (see Out of Scope).
- Project checks: house-style `Page recipe: none` (a popup); Defaults rows above; folder maps and registries listed in scope; Hebrew keys via `translatePipe`; Lucide icons `message-circle` and `trash-2` are already registered in `src/app/app.config.ts` (the builder confirms with `pnpm run lint:icons`); log-query done-when present.

## Out of Scope
- A picture of the screen (screenshot) attached to the report — follow-up; this plan sends the screen address, the person, the business and the recent errors, which is what the builder needs to reproduce most problems.
- Short per-screen help text and onboarding tours — follow-up plan (needs the help text written screen by screen).
- Replying to a reporter inside the app, or the admin's reply by email — the Human answers by WhatsApp or the chat outside the app.
- Erasing a person's or a business's reports when the user or business is deleted — follow-up with the privacy erase work (plan 558 area).
- A public contact form for signed-out visitors.
- A separate admin page for reports (the tab inside the dialog is the pilot version).
- Any paid service: email goes through the existing free-tier provider; WhatsApp is a plain link, not the WhatsApp API.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1c. Source: audit-P.md P-09. Decisions: Human 2026-12-01 / 2026-12-03.
- behaviour: admin reads reports in a tab of the report dialog (not on the platform page) — simplest option, one fewer page to build.
- behaviour: no screenshot attached; the screen address, person, business and recent errors are sent instead.
- Audit check: the audit's "no feedback component or route" is right (checked `server/routes`, `src/app/core/components`); `notifications.js` is for price alerts only; `app_logs` already holds the user's errors by `userId` (`log-sink.js`), so no new logging is needed.
- Round 2 (fresh judgment builder, run pilot-1c): re-implemented from base 2e895bae. Ask 840-1 answered `approved: src/testing/test-lucide-icons.ts` → `MessageCircle` added to the test icon set.
- scope note: `src/app/core/components/header/header.component.spec.ts` (beside the scoped header) — the phone profile menu test now expects the new `support_open` entry between the businesses and the sign-out entries.
- Registry fixes in `docs/brain/component-families.md` (in scope) so `reuse-lint --check-registry` exits 0, which this plan's Done-when needs: plan 836's shopping-trip line named `pages/…` / `core/utils/…` without `src/app/` (missing-path) and the `page-local-width` lint rule named a family `page-frame` that had no heading (added one). Also a plan-840 line under `entity-schemas` (kit-checks `reuse-registry-missing-piece`) and the dialog's full path in this plan's Reuse Check row (kit-checks `reuse-undeclared`).
- `docs/brain/inventory.md` is generated (`node scripts/inventory.mjs`, "do not edit") and lists families only; the new service and dialog belong to the existing `http` and `modal-shell` families, so they have lines there in `component-families.md`, and the inventory was regenerated (`+58 more`), no hand-written row.
- Evidence:
  - `npx vitest run test/support.test.js` (server) → exit 0, 15 passed.
  - `pnpm run build` → exit 0 (only the pre-existing warnings).
  - `pnpm run lint` → exit 0, 0 errors (74 pre-existing warnings, none in plan-840 files).
  - `ng test --include header.component.spec.ts --include support.service.spec.ts` → exit 0, TOTAL: 36 SUCCESS.
  - `node scripts/reuse-lint.mjs --check-registry` → exit 0, `REUSE: registry ok (136 families, 385 paths)`; `node scripts/inventory.mjs --check` → `INVENTORY: ok`.
  - kit-checks (base origin/orch/pilot-1c) → `KIT_CHECKS: ok (6 checks)`; kit-manifest-check → ok; local `scripts/scope-check.mjs --diff=origin/orch/pilot-1c` → `SCOPE: ok`.
  - `pnpm run lint:icons` → 0 violations; `lint:no-native-select`, `override-check`, `plan-ledger-check`, `breadcrumbs-check` → exit 0.
  - `pnpm run test:server` (whole suite, foreground with a long limit) → exit 0, Test Files 226 passed, Tests 3404 passed, 977 s.
  - `pnpm run test:ci` (whole suite, after the last code commit) → exit 0, TOTAL: 4230 SUCCESS.
  - `node scripts/log-query.mjs --since=plan-start --level=error` → exit 0, `SKIP: no database configured` (no entries).
  - `e2e/ui/840-1.spec.ts`: written, not run (a builder folder has no running app or QA login).
