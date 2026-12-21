# Plan 943 — A consultant who picks a client's business on the dashboard really switches to it

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-29 (findings F-097)

## Problem Statement

A consultant who works for several businesses opens "החלפת עסק" in the top bar and picks a client's business. From any page except the dashboard it works: the server call `POST /api/v1/auth/switch-business` runs, the app reloads on the dashboard with the client's numbers and the banner "אתם עובדים עכשיו בעסק ... כיועצים". Finding [F-097](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-097.md) (Major, repeated by a second agent): when the consultant is already on `/dashboard`, the top bar changes to the client's name, no request is sent, the token stays the home business's and the dashboard keeps showing the home business's data (1441 products, the starter event instead of the client's eight). A reload puts the top bar back. The screen names one business and shows another, so a consultant can read or change the wrong business without noticing.

Cause found in the code: `UserService.switchBusiness` (`src/app/core/services/user.service.ts`) first runs `router.navigate(['/dashboard'])` "to leave the open page" and returns `false` when that resolves false. A navigation to the URL the router is already on resolves `false` without running any guard (the same fact is written in `HeaderComponent._leaveProtectedPage`), so on `/dashboard` the method gives up before it sends anything. `HeaderComponent.switchTo` (`src/app/core/components/header/header.component.ts`) has already set `selectedBusinessId_` to the picked business before the answer, and on failure puts it back only when the answer arrives as `false`, which here is at once: the label shown comes from that signal, not from the token.

## Goals & Success Criteria

Goal: picking a client's business on the dashboard switches the session to it (server call and reload) and the top bar names the new business only once the server has answered. Finding: [F-097](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-097.md).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/user.service.spec.ts` → passes with new cases: with the router already on `/dashboard` (also `/dashboard?tab=metadata`) `switchBusiness('b2')` does not navigate, sends `POST switch-business` with `{ businessId: 'b2' }`, stores the new token and reloads once at `/dashboard`; from `/inventory` it still navigates first and stops when the page refuses to be left (the existing cases still pass).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/components/header/header.component.spec.ts` → passes with new cases: while the switch call is pending the top bar still shows the old business; after a good answer the call was made once with the picked id (`null` for the home business); after a failed answer the top bar shows the old business and the error "switch_failed" is shown.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Top bar "החלפת עסק" of the consultant, while on the dashboard · pick "קייטרינג אלמוג - יעל ברק" · the page reloads and reads revenue ₪129,477.97 with 5 closed events, and the banner "אתם עובדים עכשיו בעסק ... כיועצים" shows.

Proved later by (Phase 3, run by the loop, not the builder): no kept script covers this. New check row F-097: sign in as the consultant of "קייטרינג אלמוג - יעל ברק", stay on `/dashboard`, pick that business in "החלפת עסק" and wait 6 seconds → expected the page reloads on the client's data (revenue ₪129,477.97, 5 closed events, "תפריטי אירוע" lists the client's eight events) and the banner "אתם עובדים עכשיו בעסק ... כיועצים" shows; a request `POST /api/v1/auth/switch-business` answers 200 in the network list.

## Execution Mode
- Parallel: no.
- Concurrent plans: 919 (also edits `header.component.ts`, `.html` and `.spec.ts`; different lines: this plan changes `switchTo`).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/services/user.service.ts
src/app/core/services/user.service.spec.ts
src/app/core/components/header/header.component.ts
src/app/core/components/header/header.component.spec.ts
src/app/appRoot/app.component.spec.ts
src/app/core/components/must-change-password-gate/must-change-password-gate.component.spec.ts
src/app/core/components/terms-gate/terms-gate.component.spec.ts
src/app/core/services/access.service.spec.ts
src/app/core/services/assistant-run-data.service.spec.ts
src/app/core/services/business.service.spec.ts
src/app/core/services/front-desk-badge.service.spec.ts
src/app/core/services/inbox-badge.service.spec.ts
src/app/core/services/live.service.spec.ts
src/app/core/services/master-push.service.spec.ts
src/app/core/services/menu-import-data.service.spec.ts
src/app/core/services/metadata-registry.service.spec.ts
src/app/core/services/offline-sync.service.spec.ts
src/app/core/services/open-balance-badge.service.spec.ts
src/app/core/services/permission.service.spec.ts
src/app/core/services/prep-sheet.service.spec.ts
src/app/core/services/preparation-registry.service.spec.ts
src/app/core/services/signed-out-redirect.service.spec.ts
src/app/core/services/station-registry.service.spec.ts
src/app/core/services/taxonomy-store.service.spec.ts
src/app/core/services/terms.service.spec.ts
src/app/core/services/unit-registry.service.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the client sends the same call and the server's access check is untouched; the fix removes a navigation that never ran, and no tenancy rule changes.

