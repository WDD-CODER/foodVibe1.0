# Plan 814 — The backup workflow sets up pnpm without a third-party action

Status: draft
Depends-on: none
Snapshot: ad4869c7

## Problem Statement

A security review (2026-12-02) flagged `.github/workflows/db-backup.yml:41` (plan 793): `- uses: pnpm/action-setup@v4`
runs a third-party action by a moving tag. Whoever controls that tag can change the code that runs inside the job, and
this job holds the strongest secrets of the repository: `BACKUP_MONGO_URI` (read access to the live database),
`BACKUP_PASSPHRASE` and `BACKUP_REPO_TOKEN` (write access to the private backups repo). Dandan, 2026-12-02: "plan the
pin fix".

The job needs no third-party action at all: `package.json` and `server/package.json` both declare
`"packageManager": "pnpm@10.34.6"`, so Node's own Corepack can provide that exact pnpm.

`ci.yml` and `security.yml` use the same action (and `gitleaks/gitleaks-action@v2`, `semgrep/semgrep-action@v1`), but
they are kit-owned (`docs/workflow-kit/kit-owned.json`) and are fixed in the kit (kit plan, pin by commit SHA, then
kit-sync) — not here.

## Goals & Success Criteria

**Primary:** the backup job runs only GitHub's own actions (`actions/*`) and the repository's own scripts.

- [auto] `node --test scripts/test/db-backup-actions.test.mjs` → exit 0: every `uses:` line of `.github/workflows/db-backup.yml` starts with `actions/`, and a step runs `corepack enable` after `actions/setup-node`.
- [auto] `node scripts/kit-manifest-check.mjs --root .` → exit 0
- [auto] `node scripts/ci-scope-check.mjs --checkout-branch` → exit 0
- [human] After merge, once the backup secrets are set (plan 793's setup): GitHub → Actions → db-backup → Run workflow
  → the run is green, the "Install server" step shows pnpm 10.34.6, and a new `daily-<date>` release appears in the
  backups repo.

## Execution Mode
- Parallel: yes — no open plan writes `.github/workflows/db-backup.yml`.
- Concurrent plans: none on this file.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`.

```scope
.github/workflows/db-backup.yml
docs/security-go-live.md
scripts/test/db-backup-actions.test.mjs
docs/workflow-kit/manifest.json
```

## Atomic Sub-tasks

- [x] A1: In `.github/workflows/db-backup.yml`, replace the two steps `- uses: pnpm/action-setup@v4` and
  `- uses: actions/setup-node@v4` (with `cache: pnpm`) by, in this order:
  1. `- uses: actions/setup-node@v4` with `node-version: '22'` and no `cache` line;
  2. `- name: Enable pnpm (Corepack, version from package.json)` with `run: corepack enable`;
  3. the existing "Install server" step unchanged (`working-directory: server`, `pnpm install --frozen-lockfile`).
  Leave every other step, the `permissions`, the schedule and the secret checks as they are. The lost dependency cache
  costs well under a minute once a day.
- [x] A1b: New `scripts/test/db-backup-actions.test.mjs` (node:test, reads the workflow file as text, no YAML
  library): fails when any `uses:` value does not start with `actions/`, or when no `corepack enable` step follows the
  `actions/setup-node` step.
- [x] A2: In `docs/security-go-live.md`, under the backup section of plan 793, add one line: the backup job uses only
  GitHub's own actions; pnpm comes from Corepack at the version in `package.json`, so no third-party code runs next to
  the backup secrets.

## Architecture Impact

- INV-none: preserves — a CI workflow step changes; no app code, route, data model or secret handling in the app is touched. The secrets keep the same names and the same single job.

## Reuse Check

- none — Corepack ships with Node; nothing new is added to the repository.

## Defaults

- none triggered — no UI.

## Out of Scope

- `ci.yml`, `security.yml` and their `pnpm/action-setup`, `gitleaks-action`, `semgrep-action`: kit-owned, fixed by a
  kit plan (pin each to a commit SHA) and kit-sync.
- `.github/workflows/uptime.yml` (plan 794): uses only `actions/*` already.

## Technical Considerations

- Backend / API impact: none. Auth / validation: none. Data / migration: none.
- Security surface: removes the one third-party action from the job holding the live-database read secret.
- `corepack enable` must run after `actions/setup-node` so the shim belongs to Node 22.

## Execution Notes

- node --test scripts/test/db-backup-actions.test.mjs -> exit 0 (2 pass)
- manifest entry added for the new test file (scripts/test/db-backup-actions.test.mjs).
