---
description: Run small lite plans (Lane: lite) through the orchestrator with a lean gate — the dry run with --lite, then the supervisor with --lite; the rest is /orchestrate.
---

# /orchestrate-lite — small plans through run-plans.mjs, the lite lane (FoodVibe)

Usage: `/orchestrate-lite <NNN,NNN,…> [<run name>] [remote]` — for small tasks: a plan whose header says `Lane: lite`
(template `.claude/references/lite-plan-template.md`). Use it instead of building in this session with helper agents:
a run's builder is pinned to the build tier and its gate is lean (`docs/agent/orchestrator.md` → The lite lane).

## The lite lane

- **Limits** (the dry run refuses a plan that breaks one): at most 8 scope lines, each one file (no glob, no folder),
  none under `security.sensitivePaths`, and `- INV-none: preserves — …` as the whole Architecture Impact.
- **Gate per plan:** build, lint, the tests related to the changed files (`commands.testRelated`, given the files),
  the scope and diff checks and the plan's own `[auto]` commands. The full suites and `orchestrator.ciMirror` run once,
  at the run's final gate (`orchestrator.finalGate`).
- **One builder on the build tier, one fix round.** A second failure, a file outside the scope, a database write or
  any question parks the plan with `promote: full lane` — write it as a full plan and run `/orchestrate`.

## 1. Check the request

- Plan numbers only (1–4 digits, comma-separated); a run name is lower-case letters, digits and dashes (default
  `lite-<first plan>`). Anything else: say what is wrong and stop.
- Run the dry run and show its output as it is:

  ```
  node scripts/run-plans.mjs --lite --dry-run --run <run> --plans <NNN,NNN>
  ```

- `WOULD START: no — …`: stop and show the reason. A `lite limit:` problem means the plan is not lite: offer to
  rewrite it as a full plan for `/orchestrate`; never stretch the limits.

## 2. Start the run at once

After `WOULD START: yes`, start it at once (no reply asked):
`node scripts/run-supervisor.mjs --lite --run <run> --plans <NNN,NNN>`. It prints `SUPERVISOR_STARTED <pid>` and
returns. From here everything is `/orchestrate` sections 2–5 (`.claude/commands/orchestrate.md`): the watch line, the
background wait, asks, deaths and rate limits, the result from `status.json`, `merge it` ⏎ and the cards.

## 3. A parked lite plan

Each `promote: full lane` park in `status.json` gets one line: the plan, the reason, and the offer
`promote <NNN>` ⏎ — on that reply, rewrite the plan in the full template (remove `Lane: lite`) and offer `/orchestrate`.
