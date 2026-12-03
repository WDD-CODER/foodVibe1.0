# Plan 822 — GitHub's own schedule starts the backup and the hourly checks again, and a missing backup opens an alert

Status: draft
Depends-on: none
Snapshot: dd85863c

## Problem Statement

Dandan, 2026-12-03: "lets deal with this now!" — on the finding that GitHub never started `uptime` or `db-backup` on
their schedule. Both workflows reached `main` with #722 (2026-12-02 20:06 UTC). By 2026-12-03 14:20 UTC there was not
one `schedule` run of either: not the hourly `17 * * * *`, not the 5-minute `2-57/5 * * * *`, not the nightly backup at
`17 1 * * *`. Only the runs started by hand exist. The weekly scheduled workflows (`security`, `stale-branches`) do
run, so scheduling works in this repository; the two new schedules were never picked up. GitHub gives no reason.

Dandan does not want a GitHub token held by the outside cron service ("I trust GitHub way more"): everything stays
inside GitHub. The server is kept awake by Dandan's cron service, which only pings the health address (no token), so
the GitHub 5-minute ping is no longer needed.

So:
1. Give GitHub new schedule lines (a changed `cron:` on `main` registers the schedule again), simpler ones: `uptime`
   runs all its checks once an hour, `db-backup` once a night.
2. The hourly run also checks the backup: an alert issue (GitHub emails Dandan) when the newest backup is older than
   26 hours, so a missed night is reported.
