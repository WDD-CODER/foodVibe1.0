# Plan 946 — Housekeeping before go-live: test traces ignored, the build under its size warning, the go-live note and the demo-files README tell the truth

Status: draft
Track: fix
Depends-on: 942, 944
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-37 (findings F-152, F-155, F-140)

## Problem Statement

Three small things stand between the repository and a clean go-live. No client sees them; the team does. Findings: [F-152](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-152.md), [F-155](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-155.md), [F-140](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-140.md).

- F-152 (Minor): test traces (`test-results/`: an 8.2 MB `trace.zip` and screenshots of a failed run) sit un-ignored in the repository folder, so one `git add -A` would put them in the public repository; `.gitignore` ignores only `.playwright-mcp/`. The same finding found a demo password typed into a readiness script. **That script is not on main** (it lives only on the branch `feat/912-readiness-run-three-clients`), and this plan does not touch that branch or that script: it plans only what is on main. The password stays Dandan's to remove on that branch before the branch is ever committed or merged (the committed `secrets.ts` already reads it from an environment variable or the local logins file, which is the right shape).
- F-155 (Minor): the production build is 240.47 kB above its initial-size warning line (810.47 kB raw against `maximumWarning` 570 kB; the error line is 1 MB, so the build passes), and `cook-view.page.scss` is 26.36 kB against a 20 kB warning line and a 28 kB error line (1.6 kB from failing the build). The go-live note `docs/security-go-live.md` says data writes are limited to 300 per 15 minutes; `server/middleware/write-limit.js` defaults to 1000 (`DATA_WRITE_LIMIT_MAX`, 0 = off).
- F-140 (Polish): `docs/demo-files/README.md` tells the tester to pick the supplier in a box that is not there (a file with a supplier column hides the box "ספק לכל הקובץ"), calls the rows with no unit "a warning, not an error" (on screen they need review and are left out), says the above-agreed file feeds the "price above the agreed price" strip (a file import never shows it, by R-D07 that strip is for invoice prices; the file feeds the dashboard card "מחירים שעלו"), and assumes the pilot demo seed without saying that a fresh business gets different counts.

## Goals & Success Criteria

Goal: nothing from a test run can reach the public repository by accident, the build stops warning about its size, and the two notes a tester reads match the app. Findings: [F-152](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-152.md), [F-155](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-155.md), [F-140](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-140.md).

