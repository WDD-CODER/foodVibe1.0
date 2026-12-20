# Plan 975 — The red notice goes back to where it was before plan 971, on every width

Status: draft
Track: fix
Depends-on: none
Caused-by: 971
Snapshot: a51113b5
Source: Human card feedback 2026-12-20 (run 4c cards)

## Problem Statement

Plan 971 moved the one message box (`app-user-msg`, drawn as `.user-msg`) so that it sits under the top bar on a tablet and a desktop and at the bottom above the tab bar on a phone. The Human did not ask for that move: plan 971 came from a Style QA finding, not from a person, and the Human reads it as a misunderstanding.

What 971 changed is exactly one commit on the run branch, `ada95b00` ("fix(971): keep the red notice off the page header and top bar"), in five files. In `src/app/core/components/user-msg/user-msg.component.scss` it (1) added `@use '../../styles/breakpoints' as *;`, (2) changed `inset-block-start` from `calc(env(safe-area-inset-top, 0px) + var(--space-4))` to `calc(env(safe-area-inset-top, 0px) + var(--topnav-h) + var(--space-3))`, and (3) appended a `@media (max-width: $break-phone-max)` block that puts the box at the bottom of a phone. It also added a spec case to `user-msg.component.spec.ts`, a source test `scripts/test/style-971.test.mjs`, and a manifest entry for that test in `docs/workflow-kit/manifest.json`. No commit after `ada95b00` touched these files.

## Goals & Success Criteria

Goal: the red notice (and the green and amber ones, the same box) sits where and how it sat before plan 971, on every width. The Human's words: "I don't want it, this is a misunderstanding, take back to where the toast was before".

