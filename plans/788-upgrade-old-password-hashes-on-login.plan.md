# Plan 788 — Upgrade old unsalted password hashes at login

Status: draft
Depends-on: none
Snapshot: ea667c91

## Problem Statement
Sign-up stores the password the browser already hashed (PBKDF2, random salt, `saltHex:hashHex`), and login receives the plain password and re-derives it with the stored salt (`verifyPbkdf2`, `server/routes/auth.js` 148-166). That is sound and stays (standing rule 17: browser hashing at sign-up stays). A leaked stored value cannot be replayed to log in.

One weak spot remains: `verifyPbkdf2` still accepts a legacy value with no colon, an unsalted SHA-256 of the password. Such a value is cheap to crack from a leaked database. Nothing ever retires it. Because login receives the plain password, the server can fix this itself: on a successful login with a legacy value, it re-stores the password in the current salted PBKDF2 format.

The operator also has no way to see how many users still hold the legacy format, so the owner cannot tell when it is safe to drop the legacy path.

## Goals & Success Criteria
**Primary:** after a user with an old unsalted hash logs in once, their stored value is the salted PBKDF2 format; the legacy format shrinks over time and its count is visible.

- [auto] `cd server && npx vitest run test/auth-legacy-hash.test.js` → all tests pass (legacy user logs in and is upgraded; the second login works against the new format; a wrong password fails, returns 401 and leaves the stored value unchanged).
- [auto] `cd server && npx vitest run test/count-legacy-password-hashes.test.js` → all tests pass (counts only unsalted values; writes nothing; output has no names or hashes).
- [auto] `cd server && npx vitest run test/auth-business.test.js` → all tests pass (existing login and sign-up behaviour unchanged).
- [auto] `pnpm run build` → exits 0 with no errors.
- [auto] `node scripts/pre-commit-security-grep.mjs` → exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Before merging to main, run `node server/scripts/count-legacy-password-hashes.js --target=atlas --confirm-host=<host>` and note the number it prints (the check passes when it prints one line with a count and nothing else).

## Execution Mode
- Parallel: yes
- Concurrent plans: 789 (password reset routes) and 798 (business type at sign-up) also edit `server/routes/auth.js`; this plan only touches the login verification block.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/routes/auth.js
server/scripts/count-legacy-password-hashes.js
server/test/auth-legacy-hash.test.js
server/test/count-legacy-password-hashes.test.js
test/auth-legacy-hash.test.js
test/count-legacy-password-hashes.test.js
test/auth-business.test.js
server/breadcrumbs.md
docs/security-go-live.md
docs/workflow-kit/manifest.json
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

- INV-none: preserves — the scope touches none of the `Touches` globs of INV-1 to INV-6; who may do what and which business a user sees do not change.

## Reuse Check

- `server/scripts/count-legacy-password-hashes.js` — family: none — rung: 4 — why: a one-time read-only operator script; it copies the shape of `server/scripts/set-platform-admin.js` (target flag, host confirmation, `connect` from `server/migrations/tools/_connect`). Server scripts have no registry family.

## Adopt Check
- `server/scripts/count-legacy-password-hashes.js` — verdict: skip — why: a one-query operator script on the existing database driver; no package added, `node:crypto` PBKDF2 already does the hashing.

## Defaults

none triggered (no UI change).
- one-breakpoint-set — exception — why: no screen is added or changed.
- disabled-explains-why — exception — why: no control is added or changed.
- row-action-icons — exception — why: no list or row action is added or changed.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef with an old account, I want to keep signing in with my usual password, with no reset and no message, while my stored password quietly becomes stronger.
- As the product owner, I want to see how many accounts still hold the old weak format so I know when the legacy path can go.

## Functional Requirements