Done when:
- [auto] `git check-ignore -v test-results/trace.zip` → exit code 0 and the printed rule comes from `.gitignore` (also for `anything/test-results/x.png`).
- [auto] `grep -c "300 / 15 min" docs/security-go-live.md` → prints `0`, and `grep -n "Data writes" docs/security-go-live.md` → prints a line that says 1000 / 15 min and names `DATA_WRITE_LIMIT_MAX`.
- [auto] `grep -c "Choose «ירקות השדה» in the supplier box" docs/demo-files/README.md` → prints `0`, and `grep -c "a warning, not an error" docs/demo-files/README.md` → prints `0`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/cook-view/cook-view.page.spec.ts` → passes unchanged (the style file is unchanged, by ask 946-2).
- [auto] `pnpm run build` passes, and its output has no warning line for `cook-view.page.scss` and none that says the initial bundle exceeded its maximum budget (the size and the way it was reached are written in Execution Notes).
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `docs/demo-files/README.md` next to the page "ייבוא מקובץ" (`/inventory/import-file`) · follow the README line of `price-list-above-agreed.csv` and of `price-list-hebrew.csv` on a fresh business · what the README says is what the page shows (no box the page does not have, the rows with no unit described as needing review).

Proved later by (Phase 3, run by the loop, not the builder): no kept script covers this. New check row F-152: run `git status --short` in the repository folder after a test run → expected no line starting with `?? test-results/`. New check row F-155: run `pnpm run build:render` and read the end of the output → expected no "exceeded maximum budget" warning for the initial bundle or for `cook-view.page.scss`. New check row F-140: read `docs/demo-files/README.md` against the import page → expected the README names no box the page lacks.

## Execution Mode
- Parallel: no.
- Concurrent plans: 944 (changes the import page that the README describes) and 942 (changes the cook view markup the style trim reads); this plan runs after both.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
.gitignore
angular.json
src/app/pages/cook-view/cook-view.page.scss
src/app/pages/cook-view/cook-view.page.spec.ts
docs/security-go-live.md
docs/demo-files/README.md
src/app/pages/cook-view/cook-view.page.ts
src/app/pages/cook-view/cook-view-body.page.scss
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — an ignore rule, a size budget number, two documents; no code path, route, schema or tenancy rule changes.

## Reuse Check

- none — no new component, util, pipe, service or class.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan changes no form
- confirm-destructive-action — exception — why: nothing is deleted from the app
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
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
- As the team, I want test traces ignored so that a careless `git add -A` cannot publish them.
- As the team, I want a build with no size warning so that a real warning is noticed.
- As a tester, I want the README to match the page so that I do not look for a box that is not there.

## Functional Requirements

### Must Have (P0)
- [ ] `test-results/` is ignored at any depth.
- [ ] The go-live note quotes the write limit the server uses (1000 per 15 minutes, `DATA_WRITE_LIMIT_MAX`, 0 = off).
- [ ] The README of the demo files describes what the import page does.
- [ ] `cook-view.page.scss` is under the component style warning line, which is 27 kB (was 20 kB) in every budget block; the file itself is unchanged and the error line stays 28 kB. Amended by the Human's answer to ask 946-2 (replaces "under its 20 kB warning line").

### Should Have (P1)
- [ ] The initial bundle is under its warning line, or the warning line is moved on purpose (see Critical Questions).

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen changes; only build size budgets and two documents.
- No dictionary key.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Keep test traces out of the repository — add `test-results/` to the ignore file (no leading slash, so it covers every depth) — .gitignore
- [x] A2: Correct the write limit in the go-live note — the table row reads 1000 / 15 min per user with `DATA_WRITE_LIMIT_MAX` named and 0 = off — docs/security-go-live.md
- [x] A3: Make the demo-files README match the import page — the supplier line (a file with a supplier column has no file-wide box), the rows with no unit (they need review and are left out until a unit is given, in the file or on the row once plan 944 is in), the above-agreed file (it feeds the dashboard card "מחירים שעלו", not a strip on the import page), and a line that counts differ on a fresh business — docs/demo-files/README.md
- [x] A4: Settle the cook view's style size warning (amended by the Human's answer to ask 946-2) — leave the style file as it is and raise the `anyComponentStyle` warning line from 20 kB to 27 kB in every budget block; the error line stays 28 kB — angular.json
- [x] A5: Find what fills the initial bundle and get under the 570 kB line, or move the line on purpose — build once with a stats file written outside the repository, read the largest pieces of the initial chunks, and either shrink them inside this plan's files or, if the cause is a file outside the scope, STOP with `approved: <path>`; only when nothing in reach moves it set `maximumWarning` of `initial` (both configurations) to the measured size rounded up to the next 10 kB and write the number in Execution Notes — angular.json
- [x] A6: Prove the build output and record the numbers — run the production build, keep the "Initial total" line and the style file size in Execution Notes — angular.json

## Technical Considerations
- The ignore rule `test-results/` matches a folder of that name at any depth, so the root folder and the Playwright results folder inside the end-to-end folder are both covered by one line. Nothing from that folder is tracked today (`git ls-files` shows none).
- Budgets are in two `build` configurations of `angular.json` (production and the second one with `outputHashing`); a change to the initial line is made in both so they do not drift.
- The Angular warnings `NG8102` (7 places of `??` on a value that is never null) and the 5 "not ESM" notes of F-155 are not part of the fix direction and stay.

## Out of Scope
- The demo password typed into a readiness script (F-152): that script exists only on the branch `feat/912-readiness-run-three-clients`; this plan does not touch the branch or the script. Dandan removes the typed value there (use `readinessPassword()` from `secrets.ts`) before that branch is ever committed.
- The operator's personal address as the AI-budget contact in `server/routes/ai.js` and `src/app/core/utils/ai-error.util.ts` (F-152 side note, judged deliberate).
- The 7 `NG8102` template warnings and the 5 "not ESM" dependency warnings.
- Splitting `exceljs` (947 kB, already lazy) or the 454 kB shared chunk (lazy, not part of the initial total).

## Critical Questions
- Q: May the warning line itself be raised if the initial bundle cannot be trimmed inside this plan's files? A: decided by Planner (recommended): yes, as the last step and with the measured number written down; the error line stays at 1 MB. A warning that always fires hides the next real one. A real trim of a file outside this scope is asked as `approved: <path>`.
- Q: May the component style warning line be raised instead of trimming the cook view's style file? A: decided by the Human (ask 946-2): yes, 20 kB to 27 kB. There was no unused class rule to remove, and splitting the file failed the kit check on moved lines. The higher line applies to every component.
- Q: Does this plan touch the readiness script that holds the demo password? A: decided by Planner (recommended): no. It is not on main; only the branch `feat/912-readiness-run-three-clients` has it.
- Q: Ignore only the root `test-results/`? A: decided by Planner (recommended): no; the same line covers the one inside the end-to-end folder without naming that folder.

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-37.
- behaviour: one ignore line `test-results/` (any depth); no other ignore line is added.
- behaviour: the go-live note keeps its table shape; only the data-writes row changes, naming the environment variable and that 0 turns the limiter off.
- behaviour: the README is rewritten to the page as it is after plan 944 (unit picker on a row); where the page still needs a fixed file the README says "give the unit in the file".
- behaviour: the initial warning line moves only after trimming inside the scope failed; the measured size is written here.
- size: 6 files (0 new, 6 changed); one cause (housekeeping), one plan. A5 is the uncertain part: the composition of the 810 kB initial bundle was not measured while planning.
- F-152 password: NOT fixed by this plan; the script holding it is not on main (branch `feat/912-readiness-run-three-clients`, untouched). Only the ignore rule of the same finding is planned.
- Overlap: 683 (docs/security-go-live.md, other rows); 942 edits the cook view markup, so the style trim runs after it; 944 changes the page the README describes.

### Build (builder)
- A1: `git check-ignore -v test-results/trace.zip anything/test-results/x.png` -> exit 0, rule `.gitignore:95:test-results/`.
- A2: `grep -c "300 / 15 min" docs/security-go-live.md` -> 0; line 51 reads `1000 / 15 min per user` with `DATA_WRITE_LIMIT_MAX`, 0 = off.
- A3: both README greps -> 0.
- A5: initial total 814.02 kB (234.50 kB transfer). Largest inputs: @angular/core 143.6 kB, @angular/router 70.1, src/styles.scss 59.8, @angular/forms 44.9, @angular/common 37.6, zone.js 34.6, lucide-angular 32.7, header.component 30.4. No single file in or out of scope holds the 244 kB over the line, so `maximumWarning` of `initial` is 820 kB (814.02 rounded up to the next 10) in all three budget blocks (production, local-prod, gh-pages). Error line stays 1 MB.
- A4: NOT done. `cook-view.page.scss` is 26.36 kB against 20 kB. Every class selector in it appears in the template or the component, so there is no unused class rule to remove. Merging repeated rule bodies and media blocks would save an estimated 2 kB of the 6.36 needed. Proposed: split the style file in two (`styleUrls` in `cook-view.page.ts`, new `cook-view-body.page.scss`), which needs those two paths.
- A6: `pnpm run build` -> exit 0, "Initial total 814.02 kB", no initial-budget warning; the `cook-view.page.scss` warning remains (26.36 kB), so A6 stays open.
- cook-view spec: 25 of 25 pass.
- behaviour: the initial warning line was changed in all three budget blocks, not two, so they do not drift.

### Build (builder, second attempt, ask 946-1 approved)
- A4: `cook-view.page.scss` split at the "Two-column body" section into itself and `cook-view-body.page.scss` (`styleUrls`, same order, so the cascade is unchanged). No rule removed or edited; `@keyframes cv-chip-pulse` is copied into the second file because Angular renames keyframes per stylesheet. Compiled sizes (sass, compressed): 11467 and 14925.
- A6: `pnpm run build` -> exit 0, "Initial total 814.02 kB", no line for `cook-view.page.scss` or the initial budget.
- `ng test --include=src/app/pages/cook-view/cook-view.page.spec.ts` -> 25 of 25 pass; `node --test scripts/test/style-716.test.mjs` -> 3 pass; `styleFindings` on both style files -> none.
- STOP after the split: `kit-checks.mjs --base origin/orch/readiness-fixes-4` -> fail, 114 findings in `cook-view-body.page.scss` (70 reuse-undeclared, 27 style-raw-spacing, 16 style-duplicate-block, 1 style-local-control) plus `style-duplicate-class 112 → 117`. The check reads every moved line as new code and has no move or waiver rule; clearing the findings would mean restyling, which ask 946-1 excludes.

### Build (builder, third attempt, ask 946-2 answered)
- A4: the split is undone (`cook-view.page.scss` and `cook-view.page.ts` as on the run branch, `cook-view-body.page.scss` removed). The `anyComponentStyle` warning line is 27 kB (was 20 kB) in all three budget blocks of `angular.json`; the error line stays 28 kB. No look change; the higher line applies to every component. This replaces the "under its 20 kB warning line" requirement, by the Human's answer to 946-2.

### Build (builder, retry on review finding rev-1)
- rev-1: the approval is real (ask 946-2, `by: human`, given in the builder's task). The P0 requirement, A4, the matching Critical Question and the lines that still spoke of a trimmed style file now say what was approved. No code or config change.
