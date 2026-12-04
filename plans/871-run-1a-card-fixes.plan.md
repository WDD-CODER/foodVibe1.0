# Plan 871 — Run 1a card fixes: sign out a removed person within a minute, styled usage box, no "unlimited" tick, copy the invite link

Status: draft
Depends-on: 870
Snapshot: 77f53ee2

## Problem Statement
The Human checked run 1a's cards on 2026-12-04. Four things failed:

- **Card ㊶ — a removed staff member keeps working for up to 15 minutes.** Removing someone (and "sign out of all devices") sets the user's `sessionsValidFrom` (`server/services/sessions.js` `revokeAllSessions`), which only the refresh route checks. The access token stays valid until it runs out (`ACCESS_TOKEN_EXPIRY = '15m'` in `server/routes/auth.js`), and `attachUser` in `server/middleware/auth.js` checks nothing for a home token. The Human wants it within a minute, faster if possible.
- **Card ㊸ — the monthly AI usage lines on the business tab are plain text.** `data-testid="settings-ai-usage"` in `business-settings-tab.component.html` sits as bare lines, with no container and none of the app's styling.
- **Card ㊹ — the "unlimited" tick next to invoice scans is redundant.** In the platform business dialog, `biz-scans-unlimited` disables the scans box. An empty box should simply mean unlimited, the way the other limits work, with no special control.
- **Cards ㊵ / ㊿ — the invite toast says «ההזמנה נשלחה», but no email arrives.** Without `MAIL_API_KEY` outside production the mail is skipped (`server/services/mail.js` returns `{ ok: true, skipped: true }`), and the owner is never told. Even with email set up, an owner in a kitchen often wants to send the link by WhatsApp. The owner should be able to copy the join link, and the toast must say plainly when no email went out.

Card ㊼ was a wrong card, not a bug: the key icon («איפוס סיסמה») is on staff rows in Settings → team (plan 801), not in the platform users list. It is re-checked there. Instant updates of every change across a business (sockets) are a separate, larger plan: 872.

## Goals & Success Criteria
**Primary:** a removed or signed-out-everywhere person is sent to sign-in within a minute; the usage box looks like the rest of the settings; an empty scans box means unlimited; an owner can always copy the invite link, and is told when the email did not go.

- [auto] `pnpm run test:server` → exit 0, including the new `server/test/session-cutoff.test.js`: after the owner removes a staff member, that member's existing access token gets `401 { error: 'SESSION_ENDED' }` on the next request (no 15-minute wait); after `POST /auth/logout-all` every older access token of that user gets `401 SESSION_ENDED`, and a token signed after the cut-off still works; a user with no `sessionsValidFrom` is never refused by this check; the cut-off cache refreshes from the database at most every 20 seconds, so a cut-off written by another process is honoured within 20 seconds; `GET /api/v1/auth/session` answers `200 { ok: true }` for a live token and `401 SESSION_ENDED` for an ended one; the updated `server/test/team-invites.test.js` covers the invite create and resend answers carrying `link` and `emailSent` for the owner only.
- [auto] `pnpm run test:ci` → exit 0, including the updated `src/app/core/services/user.service.spec.ts` (the session check runs every 30 seconds only while signed in and the tab is visible, stops on sign-out, and a `SESSION_ENDED` answer signs out with the reason from plan 870), `src/app/pages/settings/components/team-tab/team-tab.component.spec.ts` (copy link button copies, the email-not-sent toast), `src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.spec.ts` and `src/app/pages/platform-dashboard/components/platform-business-dialog/platform-business-dialog.component.spec.ts` (an empty scans box saves `null`, `0` saves 0, no unlimited control).
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Card ㊶ again — removed within a minute: sign in as a staff member in a second browser and leave it open on any page; as the owner remove them → within a minute, without touching it, the second browser is at sign-in with the message that they were removed from the business.
- [human] Card ㊷ again — every device within a minute: sign in on two browsers and press «התנתק מכל המכשירים» in one → the other is at sign-in within a minute, with the signed-out-everywhere message.
- [human] Card ㊸ again — the usage box: Settings → business tab → the AI calls and invoice scans lines sit in a titled box styled like the other settings boxes, on desktop and phone width.
- [human] Card ㊹ again — scans limit: in a business's dialog there is no "unlimited" tick; clear the scans box and save → the business shows unlimited scans; type 3 and save → 3.
- [human] Card ㊵/㊿ again — copy the link: invite an email → the row shows a copy-link button; on the PC (no email set up) the toast says the email was not sent and to copy the link; paste the link in another browser → the join page opens with the business name.
- [human] Card ㊼ again — the key icon: Settings → team → a staff row (not the owner row) → hover the key icon → «איפוס סיסמה» shows in the app's tooltip; also via Tab and a tap at phone width.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (check the scans box in the platform business dialog)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (check the copy-link button on the team tab)

