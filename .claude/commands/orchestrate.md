---
description: Run saved plans unattended into one run branch with scripts/run-plans.mjs — starts it under the supervisor right after a dry run that says WOULD START yes, reads the result from status.json; on the Human's `merge it` it opens the PR, gets CI green and merges the run branch.
---

# /orchestrate — run saved plans with run-plans.mjs (FoodVibe)

Usage: `/orchestrate <NNN,NNN,…> [<run name>] [remote]` — `remote`: a plan's main-folder backend runs on the remote
database for this run (`--db remote` added to every `run-plans.mjs` line below). The loop is a script (`docs/agent/orchestrator.md`): only the builder and the
reviewer are model calls. This command starts no workflow and no agent; it runs the script and reads its files.

## 1. Check the request

- Plan numbers only (1–4 digits, comma-separated); a run name is lower-case letters, digits and dashes (default
  `run-<first plan>`). Anything else: say what is wrong and stop.
- Run the dry run and show its output as it is:

  ```
  node scripts/run-plans.mjs --dry-run --run <run> --plans <NNN,NNN>
  ```

- `WOULD START: no — …`: stop and show the reason (an open Critical Question, a lint problem, the preflight). Fix the plan or the environment first; never edit around a refusal.
- A `PROBLEM readiness question` (tests, the manifest, a QA login): show it as one question with `approve` ⏎; on `approve` rerun the dry run and start with `--approve-asks` (a missing QA login is fixed in `.env` first; `docs/agent/orchestrator.md` → Questions up front).

## 2. Start the run at once

After `WOULD START: yes`, start it at once (no reply asked; the dry run was the check):
`node scripts/run-supervisor.mjs --run <run> --plans <NNN,NNN>` (with `--then "<next run> --plans <NNN,…>"` the next run starts when this one finishes with nothing parked). It prints `SUPERVISOR_STARTED <pid>` and returns:
the supervisor runs the run outside this session, so closing the session does not stop it. Beside a run still
running, a second one starts only with 4 GB of free memory (`node scripts/run-supervisor.mjs --free-mem`).
Print the watch line (one line per plan: state, round, tier and model, minutes in it, last `calls.csv` row; the run's
own log is `.claude/orchestrator-runs/<run>.console.log`, appended):
`cd "<main folder>"; node scripts/orch-state.mjs watch --run <run>`. Then end the turn: no background shell wait (low
memory stops those) and no recurring session check (each tick is a model turn that costs tokens while nothing
happens). The run tells the Human itself (a desktop notice, and the phone with `ORCH_PUSH_URL`) when it asks or ends,
and each message of the Human puts the open cards in front of the session (the `UserPromptSubmit` hook). At the
Human's next message, run `watch` once: a run that ended (`STARTING` and `RUNNING` are the live states) goes to 4.

## 3. Deaths and rate limits

The supervisor relaunches a run that died (up to 3 times, with 4 GB of free memory) and a run stopped by a rate
limit (after the reset); a supervisor that died itself is brought back by the restarter (`node scripts/run-restarter.mjs --once`, every 10 min once registered with `scripts/run-restarter-schedule.ps1 -Register` as administrator). This session never relaunches a run itself and never sends the Human to a terminal for it.
A question stops only its own plan: print every `ASK` card `watch` shows as soon as it appears, without waiting for the
run's end; the Human answers with the card's line (`node scripts/orch-state.mjs answer --run <run> --id <id> --choice <n>`).
Never ask the Human a question the card marks "the Human or the advisor answers" when its recommendation answers it,
unless the Human asked to be asked.

## 4. The result

Read `.claude/orchestrator-runs/<run>/status.json` and print: merged, parked (each with its reason), skipped (each with
its reason), `Decided without you: <n>` (`status.selfDecided`; read that report section before `merge it`), `stopReason` when set, the report (`.claude/orchestrator-runs/<run>.md`) and `calls.csv` beside the status
file; every stop is in `status.json` `stops[]`; each `make this a default?` line of the run notes with its `default yes <id>` ⏎ reply (`.claude/skills/product-defaults/SKILL.md`). **The merge is the Human's yes, the work is yours.** Never hand the Human commands to type: end with one line, `merge it` ⏎. Only on that reply (or merges pre-approved): `gh pr create --base main --head orch/<run> --body-file .claude/orchestrator-runs/<run>.md`, wait for its checks (jobs that never started for lack of Actions budget, or CI switched here per `local-ci.mjs --which`: `node scripts/local-ci.mjs --pr <n>` in the run's merge folder, `docs/agent/local-ci.md`), fix a failing one per `docs/agent/pr-check-fix-loop.md` (2 rounds, on the run branch), then `gh pr merge <n> --merge` (the merge guard checks the yes and the checks; no dialog). Never merge without that yes, never push to `main`. After the merge: say what is still open and where each item is written (the PR, a plan's Execution Notes, the todo list); write down anything that lives only in the chat first; then end with one reply button — nothing open: `/clear` ⏎; work still going: `/compact focus on <the job and its open items>` ⏎. The button is only offered, never run by the session (only the Human types `/clear` or `/compact`). An exception list still waiting for the Human's reply, or `[human]` cards not yet answered, count as open: offer `/compact`, never `/clear`, so the reply still reaches `decision-log.mjs grade`. With the result, unless `review.learn` is `off` (this project: `exception`), show the exception list once, as it is: `node scripts/decision-log.mjs exception-list --run <run>` (what the run decided on its own, then what triage asked; `docs/agent/decision-review.md` §2). It never waits: `merge it` and the cards go on at once. On the Human's reply, any time in this session: `node scripts/decision-log.mjs grade --list .claude/orchestrator-runs/<run>/exception-list.json --run <run> --reply "<the reply>" --dir ../foodVibe1.0-orch-merge-<run>`, then the learning step (`decision-review.md` §3); a session that ends with no reply runs the same with `--no-reply` instead of `--reply` (every listed item `unshown`, never asked again). Card replies and notes: `decision-log.mjs cards` / `note`; notes go to the sorter (`decision-review.md` §5).

## 5. The cards — without being asked

Right after 4, when the report lists human items: a card that needs the app → serve the run branch in an idle slot (`node scripts/slot-serve.mjs --ref orch/<run>`); check every card URL answers (fix a failed start first); print the cards (`docs/agent/job-validation.md` → Format) at once, never after a `cards` reply; when the Human replies, check the URLs answer again.

**The style check — once per run, never per plan.** When the final gate passed and a merged plan changed a page, in that same served slot (serve it as above if no card needed the app), under the heavy lock's rules like any heavy job: `node scripts/lib/heavy-lock.mjs run -- node scripts/styleqa/run.mjs --changed --layers=static,sweep` (the pages the run's merges changed since `origin/main`; skip it when the project has no `docs/qa/styleqa-pages.json` or the sweep layer is not installed — exit 2 — and say so in one line). Add `## Style check` to the run report (`.claude/orchestrator-runs/<run>.md`, before the PR is opened): the report path, the finding count per page and the top groups (same check on several pages). Each top group becomes one follow-up plan draft for the Planner (title, pages, finding IDs, the check that fails) — listed in the report, never saved or built by this session. Findings never block `merge it`. A plan never carries a style-check `[auto]` line: save-plan and the dry run refuse one.
