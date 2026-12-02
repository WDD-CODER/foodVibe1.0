# Plan 793 — Daily encrypted backup and a proven single-business restore

Status: draft
Depends-on: none
Snapshot: 10f1788c

## Problem Statement
The database is MongoDB Atlas free tier, which has no built-in backups. Today the only backup is `server/scripts/db-backup.js`, which someone has to run by hand, and it writes plain-text customer data to a folder. Nothing schedules it, nothing tells the Human when it did not run, and no one has ever proved a backup can be restored. The terms promise backups (`public/assets/legal/terms.he.json:47`, section 5.1). The existing `server/scripts/db-restore.js` restores whole collections into a scratch database, so when one business loses data there is no way to bring back only that business without touching the others.

## Goals & Success Criteria
**Primary:** every night a fresh, encrypted copy of the whole live database is stored away from Render and Atlas, the Human is emailed if a night fails, and the Human has proven once that one business can be brought back from such a copy into a scratch database. The copies live in a private repository, never in this public one.

- [auto] `cd server && npx vitest run server/test/backup-crypto.test.js` → all tests pass (encrypt then decrypt returns the same bytes; a wrong passphrase, a changed byte and a truncated file are each refused; two encryptions of the same bytes differ).
- [auto] `cd server && npx vitest run server/test/business-slice.test.js` → all tests pass (one business's rows only; the shared `__master__` rows, other businesses' rows and global collections are left out; a collection with no business link is reported and skipped; an empty or `__master__` business id throws).
- [auto] `cd server && npx vitest run server/test/backup-retention.test.js` → all tests pass (of a list of release tags, only the newest 14 `daily-` and newest 8 `weekly-` are kept; other tags are never selected; an empty list or a list under the limits selects nothing).
- [auto] `node scripts/kit-manifest-check.mjs` → exit 0 (the new workflow file is classified in the manifest).
- [auto] `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `pnpm run build` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] The Human creates the private backups-only GitHub repository, a fine-grained token limited to that one repo (Contents: read and write), the three secrets `BACKUP_MONGO_URI`, `BACKUP_PASSPHRASE`, `BACKUP_REPO_TOKEN` and the repository variable `BACKUP_REPO` (`owner/name`) in this repo's Actions settings, and a new Atlas database user with the `read` role on the live database only (steps in the doc, A6).
- [human] The Human starts the workflow once by hand (GitHub → Actions → db-backup → Run workflow) and sees it finish green, and sees in the private backups repo one release `daily-<date>` holding one `.fvbak` file (not readable as text). The public run log shows only collection names with counts and sizes — no business name, no row, no connection string, no file path.
- [human] With one secret removed (for example `BACKUP_PASSPHRASE`), the Human runs the workflow by hand and sees it fail at the first step with a message naming the missing secret; then puts the secret back.
- [human] The Human switches on GitHub's failure emails (Settings → Notifications → Actions → "Send notifications for failed workflows only"), runs the workflow by hand once with "simulate a failure" ticked, and receives the failure email within a few minutes.
- [human] The Human runs the restore drill in `docs/security-go-live.md` ("Backup and restore drill") once against a scratch database: the dry run lists the business's rows, the `--write` run restores them, the counts match, and the Human can sign in to a local app pointed at the scratch database as that business's owner and see the business's recipes.

## Execution Mode
- Parallel: yes
- Concurrent plans: 676, 683, 794, 800 (they also edit `docs/security-go-live.md`, `server/breadcrumbs.md` and/or `docs/workflow-kit/manifest.json`; each adds its own section or entry, no clash)
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
.github/workflows/db-backup.yml
docs/workflow-kit/manifest.json
docs/security-go-live.md
server/breadcrumbs.md
server/scripts/db-backup.js
server/scripts/db-restore-business.js
server/scripts/lib/backup-crypto.js
server/scripts/lib/business-slice.js
server/scripts/lib/backup-retention.js
server/test/backup-retention.test.js
server/test/backup-crypto.test.js
server/test/business-slice.test.js
docs/brain/component-families.md
docs/brain/inventory.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the plan adds an ops workflow, two offline helper modules and scripts under `server/scripts/`; none of them is in any invariant's `Touches` list, no route, permission or scoped query changes. The restore script reads the same `businessId` tie that `server/utils/business-scope.js` stamps (it does not replace that file) and never writes to another business.

## Reuse Check

- backup file encrypt/decrypt helper (`server/scripts/lib/backup-crypto.js`) — family: none — rung: 4 — why: no existing util encrypts files; `auth-crypto.ts` is client-side password hashing and token code, a different job. Built on `node:crypto` and `node:zlib` only.
- one-business row filter (`server/scripts/lib/business-slice.js`) — family: none — rung: 4 — why: `business-scope.js` builds Express request filters (`scopeFilter(req)`), not a filter over already-loaded rows from a backup file, and `server/scripts/lib/cleanup-fixers.js` is a different job.
- single-business restore script (`server/scripts/db-restore-business.js`) — family: none — rung: 4 — why: `db-restore.js` restores whole collections into an empty scratch database and refuses anything else; this one restores one business's rows and can top up an existing database. It reuses `server/utils/db-target.js` for the target and URI.

- backup generation picker (`server/scripts/lib/backup-retention.js`) — family: none — rung: 4 — why: nothing in `server/scripts/lib/` chooses which release tags to prune; a pure function so the 14 + 8 rule is tested without GitHub.

## Adopt Check

- backup file encrypt/decrypt helper (`server/scripts/lib/backup-crypto.js`) — verdict: skip — why: Node built-ins cover it.
- one-business row filter (`server/scripts/lib/business-slice.js`) — verdict: skip — why: domain logic over this app's collections.
- single-business restore script (`server/scripts/db-restore-business.js`) — verdict: skip — why: domain logic, built on the existing target helper.
- backup generation picker (`server/scripts/lib/backup-retention.js`) — verdict: skip — why: a 20-line pure function.
- none — why: Node built-ins (`node:crypto` AES-256-GCM with scrypt, `node:zlib` gzip) do the whole job; `mongodb` and `bson` are already in `server/package.json`. No npm package is added and `package.json` is not written.

## Defaults

- unsaved-changes-on-leave — exception — why: no screen; scripts, a workflow and a document only.
- confirm-destructive-action — exception — why: no screen; scripts, a workflow and a document only.
- empty-state-on-list — exception — why: no screen; scripts, a workflow and a document only.
- loading-and-error-states — exception — why: no screen; scripts, a workflow and a document only.
- app-list-container — exception — why: no screen; scripts, a workflow and a document only.
- one-breakpoint-set — exception — why: no screen; scripts, a workflow and a document only.
- row-action-icons — exception — why: no screen; scripts, a workflow and a document only.
- live-summary — exception — why: no screen; scripts, a workflow and a document only.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a business owner, I want my recipes, prices and events to be recoverable after a mistake or an outage, so that the backup promise in the terms is real.
- As the person who runs FoodVibe, I want to be emailed when a nightly backup fails, so that I never find out about a gap on the day I need it.
- As the person who runs FoodVibe, I want to restore one business from last week's backup into a scratch database without touching any other business, so that one chef's mistake does not cost everyone else their latest work.
- As the person who runs FoodVibe, I want the backup file to be unreadable without my passphrase, so that customer data never sits in the open on GitHub.

## Functional Requirements

### Must Have (P0)
- [ ] A scheduled workflow runs once a day against the live database and stores one encrypted file.
- [ ] The file is encrypted on the runner before anything leaves it, and no plain-text dump is ever written to the runner's disk or uploaded.
- [ ] The encrypted file is stored as a release asset in a separate PRIVATE backups-only repository (this repository is public, so its Actions artifacts are downloadable by anyone and must not hold backups).
- [ ] Generations: 14 daily releases plus 8 weekly releases are kept; older ones are deleted by the job.
- [ ] This repository's workflow logs are public: the job prints only counts and sizes per collection — never a business name, a row, a connection string, a database name or a file path that reveals customer data.
- [ ] A failed run (a missing secret or variable, database unreachable, wrong secret, empty dump, a file that does not decrypt, an upload that fails) fails the workflow, which emails the Human. A missing secret fails at the first step with a message naming it; it never passes silently.
- [ ] A restore script puts back one business's rows from one backup file into a target database. It is a dry run unless `--write` is given, and it refuses to touch the live database without explicit flags.
- [ ] A written restore drill in `docs/security-go-live.md`.
- [ ] Round-trip and per-business filter tests that need no database.

### Should Have (P1)
- [ ] The restore script also accepts an unencrypted snapshot folder made by the old `db-backup.js` (`--dir`), so old manual snapshots stay usable.

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- No screen changes. No dictionary keys, no icons.
- Page recipe: none — no screen of its own (a server script, a workflow and a document).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add a helper that locks and unlocks a backup file with a passphrase, so customer data is never stored in the open — AES-256-GCM through `node:crypto`; key from the passphrase with `scryptSync` (N=32768, r=8, p=1, a fresh 16-byte salt per file); fresh 12-byte IV per file; the file is `FVBK1` magic, salt, IV, 16-byte auth tag, ciphertext, with the magic+salt+IV as additional authenticated data so a changed header is refused; the content is gzipped before encrypting. Exports `encryptBundle(bundle, passphrase)` → Buffer, `decryptBundle(buffer, passphrase)` → bundle, and `summaryLine(name, count, bytes)` → the one log line (`<name> <count> docs <bytes> bytes`). A bundle is `{ manifest, collections }` where each collection is its own length-prefixed frame of Extended JSON text (so no single string grows past the engine's string limit). Refuses a passphrase shorter than 16 characters, a wrong magic, a wrong passphrase, a changed or truncated file, each with a clear message that never includes the passphrase — `server/scripts/lib/backup-crypto.js` (new)
- [x] A2: Add the encrypted backup mode to the existing backup script — new `--encrypt-to=<file>` writes ONE `.fvbak` file and writes no plain files at all (the passphrase comes only from the environment variable `BACKUP_PASSPHRASE`, never from an argument); new `--verify=<file>` decrypts a file and compares every collection's document count and the total with the manifest, needs no database, exits 1 on any difference or if the total is 0 or the `businesses` collection is empty; the existing plain mode keeps working unchanged. In encrypted mode the script prints only `summaryLine(name, count, bytes)` per collection (A1) and a final total count and byte size — never the database name, the output path, a URI or any document content (the plain mode keeps its current output). The manifest also records the collection names, so the restore script can tell what was in the file. The `--encrypt-to` path may be inside the runner's temp folder (the "never inside the repo" rule stays for the plain mode) — `server/scripts/db-backup.js`
- [x] A3: Add the rule that decides which rows belong to one business, so a restore can bring back one business and nothing else — `sliceBusiness(collections, businessId)` takes `{ name: docs[] }` and returns `{ rows: { name: docs[] }, skipped: [{ name, reason }] }`. Rules: `businesses` → the row whose `_id` is the business id; `users` → rows whose `businessId` is the business id (the users' home business; a platform admin or a consultant from another business is not included); `notifications` and `DICTIONARY_OVERRIDES` → rows whose `userId` is one of those users' ids (the `__global__` override row is not restored); `migrations` and `MASTER_META` → global, always skipped with the reason "global, not per business"; every other collection → rows whose `businessId` equals the business id (this covers products, recipes, dishes, suppliers, equipment, venues, menuEvents, menuDesigns, clients, requests, bookings, conversations, messages, knowledgeItems, frontDeskProfiles, taxonomyTerms own terms, VERSION_HISTORY, activity_log, invoices, diagnoses, stockCounts, menuDishes, dishSalesMonths, dishSalesAliases, monthPlans, priceHistory, invoiceAliases, supplierProfiles, aiDrafts, aiUsage, usageDays, storedFiles, decisionLog, businessAccess grants into this business, GEMINI_SHOTS and any trash collection). Rows with `businessId` of `__master__` are never restored (they belong to no business). A collection that has rows but where no row carries a `businessId` and that is not in the lists above is skipped with the reason "not business-scoped (unknown collection)", so a future collection can never be silently half-restored. A `businessId` that is empty, not a string, or `__master__` throws. Pure function, no database — `server/scripts/lib/business-slice.js` (new)
- [x] A3b: Add the rule that picks which old backups to delete, so only 14 daily and 8 weekly stay — `selectReleasesToDelete(tags, { daily, weekly })` (pure): among tags `daily-YYYY-MM-DD` keep the newest `daily`, among `weekly-YYYY-MM-DD` keep the newest `weekly`, return the rest; tags with any other shape are never returned. Run as `node server/scripts/lib/backup-retention.js` it reads tag names from stdin (one per line) and prints the ones to delete with 14 and 8 — `server/scripts/lib/backup-retention.js` (new)
- [x] A4: Add the restore-one-business script — `node server/scripts/db-restore-business.js --target=local|atlas --file=<backup.fvbak> (or --dir=<old plain snapshot>) --business=<id> --db=<database name> [--write] [--confirm-host=<host>] [--allow-live-db]`. Passphrase from `BACKUP_PASSPHRASE` only. Steps: load the target through `server/utils/db-target.js`; decrypt (or read the folder); fail with "business not found in this backup" when the `businesses` row is missing; slice with A3; print per collection: rows in the backup for this business, rows already in the target with the same `_id`, and the list of skipped collections with their reason; in dry run (the default) stop there and say "DRY RUN — nothing written. Add --write to restore." With `--write`: for each collection write the rows with one `bulkWrite` of `replaceOne` upserts by `_id` (restoring a row replaces the target's copy of that same row; rows the backup does not have are never deleted; other businesses are never touched), then count the restored `_id`s in the target and print OK or MISMATCH per collection; exit 1 on any mismatch or error. Safety: `--target=atlas` needs `--confirm-host=<the cluster host>` (same rule as `server/scripts/erase-client.js`); writing into the database that the live `MONGO_URI` names (or an `atlas` run with no `--db`) is refused unless `--allow-live-db` is also given, and the refusal message says why; `--db` is always required, so a restore can never default to the live database. It never prints a URI, a passphrase or a row's content — only collection names and counts — `server/scripts/db-restore-business.js` (new)
- [x] A5: Write the nightly backup workflow that stores the encrypted file in a private repository — new project-only workflow `db-backup` (not kit-owned: `docs/workflow-kit/kit-owned.json` lists only `ci.yml`, `security.yml`, `todo-sync.yml` and `brain-capture-reminder.yml` under `.github/workflows/`). Triggers: `schedule` daily (`17 1 * * *`, UTC) and `workflow_dispatch` with a boolean input `simulate_failure`. `permissions: contents: read`. `concurrency: db-backup`. One job on `ubuntu-latest`, `timeout-minutes: 20`. Steps in the house style of `security.yml`: (1) first step, before anything else: a shell check that `BACKUP_MONGO_URI`, `BACKUP_PASSPHRASE`, `BACKUP_REPO_TOKEN` (secrets, passed through `env:`) and `BACKUP_REPO` (the repository variable, `vars.BACKUP_REPO`) are all non-empty; for each empty one print `Missing <NAME>` (the name only) and `exit 1`, so a missing secret fails the run loudly; (2) `actions/checkout@v4`, `pnpm/action-setup@v4`, `actions/setup-node@v4` (node 22, `cache: pnpm`), `pnpm install --frozen-lockfile` with `working-directory: server/`; (3) `node server/scripts/db-backup.js --target=atlas --encrypt-to="$RUNNER_TEMP/fv-backup.fvbak"` with `MONGO_URI` from secret `BACKUP_MONGO_URI` and `BACKUP_PASSPHRASE`, both through the step's `env:` only; (4) `node server/scripts/db-backup.js --verify="$RUNNER_TEMP/fv-backup.fvbak"` (proves the file decrypts and its counts match before it is kept); (5) upload with the GitHub CLI preinstalled on the runner: `GH_TOKEN` from `BACKUP_REPO_TOKEN`, `gh release create "daily-<UTC date>" "$RUNNER_TEMP/fv-backup.fvbak" --repo "$BACKUP_REPO" --title "daily-<UTC date>" --notes ""` (no notes, nothing but the date in the tag or title); on Sundays (UTC) also `weekly-<UTC date>` with the same file; (6) prune: `gh release list --repo "$BACKUP_REPO" --limit 200 --json tagName`, pass the tag names to `node server/scripts/lib/backup-retention.js` (the CLI mode of A3b, printing the tags to delete, one per line), then `gh release delete <tag> --repo "$BACKUP_REPO" --cleanup-tag --yes` for each; a failed upload or prune fails the run; (7) when `simulate_failure` is true, a final step that prints "simulated failure" and exits 1. Log rule (this repository is public, so run logs are public): no step uses `set -x`, echoes a secret, a URI, a database name or a file path other than the fixed temp name; `gh` output is limited to the tag name. Add one `docs/workflow-kit/manifest.json` entry for `.github/workflows/db-backup.yml` with `tier: project`, `action: stay`, `refs` listing the two scripts, copied in shape from the `stale-branches.yml` entry (append only; plan 794 adds its own entry) — `.github/workflows/db-backup.yml` (new), `docs/workflow-kit/manifest.json`
- [x] A6: Write the restore drill and the one-time setup in the go-live doc, so the Human can do both without help — new section "Backup and restore drill" in `docs/security-go-live.md`, appended after the existing sections (plan 800 adds its own section; neither rewrites the other): (a) one-time setup, numbered: create a PRIVATE repository that holds only backups (no code); create a fine-grained personal access token limited to that one repository with Contents read and write, and nothing else; in this repo's Settings → Secrets and variables → Actions add secrets `BACKUP_REPO_TOKEN`, `BACKUP_MONGO_URI`, `BACKUP_PASSPHRASE` and the variable `BACKUP_REPO` as `owner/name`; create an Atlas database user with the built-in `read` role on the live database only and use its connection string as `BACKUP_MONGO_URI`; invent a passphrase of 20+ characters, save it in the password manager AND one offline place (if it is lost, every backup is unreadable); switch on Settings → Notifications → Actions → "Send notifications for failed workflows only" with a verified email; run the workflow once by hand, once with a secret removed, once with "simulate a failure"; (b) where backups live and how long (private repo releases, 14 daily + 8 weekly, pruned by the job), with a line saying this repository is public so nothing from the dump may appear in its logs; (c) the drill as numbered steps in PowerShell 5 form (one command per line, Windows paths): download one release asset with `gh release download daily-<date> --repo <owner/name> --dir C:\restore-drill` (or from the releases page), set `BACKUP_PASSPHRASE` for the window, run `db-restore-business.js` as a dry run and read it, run `--write` into a scratch database on the local MongoDB (`--target=local --db=drill_<date>`), start the app against the scratch database with `ng serve -c local` and `MONGO_LOCAL_URI` pointed at it, sign in as the business's owner, check recipes and events are there, drop the scratch database, delete the downloaded file; (d) restoring for real: the same command with `--target=atlas --confirm-host=<host>`, a scratch database first, and `--allow-live-db` only after the Human has looked at the dry run and taken a fresh manual backup with `node server/scripts/db-backup.js --target=atlas`; (e) what the restore does NOT bring back: rows of other businesses, the shared `__master__` catalog (rebuilt by a master sync), `migrations` and `MASTER_META` (global), uploaded files (the file store keeps those; only their ids are in the database), and platform-admin users or consultants from another business; (f) the table of collections and what the restore does with each (copied from A3's rules). Also add the new files to `server/breadcrumbs.md` (`server/scripts/db-restore-business.js`, `server/scripts/lib/backup-crypto.js`, `server/scripts/lib/business-slice.js`, `server/scripts/lib/backup-retention.js`, and the new `--encrypt-to` / `--verify` modes of `db-backup.js`) — `docs/security-go-live.md`, `server/breadcrumbs.md`
- [x] A7: Add tests for the lock/unlock round trip and the one-business filter, runnable with no database — `server/test/backup-crypto.test.js`: round trip of a small bundle with Hebrew text, a date and an ObjectId in the Extended JSON; two encryptions of the same bundle give different bytes; wrong passphrase, one flipped byte in the ciphertext, one flipped byte in the header, a truncated file, a wrong magic and a passphrase under 16 characters each throw, and no thrown message contains the passphrase. `server/test/business-slice.test.js`: two businesses plus `__master__` rows across `products`, `recipes`, `taxonomyTerms`, `users`, `notifications`, `DICTIONARY_OVERRIDES`, `businessAccess`, `migrations` — the slice for business A holds only A's rows, B's rows and master rows are absent, users' notifications follow the users, `migrations` is reported as global, a collection with rows but no `businessId` is reported as unknown, an empty `businessId` and `__master__` throw, and a business that is not in the `businesses` rows yields an empty `businesses` slice . `server/test/backup-retention.test.js`: `selectReleasesToDelete(tags, { daily: 14, weekly: 8 })` keeps the newest 14 `daily-YYYY-MM-DD` and newest 8 `weekly-YYYY-MM-DD` tags by date, never selects a tag with another prefix, handles an unordered list, and selects nothing for an empty list. The log line helper `summaryLine(name, count, bytes)` (A1; the only line `db-backup.js` prints per collection in encrypted mode) is tested in `server/test/backup-crypto.test.js`: it returns exactly `<name> <count> docs <bytes> bytes` and nothing else — `server/test/backup-crypto.test.js` (new), `server/test/business-slice.test.js` (new), `server/test/backup-retention.test.js` (new)

## Technical Considerations
- Dependencies: `server/utils/db-target.js` (target and URI), `server/constants/collections.js` (read only, the list of collections the app knows; the backup still dumps every collection that exists, as `db-backup.js` does today, and the slice rules do not depend on that list so a new collection is caught by the "unknown collection" rule). `mongodb` and `bson` already in `server/package.json`.
- New files needed: `.github/workflows/db-backup.yml`, `server/scripts/db-restore-business.js`, `server/scripts/lib/backup-crypto.js`, `server/scripts/lib/business-slice.js`, `server/test/backup-crypto.test.js`, `server/test/business-slice.test.js`.
- Model changes: none.
- Backend / API: none. No route changes; scripts and a workflow only.
- Auth and validation: the workflow connects with a database user that can only read. The restore script validates its arguments, refuses an unknown flag, and refuses to run against the live database without two explicit flags.
- Security surface: this repository is PUBLIC (Human, 2026-12-02): its Actions artifacts and run logs are readable by anyone, so backups are never artifacts and logs carry only counts and sizes. New credentials, set by the Human (names only): secrets `BACKUP_MONGO_URI` (connection string of a new read-only Atlas user), `BACKUP_PASSPHRASE` (20+ characters), `BACKUP_REPO_TOKEN` (fine-grained token limited to the one private backups repository, Contents read and write); repository variable `BACKUP_REPO` (`owner/name`, not a secret and not hard-coded). The passphrase is never printed, never an argument. Only the encrypted file leaves the runner; the plain dump never touches its disk in encrypted mode. Workflows and `server/scripts` are sensitive paths, so the security reviewer reads this diff. The workflow behaves safely with a secret missing: it fails at its first step and uploads nothing.
- Data / migration: none. Nothing is written to the live database by the nightly job (read-only user). The restore script writes only when `--write` is given.
- Project checks: log-query Done-when present; breadcrumbs listed in scope; kit manifest entry for the new workflow (`node scripts/kit-manifest-check.mjs`); no new collection, no UI, no dictionary keys, no icons; no invariant touched.
- To verify on the day of setup, written into the doc next to the numbers (the repo does not document them): (1) the size limit for one release asset (GitHub documents 2 GiB per file) against the first run's file size; (2) GitHub switches off scheduled workflows after 60 days without repository activity (documented for public repositories, which this is); ordinary pushes and the other scheduled workflows count as activity, and the Human checks the Actions tab shows the schedule is still on; (3) that failure emails go to the account that last edited the workflow's schedule line.

## Out of Scope
- Point-in-time restore, and backing up files kept in the file store (Cloudinary).
- Restoring a business that was deleted from the app on purpose (a platform delete removes the business's rows by design; this plan restores from a backup taken before).
- A restore button inside the app (follow-up, only if the manual drill proves too slow).
- Moving backups to an object store such as Cloudflare R2 (follow-up).
- The business data export and erase scripts (plan 800, `server/scripts/lib/business-data.js`): separate scripts and a separate section of `docs/security-go-live.md`; this plan's `business-slice.js` stays its own file.
- The sibling workflow in plan 794; both only append a manifest entry.
- Alerting beyond GitHub's failure email (a Slack or WhatsApp message is a follow-up).
- Hosting decisions for the app itself (the audit's Decision 3).

## Critical Questions
- Q: Where are the encrypted backups kept? (a) GitHub Actions artifacts of this repo (b) a separate private GitHub repository, as release assets (c) Cloudflare R2. A: (b) — this repo is public, so artifacts are downloadable by anyone; a private backups-only repo, upload with `gh` and a one-repo token, repo name in variable `BACKUP_REPO` (Human, 2026-12-02)
- Q: Which database login does the nightly job use? (a) a new read-only Atlas user (b) the app's own connection string. A: (a) a new read-only database user (Human, 2026-12-02)

## Execution Notes
- Program: pilot-readiness wave 1, run 1a. Source: audit-P.md P-04. Decisions: Human 2026-12-02.
- bson and mongodb are not direct dependencies of server/ (pnpm strict), so plain node cannot require them; the scripts take EJSON and MongoClient from the driver mongoose carries (`mongoose.mongo`). This also fixes the existing db-backup.js plain mode under pnpm.
- behaviour: a collection with rows but no businessId is skipped as unknown; empty collections are not reported — reverse: edit business-slice.js
- Evidence: vitest 3 files, 15 tests pass; db-backup --verify round trip OK, wrong passphrase refused; kit-manifest-check ok; breadcrumbs-check clean; pnpm run build exit 0.
- scope extended: docs/brain/component-families.md, docs/brain/inventory.md — the four rung-4 reuse rows need family headings; inventory regenerated (kit-checks finding gate-1). kit-checks now passes.
