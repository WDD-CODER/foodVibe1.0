# Plan 800 — Export all of a business's data, and erase a whole business when a pilot ends

Status: draft
Depends-on: none
Snapshot: ea667c91

## Problem Statement
When a pilot business leaves, the platform admin has to do two things the terms already promise: hand the business its data (terms 12.2: a CSV export of clients, requests and bookings within 30 days of the end) and erase its identified personal data on request within 90 days (terms 12.3). Today neither can be done well:

- There is no export of a whole business. Exports exist per feature only (recipe, menu, front desk CSV in `server/routes/admin.js`).
- Whole-business deletion exists, but only as a side effect of deleting the owner on `/platform` (`DELETE /api/v1/admin/users/:userId`, plans 619 and 639, `deleteBusinessServerData` in `server/services/business.js`). The audit entry P-11 says there is no deletion of a whole business; that part is not accurate. What is true: that route has no dry run, no typed confirmation, no export step and no deletion record, and it leaves rows behind: `aiUsage`, `decisionLog`, `notifications`, `usageDays`, the business's own `GEMINI_SHOTS`, the log rows of its users in `app_logs`, per-user `DICTIONARY_OVERRIDES`, and the consultant grants its users hold in other businesses. It also only runs from a signed-in admin session, so there is no way to check it against a copy first.
- `server/scripts/erase-client.js` erases one customer, not a tenant.