"Before" is the file as of `ada95b00~1`: `inset-block-start: calc(env(safe-area-inset-top, 0px) + var(--space-4))`, `inset-inline-end: var(--space-4)`, 16rem wide, no phone block, no `@use` of the breakpoints file (nothing in the file needs it again).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/components/user-msg/user-msg.component.spec.ts` passes. The spec file is kept as it is: its one case added by plan 971 (a notice of type `error` with an undo button renders its text, the `error` class and one `.undo-btn`) checks content, not place, so it fits the old behaviour.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [human] Phone width (360), product form `/inventory/add` · press save with the name empty · the red notice appears at the top of the screen, 16 px under the top edge, at the same place it used to be before the last run; it does not sit above the tab bar at the bottom.
- [human] Desktop width (1440), the same product form · press save with the name empty · the red notice appears at the top corner of the page, 16 px under the top edge and 16 px from the side edge, as before the last run (it may lie over the top bar's corner, as it did).
- [human] Tablet width (800), the same product form · the same action · the notice is at the same top corner place as on the desktop.

Re-checked by: the Human's cards above (re-sent after the run).

## Execution Mode
- Parallel: yes — shares no file with plans 974, 976, 977 (974 edits the header and the scroll rail, 976 the product form and the recipe table, 977 the row menu, the equipment list and the recipe table).
- Concurrent plans: 974, 976, 977.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/components/user-msg/user-msg.component.scss
src/app/core/components/user-msg/user-msg.component.spec.ts
scripts/test/style-971.test.mjs
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is one component stylesheet, its spec, one source-reading test that is deleted and its manifest entry; no server route, schema, permission or tenancy rule is touched.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the stylesheet of the existing message box (family `feedback`, `docs/brain/component-families.md`) goes back to its earlier content.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: the file has no `@media` and no typed width after the revert (the phone block and the `$break-phone-max` use are removed together).
- confirm-destructive-action — exception — why: no user data is deleted; the only deletion is a repo test file and its manifest entry (no screen action)
- deleted-product-keeps-recipe-row — exception — why: no product or recipe data is touched
- loading-and-error-states — exception — why: no screen loads data here; the error notice is the shared message box (`UserMsgService` → `app-user-msg`) and only its place on screen returns to what it was
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-tooltip — exception — why: no hint or tooltip is touched
- house-keyboard-focus — exception — why: the box keeps its own markup; no focus behaviour changes
- house-scroll — exception — why: the box does not scroll
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want the red notice at the place I know from before so that I do not have to look for it somewhere new.

## Functional Requirements

### Must Have (P0)
- [ ] `.user-msg` has `inset-block-start: calc(env(safe-area-inset-top, 0px) + var(--space-4))` and `inset-inline-end: var(--space-4)` on every width.
- [ ] No `@media` block, no `@use` of the breakpoints file and no `--topnav-h` / `--tabbar-h` reference remains in `user-msg.component.scss`; the rest of the file (colours, 16rem width, `max-inline-size`, undo button, z-index 9999) is unchanged.
- [ ] `scripts/test/style-971.test.mjs` is deleted and its entry is removed from `docs/workflow-kit/manifest.json`, so no test asserts the removed behaviour.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or reframed: the one global message box returns to its earlier place; it belongs to no page recipe (the recipes in `docs/agent/house-style.md` describe pages).
- RTL: only logical properties (`inset-block-start`, `inset-inline-end`) — the box is at the inline-end corner, the left edge in Hebrew, as before.
- No dictionary key is added.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Put the notice back at its old place on every width — restore `user-msg.component.scss` to its content at `ada95b00~1` (`git show ada95b00~1:src/app/core/components/user-msg/user-msg.component.scss`): remove the `@use` line, restore `inset-block-start: calc(env(safe-area-inset-top, 0px) + var(--space-4))` without the 971 comment, delete the trailing `@media (max-width: $break-phone-max)` block — `src/app/core/components/user-msg/user-msg.component.scss`
- [x] A2: Remove the source test that locks the new place — delete the file and take its entry (path `scripts/test/style-971.test.mjs`, notes "Plan 971: the notice box starts under the top bar…") out of the manifest; keep the JSON valid — `scripts/test/style-971.test.mjs`, `docs/workflow-kit/manifest.json`
- [x] A3: Check that the kept spec still passes — run the user-msg spec; the case added by plan 971 stays (it checks the error class, the text and the undo button, not the place) — `src/app/core/components/user-msg/user-msg.component.spec.ts`
- [x] A4: Confirm that nothing else moves the box — `body.kb-open .user-msg` in `src/styles.scss` only hides it while the keyboard is open (unchanged); read and leave — no file

## Technical Considerations
- Dependencies: `UserMsgService` (`src/app/core/services/user-msg.service.ts`) and `app-user-msg` in the app root. Every page raises its messages through this one box, so the revert is made once in its stylesheet.
- New files needed: none. One file deleted (`scripts/test/style-971.test.mjs`, in a folder without `breadcrumbs.md`).
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: the manifest stays valid JSON (`node scripts/kit-manifest-check.mjs` is the loop's gate, not a Done-when item); no dictionary key; CSS only with logical properties and tokens.

## Out of Scope
- The Style QA finding behind plan 971 (V6-f47292db: on a phone at 360 px the notice hides the page header while the page shows "הדף הזה לא פתוח בעסק שלך"). The Human has decided it is not wanted as a change; the finding stays open in the report as a known look, not a defect to fix here.
- Plan 971's own file `plans/971-error-notice-leaves-the-page-header-readable.plan.md`: it stays as the record of what was built; the loop closes it as merged and this plan is the reverting follow-up.
- Any other change of the notice (text, colours, stacking, display time).

## Critical Questions
- Q: Keep the spec case plan 971 added? A: decided by Planner (recommended): yes — it asserts the text, the `error` class and the undo button, none of which the revert changes, and it adds coverage the file did not have.
- Q: Delete the source test `style-971.test.mjs`? A: decided by Planner (recommended): yes — every one of its three assertions is about the new place (top under `--topnav-h`, bottom above `--tabbar-h` on a phone), so keeping it would fail after the revert.

## Execution Notes
- behaviour: all widths return to the top corner with the old 16 px offset; no tablet-specific or phone-specific rule is kept.
- behaviour: the 971 spec case is kept, the 971 source test is deleted.
- size: 4 files (one stylesheet, one deleted test, the manifest, the spec untouched unless it fails).
- Overlap: no plan that runs beside this one edits `user-msg`. Plan files still in `plans/` whose scope lists `user-msg` or `docs/workflow-kit/manifest.json` (747, 758, 759, 762, 971 and many older drafts) are old drafts or already merged; 971 is the plan being reverted.
- Done-when note: no `node scripts/log-query.mjs` line is added (the Human's rule for this batch: `[auto]` items are specs, build and lint only), so the usual `plan-checks` log-query item is replaced on purpose.
- cause note: Caused-by 971 — plan 971's merge `ada95b00` placed the notice where the Human did not want it.
- built by hand: A1 restored scss from ada95b00~1 verbatim; A2 deleted style-971 test + manifest entry (JSON valid); A3 spec 12/12; A4 read, styles.scss kb-open rule untouched.
