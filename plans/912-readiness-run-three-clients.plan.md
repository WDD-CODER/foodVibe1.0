# Plan 912 — Readiness run: three simulated clients check every flow and number

Status: active
Track: feature
Depends-on: none
Snapshot: a77ed0a68a5b6e6af6b56ddb2f4eed24d310ea36

## Problem Statement

FoodVibe is about to get its first paying clients. Before Dandan spends his own time checking, a machine must find
everything a machine can find: three simulated clients (private chef, restaurant, catering) use the app as real
businesses, every calculated number is compared with an approved rules sheet, and the run reports — it never fixes.

The run's full instructions are not in this plan. They live outside the repo, approved by Dandan on 2026-12-15:
`C:\Users\danwe\Documents\foodvibe-readiness\LOOP-PROMPT.md` (the loop's brain file), with `RULES.md`,
`RULES-verify.md` and `inputs\` beside it. This plan only gives the run a branch and a place for its kept scripts.

## Goals & Success Criteria

Goal: Stage A (the first simulated week of all three clients, in one night) ends with a first report; Stage B (the
rest) ends with the final package. No app code changes.

Done when:
- [auto] `C:\Users\danwe\Documents\foodvibe-readiness\FINAL\stage-a.md` exists and every Stage A line of `STATE.md` there is `[x]` or `[!]`.
- [auto] `git diff --name-only origin/main...HEAD` lists only paths under `e2e/readiness/`, `scripts/readiness/` and this plan file.
- [human] Dandan reads `FINAL\stage-a.md` and replies `STAGE B: go` or stops the run.
- [auto] After Stage B: `FINAL\README.md` and the nine files named in section 9 of the brain file exist, and every `STATE.md` line is `[x]` or `[!]`.
- [human] Dandan reads the final package and decides what becomes fix plans.

No `log-query … --level=error` item: the run triggers errors on purpose and changes no app or server code.

## Execution Mode
- Parallel: no. At most two agents at once, one heavy job at a time (brain file, rule 4).
- Concurrent plans: any plan in another slot. This run holds slot wt-1 (4201 / 3001) for several days.
- Isolated DB: yes — the slot's local database only; the run proves it is local at every session start.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating). This run does not touch the hotspots.

```scope
e2e/readiness/**
scripts/readiness/**
```

Outside the repo the run writes only under `C:\Users\danwe\Documents\foodvibe-readiness\`.

## Read Scope

Entire repo. Never `.env` files.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry. For this run a needed change to
app code is never escalated: it is written as a finding.

## Architecture Impact

- INV-1: preserves — no data model change; the run only reads and uses the app.
- INV-2: preserves — no tenancy change; separation between businesses is tested, not altered.
- INV-3: preserves — no cross-document write is added.
- INV-6: preserves — real AI calls go through the app's own screens and the existing server proxy only.

## Reuse Check

- none — test scripts and a data generator under their own folders; no component, util, pipe, service or class is added to the app

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour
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
- As a chef about to give FoodVibe to paying clients, I want every flow and every number checked by machine first, so that my own checks and my first clients do not find what a machine could have found.

## Functional Requirements

### Must Have (P0)
- [ ] The run follows `LOOP-PROMPT.md` exactly; where this plan and that file differ, that file wins.
- [ ] Report only: no app, server or shared code is changed.
- [ ] Kept scripts are named `*.readiness.ts` (not `*.spec.ts`) so a plain `pnpm run e2e` never picks them up; they run through a throwaway Playwright config that points at the slot's port.
- [ ] The local platform-admin login is made with `node server/scripts/set-platform-admin.js --target=local --email=<a run-created local user> --write`; `--target=atlas` is never used.
- [ ] Nothing is merged, shipped or pushed to main. The branch is pushed only as a backup of the kept scripts.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or changed.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Prepare the run and prove the checker catches wrong numbers before trusting it — brain file Phase 0 and 0b: diaries, truth files, checklist, rehearsal with five planted wrong numbers — e2e/readiness/**, scripts/readiness/**
- [x] A2: Three new clients sign up and reach a first costed recipe with no help — brain file Phase 1 — e2e/readiness/**
- [x] A3: The first simulated week of all three clients, every number compared with the approved rules — brain file Phase 2, diary days 1–7 — e2e/readiness/**
- [x] A4: Prove one business can never see or change another's data — brain file deep check 1 — e2e/readiness/**
- [x] A5: Give Dandan the first report and stop until he says go — FINAL/stage-a.md, servers stopped, loop ended — outside the repo
- [x] B1: The second simulated week of all three clients — brain file Phase 2, diary days 8–14 — e2e/readiness/**
- [ ] B2: The remaining deep checks, worst risks first — brain file deep checks 2–16, including the volume generator — e2e/readiness/**, scripts/readiness/**
- [ ] B3: Sweep every page for language, silent errors and consistency — brain file Phase 4 — e2e/readiness/**
- [ ] B4: Write the guide content, module fit, flow proposals, action catalog and phrase book, and get the blind consultant's opinion — brain file Phase 5 — outside the repo
- [ ] B5: Hand Dandan the final package — brain file Phase 6, nine files and the opening page — outside the repo

## Technical Considerations
- `playwright.config.ts` has `testDir: './e2e'` and a fixed base address of 4200; the run never edits it.
- Sign-up is limited to 5 per server start; the slot's backend is restarted between clients when needed.
- wt-1's servers are stopped by the kit's own tests during kit work; no kit run may start while this run is live.

## Out of Scope
- Fixing anything the run finds (fix plans follow Dandan's reading of the reports).
- The live server and the live database.
- The zero-cost price option (R-10, postponed by Dandan).

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-15, Planner session — brainstormed and approved step by step: `report only`, `all of it`, `hybrid`, `rules sheet first`, `r1 is a bug`, `zero per supplier` (postponed), `volume yes`, `rules done`, `approved`, `700 per day`, `slot 1`, and a Stage A first report before the long run.
- Architect + PM review (Planner, 2026-12-15): scope is two new folders, no invariant touched, no hotspot, no reuse row; a fresh-agent builder check of the brain file found 7 wrong claims and 8 blockers, all corrected in the file before approval; a second agent verified the six unsure rules (R-52 corrected in RULES-verify.md).
- behaviour: kept scripts use the `.readiness.ts` suffix — simplest way to keep them out of the default e2e run.
- decision: behaviour: run in slot wt-2 (4202 / 3002) instead of wt-1, which plan 911 held on 2026-12-15 — Dandan's `run in wt-2` — reverse: re-take the plan in wt-1.
- decision: seen: this plan's `- Isolated DB: yes` line does not match slot-serve's `/^Isolated DB:/m`, and `MONGO_LOCAL_URI` is not in the shell, so the run uses the shared local `foodvibe` database (proven local by a marker sign-up).
- decision: Dandan 2026-12-16 "narrow week 2": B1 runs in full; B2 only deep checks 2, 5, 9, 10, 11, 12, 15; then FINAL/01-bugs.md and stop for fixes. The rest of B2, B3, B4 and B5 wait for the post-fix checkup, which starts by re-running every kept script. Milestones A1–A5 ticked 2026-12-16 (Stage A closed with FINAL/stage-a.md).
