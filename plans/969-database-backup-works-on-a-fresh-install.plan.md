# Plan 969 — The database backup and restore work again on a fresh install

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 3cd25d87
Source: run readiness-fixes-4 Phase 3 (2026-12-19): `node server/scripts/db-backup.js --target=local` failed on the run branch

## Problem Statement

On a fresh `pnpm install` of `server/` (wt-1, branch `orch/readiness-fixes-4`), `node server/scripts/db-backup.js
--target=local` stops with `Unsupported BSON version, bson types must be from bson 6.x.x` after printing its output
folder, and writes no snapshot. `server/scripts/lib/backup-crypto.js:16` (and `server/scripts/db-restore.js`) take
`EJSON` from `require('bson')` first, which resolves to a hoisted `bson` 6.10.4 brought in by another package, while
the driver the scripts connect with is mongoose 9.13.5's `mongodb` 7 (bson 7). Documents read by the bson-7 driver are
handed to the bson-6 `EJSON`, which refuses them. The same backup is the tool the go-live notes use before any write to
the live database, so it must work on a clean install. On the main folder it still works only because an older install
hoisted a matching set.

## Goals & Success Criteria

Goal: a backup and a restore never fail because two copies of the BSON library disagree, on any install.

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/backup-crypto.test.js` and `server/test/db-backup-bson.test.js`) passes, on the in-memory test database only. The new file proves that a document read through mongoose's driver (an ObjectId, a Date, a Decimal128 and a nested array) is written to EJSON by the backup's serializer and read back equal, and that the serializer used is the driver's own (`require('mongoose').mongo.BSON`), not a separate `bson` package.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Worker slot terminal (wt-1, after `pnpm install` in `server/`) · run `node server/scripts/db-backup.js --target=local --out=<a new folder>` · it ends with `[db-backup] … collection(s), … document(s) written.` and the folder holds one file per collection plus `_manifest.json`.

Re-checked by: the Human's card for this plan (re-sent after the run).

## Execution Mode
- Parallel: yes.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/scripts/lib/backup-crypto.js
server/scripts/db-restore.js
server/scripts/db-backup.js
server/test/backup-crypto.test.js
server/test/db-backup-bson.test.js
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — backup tooling only; no stored data, schema, route or rule changes. The backup still never writes to a database, and the Atlas confirm-host and passphrase rules stay as they are.

## Reuse Check

- none — fixes an existing script; uses: none (no new class, util or token)

## Adopt Check
- none — why: no rung-4 row and no package.json change (the fix removes the separate `bson` lookup instead of adding a dependency).

## Defaults

- unsaved-changes-on-leave — exception — why: no screen
- confirm-destructive-action — exception — why: no screen
- empty-state-on-list — exception — why: no screen
- loading-and-error-states — exception — why: no screen

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As the owner of the app, I want the backup I take before a risky change to work every time.

## Functional Requirements

### Must Have (P0)
- [ ] The backup and the restore take EJSON from the same BSON library as the driver they connect with.
- [ ] A clear error names the cause if the two ever disagree again, instead of the bare library message.

## UI/UX Notes
- Page recipe: none — no screen change.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Use the driver's own BSON library in the backup and the restore — take `EJSON` from `require('mongoose').mongo.BSON` first (drop the separate `bson` lookup, or keep it only as a last fallback), in both files — server/scripts/lib/backup-crypto.js, server/scripts/db-restore.js
- [x] A2: Name the cause if the libraries ever disagree — wrap the serialize step so an "Unsupported BSON version" error is rethrown as "backup: the BSON library and the database driver do not match (…)" with both versions — server/scripts/db-backup.js
- [x] A3: Prove it with a round trip through mongoose's driver — ObjectId, Date, Decimal128, nested array; serialize, parse back, compare; and assert the serializer is the driver's — server/test/db-backup-bson.test.js, server/test/backup-crypto.test.js

## Technical Considerations
- Backend / API: none. Auth and validation: none. Security surface: backup files (unchanged format; existing snapshots still restore). Data / migration: none.
- Tests use the in-memory test database only, never the shared local database `foodvibe`.

## Out of Scope
- Changing the backup file format or the encryption.

## Critical Questions
- Q: Keep the `bson` package lookup as a fallback? A: decided by Planner (recommended): only as a last fallback after the driver's BSON, so old installs keep working.

## Execution Notes
- behaviour: the driver's BSON is used first; a separate `bson` package only when mongoose exposes none.
- A1-A3: `toEjson` lives in server/scripts/lib/backup-crypto.js, used by both backup modes and the encrypted bundle; db-restore.js takes MongoClient from mongoose and EJSON from that file.
- `vitest run test/backup-crypto.test.js` -> exit 0, 7 passed; `vitest run test/db-backup-bson.test.js` -> exit 0, 4 passed (in-memory database).
- `node --test scripts/test/db-backup-actions.test.mjs` -> 5 pass; `node --test scripts/test/db-target-usage.test.mjs` -> 9 pass.
- The scope guard refused a read-only shell lookup as `db-write` (a kit false match, as in ask 969-1); files were read with Read/Grep instead.
