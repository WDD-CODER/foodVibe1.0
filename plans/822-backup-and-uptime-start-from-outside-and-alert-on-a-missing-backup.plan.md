# Plan 822 — The nightly backup and the uptime checks can be started from outside GitHub, and a missing backup opens an alert

Status: draft
Depends-on: none
Snapshot: dd85863c

## Problem Statement

Dandan, 2026-12-03: "lets deal with this now!" — on the finding that GitHub never started `uptime` or `db-backup` on
their schedule. Both workflows reached `main` with #722 (2026-12-02 20:06 UTC). By 2026-12-03 14:20 UTC there was not
one `schedule` run of either: not the hourly `17 * * * *`, not the 5-minute one, not the nightly backup at `17 1 * * *`.
Only the runs started by hand (`workflow_dispatch`) exist. The weekly scheduled workflows (`security`,
`stale-branches`) do run. GitHub gives no reason for a schedule it skips.

The server is kept awake by Dandan's own cron service, so the risk is the backup: no night produced a backup, and
nothing said so. Two fixes, both needed:

1. Dandan's cron service starts the two workflows through GitHub's `workflow_dispatch` API (hourly `uptime`, nightly
   `db-backup`), so they no longer depend on GitHub's scheduler. The schedules stay as a second trigger.
2. Because two triggers can both fire, the backup skips itself when today's backup already exists; and the hourly
   uptime run opens an alert issue when the newest backup is older than 26 hours, so a missed night is reported.

## Goals & Success Criteria

**Primary:** a missing nightly backup is reported by an alert issue within a day, and a second start on the same day
does not fail or make a second copy.

- [auto] `node --test scripts/test/db-backup-actions.test.mjs scripts/test/uptime-workflow.test.mjs` → exit 0: the
  backup has a "today already backed up" step before the dump, and every later step is skipped when it says so; the
  uptime workflow has a `backup-age` job that runs on `workflow_dispatch` and on `17 * * * *`, reads only the
  repository's `BACKUP_REPO_TOKEN` secret and `BACKUP_REPO` variable, uses no third-party action, and alerts above
  26 hours.
- [auto] `pnpm run lint` → exit 0.
- [human] Actions → db-backup → Run workflow, twice on the same day: the first run uploads `daily-<today>` (or says it
  already exists); the second run is green and its log says `already backed up today (daily-<today>)`.
- [human] Actions → uptime → Run workflow: three jobs, `health`, `errors` and `backup-age`, all green; the
  `backup-age` log shows only a line like `newest backup daily-2026-12-04, 5 hours old`.
- [human] After Dandan's cron service has the two new jobs (steps in `docs/security-go-live.md`): the next morning the
  Actions list shows a `db-backup` run of the night, and `uptime` runs about once an hour.

## Execution Mode
- Parallel: yes — touches only the two workflow files, their tests and the go-live doc.
- Concurrent plans: none on these files.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`.

```scope
.github/workflows/db-backup.yml
.github/workflows/uptime.yml
scripts/test/db-backup-actions.test.mjs
scripts/test/uptime-workflow.test.mjs
docs/security-go-live.md
```

## Atomic Sub-tasks

- [ ] A1: `.github/workflows/db-backup.yml` — a new step right after "Check secrets", `id: today`, env `GH_TOKEN:
  ${{ secrets.BACKUP_REPO_TOKEN }}` and `BACKUP_REPO: ${{ vars.BACKUP_REPO }}`: `day=$(date -u +%Y-%m-%d)`; when
  `gh release view "daily-$day" --repo "$BACKUP_REPO" > /dev/null 2>&1` succeeds, print
  `already backed up today (daily-$day)` and write `skip=true` to `$GITHUB_OUTPUT`, else `skip=false`. Every later
  step (checkout, setup-node, corepack, install, dump, verify, upload, prune) gets
  `if: steps.today.outputs.skip != 'true'`; "Simulated failure" keeps its own condition. Nothing else changes.
- [ ] A2: `.github/workflows/uptime.yml` — a third job `backup-age`, `if: github.event_name == 'workflow_dispatch' ||
  github.event.schedule == '17 * * * *'`, `timeout-minutes: 5`, env `GH_TOKEN: ${{ secrets.BACKUP_REPO_TOKEN }}`,
  `BACKUP_REPO: ${{ vars.BACKUP_REPO }}`, `ISSUE_TOKEN: ${{ github.token }}`, `ISSUE_TITLE: 'Server alert: backup
  missing'`. Step "Check backup age" (`id: check`, `set +x`): fail with a `detail=` line when either setting is empty;
  read `gh release list --repo "$BACKUP_REPO" --limit 50 --json tagName,createdAt` and take the newest `daily-*`
  release; none → `detail=no daily backup found`; older than 26 hours → `detail=newest backup <tag> is <h> hours old`;
  print only `newest backup <tag>, <h> hours old`. Then "Open or update the alert issue" (`if: failure()`) and "Close
  the alert issue" (`if: success()`), the same shape as the `health` job's two steps but with
  `GH_TOKEN: ${{ env.ISSUE_TOKEN }}` on those steps (the issue lives in this repository, the backup token reaches only
  the backups repository). Update the header comment: three checks, and that the jobs may also be started by an outside
  cron through `workflow_dispatch`.
