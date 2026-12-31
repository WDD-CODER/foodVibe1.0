# Plan 1040 — The client quote panel shows only to the owner, who alone may use it

Status: done
Track: fix
Depends-on: 1033
Caused-by: 829
Snapshot: 30175289f819776b96cd6bb62586c56d751ab735

## Problem Statement

On a saved event, "הצעת מחיר ללקוח" lets the owner create a numbered quote and send it to the client. Plan 829 decided
that only the owner uses it ("Owner only; staff and consultants do not see the panel and get 403 from every owner
route"), and the server follows that: every route of `server/routes/event-quotes.js` refuses anyone whose role in the
business is not `owner`.

The screen does not. The panel shows to everyone who may edit money (`permission_.can('editMoney')`), and a consultant
may. So a consultant who opens a saved event sees the panel, and its list request is refused with 403: a panel that
cannot work, with an error.

Found by the capability audit of 2026-12-30 (read in the code, not reproduced in the browser).

## Goals & Success Criteria

**Primary:** the panel is rendered only for the business's owner, so nobody sees a panel the server will refuse.

- [x] [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.spec.ts` passes. New cases: with a signed-in user whose `businessRole` is `consultant` the component renders nothing and sends no request; with `staff` the same; with `owner` it renders and loads the quotes as today.
- [x] [auto] `node scripts/app-guide.mjs --check` → exit 0.
- [x] [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [x] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [x] [human] A saved event, signed in as a consultant with access to the business · scroll to the pricing part · there is no "הצעת מחיר ללקוח" panel and no error message; the pricing meter is there as before. — checked by the Planner in the running app, 2026-12-31: the owner's sign-in with the role set to consultant in the browser; no panel, no quotes request, no error
- [x] [human] The same event signed in as the owner · the panel "הצעת מחיר ללקוח" is there and lists the quotes as before.

## Execution Mode
- Parallel: no — every plan that corrects a guide page rewrites `public/assets/data/tours.he.json`
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.ts
src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.spec.ts
docs/app-guide/event-editor.md
public/assets/data/tours.he.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — one client component hides itself for the roles the server already refuses; no server file, permission rule or data service changes, so what each role may do is exactly as before.

## Reuse Check

- none — one computed in an existing component reads the signed-in user's role from the existing `UserService`; uses: none (no template or stylesheet changes)

## Adopt Check

- none — why: no new capability and no package change

## Defaults

- unsaved-changes-on-leave — exception — why: no form is added or changed; the panel is only hidden for one more role
- empty-state-on-list — exception — why: no list is added; the panel keeps its own empty state for the owner
- loading-and-error-states — exception — why: no data request is added; for a consultant the refused request is no longer sent
- app-list-container — exception — why: no list is added
- one-breakpoint-set — exception — why: no stylesheet changes
- row-action-icons — exception — why: no row action is added or changed
- loader-centered — exception — why: no loader is added or changed

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a consultant helping a chef, I want the event screen to show me only what I can use so that I do not meet a panel that fails.

## Functional Requirements

### Must Have (P0)
- [x] The panel renders only when the signed-in user's role in the active business is `owner`, and the event is saved, and the user may edit money.
- [x] For any other role the component sends no quote request.
- [x] The event guide page names the owner alone for the quote panel.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-form — אירוע (`/menu-intelligence/:id`): no frame change; one panel of the page is not rendered for a consultant.
- No new dictionary keys.

## Mockups
- none — nothing is drawn differently: for a consultant one panel of the event screen is simply absent, as it already is for staff

## Atomic Sub-tasks

- [x] A1: Render the quote panel only for the owner, the one role the server lets use it — in `event-quote-panel.component.ts` inject `UserService` (the service `PermissionService` reads the role from) and change `visible_` to `computed(() => !!this.eventId() && this.permission_.can('editMoney') && this.userService_.user_()?.businessRole === 'owner')`. Check that the quotes are loaded only when `visible_()` is true; when the load starts elsewhere (an effect or `ngOnInit`), guard it with `visible_()`. Do not change `PermissionService.isOwner_` (it is true for a consultant too, on purpose). Add the spec cases of the first Done-when item — `src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.ts`, `src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.spec.ts`
- [x] A2: Correct the event guide page: the quote panel belongs to the owner alone — in `docs/app-guide/event-editor.md`, the row "הצעת מחיר ללקוח" (saved event): "Who sees it" becomes "owner". Then run `node scripts/app-guide.mjs --write` and `node scripts/app-guide.mjs --check` — `docs/app-guide/event-editor.md`, `public/assets/data/tours.he.json`

## Technical Considerations
- Dependencies: `UserService.user_`, `PermissionService.can`.
- New files needed: none.
- Model changes: none.
- Backend / API: none. `server/routes/event-quotes.js` keeps `ownerOnly`.
- Auth and validation: unchanged on the server; the screen now matches it.
- Security surface: none; the change only hides a panel.
- Data / migration: none.
- Project checks: the log-query Done-when item; the Page recipe line. `docs/app-guide/event-editor.md` reaches `main` with the app-guide run (plan 1033), which is why this plan depends on it.

## Out of Scope
- Letting a consultant create or send quotes. That would change plan 829's decision and the server's rule; it is the Human's call (reverse this plan by restoring the old `visible_` and opening the server routes to `consultant`).
- The assistant's quote e-mail action.
- A client's approval or signature on a quote.

## Critical Questions
- none

## Execution Notes
- 2026-12-30, by hand in wt-3, on top of the 1039 branch. The two new cases failed on the old code; 45 tests of the panel and the event page pass now; build ok, lint 0 errors, guide ok, kit-checks and scope ok.