## Reuse Check

- none — two small edits inside `switchBusiness` and `switchTo`; no new component, util, pipe, service or class.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan changes no form; the leave question for other pages stays as it is
- confirm-destructive-action — exception — why: nothing is deleted
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: the existing error message "switch_failed" is kept; no new state
- hints-in-tooltips — exception — why: this plan adds no hint
- unit-dropdown-add — exception — why: this plan does not change a unit dropdown
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: this plan does not change that behaviour
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan adds no hint
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan adds no tooltip
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: no AI call is involved
- show-source-file — exception — why: no uploaded file is involved

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a consultant, I want the business I pick in the top bar to be the business I work in so that I never read or change the wrong client's data.

## Functional Requirements

### Must Have (P0)
- [ ] `switchBusiness` sends the switch call even when the router is already on `/dashboard`.
- [ ] The top bar shows the new business only after the server has answered; on a failed answer it keeps the old one and shows the existing error.

### Should Have (P1)
- [ ] The other callers of `switchBusiness` (the notification bell, the platform dashboard, the acting banner) get the same fix without a change of their own.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame change; no screen is added.
- No new dictionary key; the existing `switch_failed` text is reused.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Send the switch call even when the consultant is already on the dashboard — skip the leave-the-page navigation when the router is already on `/dashboard` (query or fragment ignored), keep it for every other page and keep the stop when a page refuses to be left — src/app/core/services/user.service.ts
- [x] A2: Show the new business in the top bar only after the server answered — stop setting the selected business before the call, set it when the call succeeds, leave it and show "switch_failed" when it fails — src/app/core/components/header/header.component.ts
- [x] A3: Prove both with the dashboard case and the pending and failed answers — new cases in the two specs listed in the Done-when items — src/app/core/services/user.service.spec.ts, src/app/core/components/header/header.component.spec.ts

## Technical Considerations
- Client only. `appReload('/dashboard')` after a good answer is unchanged, so no signal of the previous business survives.
- The path test is `router.url.split(/[?#]/)[0] === '/dashboard'`.
- `HeaderComponent.selectedBusinessId_` is a `linkedSignal` of the active business; leaving it alone until success makes the select show the old business while the request is pending (a short moment before the reload).

## Out of Scope
- A quote written by a consultant answering 403 (seen in D12-01; a decision of plan 829, not part of this finding).
- The name on a supplier-order text after a wrong switch (it carries the name of the business whose data it holds; right once the switch really happens).
- The consultant's grant screen (read-only in the owner's view).

## Critical Questions
- Q: Show a "switching…" state while the call is pending? A: decided by Planner (recommended): no; the call answers in about a second and the page reloads, so the old name stays until then.
- Q: Also fix the same-page navigation in `HeaderComponent._leaveProtectedPage`? A: decided by Planner (recommended): no; it already skips the navigation when the URL is `/dashboard`.

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-29.
- behaviour: from `/dashboard` the switch goes straight to the server call (nothing to leave); from any other page the page is left first as today, so an unsaved-changes question can still stop it.
- behaviour: the top bar keeps the old name until the answer; a failed answer shows the existing error and changes nothing.
- size: 4 files (0 new, 4 changed); one cause, one plan.
- Overlap: 919 edits `header.component.ts`, `.html` and `.spec.ts` for another purpose (staff pages); no shared lines.
- build: `app-custom-select` shows a picked row by itself, so `switchTo` writes the active business back into it (`writeValue`) before the call and writes the new one after a good answer.
- evidence: `ng test --include=.../user.service.spec.ts` → 37 SUCCESS; `--include=.../header.component.spec.ts` → 38 SUCCESS; all FOCUSED_TESTS specs in one run → 1148 SUCCESS; `node --test` design-handoff-ingest 12/12, style-888 10/10.
