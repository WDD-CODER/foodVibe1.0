# Plan 1003 — Success messages close by themselves after a few seconds

Status: draft
Track: fix
Depends-on: 995
Caused-by: unknown
Snapshot: ecd14120df977acf740b1e6abfb05a2ade9849f0
Source: the Human's card reply on run style-fixes-1, 2026-12-23: "user-msg success — it doesn't disappear! it's supposed to disappear after a few seconds"

## Problem Statement

The green success message (`app-user-msg`, `.user-msg.success`, `src/app/core/components/user-msg/`; state in `src/app/core/services/user-msg.service.ts`) stayed on the screen when the Human expected it to close after a few seconds.

What the service does today (on the run branch, after plan 986):
- A plain success closes after `SUCCESS_DURATION_MS` (2 s); an error or an info notice closes after 4 s.
- **A success with an undo button that comes from `onLineRemoved` (plan 511/501, 32 callers: removing a line, row or item that can be put back) stays `UNDO_DURATION_MS` = 30 s on purpose**, "long enough to change one's mind". This is the likeliest thing the Human saw.
- Every path sets a timer: `_setMsg`, `_showNext`, `CloseMsg`. Reading the code finds no path that leaves a message with no timer, but it has no spec that proves each one.

Two parts:
1. **Prove there is no stuck path** and fix any that the specs find. Write fake-timer specs for every path: success alone; success replacing a success, warning or info; success arriving while an error shows (it waits in the queue, then shows and closes); several queued messages; `CloseMsg` with a queue; a toast whose owner is destroyed; a success with undo that is not a line removal (2 s); a line-removal toast.
2. **The line-removal toast's 30 s** follows the Critical Question's answer.

## Goals & Success Criteria

Goal: every success message closes by itself: a plain one after 2 s, a line-removal undo toast after the time agreed in the Critical Question. No path leaves a message on screen with no timer.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/user-msg.service.spec.ts --include=src/app/core/components/user-msg/user-msg.component.spec.ts` passes, with the fake-timer cases of the Problem Statement's part 1. Each ends with `msg_()` `null` after its duration, and no timer is left (`flush()` then `discardPeriodicTasks()` finds nothing).
- [auto] The line-removal toast closes after `UNDO_DURATION_MS`, set to the agreed value (a spec asserts it is still shown 1 ms before and gone at the value).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Supplier form (`/suppliers/add`), 1440 px · fill a name and press "שמירה" · the green message appears and closes by itself after about 2 seconds.
- [human] Recipe builder (`/recipe-builder`), 1440 px, a recipe with two ingredient lines · remove one line with its trash icon · the green message with "בטל" appears and closes by itself after the agreed time; press "בטל" on the next one before it closes · the line comes back.

## Execution Mode
- Parallel: no. Depends on 995, which changes calls into `UserMsgService` across many pages; this plan runs after it on the same run branch.
- Concurrent plans: none.
- Isolated DB: no.
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts`: add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/services/user-msg.service.ts
src/app/core/services/user-msg.service.spec.ts
src/app/core/components/user-msg/user-msg.component.ts
src/app/core/components/user-msg/user-msg.component.html
src/app/core/components/user-msg/user-msg.component.scss
src/app/core/components/user-msg/user-msg.component.spec.ts
src/app/core/components/terms-gate/terms-gate.component.spec.ts
src/app/core/services/access.service.spec.ts
src/app/core/services/add-supplier-flow.service.spec.ts
src/app/core/services/client-data.service.spec.ts
src/app/core/services/event-pipeline.service.spec.ts
src/app/core/services/global-error.handler.spec.ts
src/app/core/services/kitchen-state.service.spec.ts
src/app/core/services/master-push.service.spec.ts
src/app/core/services/metadata-registry.service.spec.ts
src/app/core/services/preparation-registry.service.spec.ts
src/app/core/services/source-file.service.spec.ts
src/app/core/services/trash.service.spec.ts
src/app/core/services/unit-registry.service.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves. One shell service and its component; no route, server, data or permission change.

## Reuse Check

- none — nothing new; the existing service is fixed and covered. uses: `--color-success`, `--space-4`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — exception — why: no media query
- hints-in-tooltips — exception — why: not touched
- dropdown-opens-down — exception — why: not touched
- unsaved-changes-on-leave — exception — why: not touched
- empty-state-on-list — exception — why: not touched
- unit-dropdown-add — exception — why: not touched
- app-list-container — exception — why: not touched
- row-action-icons — exception — why: not touched
- house-keyboard-focus — exception — why: the undo button keeps its markup
- disabled-explains-why — exception — why: no control is disabled
- house-tooltip — exception — why: not touched
- house-scroll — exception — why: not touched
- tooltip-tap-dismiss — exception — why: not touched
- loading-and-error-states — exception — why: no screen loads differently
- loader-centered — exception — why: not touched
- confirm-destructive-action — exception — why: no confirm is added or changed; the undo toast stays the way to take back a removal

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want a "saved" message to go away by itself, so that it does not cover the page after I've read it.

## Functional Requirements

### Must Have (P0)
- [ ] `src/app/core/services/user-msg.service.spec.ts`: the fake-timer cases of part 1. Fix any path they show is stuck.
- [ ] `UNDO_DURATION_MS` set to the agreed value.
- [ ] `src/app/core/components/user-msg/user-msg.component.spec.ts`: the box leaves the DOM when the service's message becomes `null`.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen: the app shell's toast, shown on every page; its look does not change.
- No dictionary key is added.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Prove with timed specs that every kind of message closes by itself, and fix any that doesn't — user-msg.service.ts and its spec
- [x] A2: Shorten the undo toast after a removal to the agreed time — user-msg.service.ts
- [x] A3: Check the message box leaves the screen when its message ends — src/app/core/components/user-msg/user-msg.component.spec.ts

## Technical Considerations
- The 32 `onLineRemoved` callers are not changed; only the duration constant is.
- Project checks: log-query Done-when item present; signals only; `inject()`; single quotes, no semicolons, no `any`.

## Out of Scope
- The toast's look and place, and the wording of messages (plans 995, 997).

## Critical Questions
- Q: Which message stayed? If it was the green message with "בטל" after removing a line or an item, it stays 30 s on purpose (plan 511). How long should it stay? A: decided by the Human (2026-12-23): 8 s. `UNDO_DURATION_MS` becomes 8000.

## Execution Notes
- behaviour: every success message has a timer; none waits for a tap to close.
- The Human approved (2026-12-23) adding the 13 specs that name `UserMsgService` to the scope (readiness ask).
- The line-removal undo toast stays 8 s (was 30 s, plan 511), by the Human's answer of 2026-12-23.
- size: 3–4 files.
- A1: the fake-timer specs found no stuck path; no timer logic changed.
- A2: `UNDO_DURATION_MS` 30000 -> 8000.
- evidence: `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=<service spec> --include=<component spec>` -> exit 0, TOTAL: 47 SUCCESS.
- evidence: `pnpm run build` -> exit 0.
- seen: `docs/agent/house-style.md:158` still says an undo stays 30 s (outside this scope).
