# Git Standards

> Load this file when: committing, pushing, creating PRs, renaming branches, or any git write operation.

---

## Branch & commit rules

* `main` is protected. Never write on `main`. Work only on `feature/`, `fix/`, or `chore/` branches.
* The Human commits and pushes by default. `git-agent` prepares the diff and the commit message only; nobody commits or pushes unless the Human asks and approves after the prep. `/ship`'s lanes (`.claude/commands/ship.md`) are that approval, ULTRA-TRIVIAL's zero-confirmation commit included. GitHub MCP = read only.
* **`gh`/git writes in agent sessions:** the session's `GITHUB_TOKEN` is a limited token with no push or merge permission here, while the keyring holds a full one that is inactive as long as `GITHUB_TOKEN` is set. Prefix `git push`, `gh pr create` and `gh pr merge` with an empty assignment: `GITHUB_TOKEN= gh pr create …` (`gh auth status` shows which one is active). Keep them simple enough for Claude Code's Bash check, which refuses what it cannot parse even with `Bash(*)` allowed: no `env -u`, no `cd <dir> &&` (use `git -C <path>` / `gh -R <owner>/<repo>`), long PR text via `--body-file <file>`.
* **Shell writes are guarded like Edit/Write.** The `branch-guard` and `scope-guard` hooks also run on `Bash`: a
  redirect (`>`, `>>`, a heredoc), `tee`, `sed -i`, or a `cp`/`mv` target on `main` or outside the plan's
  Read-Write Scope is refused the same way (`BRANCH_GUARD:` / `SCOPE_GUARD:`). Write to a literal path — a `$VAR` or
  `$(...)` target is refused where a write needs a check. Outside a slot, a branch that names a plan (`feat/NNN-<slug>`,
  or `.worktree-plan` in a run's merge folder) is held to that plan's scope. An out-of-scope need goes to the Human as
  `approved: <path>`, never round the guard.
* **Strict mode for complex shell writes.** On a guarded folder, a Bash command that writes and also uses `$(…)`, `${…}`,
  backticks, `<(…)`, `[[`, `((`, `$'…'` or `eval` is refused ("the guard cannot verify every target") unless every write in
  it is a top-level redirect, `tee`, `cp`/`mv`/`install`/`ln`, `touch`, `truncate` or `sed -i`/`perl -i` to a plain literal
  path. It is also refused when any word in it is a shell, an interpreter (`node`, `python*`, `awk`, `perl` …), a wrapper
  (`env`, `xargs`, `find`, `timeout` …) or `eval`/`source`/`exec`/`dd`, when an arithmetic or test expression holds a
  name, or when a substitution holds a `>` redirect. Why: shell parsing kept producing new ways to hide a write, so this
  fails closed. Instead: write the file with the Write/Edit tool, or use a plain redirect to a literal path
  (`echo "$(date)" > notes.md` is fine).
* Secrets live in `.env` only. Never stage, commit, or print secrets. Never weaken `.gitignore`.
* `npm run build` passes before any commit, `npm run lint` before a milestone is signed off.
* Prefer Conventional Commits (`type(scope): subject`). Focus the body on why, not what.
* Never force-push to `main`/`master`. Avoid destructive git ops unless Human explicitly requests them.
* **Todo sync on ship approval (before commit):** the matching todos and plan sub-tasks are marked `[x]` in the **same** commit as the job (`docs/agent/job-validation.md` Path A), never in a follow-up push.

### `gh` in a fork, and when `gh pr edit` fails

* **Name the repo on every `gh` call.** In a fork, `gh` picks the *parent* repository as its default, so `gh pr create`
  fails with "No commits between <parent>:main and …" (or a PR lands in the wrong repo). Read the repo
  `origin` points at once — `git remote get-url origin` (`https://github.com/<owner>/<repo>.git` or
  `git@github.com:<owner>/<repo>.git`) — and pass it literally: `gh pr create -R <owner>/<repo> --base main …`,
  `gh pr view <n> -R <owner>/<repo>`, `gh pr checks <n> -R <owner>/<repo>`, `gh pr merge <n> -R <owner>/<repo> …`.
  Outside a fork the flag is harmless, so use it always.
* **`gh pr edit` can fail on a deprecated GitHub API** (`GraphQL: Projects (classic) is being deprecated …
  (repository.pullRequest.projectCards)`), even for a body-only edit. Edit the PR through the REST API instead: write the
  body to a file, then `gh api -X PATCH repos/<owner>/<repo>/pulls/<n> -F body=@<file>` (`-f title=<title>` for the
  title). The same call works for an issue: `repos/<owner>/<repo>/issues/<n>`.

### Pull-request checks and branch clean-up (plan 497)

* **`rules` check** (`.github/workflows/rules.yml`, runs on every PR and every push to `main`, not skipped for docs-only
  changes): `npm run lint:icons`, `npm run lint:no-native-select`, `node scripts/plan-ledger-check.mjs`,
  `node scripts/kit-manifest-check.mjs`, `node scripts/breadcrumbs-check.mjs`, and on PRs
  `node scripts/ci-scope-check.mjs`. Run the same commands locally before a PR; a red `rules` check names the file in
  its log.
* **Scope check:** a `feat/NNN-*` branch is held to its `plans/NNN-*.plan.md` `## Read-Write Scope` (`scope-check.mjs
  --diff` against the PR base). Any other branch name is skipped. An out-of-scope file is added to the plan's scope
  block with the Human's `approved: <path>`, or dropped.
* **Not required yet.** Neither `ci` nor `rules` is a required check on `main`; making them required is a Human decision
  after a week of green runs. `ci.yml`, `security.yml`, `todo-sync.yml` and `brain-capture-reminder.yml` are kit-owned;
  `rules.yml` and `stale-branches.yml` are project-only (not in the kit).
* **Merged branches delete themselves** once the repo setting "Automatically delete head branches"
  (`delete_branch_on_merge`) is on. The Human sets it once:
  `GITHUB_TOKEN= gh api -X PATCH repos/<owner>/<repo> -f delete_branch_on_merge=true`; check it with
  `GITHUB_TOKEN= gh api repos/<owner>/<repo> --jq .delete_branch_on_merge` (expect `true`). It only removes the
  branch of a merged PR, so a branch merged without a PR still needs `git push origin --delete <branch>`.
* **Weekly stale-branch report.** `.github/workflows/stale-branches.yml` (Mondays 06:00 UTC, or Actions tab, Run
  workflow) creates or updates one issue titled "Stale branches" that lists unmerged branches with no commit for 30+
  days. It never deletes anything.

**After opening a PR:** run `gh pr checks --watch` once. Jobs that never started (no Actions budget), or CI switched here (`node scripts/local-ci.mjs --which` says local; the Human's `ci local` / `ci github` run `--use local|github`) → `node scripts/local-ci.mjs --pr <n>` at once, no question (`docs/agent/local-ci.md`). Any other failing check → offer the fix loop now
(`docs/agent/pr-check-fix-loop.md`) or leaving it; never start it without asking. Then the Post-push Merge Gate below.

---

## Post-push Merge Gate (mandatory)

Applies after **any** successful `git push` of a `feature/` / `fix/` / `chore/` branch (agent-run or Human-asked). Never treat “pushed” or “PR URL returned” as session-complete for mergeable work.

**Brain capture is part of this gate when `review.learn` is not `off`** (this project: `on`; `off` → the banner reads `BRAIN CAPTURE — off` and nothing is proposed or written). After every push or PR create, include the block per `docs/agent/brain-capture.md` (extraction, usefulness gate, required shapes); `none durable` is the common case. A proposal is **path + one-line title** in the banner and the **full draft body** in a fenced markdown block directly below it; a title alone is invalid. Two entries (pattern + paired gotcha) are allowed.

### Feature-complete / chore cleanup / explicit PR work

End the turn with the combined visual block below and **wait** for Human choice. Do not auto-merge before that reply.

```text
╔══════════════════════════════════════════════════════════╗
║  MERGE GATE — push succeeded                             ║
║  Branch: {branch}                                        ║
║  PR:     {url or "none yet — will create on merge"}      ║
║  BRAIN CAPTURE — proposed | none durable                 ║
║    docs/brain/… — "one-line title" (draft below)         ║
║    writes automatically with your reply below            ║
║    (say "no brain" / "brain edit …" to opt out / revise) ║
║                                                          ║
║  Reply:  merge  |  later  |  open-pr-only                ║
║  (merge = approve merge to main + delete remote branch)  ║
╚══════════════════════════════════════════════════════════╝
```

| Reply | Action |
| --- | --- |
| `merge` | Brain draft, then: if no open PR, `gh pr create`. Then merge — outside a slot `gh pr merge --merge --delete-branch`; inside a `wt-N` slot see "Merging from a slot" below. Never force-merge. Never merge without this literal word — a `Y`, `--yes` or "ship fast y" is not a merge. A `merge` already in the `/ship` request (e.g. `/ship fast merge`) counts as this reply: don't stop to ask again. The merge guard refuses `gh pr merge` while a check fails or runs, or without this reply; jobs that never started for lack of Actions budget pass only with a passing `local-ci` run on this PC. |
| `later` | Brain draft. Leave branch/PR open. Put the PR URL in session Next Steps. Stop. |
| `open-pr-only` | Brain draft. Ensure a PR exists (`gh pr create` if needed). Do **not** merge. Re-show Merge Gate after PR URL is known, or stop if Human said later. |

Dirty-tree merge fallback (same as `/ship`): if `gh pr merge --merge --delete-branch` fails due to a dirty local tree, use `gh pr merge {n} --merge --auto`. Do not stash/commit unrelated dirty files to unblock merge.

**Merging from a slot** (`node scripts/lib/slot.mjs --describe` prints `WORKER:`): never pass `--delete-branch` — after merging it switches the local checkout to `main`, which takes the Worker out of its slot. Instead:

```bash
node scripts/slot-stop.mjs
node scripts/branch-autodelete-check.mjs
gh pr merge {n} --merge
git push origin --delete <branch>   # only on AUTODELETE: manual or unknown
git fetch origin --prune
node scripts/free-merged-slots.mjs
```

The first line stops the slot's dev servers (servers are off unless a session needs them). The fetch matters: `gh` merges on GitHub, so without it `origin/main` is one commit behind. The last line frees the slot: it stops any server still running there, detaches to `origin/main` (idle) and clears `.worktree-plan`, so a later "pull main" cannot fast-forward the merged branch. Stay in the slot folder. Do not `cd` to the main folder and do not check out `main`. Next job: the Human runs `/clear`, then `take plan NNN` in the same slot — `take-plan.mjs` fetches, releases the merged branch, and claims the new plan without starting servers (`node scripts/slot-serve.mjs` starts them when a step needs the app).

`branch-autodelete-check.mjs` says whether the repo already deletes a merged branch. `AUTODELETE: auto` (the repo setting `delete_branch_on_merge`, or a workflow on `pull_request` that deletes branches) → skip `git push origin --delete`: GitHub removes the branch. `AUTODELETE: manual` or `AUTODELETE: unknown` → delete it as above. `git fetch origin --prune` and `free-merged-slots.mjs` run in every case. A `git push origin --delete` rejected because the branch is already gone (`remote ref does not exist`) means it was deleted: not a loose end, never reported as open.

### Plan close after the merge (every repo, every lane)

After every merge, check whether the merged work finished a plan: run `node scripts/plan-close.mjs --dry-run`. It lists each open plan whose Atomic Sub-tasks are all ticked (and no `[auto]` Done-when item is open). When it lists any, run `node scripts/plan-close.mjs` — it sets `Status: done` and files the plan under `plans/<range>/` — then commit only `plans/` with `plan(NNN): close — merged` and push (plans may be written on `main`). Never move a plan by hand. Skip it when `todo-sync` already closed the plan on origin (the script reports `already closed`). A plan that is not fully ticked stays open — never force it. When the `todo-sync` workflow could not run (no Actions budget), `node scripts/local-ci.mjs --close-plans` runs its steps instead (`docs/agent/local-ci.md`).

### Brain capture — auto-write with opt-out

"Brain draft" above: the gate reply writes the shown draft **verbatim** to `docs/brain/**` (a gotcha: appended to the matching `gotchas/<domain>.md` per `docs/brain/gotchas.md`; a new file under `patterns/`; the next number under `decisions/`) and commits it on the PR branch, or in a tiny follow-up when already merged. With the reply, `no brain` / `skip brain` leaves it out and `brain edit …` revises and re-shows it first.

### Checkpoint / milestone push

When the push is an incomplete brief checkpoint (or the Human said "no PR" / "checkpoint"), show this instead and do **not** offer merge:

```text
╔══════════════════════════════════════════════════════════╗
║  CHECKPOINT — DO NOT MERGE YET                           ║
║  Branch: {branch}                                        ║
║  Reason: milestone / brief incomplete / no-PR requested  ║
║  BRAIN CAPTURE — proposed | none durable                 ║
║    docs/brain/… — "one-line title" (draft below)         ║
║                                                          ║
║  Keep working on this branch. Merge only when feature-   ║
║  complete (or Human explicitly asks to merge).           ║
║  Draft above writes automatically — reply "no brain" /   ║
║  "skip brain" now to opt out, or "brain edit …" to revise║
╚══════════════════════════════════════════════════════════╝
```

No reply is due at a checkpoint, so the draft is written as soon as it is shown and committed with the next ship cycle; `no brain` before that takes it out again.