## Execution Mode
- Parallel: no with plan 870 (same files: `server/routes/auth.js`, `user.service.ts`); yes with the rest.
- Concurrent plans: wave 2 (843–856); shared files are append-only: `public/assets/data/dictionary.json`, `server/breadcrumbs.md`, `docs/brain/inventory.md`.
- Isolated DB: no — `sessionsValidFrom` already exists; no shape change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/services/sessions.js
server/middleware/auth.js
server/routes/auth.js
server/routes/business.js
server/services/team-invites.js
server/services/mail.js
server/test/session-cutoff.test.js
server/test/team-invites.test.js
server/test/business-team.test.js
server/test/password-reset.test.js
server/breadcrumbs.md
src/app/core/services/user.service.ts
src/app/core/services/user.service.spec.ts
src/app/core/interceptors/auth.interceptor.ts
src/app/core/interceptors/auth.interceptor.spec.ts
src/app/pages/settings/components/team-tab/**
src/app/pages/settings/components/team-tab/team-tab.component.spec.ts
src/app/pages/settings/services/team.service.ts
src/app/pages/settings/services/team.service.spec.ts
src/app/pages/settings/components/business-settings-tab/**
src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.spec.ts
src/app/pages/platform-dashboard/components/platform-business-dialog/**
src/app/pages/platform-dashboard/components/platform-business-dialog/platform-business-dialog.component.spec.ts
public/assets/data/dictionary.json
docs/brain/inventory.md
docs/brain/component-families.md
server/test/mail.test.js
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

Filled from `node scripts/scope-check.mjs --arch --plan=<this file>`; each line below is one invariant the scope reaches.

- INV-1: preserves — `server/services/**` is touched only for sessions, mail and invites; no money field or ownership rule changes; the invite link goes only to the owner (`ownerOnly` route) who created it.
- INV-2: preserves — the cut-off is per user; invite and team routes keep taking the business from the token; no query loses its business scope.

## Reuse Check

- `isAccessEnded` — family: server-auth — rung: 3 — why: extends `server/services/sessions.js`, which already owns `revokeAllSessions`, `sessionsCutoff` and `isSessionEnded`; the same cut-off now also applies to access tokens. No second session store.
- `_startSessionTimer` — family: http — rung: 3 — why: sits next to the existing refresh timer (`_startRefreshTimer`) and is started and stopped with it.
- The usage box — family: empty-state — rung: 2 — why: the settings tab's existing titled box (`.c-glass-panel` or the class the other business-tab blocks use) as it is; no new `.c-*` class.
- The copy-link button — family: tooltip — rung: 2 — why: `.c-icon-btn` with the registered `copy` (or `link`) icon and `[appTooltip]`, like the row's resend and cancel buttons; the toast is the existing toast service.

## Adopt Check
- none — why: no package is added.

## Defaults

- hints-in-tooltips — applies — how: the scans box hint and the copy-link hint use `[appTooltip]`.
- house-tooltip — applies — how: no browser `title` on the new button.
- row-action-icons — applies — how: the copy-link action is a `.c-icon-btn` like resend and cancel.
- loading-and-error-states — applies — how: the usage box keeps its loading and error lines; a failed copy shows a toast with the link to copy by hand.
- loader-centered — exception — why: no new loader.
- one-breakpoint-set — applies — how: the usage box uses no new media query; if one is needed it uses `$break-phone-max`.
- house-keyboard-focus — applies — how: the copy-link button is a real `<button>` with the shared focus ring.
- modal-centered — exception — why: no new popup; the platform dialog loses one control only.
- modal-scrollable — exception — why: no new popup.
- confirm-destructive-action — exception — why: nothing new is deleted.
- unsaved-changes-on-leave — exception — why: the dialog keeps its existing leave behaviour.
- disabled-explains-why — exception — why: the disabled scans box goes away with the tick.
- empty-state-on-list — exception — why: no new list.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As an owner, when I remove a staff member, I want them out of the app within a minute, not in 15.
- As anyone who pressed "sign out of all devices", I want my other devices out within a minute.
- As an owner, I want the AI usage lines to look like the rest of my settings.
- As the platform admin, I want an empty scans box to mean unlimited, with no extra tick.
- As an owner, I want to copy the invite link and send it on WhatsApp, and to be told when the email did not go.

## Functional Requirements

### Must Have (P0)
- [ ] Access tokens honour the cut-off: `attachUser` (home tokens too) refuses a token whose `iat` (seconds) is before the user's `sessionsValidFrom` with `401 { error: 'SESSION_ENDED' }`. The check reads an in-process cache (`Map` userId → cut-off), loaded from users whose `sessionsValidFrom` is within the last 16 minutes, refreshed at most every 20 seconds in the background, and updated at once in this process by `revokeAllSessions`. No database read per request. A database error while refreshing keeps the last cache and logs once.
- [ ] `GET /api/v1/auth/session` (behind `verifyToken`, the refresh limiter's budget or a light one of its own) answers `{ ok: true }`; it exists so an idle app learns its session ended.
- [ ] The app calls it every 30 seconds while signed in and the tab is visible (`document.visibilityState`), and once right away when the tab becomes visible again; it stops on sign-out. A `401 SESSION_ENDED` goes through the interceptor's refresh path, so the refresh's own answer (`SESSION_ENDED`, `USER_REMOVED`, `NO_BUSINESS`) signs the person out with plan 870's reason. Network errors are ignored (the next tick retries).
- [ ] The interceptor treats `SESSION_ENDED` from any request the same way: refresh once, then sign out with the reason.
- [ ] The business tab's AI usage lines (calls used of the monthly limit with the renewal date; invoice scans this month with the limit or "unlimited") sit in one titled box with the same container, spacing and type sizes as the tab's other blocks; numbers use `.c-num`; phone width stacks the lines.
- [ ] The platform business dialog has no "unlimited" tick: the scans box is always editable; empty saves `null` (unlimited), a whole number 0–the existing maximum saves that number; the hint (tooltip) says "ריק = ללא הגבלה". A business that is unlimited today opens with an empty box. The calls box keeps its current rule.
- [ ] Invites: the owner's create and resend answers carry `link` (the join URL built as for the email) and `emailSent` (`false` when the mail was skipped or failed). The team tab shows a copy-link icon button on the row of an invite created or resent in this visit (the stored token is not readable later; pressing resend gives a new link). Copy uses the clipboard; on failure a toast shows the link to copy by hand. When `emailSent` is false the toast says «המייל לא נשלח — אפשר להעתיק את הקישור ולשלוח אותו בעצמכם» instead of «ההזמנה נשלחה». No other answer, log or list ever holds the link; it is never logged.
- [ ] Dev mail logs keep the link and the address out: the `mail.skipped` line in `server/services/mail.js` holds the subject only (today it logs `to` and `text`, which carry the email address and the join or reset link).

### Should Have (P1)
- [ ] The same copy-link button after the platform admin's «שלח קישור לאיפוס סיסמה» when the mail was not sent.

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- RTL; no new page or popup.
- New keys (append only): `invite_copy_link` "העתקת קישור ההזמנה", `invite_link_copied` "הקישור הועתק", `invite_email_not_sent` "המייל לא נשלח — אפשר להעתיק את הקישור ולשלוח אותו בעצמכם", `invite_copy_failed` "לא הצלחנו להעתיק. זה הקישור: {link}", `settings_ai_usage_title` "שימוש החודש", `platform_ai_scans_empty_hint` "ריק = ללא הגבלה". Existing keys reused: the current usage lines' keys, `platform_ai_scans_hint`. Remove the use of `platform_ai_scans_unlimited` in the dialog (the key stays for the usage line if used there).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Make the server refuse an access token from before a sign-out-everywhere or a removal, within 20 seconds at most — cache of cut-offs in the sessions service, check in `attachUser`, `SESSION_ENDED` answer, the `GET /auth/session` route — `server/services/sessions.js`, `server/middleware/auth.js`, `server/routes/auth.js`, `server/breadcrumbs.md`.
- [x] A2: Prove the fast sign-out with server tests — every case of the first Done-when item for the cut-off; existing team and reset tests updated only where they assumed an old access token keeps working — `server/test/session-cutoff.test.js`, `server/test/business-team.test.js`, `server/test/password-reset.test.js`.
- [x] A3: Let an idle app learn within 30 seconds that its session ended — the session check timer next to the refresh timer, visibility handling, the interceptor's `SESSION_ENDED` path with plan 870's reason; specs — `src/app/core/services/user.service.ts`, `src/app/core/services/user.service.spec.ts`, `src/app/core/interceptors/auth.interceptor.ts`, `src/app/core/interceptors/auth.interceptor.spec.ts`.
- [x] A4: Put the monthly AI usage lines in a proper settings box — `src/app/pages/settings/components/business-settings-tab/**`.
- [x] A5: Drop the "unlimited" tick: an empty scans box means unlimited — dialog template, signal and save rule, spec — `src/app/pages/platform-dashboard/components/platform-business-dialog/**`.
- [x] A6: Let the owner copy the invite link and tell them when no email went — `link` and `emailSent` in the create and resend answers (owner only), the copy-link button and toasts, the `mail.skipped` log without the address and the text; tests — `server/services/mail.js`, `server/services/team-invites.js`, `server/routes/business.js`, `server/test/team-invites.test.js`, `src/app/pages/settings/services/team.service.ts`, `src/app/pages/settings/services/team.service.spec.ts`, `src/app/pages/settings/components/team-tab/**`.
- [x] A7: Add the Hebrew texts and the inventory line — keys under UI/UX Notes; one line for the session check in the inventory — `public/assets/data/dictionary.json`, `docs/brain/inventory.md`.

## Technical Considerations
- Dependencies: plan 870 (signed-out reasons, codes list — add `SESSION_ENDED` from requests to its list if missing), plans 791 (invites, `revokeAllSessions`), 797 (usage lines, scans limit), 801 (key icon).
- Security surface: auth and sessions. The cut-off makes sign-out and removal stronger (≤20 s on the server, ≤30 s for an idle app). The join link goes only to the owner who created or resent it, in that answer; it is never logged or listed. The session check costs one tiny request per signed-in visible tab every 30 seconds.
- Render runs one server process today; the 20-second database refresh keeps the check correct if a second process is added.
- Project checks: reuse check done; dictionary append-only; every written test file is in the scope block; no `.claude/` path in scope; no new package.

## Out of Scope
- Instant updates of business changes to every user (sockets / live updates): plan 872.
- Shortening the access token lifetime.
- Setting up the real email provider (the Human's setup step: Brevo account and `MAIL_*` keys).

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness, run 1a card fixes. Source: the Human's card results 2026-12-04 (㊶, ㊸, ㊹, ㊵/㊿; ㊼ re-pointed to the team tab). Decisions: Human 2026-12-04.
- Builds on the pilot chain with wave 2 (`orch/pilot-w2cat`), after plan 870.
- behaviour: a removed person is sent to sign-in within 30 seconds when idle, at once on their next action; the server honours a cut-off from another process within 20 seconds.
- behaviour: the copy-link button shows only for invites created or resent in this visit, because stored invites keep only a hashed token.
- behaviour: an empty scans box means unlimited; a business unlimited today opens with an empty box.
- Builder round 0: A1, A2 done (server cut-off cache, `GET /auth/session`, tests; `link` + `emailSent` on invite create/resend, `mail.skipped` log subject-only, `skipped` mail counts as not sent). `vitest` on session-cutoff, team-invites, business-team, password-reset → pass.
- BLOCKED: `server/test/mail.test.js:95` asserts the old `mail.skipped` log holds the text (`'hi link'`); the plan's own P0 removes it. Needs scope line `server/test/mail.test.js` (change: assert subject only, no address, no text). Remaining: A3–A7.
- Builder round 1 (resume, ANSWER 871-1 approved `server/test/mail.test.js`): mail test now asserts subject-only log; A3–A7 done. `pnpm run build` → 0; `pnpm run lint` → 0 (warnings only); `pnpm run test:ci` → 0, 4268 SUCCESS; kit-checks → ok; kit-manifest → ok.
- behaviour: copy-link icon is `copy` (already registered); the usage box reuses `.business-form c-glass-panel` (no new class); `docs/brain/inventory.md` is generated, so the session-check line is covered by `component-families.md` (http + server-auth).