Verified in the code on `main` (ea667c91):
- Every business row carries `businessId`; `server/constants/collections.js` is the single list of collections (`COLLECTIONS`, 38 entries). Extras not in it: `businesses` (its `_id` is the business id, `ownerId` inside), `users` (`businessId`, `businessRole`, `removedAt`), `GEMINI_SHOTS` (`businessId`; master copies carry `promotedFrom.businessId`), `usageDays` (`userId`, `businessId`), `app_logs` (`userId` only, no business id, 90-day TTL, `server/services/log-sink.js`), and `messages` (referenced by `server/jobs/retention.js` and `erase-client.js`; the collection arrives with plan 675, as does `conversations`).
- A user has exactly one home business (`users.businessId`). Another business reaches a user only through a consultant grant in `businessAccess` (`userId`, `businessId`, `revokedAt`); `consultant` is a session role, never stored in `businessRole` (`server/services/access.js`).
- Files: `storedFiles` rows hold ids and sizes; the bytes live in Cloudinary (`providerId`, three `CLOUDINARY_*` variables). `server/services/file-store.js` has `deleteStoredFile` (uses the mongoose connection) and a private `currentStore()` with `url()` and `destroy()`. A file link lives 300 seconds.
- Secrets in stored data: `users.passwordHash`, `failedAttempts`, `lockedUntil`, `termsAcceptedIp`; `requests.publicToken` and `bookings.publicToken` (the guest's read-back link). Refresh tokens are cookies signed with a server secret, never stored.
- Script conventions (plan 531, `erase-client.js`, `set-platform-admin.js`): `--target=local|atlas` required, Atlas needs `--confirm-host=<host>`, `--db=<scratch>` local only, dry run by default, `--write` applies, a pure planning function plus `parseArgs` exported and unit-tested, output never prints a phone, name, email or token, `connect` from `server/migrations/tools/_connect.js`. `db-backup.js` writes outside the repo (`../foodvibe-db-backups`), because the Atlas free tier has no point-in-time restore.
- Terms text (`public/assets/legal/terms.he.json` 12.2 to 12.4, `docs/frontdesk/pilot-terms-draft.md` 12.3): what the platform learned from a business stays after it leaves unless the business asks to delete it; backups are deleted in their normal cycle. `eraseLearnedData` (plan 639) already does the learned part.

## Goals & Success Criteria
**Primary:** the platform admin can run one command to write a complete, secret-free copy of one business's data and files to a folder, and one command to erase that business completely (dry run first, typed name to confirm, deletion record kept), and both are proven by tests that need no live database.

- [auto] `cd server && npx vitest run test/business-data.test.js` → all tests pass: the per-business filter matches only that business (never another business, never `__master__`), secret fields are stripped, CSV and confirmation helpers behave.
- [auto] `cd server && npx vitest run test/business-exit.test.js` → all tests pass on the in-memory database: export content and manifest, secret-free output, dry run writes nothing, refusals, real erase leaves another business and the master untouched, files stop the run when they cannot be destroyed, deletion record has no customer data.
- [auto] `pnpm run test:server` → exit 0.
- [auto] `pnpm run build` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Dandan restores a copy of the pilot data into a scratch database, runs the export for one business, opens the folder and checks the manifest, the three CSV files and a few uploaded files; then runs the erase dry run, the wrong-name refusal and the real run against the scratch copy, and confirms the business is gone from `/platform` while another business is intact.

## Execution Mode
- Parallel: yes — the only shared files are `server/breadcrumbs.md` and `docs/security-go-live.md` (rows and one section are added; the file-store change is one export line).
- Concurrent plans: 793 (backup; adds its own `server/scripts/lib/business-slice.js` and appends to the same two doc files), 662 to 701 (all append rows to `server/breadcrumbs.md`), 676 and 683 (append to `docs/security-go-live.md`)
- Isolated DB: no — the scripts change data only when the platform admin runs them with `--write`; tests use the in-memory database.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/scripts/export-business.js
server/scripts/erase-business.js
server/scripts/lib/business-data.js
server/services/file-store.js
server/test/business-data.test.js
server/test/business-exit.test.js
test/business-data.test.js
test/business-exit.test.js
server/test/file-store.test.js
server/test/erase-client.test.js
server/breadcrumbs.md
docs/security-go-live.md
server/test/admin-business-delete.test.js
server/test/ai-invoice-read.test.js
server/test/ai-voice-transcribe.test.js
server/test/files-route.test.js
server/test/retention.test.js
docs/workflow-kit/manifest.json
docs/brain/component-families.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-2: preserves — both scripts take one business id, build every query from `{ businessId }` (or the ids of that business's own users), refuse `__master__`, and touch the shared master rows only through the existing `eraseLearnedData`, and only when the operator passes `--erase-learned`. The one change in `server/services/file-store.js` exports a getter for the existing store; no query changes.
- INV-1: preserves — no route, no permission rule and no `businessId` stamping changes; these are operator scripts.

## Reuse Check

- `server/scripts/lib/business-data.js` (collection list, filters, secret stripping, CSV) — family: none — rung: 4 — why: no shared piece does this; it is the one place both scripts read, so the filter and the secret list exist once. It builds the list from `COLLECTIONS` in `server/constants/collections.js` so a collection added later is included automatically.
- `server/scripts/export-business.js` — family: none — rung: 4 — why: a new operator script in the pattern of `db-backup.js` (output outside the repo) and `erase-client.js` (target flags, pure plan, tested); `db-backup.js` dumps a whole database, this one dumps one business without secrets and with its files.
- `server/scripts/erase-business.js` — family: none — rung: 4 — why: a new operator script; `deleteBusinessServerData` and `eraseLearnedData` are reused (`eraseLearnedData` as is), but `deleteBusinessServerData` needs the mongoose connection and does not cover the other collections.

## Adopt Check
- server/scripts/lib/business-data.js (collection list, filters, secret stripping, CSV) — verdict: skip — why: domain logic of this repo's collections; Node built-ins and `bson` EJSON (already installed, used by `db-backup.js`) do the rest; no new package.
- server/scripts/export-business.js — verdict: skip — why: domain logic; no new package.
- server/scripts/erase-business.js — verdict: skip — why: domain logic; no new package.

## Defaults

- app-list-container — exception — why: no screen; operator scripts only
- one-breakpoint-set — exception — why: no screen; operator scripts only
- row-action-icons — exception — why: no screen; operator scripts only
- live-summary — exception — why: no screen; operator scripts only

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Also check by symbol: `COLLECTIONS` in `server/constants/collections.js`; `deleteStoredFile`, `currentStore`, `createMemoryFileStore`, `setFileStoreForTests` in `server/services/file-store.js`; `eraseLearnedData` in `server/services/business.js`; `connect` in `server/migrations/tools/_connect.js`; `parseTarget` in `server/utils/db-target.js`. If plan 675 landed, `conversations` and `messages` are in `COLLECTIONS`; the plan still lists them as extras (duplicates are removed).

## User Stories
- As the platform admin, I want to give a leaving pilot business a complete copy of its data so that I keep the promise in the terms and the owner can leave with everything.
- As the platform admin, I want to see exactly what an erase would remove before it removes anything, and to type the business name to confirm, so that I never erase the wrong kitchen.
- As a chef whose pilot ended, I want my kitchen, my team and my customers' details gone from the system when I ask, so that no personal data of my customers stays behind.
- As a chef who works in another business as a consultant, I want my own account and that other business untouched when a business I only advised is erased.

## Functional Requirements

### Must Have (P0)
- [ ] `export-business` writes, for one business, one JSON file per collection, three CSV files, the uploaded files and a manifest, to a folder outside the repo; secrets are left out.
- [ ] `erase-business` removes every row and file of one business, dry run by default, typed name for the real run, refuses `__master__`, writes a deletion record.
- [ ] The real erase refuses unless a complete export of that business made in the last 30 days exists; `--no-export` skips this deliberately and the skip is written into the deletion record (Human, 2026-12-02).
- [ ] Tests without a live database for the filter, the secret stripping and both scripts.
- [ ] A short operator section in `docs/security-go-live.md`.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- No screen. Page recipe: none — operator scripts run from a terminal; no page.
- No dictionary keys.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: One shared place decides which rows belong to one business and which fields are secret — collection list built from the registry plus the extras, one filter per collection, secret-field stripping, CSV writer, export-folder rule — server/scripts/lib/business-data.js (new)
  - `BUSINESS_COLLECTIONS`: every name in `COLLECTIONS` plus the extras `GEMINI_SHOTS`, `usageDays`, `conversations`, `messages`, de-duplicated. `supplierProfiles` and the master rows of `invoiceAliases` are shared (no `businessId` of the business) and are never matched; they are handled only by `--erase-learned`.
  - `businessFilter(businessId)` returns `{ businessId }`. It throws for anything that is not a non-empty string, for whitespace, and for `__master__` (use `MASTER_BUSINESS_ID` from `server/utils/business-scope.js`). It never returns `$in`, `$or` or `$exists`.
  - `userKeyedFilter(name, userIds)`: for `DICTIONARY_OVERRIDES`, `notifications`, `usageDays` and `aiUsage` the rows of that business's users are matched as `{ $or: [{ businessId }, { userId: { $in: userIds } }] }`; `app_logs` as `{ userId: { $in: userIds } }`; an empty id list matches nothing. `__global__` and `__master__` are never in the id list (drop them).
  - `businessAccess` is matched two ways: grants into the business (`businessId`) and grants held by the business's users in other businesses (`userId` in the ids). Both are deleted; the other business and the consultant's home user are untouched.
  - `stripSecrets(doc)` returns a copy without: `users.passwordHash`, `failedAttempts`, `lockedUntil`, `termsAcceptedIp`, `aiAllowanceHistory` (holds the admin's name); `requests.publicToken`, `bookings.publicToken`; `storedFiles.providerId` and `provider`; and, as a safety net at any depth, any key that ends in `Hash`, `Secret`, `Password`, `Token` or `ApiKey`, or is exactly `token`, `secret`, `password`, `hash`, `apiKey`. Keys like `aiMonthlyTokenCap` and `totalTokens` stay. It also returns the names it dropped, so the manifest can list `omittedFields` with counts.
  - `toCsv(rows)`: header from the union of top-level keys in first-seen order, nested values as JSON text, double quotes doubled, fields with commas, quotes or line breaks quoted, a UTF-8 byte-order mark first (so Excel reads Hebrew), `\r\n` line ends.
  - `confirmationMatches(businessName, typed)`: exact match after trimming both ends; empty never matches.
  - `resolveOutRoot(out)`: default `../foodvibe-business-exports` beside the repo (same idea as `db-backup.js`); throws when the path is inside the repo folder.

- [x] A2: Let the scripts reach the private file store without the web server's database connection — one exported getter, nothing else changes — server/services/file-store.js
  - Add `currentStore` to `module.exports` as `getFileStore` (returns the store with `url(file, expiresAtSec)` and `destroy(file)`, or `null` when the three `CLOUDINARY_*` values are not set). No other line changes. The existing `server/test/file-store.test.js` must still pass.

- [x] A3: Add the export script that writes one business's data and files to a folder outside the repo — server/scripts/export-business.js (new)
  - Command: `node server/scripts/export-business.js --target=local|atlas --business=<businessId> [--out=<folder>] [--db=<scratch>] [--confirm-host=<host>]`. Same flag rules as `erase-client.js` (`--target` required, Atlas needs `--confirm-host`, `--db` local only, unknown flag is an error). It only reads the database; it writes only files.
  - Refuses (exit 1, writes nothing) for `__master__`, an unknown business id, or an `--out` inside the repo.
  - Folder: `<out>/<businessId>-<UTC time as YYYYMMDD-HHmmss>/` containing `data/<collection>.json` (a JSON array in relaxed Extended JSON, one file per collection of `BUSINESS_COLLECTIONS` plus `businesses.json` (the one business row) and `users.json` (its users, including removed staff), `businessAccess.json` (grants into the business), `csv/clients.csv`, `csv/requests.csv`, `csv/bookings.csv` (what terms 12.2 promises), `files/<fileId>.<ext>` and `files.json` (one row per stored file: id, kind, mime type, bytes, created time, and the file name written or the reason it was not).
  - Rows in Trash (`deletedAt` set) and history collections (`VERSION_HISTORY`, `activity_log`) are included. Not included, and the manifest says so: `app_logs` (technical log lines with a user id only, deleted after 90 days), the shared master catalog and the shared supplier and name memory (not the business's data), other businesses.
  - Files: for each `storedFiles` row call `getFileStore().url(file, now + 300)` and download it with `fetch` (20 second timeout, check the received length equals `bytes`). Store off (no `CLOUDINARY_*`), a failed download or a size mismatch: the file is listed in `files.json` with `reason`, and the manifest gets `incomplete: true`.
  - `manifest.json`: `exportedAt`, `target`, `database` name, `businessId`, `businessName`, `counts` per collection, `files: { listed, downloaded, failed }`, `omittedFields` (the exact field names dropped and how many times), `notIncluded` (the list above), `incomplete`. The business name is the only name in it.
  - Output lines: one per collection with the count, a files line, the folder path, and `INCOMPLETE: n files missing` when relevant (exit 1 then, folder kept). Never prints a customer name, phone, email or token.
  - Exports `parseArgs`, `runExport(db, options)` (returns the manifest) and `main`; `main` runs only when called directly.

- [x] A4: Add the erase script that removes a whole business, safely, with a record — server/scripts/erase-business.js (new)
  - Command: `node server/scripts/erase-business.js --target=local|atlas --business=<businessId> [--erase-learned] [--no-export] [--out=<folder>] [--db=<scratch>] [--confirm-host=<host>] [--confirm-name=<name>] [--write]`. Dry run by default: counts per collection, nothing written. The Atlas help text says to take a backup first (`node server/scripts/db-backup.js --target=atlas`) and to run the export.
  - Refuses (exit 1, nothing written), with a one-line reason: `__master__` or an empty id; an unknown id; any user of the business with `isPlatformAdmin: true` (take the flag away first with `set-platform-admin.js --off`); a missing, stale (over 30 days) or incomplete export, unless `--no-export` (decided by the Human, 2026-12-02).
  - Dry run output, counts only: per collection how many rows would be deleted (by the filters of A1), users (live and removed), grants into the business, grants its users hold elsewhere, files and their total bytes, `app_logs` rows by its users. Also a line per thing that is kept (see the keep list below) with its count where it is cheap to count.
  - Real run (`--write`): after the safety checks, shows `business <id>` (never the name or any person's data) and asks `Type the business name to erase it:` on the terminal (`readline`); `--confirm-name` supplies the same text for a run without a terminal. Anything but an exact match after `confirmationMatches` → exit 1, nothing written.
  - Order, so a stopped run can be re-run: (1) with `--erase-learned`, call `eraseLearnedData(db, businessId)` from `server/services/business.js` (its promoted examples, its drafts, its share of the shared name memory); (2) stored files: for each `storedFiles` row `getFileStore().destroy(file)`, then delete the row; if the store is off or any destroy fails, stop here with `STOPPED: n files could not be deleted; nothing else was removed`, exit 1, and write the record with `status: 'stopped-files'`; (3) delete every `BUSINESS_COLLECTIONS` collection and the user-keyed rows by the A1 filters; without `--erase-learned` the business's `aiDrafts` rows are reduced to numbers (same fields `deleteBusinessServerData` leaves: `$unset` of `input`, `aiDraft`, `saved`, `userId`, `subject`) instead of deleted; (4) delete the business's users; (5) delete the `businesses` row last.
  - Users: all users whose `businessId` is this business (owner, staff, removed staff). A user belongs to one business only, so no user is shared with another business. If one of them is a consultant in another business, only that grant row is deleted; the other business, its data and its own users are untouched. A consultant from another business who held a grant into this one keeps their own account and home business; only the grant row is deleted.
  - Deletion record: one JSON line appended to `<out>/deletions.jsonl` (outside the repo, next to the exports): `at`, `businessId`, `target`, `database`, `status` (`complete` or `stopped-files`), `eraseLearned`, the counts per collection, users deleted, files deleted, and the folder name of the export used (or `null`), and `exportSkipped: true` when `--no-export` was used. No name, email, phone or content. The line is written after the run ends, also after a stop.
  - What is NOT erased, printed at the end of every real run and written in the operator doc: backups and snapshots made earlier (the `foodvibe-db-backups` folders on the operator's machine, and any export folder, are plain files: delete them by hand when the owner has confirmed receipt; the Atlas free tier keeps no backups of its own); log lines already written to the host's log (Render) and `app_logs` rows (they hold a user id only and expire after 90 days; the rows of the business's users are deleted by this script, the host's own logs are not); what the platform learned unless `--erase-learned` (promoted shared examples with no business name, the shared invoice name memory and supplier profiles, the numbers-only draft rows; terms 12.3 and 7.3); text the business's customers sent that left the system (WhatsApp, e-mail); data the law requires to be kept.
  - Exports `parseArgs`, `planErase(db, businessId)` (counts only, reads nothing but counts), `runErase(db, options)` and `main`.

- [x] A5: Prove the filter, the secret stripping and the helpers with tests that need no database — server/test/business-data.test.js (new)
  - Filter: for `b1` the result is exactly `{ businessId: 'b1' }`; `__master__`, `''`, `' '`, `null`, a number and an object all throw; for every name in `BUSINESS_COLLECTIONS` no filter built by A1 contains `__master__` or any id other than the one given or the given user ids; a user id list never contains `__global__`.
  - The collection list contains every name in `COLLECTIONS` and the extras, with no duplicates.
  - `stripSecrets`: a users row loses exactly the listed fields; a requests row loses `publicToken`; a nested object with `apiKey` and `refreshToken` loses both; `aiMonthlyTokenCap`, `totalTokens` and ordinary fields stay; the input is not changed; the dropped names are reported.
  - `toCsv`: Hebrew text, a comma, a double quote and a line break inside a field, nested JSON, the byte-order mark. `confirmationMatches`: exact, trimmed, case sensitive, empty never matches. `resolveOutRoot`: a path inside the repo throws, the default is outside it.

- [x] A6: Prove both scripts end to end on the in-memory database, including the refusals — server/test/business-exit.test.js (new)
  - Use `MongoMemoryServer` and the native client like `server/test/erase-client.test.js`, a temporary output folder, and `createMemoryFileStore` with `setFileStoreForTests`. Seed business `bA` (owner, staff, a removed staff user, one row in every collection of the list, two stored files, a consultant grant held by a `bA` user in `bB`, a grant held by a `bB` user into `bA`), business `bB`, and master rows (`__master__` catalog row, shared name memory with `contributors: ['bA', 'bB']`, a promoted example `promotedFrom.businessId: 'bA'`).
  - Export: the folder has one JSON file per collection, the three CSV files and both files; `manifest.json` counts match what was seeded; no `bB` row and no master row appear in any file; no file text contains the seeded password hash, the seeded `publicToken` values or the seeded IP; `omittedFields` names them; `__master__`, an unknown id and an `--out` inside the repo exit 1 and write nothing; with the store off the manifest says `incomplete: true` and the exit is 1.
  - Dry run: every database count is the same before and after; the output has a count per collection; it contains no seeded name, email, phone or token.
  - Refusals (nothing changes): `__master__`; unknown id; a platform admin user inside the business; no export, or an export older than 30 days, or an incomplete one (without `--no-export`); wrong typed name; empty typed name.
  - Real run with the right name: `bA` rows are gone from every collection, its users, its grants (both directions), its files in the memory store and the `businesses` row; `bB` rows, the `bB` consultant's home user, the master catalog row, the shared name memory (still listing `bA` as contributor) and the promoted example are untouched; `aiDrafts` of `bA` hold numbers only; the deletion record line has `status: 'complete'` and contains none of the seeded names, emails, phones or tokens.
  - `--erase-learned`: the promoted example and the `bA` entry in the shared name memory are gone, `bB`'s remain.
  - Files fail: with `failNextDestroy` the run stops with the `STOPPED` line, exit 1, no other row is deleted, the record says `stopped-files`; running again completes (idempotent).
  - The tests call the exported functions with the in-memory database directly (no `connect`, no network, no Atlas).

- [x] A7: Write the operator section, list the new scripts and keep the folder maps right — docs/security-go-live.md, server/breadcrumbs.md
  - `docs/security-go-live.md`: new section "Export and erase a whole business (pilot exit)" after "Erase a customer by phone" (append; no existing text changes). Contents: when to use it (terms 12.2: export within 30 days of the end on request; 12.3: erase identified personal data within 90 days of the request, and only on the business's request); run `pnpm run build:schemas` once; the `CLOUDINARY_*` values must be in `server/.env` (local) or `server/.env.live` (Atlas) or files are not downloaded and the export is incomplete; the commands, one per line, in order for a PowerShell terminal: back up (`node server/scripts/db-backup.js --target=atlas`), export, hand the folder to the owner and wait for confirmation of receipt, erase dry run, erase `--write`; the same on a scratch copy first (`--target=local --db=<scratch>`); the list of removed things; the NOT-erased list from A4 with the manual steps (delete the backup folder and the export folder after the owner confirms receipt; hosting logs age out on the host's schedule); the platform-admin and typed-name refusals; what a stopped run means and that it can be re-run; where the deletion record lives (`deletions.jsonl` next to the exports) and that it holds no customer data; a note that deleting the owner on `/platform` also removes a business but leaves the rows listed in the Problem Statement, so the script is the way to leave nothing behind.
  - `server/breadcrumbs.md`: two rows in the scripts table (same shape as the `erase-client.js` row) for `scripts/export-business.js` and `scripts/erase-business.js`, and one for `scripts/lib/business-data.js`.

## Technical Considerations
- Dependencies: `server/constants/collections.js`, `server/utils/business-scope.js`, `server/utils/db-target.js`, `server/migrations/tools/_connect.js`, `server/services/file-store.js`, `server/services/business.js` (`eraseLearnedData`), `bson` (`EJSON`).
- New files needed: `server/scripts/export-business.js`, `server/scripts/erase-business.js`, `server/scripts/lib/business-data.js`, `server/test/business-data.test.js`, `server/test/business-exit.test.js`.
- Model changes: none.
- Backend / API: none. No route changes; the existing `DELETE /api/v1/admin/users/:userId` keeps working as it does (see Out of Scope).
- Auth and validation: operator scripts run from a terminal by the platform admin, with database access. `--business` is checked (non-empty, not `__master__`, exists); Atlas needs `--confirm-host`; the real erase needs the typed name.
- Security surface: the export folder holds real personal data of the business's customers and of its staff (names, phones, e-mail addresses), so it is written outside the repo and never committed; the doc says to hand it over by a private channel and delete it after receipt. Secrets are left out (listed in A1). No secret value appears in the plan, the output or the logs. `CLOUDINARY_*` are read from the env files at run time and never printed.
- Data / migration: none. Writes happen only with `--write` on the erase script.
- Project checks: breadcrumbs (`server/breadcrumbs.md` in scope); no new collection (`server/routes/generic.js` not needed); no new dictionary keys; no icons; `[auto]` log-query check and the build check are in the Done-when list; `docs/agent/standards-backend.md` retention note is not touched (the doc section lives in `docs/security-go-live.md`).

## Out of Scope
- A screen or a button for export or erase (operator scripts only, by decision).
- Changing `DELETE /api/v1/admin/users/:userId` to call the shared list of collections: follow-up, so the `/platform` delete also leaves nothing behind.
- A retention delay or scheduled erase (the terms start the 90 days at the business's request; the platform admin runs the script).
- Erasing what the platform learned by default (stays, per terms 7.3 and 12.3, unless the business asks: `--erase-learned`).
- Erasing backups, host logs or Cloudinary account-level backups (see the NOT-erased list).
- Erasing one customer (that is `erase-client.js`).
- A lawyer review of the terms and any privacy page (the Human's, audit P-11).
- One shared per-business collection map for backup-restore (793) and export/erase (800) — follow-up after both land. Sibling plan 793 keeps its own `server/scripts/lib/business-slice.js`; this plan keeps `server/scripts/lib/business-data.js` separate.
- A CSV export for the other collections (JSON covers them; terms promise CSV for clients, requests and bookings only).

## Critical Questions
- Q: Should the real erase refuse unless a complete export of that business, made in the last 30 days, exists in the export folder? (a) yes, with `--no-export` to skip it deliberately (recommended) (b) no, the typed business name is the only guard. A: (a) yes, with `--no-export`; the skip is written into the deletion record (Human, 2026-12-02)

## Execution Notes
- Program: pilot-readiness wave 1, run 1a. Source: audit-P.md P-11. Decisions: Human 2026-12-02.
[Written while the plan runs.]
- A1-A7 built. Checks: pnpm run build exit 0; pnpm run lint 0 errors; server vitest business-data (17) and business-exit (13) pass.
- Decision: a dry run of erase-business prints "A real run would refuse: ..." for a missing export or a platform admin instead of refusing (so counts stay visible); the real run refuses.
- Decision: erase-business and export-business refuse `--target=atlas` without `--confirm-host` already in parseArgs (before connecting).
