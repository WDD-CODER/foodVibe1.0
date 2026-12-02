# Plan 706 — Requests and inbox on the shared frame, rows and fields

Status: draft
Depends-on: 703, 785
Track: code
Snapshot: 7ca87c2a

## Problem Statement
The requests queue (`/requests`) and the guest inbox (`/inbox`) are the two busiest front-desk screens and each draws
its own frame: requests sit in a 60 rem column, show nothing while loading, and its three dialogs mix the old
`c-input-stack` + `<label>` fields with `app-form-field` in the same popup; the inbox list is a hand-made `ul` of links
with a private highlight (`inset 3px` shadow) instead of the shared selected row, and the thread pane re-declares the
glass panel (`night/style-audit.md` P2, P3, P6, P10; `shots/requests.png`, `shots/inbox.png`). This plan moves both
pages to `.c-page`, the inbox list to `.c-list` with `.is-selected`, the thread to `.c-glass-panel`, adds `app-loader`
to requests, puts every dialog field on `app-form-field`, and converts the stylesheets to tokens. The request card
stays a card (it carries a verdict, the guest's text and three decisions).

Re-checked against main 7ca87c2a and orch/cleanup-w1, 2026-12-01 (requests page, ask / decline / new-request dialogs are changed by cleanup-w1 — rebase after it):
- `src/app/pages/requests/requests.page.html`: `app-page-header` + "בקשה חדשה"; tabs `div.rq-tabs[role=tablist]` of
  `c-chip c-chip--tab` (`:11-16`); `@if (!isLoading_())` (`:29`, nothing while loading; after cleanup-w1 wrapped in a `loadState()`
  branch with a `load_failed` empty state); `div.rq-list` of `app-request-card` (`:32-34`), each `article.rq-card.c-glass-card`.
  `requests.page.scss:9` `max-inline-size: 60rem`.
- Dialogs with mixed fields: `requests/components/new-request-dialog/new-request-dialog.component.html:22,37,54,66,
  103,123,135,153` (`c-input-stack`) beside `app-form-field` (`:86-100`); `ask-dialog.component.html:3`;
  `decline-dialog.component.html:3,16`. After cleanup-w1 each dialog has `#shell` and Cancel calls `shell.requestClose()`
  (plan 780); keep that when the fields change.
- `app-form-field` (`src/app/shared/form-field/`): `label`, `forId`, `error`, `hint`, `layout`, `labelStyle`; the
  control is projected and keeps its `.c-input` class.
- The inbox (`src/app/pages/inbox/**`) and `approve-table-dialog` do not exist on main (only on `chore/restaurant-staging`); they are out
  of scope here (see Out of Scope). `request-card` and `day-load-strip` exist on main.
- From 703: `.c-page`, `.c-list`, `.c-list-row--link`, `.c-row-link`, `styleFindings`.

## Goals & Success Criteria
**Primary:** requests and inbox share the app's frame, row, field and loading pieces, with no change to what they do.

- [auto] `pnpm run test:scripts` passes, including the new `scripts/test/style-706.test.mjs`: `styleFindings` on every `.html`/`.scss` under `src/app/pages/requests/` returns `[]`; no requests template contains `c-input-stack`.
- [auto] `pnpm run test:ci` passes, including new cases in `src/app/pages/requests/requests.page.spec.ts` (while loading one `app-loader` renders and no card; the cleanup-w1 load-failed state still renders).
- [auto] `pnpm run build` passes; `pnpm run lint` exits 0; `pnpm run lint:icons` exits 0; `pnpm run lint:reuse` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/requests` → "בקשה חדשה": every field in the popup has the same label style and the same box; type nothing in a required field and press save — the error shows under that field the same way for every field.
- [human] the list's page with no items · open the page · a message says the list is empty (`/requests` → the "נדחו" tab with no declined request; default `empty-state-on-list`)

## Execution Mode
- Parallel: yes — after 703. Run it after plan 785 (cleanup-w1 rewrites the requests page and its dialogs).
- Concurrent plans: any of 704–717 not in this plan's Depends-on line or depending on it (no two of 704–717 share a file)
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/requests/**
src/app/pages/requests/requests.page.spec.ts
scripts/test/style-706.test.mjs
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — templates and styles only; the request decisions, the reply path and the conversation reads go through the same services and routes.

## Reuse Check

- Page frames — family: engine-classes — rung: 1 — why: `.c-page` (72rem) from 703.
- Dialog fields — family: form-field — rung: 1 — why: `app-form-field` + `.c-input`.
- Requests loading — family: feedback — rung: 1 — why: `app-loader`.
- none new.

## Defaults

- app-list-container — exception — why: the requests queue stays a card queue (each card holds a verdict, the guest text and three decisions), not an entity list page
- empty-state-on-list — applies — how: the existing `app-empty-state` of both pages is kept
- loading-and-error-states — applies — how: this plan adds the requests loader; a failed load is cleanup-w1's state (`app-empty-state messageKey="load_failed" icon="alert-triangle" ctaLabelKey="retry" (ctaClick)="onRetry()"` driven by `loadState()` ('failed' | 'ready'), the pattern plan 779 adds on orch/cleanup-w1) and is kept as it lands
- unsaved-changes-on-leave — applies — how: the three popups keep the `app-modal-shell` with `#shell`, `[hasChanges]` bound to the popup's dirty signal and Cancel calling `shell.requestClose()` (plan 780 / 783 on orch/cleanup-w1); wrapping fields in `app-form-field` must not drop `#shell` or `requestClose()`
- one-breakpoint-set — applies — how: `$break-*` names only
- house-tooltip — exception — why: no hint or explanation text is added or moved
- dropdown-opens-down — applies — how: the dialogs' `app-custom-select` fields keep the shared dropdown (opens down since plan 781)

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a host, I want the inbox list to look like every other list, so that I see at once which conversation is open and which needs me.
- As a host, I want every request popup to have the same fields, so that I fill a phone request fast without hunting for the box.

## Functional Requirements

### Must Have (P0)
- [ ] Requests page root gets `.c-page`; the `60rem` width and page paddings go. Tabs stay `c-chip--tab` in their
  `role="tablist"` row (`app-tab-chips` is the route sub-nav, not an in-page tab strip).
- [ ] `@if (isLoading_())` renders `app-loader`; the list renders as today otherwise.
- [ ] `request-card` keeps its markup; its stylesheet goes onto tokens; the card stays `.c-glass-card`.
- [ ] Every `c-input-stack` + `<label>` block in `new-request-dialog`, `ask-dialog`, `decline-dialog` becomes
  `app-form-field` with the same label key, `forId` = the control id, `error` = the same error key the template shows
  today; the control keeps its `.c-input` / `app-custom-select` / `app-date-field` / `app-time-field`. Validation,
  submit and close behaviour do not change.
- [ ] Every literal in the touched stylesheets becomes a token (703 mapping); `line-height: 1.4` → `--lh-snug`.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Hebrew RTL; the selected-row edge follows the direction (`.c-list-row.is-selected`). Icons 16 in rows and chips,
  18 in header buttons. No new dictionary key; no new icon.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [ ] A1: Put the requests queue in the shared page frame and show the loader while it loads — src/app/pages/requests/requests.page.html, .scss, .ts, .spec.ts
- [ ] A2: Give every field of the three request popups the shared field piece — src/app/pages/requests/components/new-request-dialog/*, src/app/pages/requests/components/ask-dialog/*, src/app/pages/requests/components/decline-dialog/*
- [ ] A3: Move the request card and the day-load strip stylesheets onto tokens — src/app/pages/requests/components/request-card/request-card.component.scss, src/app/pages/requests/components/day-load-strip/day-load-strip.component.scss
- [ ] A4: Lock the requests page on the shared pieces and tokens — scripts/test/style-706.test.mjs

## Technical Considerations
- The style test `scripts/test/style-706.test.mjs` exports `FILES` (the checked paths) and `ALLOW` (its allow entries, `[]` when none), so plan 718 re-checks the whole run without editing it.
- Dependencies: 703, 785 (cleanup-w1 edits the page and the three dialogs).
- New files: `scripts/test/style-706.test.mjs`.
- Model changes: none. Backend / API: none. Auth and validation: unchanged (form validators untouched). Security
  surface: none. Data / migration: none.
- Project checks: `log-query` item; no dictionary, `app.config.ts`, `src/styles.scss` change.
- Traps: `app-form-field` translates its `label` input — pass the key, not a translated string; the inbox list is also
  the phone's first screen (list then thread) — keep the existing show/hide classes on the two panes.

## Out of Scope
- `src/app/pages/inbox/components/suggestion-bar/**`, `fix-answer-dialog/**` (assistant plans), the simulator.
- A list-shell (search, filter panel) for the inbox or the requests queue.
- waits on chore/restaurant-staging (files not on main): the guest inbox page (`src/app/pages/inbox/**`: conversation list as `.c-list`, thread panel, reply box) and the approve-table popup stylesheet (`requests/components/approve-table-dialog/`) — former A4 and the approve-table part of A3.

## Critical Questions
- none

## Execution Notes
- behaviour: the requests queue keeps its cards (decision card with three actions) — the one list in the app allowed to stay cards; recorded as an `app-list-container` exception.
- behaviour: the inbox's private highlight bar is replaced by the shared selected-row outline.
- recheck 2026-12-01: inbox and approve-table-dialog are not on main, so the inbox sub-task and its Done-when items are dropped (renumbered A1–A4); requests and the three dialogs are changed by cleanup-w1 (`#shell` / `requestClose()`, `loadState()`), so the plan depends on 785 and keeps those patterns.