### Must Have (P0)
- [ ] In `server/routes/auth.js`, one small function derives the stored value `saltHex:hashHex` from a plain password with a fresh random 16-byte salt (PBKDF2, 100 000 rounds, SHA-256, 32 bytes, hex), the same format sign-up stores today; the existing check keeps using the same constants. `verifyPbkdf2` keeps its current behaviour and its `safeCompare` (timing-safe) for both formats.
- [ ] In the live-user login path, after `verifyPbkdf2` succeeds and the stored value has no colon (legacy), the server stores the derived value with `User.updateOne({ _id, passwordHash: <the legacy value read> }, { passwordHash: <new> })`. The guard on the old value means a concurrent change is never overwritten. If the write fails, log a warning (`event: 'auth.login.hash_upgrade_failed'`, user `_id` only, no hash) and let the login succeed.
- [ ] A wrong password never upgrades anything: the stored value is unchanged and the existing failed-attempt and lockout behaviour is unchanged.
- [ ] The removed-staff login path (`USER_REMOVED`) is left as it is (no upgrade there).
- [ ] `server/scripts/count-legacy-password-hashes.js`: `--target=local|atlas` (required), `--confirm-host=<host>` for Atlas, `--db=<name>` for local, same argument rules as `set-platform-admin.js`. Read-only (no `--write` flag exists). Counts users whose `passwordHash` is a non-empty string without a colon. Prints exactly one line, `LEGACY_PASSWORD_HASHES: <count>`, never a name, id or hash. Exit 0 on success, 1 with a one-line message on an argument or connection error.
- [ ] Tests: `auth-legacy-hash.test.js` inserts a user whose `passwordHash` is the bare SHA-256 hex of a known password, then (1) logs in with it, 200, and the stored value now matches `saltHex:hashHex` (32 and 64 hex characters); (2) logs in again with the same password, 200, and the stored value is unchanged from step 1; (3) a second legacy user with a wrong password gets 401 and the stored value is still the bare SHA-256. `count-legacy-password-hashes.test.js` seeds one legacy, one salted, one null-hash user and expects the count 1, and checks nothing in the collection changed.

### Should Have (P1)
- [ ] `docs/security-go-live.md` gets a short entry: what the count script is and the command for local and Atlas.
- [ ] `server/breadcrumbs.md` lists the new script.

### Nice to Have (P2)
- none

## UI/UX Notes
- No visible change.
- Page recipe: none — no page or route is added or changed.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Make a legacy login re-store the password in the current salted format so old weak hashes disappear as people sign in — one shared derivation function, upgrade after a successful check only, guarded write, failure logged and ignored — server/routes/auth.js
- [x] A2: Prove the upgrade works and never fires on a wrong password — legacy user upgraded, second login uses the new format, wrong password fails and leaves the value alone — server/test/auth-legacy-hash.test.js
- [x] A3: Give the operator a read-only count of users still on the old format — one line with a number only, no names or hashes, no write option — server/scripts/count-legacy-password-hashes.js, server/test/count-legacy-password-hashes.test.js
- [x] A4: Document the count command and list the script in the server folder map — server/breadcrumbs.md, docs/security-go-live.md
- [x] A5: Run the checks and fix what they report within scope — server tests named in Done-when, `pnpm run build`, the security grep, the log query — (no new files)

## Technical Considerations
- Dependencies: `server/routes/auth.js` login block and `verifyPbkdf2`; `server/models/user.model.js` (field unchanged). Sign-up, refresh, guest and team-add are not touched (sign-up and team-add keep storing the browser's `salt:hash`; refresh and guest never read a password; guest stores `passwordHash: null`).
- New files needed: `server/scripts/count-legacy-password-hashes.js`, `server/test/auth-legacy-hash.test.js`, `server/test/count-legacy-password-hashes.test.js`.
- Model changes: none.
- Backend / API: no new route, no changed response. Login costs one extra PBKDF2 (about 100 000 rounds) once per legacy user, at their first login only.
- Auth and validation: login limiter and lockout unchanged; the upgrade runs only after the password has been verified.
- Security surface: the plain password is already received at login; it is used only to derive the new value and is never logged. The count script prints a number only. Standing rule 17 is not changed.
- Data / migration: users are migrated lazily, one at a time, at login. No bulk write, no migration script. A user who never logs in again keeps the old value; the count script shows how many.
- Project checks: log-query Done-when present; `server/breadcrumbs.md` in scope; no new collection, dictionary or icon change; reuse check filled; nothing under `.claude/` in scope.

## Out of Scope
- After the pilot: rejecting the legacy format outright (needs the count to reach zero first), server-side password rules at sign-up, and the full move to server-side scrypt.
- Follow-up: replacing the private PBKDF2 copy in `server/scripts/seed-demo-business.js` with the shared derivation. It would mean exporting the function from `server/routes/auth.js` (which loads the whole app) or adding a new util module, which is not tiny and would also collide with plans 789 and 798 on `auth.js`.
- Password reset and email (plan 789).
- Business type at sign-up (plan 798).
- Bulk migration of stored values.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1a. Source: audit-P.md (password storage review). Decisions: Human 2026-12-02.
- Decision (Human, 2026-12-02): standing rule 17 stays; slim version only (lazy upgrade at login, read-only count script, tests); full scrypt move, server-side sign-up rules and rejecting the legacy format are "after the pilot".
- Evidence: vitest auth-legacy-hash, count-legacy-password-hashes, auth-business -> 3 files, 18 tests pass.