3. A second backup on the same day (a run by hand after the night's run) skips itself instead of failing on the
   existing release.

## Goals & Success Criteria

**Primary:** GitHub starts the backup every night and the checks every hour by itself, and a missed backup is
reported by an alert issue within a day.

- [auto] `node --test scripts/test/db-backup-actions.test.mjs scripts/test/uptime-workflow.test.mjs` → exit 0: the
  backup's schedule is `23 1 * * *`; it has a "today already backed up" step before the dump and every later step is
  skipped when it says so; the uptime workflow has exactly one schedule line, `11 * * * *`, and three jobs `health`,
  `errors`, `backup-age` with no `github.event.schedule` condition; `backup-age` reads only the `BACKUP_REPO_TOKEN`
  secret and `BACKUP_REPO` variable and alerts above 26 hours; neither file has a `uses:` line that does not start with
  `actions/`.
- [auto] `pnpm run lint` → exit 0.
- [human] Actions → db-backup → Run workflow twice on the same day: the second run is green and its log says
  `already backed up today (daily-<today>)`.
- [human] Actions → uptime → Run workflow: three jobs, `health`, `errors` and `backup-age`, all green; the
  `backup-age` log shows only a line like `newest backup daily-2026-12-04, 5 hours old`.
- [human] The day after the merge: the Actions list shows `uptime` runs about once an hour marked "scheduled", and a
  `db-backup` run in the night, without anyone starting them.

## Execution Mode
- Parallel: yes — touches only the two workflow files, their tests and the go-live doc.
- Concurrent plans: 683 (draft, also edits `docs/security-go-live.md`, another section: additive).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`.

```scope
.github/workflows/db-backup.yml
.github/workflows/uptime.yml
scripts/test/db-backup-actions.test.mjs
scripts/test/uptime-workflow.test.mjs
docs/security-go-live.md
docs/workflow-kit/manifest.json
```

## Atomic Sub-tasks

- [x] A1: `.github/workflows/db-backup.yml` — the schedule becomes `- cron: '23 1 * * *'`. A new step right after
  "Check secrets", `id: today`, env `GH_TOKEN: ${{ secrets.BACKUP_REPO_TOKEN }}` and
  `BACKUP_REPO: ${{ vars.BACKUP_REPO }}`: `day=$(date -u +%Y-%m-%d)`; when
  `gh release view "daily-$day" --repo "$BACKUP_REPO" > /dev/null 2>&1` succeeds, print
  `already backed up today (daily-$day)` and write `skip=true` to `$GITHUB_OUTPUT`, else `skip=false`. Every later
  step (checkout, setup-node, corepack, install, dump, verify, upload, prune) gets
  `if: steps.today.outputs.skip != 'true'`; "Simulated failure" keeps its own condition. Nothing else changes.
- [x] A2: `.github/workflows/uptime.yml` — `schedule:` has one line, `- cron: '11 * * * *'`. The `if:` lines on
  `health` and `errors` are removed (every run, scheduled or by hand, runs all jobs). A third job `backup-age`,
  `timeout-minutes: 5`, env `BACKUP_REPO: ${{ vars.BACKUP_REPO }}`, `ISSUE_TITLE: 'Server alert: backup missing'`.
  Step "Check backup age" (`id: check`, `set +x`, env `GH_TOKEN: ${{ secrets.BACKUP_REPO_TOKEN }}`): fail with a
  `detail=` line when the secret or the variable is empty; read
  `gh release list --repo "$BACKUP_REPO" --limit 50 --json tagName,createdAt` and take the newest `daily-*` release;
  none → `detail=no daily backup found`; older than 26 hours → `detail=newest backup <tag> is <h> hours old`; print
  only `newest backup <tag>, <h> hours old`. Then "Open or update the alert issue" (`if: failure()`) and "Close the
  alert issue" (`if: success()`), the same shape as the `health` job's two steps, with `GH_TOKEN: ${{ github.token }}`
  on those two steps (the issue lives in this repository; the backup token reaches only the backups repository).
  Rewrite the header comment: the keep-awake ping is Dandan's outside cron service (no GitHub token); this workflow
  runs once an hour: health, error count, backup age.
- [x] A3: `scripts/test/db-backup-actions.test.mjs` — add: "the schedule is 23 1 * * *", "a today step runs before
  the dump", "every step after it is skipped when today's backup exists" (each later step other than "Simulated
  failure" carries `steps.today.outputs.skip != 'true'`). New `scripts/test/uptime-workflow.test.mjs`, same style
  (read the file as lines, no YAML package): exactly one `cron:` line and it is `'11 * * * *'`; no
  `github.event.schedule` anywhere; jobs `health`, `errors`, `backup-age` exist; `backup-age` reads
  `secrets.BACKUP_REPO_TOKEN` and `vars.BACKUP_REPO`; the threshold is 26; no `uses:` line outside `actions/`.
- [x] A4: `docs/security-go-live.md` — "Keeping the server awake (D6)": the keep-awake ping is an outside cron service
  that calls the health address every 5–10 minutes (no token, no secret); the `uptime` workflow runs hourly and
  alerts (health, error spike, backup older than 26 hours). Replace the 5-minute and runner-minutes notes to match.
  Under "Where backups live": nightly at 01:23 UTC; what was seen on 2026-12-02/03 (new schedules not started until
  the `cron:` lines changed) and that the hourly backup-age alert reports a missed night. Never mention a token for
  the cron service.

## Architecture Impact

- INV-none: preserves — CI workflow files, their tests and a doc; no application code, no data model, no write path.

## Reuse Check

- none — workflow steps follow the existing `health` / `errors` job shape; no new shared piece.

## Defaults

- app-list-container — exception — why: no UI; "list" here is `gh release list` in a workflow.
- one-breakpoint-set — exception — why: no UI, no styles.
- row-action-icons — exception — why: no UI, no rows.

## Out of Scope

- Any token or secret held outside GitHub (Dandan, 2026-12-03).
- Changing what the backup contains, its encryption or its retention.
- The outside keep-awake ping itself.

## Technical Considerations

- Backend / API impact: none. Auth / validation: none new. Data / migration: none.
- Security surface: the repository is public, so logs print only tag names, hours and status codes. The backups
  repository's token is used only for `gh release view` / `gh release list` there; issues use `github.token`.
- If GitHub still does not start the new schedules a day after the merge, the Planner reports it and proposes the next
  step (no outside token).

## Execution Notes

- 2026-12-03: the first version (outside cron starting the workflows with a GitHub token) was dropped by the Human
  before it was built; its run `sched-fix` was stopped. Run this version as `sched-gh`.
- Run: `node scripts/run-supervisor.mjs --run sched-gh --plans 822 --approve-asks`.