- [ ] A3: `scripts/test/db-backup-actions.test.mjs` — add: "a today step runs before the dump" and "every step after
  it is skipped when today's backup exists" (each later `- name:` / `- uses:` step, other than "Simulated failure",
  carries `steps.today.outputs.skip != 'true'`). New `scripts/test/uptime-workflow.test.mjs`, same style (read the
  file as lines, no YAML package): the `backup-age` job exists; its `if:` names `workflow_dispatch` and
  `'17 * * * *'`; it reads `secrets.BACKUP_REPO_TOKEN` and `vars.BACKUP_REPO`; the threshold is 26; the file has no
  `uses:` line that does not start with `actions/`.
- [ ] A4: `docs/security-go-live.md` — in "Keeping the server awake (D6)" and next to "Where backups live", a short
  part "Starting the checks from your cron service": GitHub's scheduler skipped both workflows for their first day
  (2026-12-02/03), so the outside cron starts them. Steps: create a fine-grained GitHub token, only the repository
  `WDD-CODER/foodVibe1.0`, permission Actions: Read and write, nothing else; in the cron service add two jobs, method
  POST, headers `Accept: application/vnd.github+json`, `Authorization: Bearer <token>`,
  `X-GitHub-Api-Version: 2022-11-28`, body `{"ref":"main"}`: URL
  `https://api.github.com/repos/WDD-CODER/foodVibe1.0/actions/workflows/uptime.yml/dispatches` every hour, and
  `…/workflows/db-backup.yml/dispatches` every night at 03:30 Israel time; a good answer is status 204. Replace the
  "Honest notes" line about late scheduled runs with what was seen. Add the "backup missing" alert to the backup part.

## Architecture Impact

- INV-none: preserves — CI workflow files, their tests and a doc; no application code, no data model, no write path.

## Reuse Check

- none — workflow steps follow the existing `health` / `errors` job shape; no new shared piece.

## Defaults

- app-list-container — exception — why: no UI; "list" here is `gh release list` in a workflow.
- one-breakpoint-set — exception — why: no UI, no styles.
- row-action-icons — exception — why: no UI, no rows.

## Out of Scope

- Changing what the backup contains, its encryption or its retention.
- Moving the keep-awake ping off Dandan's cron service, or any paid monitor.
- Investigating GitHub's scheduler further.

## Technical Considerations

- Backend / API impact: none. Auth / validation: the new token is held by Dandan's cron service, scoped to one
  repository and to Actions only — it can start or cancel workflows, not read secrets or code. Data / migration: none.
- Security surface: the repository is public, so logs print only tag names, hours and status codes. The backups
  repository's token is used only for `gh release view` / `gh release list` on that repository; issues use
  `github.token`.
- A dispatch started by the API runs `health`, `errors` and `backup-age` together (the `if:` lines already accept
  `workflow_dispatch`).

## Execution Notes

- Run: `node scripts/run-supervisor.mjs --run sched-fix --plans 822 --approve-asks`.
