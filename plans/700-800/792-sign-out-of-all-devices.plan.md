# Plan 792 — A "sign out of all devices" button for every signed-in person

Status: done
Lane: lite
Depends-on: 791
Snapshot: 92d6e11d

## Goal

A lost phone or a shared kitchen tablet should not stay signed in as me. Today the only choice is "log out", which
ends this device only. Add a "sign out of all devices" button next to the username in the header (desktop) and in the
profile menu (phone), for every signed-in person (owner, staff, consultant, platform admin). It asks first, then ends
all sessions: this device at once, other devices when their 15-minute access token runs out (the refresh stops
immediately). The server route `POST /api/v1/auth/logout-all` and `UserService.signOutEverywhere()` are built by plan 791; this plan adds only the
button and its texts. Plan 702 also edits the header's `logout()`: build on whatever is merged.

## Done when

- [auto] `pnpm run build` passes, `pnpm run test:ci` exits 0 with no `FAILED` line (header spec covers: the button asks first, cancel does nothing, confirm calls `signOutEverywhere`, a failure keeps the person signed in and shows the error toast).
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] Signed in as the QA owner on `/dashboard`, press the "sign out of all devices" button → the text "לצאת מכל המכשירים?" is on the page (`e2e/ui/792-1.spec.ts`; the spec presses cancel and stays signed in).
- [human] Sign in on two browsers with the same user; in one press the button and confirm; the first browser is at the sign-in screen at once and the second asks for a sign-in within 15 minutes.

## Read-Write Scope

```scope
src/app/core/components/header/header.component.ts
src/app/core/components/header/header.component.html
src/app/core/components/header/header.component.spec.ts
public/assets/data/dictionary.json
e2e/ui/792-1.spec.ts
src/app/appRoot/app.component.spec.ts
docs/workflow-kit/manifest.json
```

## Architecture Impact

- INV-none: preserves — only the header and the dictionary change; the route and the session rules are plan 791's and are not touched here.

## Reuse Check

- none — the button reuses `.c-icon-btn`, the registered `log-out` icon and `ConfirmModalService`; no new piece.

## Cards

- Header (desktop) · press the small log-out icon next to your name · a question asks "לצאת מכל המכשירים? תצטרך להיכנס מחדש בכל מכשיר. מכשירים אחרים יצאו תוך עד 15 דקות"; cancel keeps you signed in.
- Header (phone) · open the profile menu, press "יציאה מכל המכשירים", confirm · you land signed out, and a second device signed in as you asks for a sign-in within 15 minutes.

New keys (append only): `sign_out_everywhere` "יציאה מכל המכשירים" · `sign_out_everywhere_confirm` "לצאת מכל המכשירים? תצטרך להיכנס מחדש בכל מכשיר. מכשירים אחרים יצאו תוך עד 15 דקות" · `sign_out_everywhere_done` "יצאת מכל המכשירים". Existing keys reused: `log_out`, `server_error`. The icon `log-out` is already registered. The confirm uses `ConfirmModalService` (default confirm-destructive-action); desktop: icon button with aria-label `sign_out_everywhere` beside the username, logical CSS only; phone: a menu item above `log_out` in the profile menu. After confirming, do the same unsaved-changes navigation step `logout()` does before signing out.

## Execution Notes
- Built: header icon button (desktop, in `.user-chip`; no scss change, header.component.scss is outside scope) + phone profile-menu item, `signOutEverywhere()` with confirm, nav step shared with `logout()`, 3 dictionary keys, header specs, `e2e/ui/792-1.spec.ts` (written, not run). The plan-632 phone-menu spec now expects the new item.
- pnpm run build -> 0; pnpm run lint -> 0 errors; test:ci first run 1 failed (plan-632 menu rows, fixed); header specs rerun 30 SUCCESS.
- Program: pilot-readiness wave 1, run 1a. Source: audit-P.md "Gaps the report missed" (no "sign out of all devices"). Decisions: Human 2026-12-02.

- Closed by the Planner 2026-12-27: merged to main earlier; the Human replied "792 and 883 verified".
