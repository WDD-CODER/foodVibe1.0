# Orchestrator run pilot-w1

Run branch: `orch/pilot-w1` (from `origin/main` at 1948edd) · started 2026-12-02T08:48:54.842Z · finished 2026-12-02T15:06:39.790Z
Result: 6 merged, 0 parked, skipped or left out, 6 in the run (counted from git and status.json).
`main` untouched: NO — origin/main is df07c93.

Final gate: ok (attempt 1)

## Decided without you

6 decision(s) the run made itself. Read them before `merge it`; each says how to undo it.

### Scope (5)

- plan 788 · advisor · scope: ask 788-1 ("Add docs/brain/component-families.md (a heading naming the count script) and docs/brain/inventory.md (regenerated) to plan 788's scope so kit-checks passes?") answered: approved: docs/brain/component-families.md, docs/brain/inventory.md
  - why: scope: 2 path(s) inside the repo, none sensitive (2 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- docs/brain/component-families.md docs/brain/inventory.md (drops the plan's change to those files), commit, push
- plan 793 · advisor · scope: ask 793-1 ("Add docs/brain/component-families.md and docs/brain/inventory.md to plan 793's scope so the reuse-registry fix passes the scope gate?") answered: approved: docs/brain/component-families.md, docs/brain/inventory.md
  - why: scope: 2 path(s) inside the repo, none sensitive (2 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- docs/brain/component-families.md docs/brain/inventory.md (drops the plan's change to those files), commit, push
- plan 796 · advisor · scope: ask 796-1 ("May I add server/test/admin-businesses.test.js to the scope so I can add aiMonthlyCalls and aiCallsThisMonth to its EXPECTED_KEYS?") answered: approved: server/test/admin-businesses.test.js
  - why: scope: 1 path(s) inside the repo, none sensitive (1 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- server/test/admin-businesses.test.js (drops the plan's change to that file), commit, push
- plan 800 · advisor · scope: ask 800-1 ("Add docs/brain/component-families.md to plan 800's scope so I can add the family heading for the three new operator scripts?") answered: approved: docs/brain/component-families.md
  - why: scope: 1 path(s) inside the repo, none sensitive (1 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- docs/brain/component-families.md (drops the plan's change to that file), commit, push
- plan 794 · advisor · scope: ask 794-1 ("Add docs/brain/component-families.md to plan 794's scope so I can add the monitor.js family heading?") answered: approved: docs/brain/component-families.md
  - why: scope: 1 path(s) inside the repo, none sensitive (1 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- docs/brain/component-families.md (drops the plan's change to that file), commit, push

### Retry or park (1)

- plan 794 · advisor · technical: ask 794-2 ("Plan 794 failed twice for the same reason (builder: claude exited 1: Failed to authenticate: this login reached its time limit and cannot be renewed. Run `claud") answered: park: leave the plan parked for the Human to replan
  - why: technical: the judgment-tier builder already failed — INV-1: no third builder, parked for the Human
  - undo: replan it, or answer with a new approach and relaunch the run — the work is kept on park/pilot-w1-794

## Plans

| Plan | State | Rounds | Builder tier | Merge | Why |
| --- | --- | --- | --- | --- | --- |
| 788 Upgrade old unsalted password hashes at login | merged | 1 | build | 40d90b4 |  |
| 793 Daily encrypted backup and a proven single-business restore | merged | 0 | build | 77636be |  |
| 794 Keep the server awake and alert when it is down or throwing errors | merged | 0 | build | ea66590 |  |
| 795 Tell the user when the server is waking up | merged | 0 | build | 548a45d |  |
| 796 A monthly AI allowance per business that renews, set by the platform admin | merged | 0 | build | 3d82b30 |  |
| 800 Export all of a business's data, and erase a whole business when a pilot ends | merged | 0 | build | 2452423 |  |

## Scorecard

- Wall: 373 min · gate passes: 10 · asks raised mid-run: 6
- Minutes per state (summed over plans): queued 366.4 · building 165.4 · asking 137.5 · parked 98.1 · gate 44.1 · fixing 12.4 · merging 11.1 · checking 3.2
- Checks left out (cached, skipped, not run, same tree): 30, about 63.7 min saved
  - 795: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 1 s
  - 795: pnpm run build — 49.1 s
  - 795: pnpm run lint — 40.4 s
  - 795: pnpm run test:ci — 241.2 s
  - 795: pnpm run lint:icons — 1.2 s
  - 795: pnpm run lint:no-native-select — 1.4 s
  - 788: pnpm run test:ci — 241.2 s
  - 793: pnpm run test:ci — 241.2 s
  - 793: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 1 s
  - 793: pnpm run build — 49.1 s
  - 793: pnpm run lint — 40.4 s
  - 793: pnpm run lint:icons — 1.2 s
  - 793: pnpm run lint:no-native-select — 1.4 s
  - 793: pnpm run test:ci — 241.2 s
  - 796: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 1 s
  - 796: pnpm run build — 49.1 s
  - 796: pnpm run lint — 40.4 s
  - 796: pnpm run test:ci — 241.2 s
  - 796: pnpm run lint:icons — 1.2 s
  - 796: pnpm run lint:no-native-select — 1.4 s
  - 796: pnpm run test:server — 760.2 s
  - 800: pnpm run test:ci — 241.2 s
  - 800: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 1 s
  - 800: pnpm run build — 49.1 s
  - 800: pnpm run lint — 40.4 s
  - 800: pnpm run lint:icons — 1.2 s
  - 800: pnpm run lint:no-native-select — 1.4 s
  - 800: pnpm run test:server — 760.2 s
  - 800: pnpm run test:ci — 241.2 s
  - 794: pnpm run test:ci — 241.2 s

## App errors since the run started

Command (from the main folder): `node scripts/log-query.mjs --since=2026-12-02T08:48:54.842Z --level=error`
Exit code: 0

```text
2026-12-02T13:20:56.508Z error client http.error dev-guest 3cd10d73-f4e9-4fed-b22d-78ee394dd1fd HTTP 409 {"method":"POST","url":"http://localhost:3001/api/v1/sim/inbound","status":409}
```

## Decisions

triage: shadow · agreement (last 50): 56% · collapsed: 0 · ask: 0 · follow-ups: 0

### Not triaged

- D1 · 788 · none · seen: plan scope lists test/auth-legacy-hash.test.js, test/count-legacy-password-hashes.test.js and test/auth-business.test.js at the repo root, which do not exist; the real tests are under server/test/ — reverse: n/a (nothing to undo)
- D2 · 795 · none · behaviour: the banner sits 3.875rem (the header height) plus a small gap from the top, so it clears the header buttons on a phone — reverse: change the offset in server-waking-banner.component.scss
- D3 · 795 · none · behaviour: after a status 0 probe error the watch stays quiet until another request stalls for 8 seconds — reverse: restart the probe on a timer
- D4 · 793 · none · behaviour: a collection that has rows but no `businessId` is skipped as 'not business-scoped (unknown collection)', and empty collections are left out of the slice — reverse: edit server/scripts/lib/business-slice.js
- D5 · 793 · none · behaviour: the restore refuses `--write` into the live database name, or into any database on an atlas target whose URI names none, unless `--allow-live-db` is given — reverse: remove the check in db-restore-business.js
- D6 · 793 · none · behaviour: in encrypted and verify modes the scripts print only their own messages, and `Backup failed (<error name>)` for any driver error, so the public log cannot carry a host or URI — reverse: print err.message in the catch of db-backup.js
- D7 · 793 · none · behaviour: `gh release create` fails when a release with the same `daily-<date>` tag already exists, so a second manual run on the same UTC day fails — reverse: add `--clobber` handling or delete the tag first
- D8 · 793 · none · behaviour: the encrypted manifest leaves out the database name, so the file does not name the live database — reverse: add `database` to the manifest in runEncrypted
- D9 · 793 · none · seen: server/package.json — `bson` and `mongodb` are not direct dependencies, though the plan says they are. Plain `node` cannot require them under pnpm. The scripts now take EJSON and MongoClient from `require('mongoose').mongo`, and this also fixes db-backup.js's plain mode and db-restore.js's `require('bson')` (db-restore.js left as is, out of scope)
- D10 · 793 · none · behaviour: wrote the four registry entries as Status stable with Known copies none — reverse: edit docs/brain/component-families.md
- D11 · 796 · none · behaviour: the 402 for a business carries `scope` and `renewsOn`, and the user-scope 402 carries `scope: 'user'` with no `renewsOn` — reverse: drop the `scope` field in `respondFromGeminiFailure`
- D12 · 796 · none · behaviour: `renewsOn` shows in the toast as dd/mm/yyyy through the existing `isoToDmy`, because the plan names no other formatter — reverse: swap the formatter call in `aiBudgetMessage`
- D13 · 796 · none · behaviour: the existing per-user tests in ai-allowance.test.js now use a token with businessId '__platform__' (a user with no real business), because a real business id now takes the business path — reverse: pass a real business id and seed its document
- D14 · 796 · none · seen: server/test/admin-businesses.test.js:29 — EXPECTED_KEYS needs the two new row fields; outside the scope, edit refused
- D15 · 800 · none · behaviour: the erase dry run prints 'A real run would refuse: …' for a missing export or a platform admin user and still shows the counts; the real run refuses outright — reverse: make the dry run throw for those cases too
- D16 · 800 · none · behaviour: parseArgs in both scripts rejects --target=atlas without --confirm-host before it connects — reverse: leave that check to _connect.js only
- D17 · 800 · none · behaviour: stripSecrets(doc, collection) returns { doc, dropped }, and the collection-specific field lists apply only when the collection name is passed — reverse: change the signature in business-data.js and the callers
- D18 · 800 · none · behaviour: the export lists grants into the business only (businessAccess.json), while the erase also deletes the grants the business's users hold elsewhere — reverse: pass grantsHeld: true in the export
- D19 · 796 · none · behaviour: the kit check compares the whole Reuse Check piece text against the registry lines, so a row listing several names can never match. I cut the row to the single piece `reserveBusinessCall` and moved the other names into its why. To reverse it, restore the multi-name row and add a registry line that repeats that exact text.
- D20 · 800 · none · behaviour: a dry run of erase-business prints 'A real run would refuse: ...' for a missing export or a platform admin, so the counts stay visible. The real run refuses. — reverse: make the dry run exit 1 on those conditions
- D21 · 800 · none · behaviour: both scripts refuse --target=atlas without --confirm-host already in parseArgs, before connecting. — reverse: move the check after connect
- D22 · 794 · none · behaviour: the monitor route answers 500 { error: 'Count failed' } when the database count throws; the plan did not name this case — reverse: remove the try/catch in server/routes/monitor.js
- D23 · 794 · none · behaviour: the health job also opens an issue when LIVE_HEALTH_URL is missing, as the [human] check requires — reverse: add an if guard on the issue step
- D24 · 794 · none · behaviour: a failing or slow health check opens or comments on one issue, and the next green run closes it, as the plan says. I chose no retry beyond the 3 attempts — reverse: change the loop count in uptime.yml
- D25 · 794 · none · behaviour: errors job treats a non-numeric or non-200 monitor answer as a failure, with only the status code in the issue — reverse: relax the check in uptime.yml

## Run notes

- 788: the folder foodVibe1.0-orch-pilot-w1-788 was installed (root, scripts, server)
- 788: builder left undone (round 0): kit-checks reuse-registry-missing-piece: a family heading in docs/brain/component-families.md is out of scope; kit-checks inventory-stale: regenerating docs/brain/inventory.md is out of scope; [human] Done-when item: the Atlas count run before merging to main
- 788: parked: nothing to save (nothing uncommitted)
- 788: ask 788-1 (scope, the Human or the advisor answers): Add docs/brain/component-families.md (a heading naming the count script) and docs/brain/inventory.md (regenerated) to plan 788's scope so kit-checks passes?
- 788: decided without the Human: advisor · scope: ask 788-1 ("Add docs/brain/component-families.md (a heading naming the count script) and docs/brain/inventory.md (regenerated) to plan 788's scope so kit-checks passes?") answered: approved: docs/brain/component-families.md, docs/brain/inventory.md
- 795: the folder foodVibe1.0-orch-pilot-w1-795 was installed (root, scripts, server)
- 795: builder left undone (round 0): 795-1 [ui]: written, not run
- 795: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/795-tell-the-user-the-server-is-waking-up.plan.md failed first; runs after the fix: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm
- 795: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/795-tell-the-user-the-server-is-waking-up.plan.md failed first; runs after the fix: pnpm run build
- 795: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/795-tell-the-user-the-server-is-waking-up.plan.md failed first; runs after the fix: pnpm run lint
- 795: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/795-tell-the-user-the-server-is-waking-up.plan.md failed first; runs after the fix: pnpm run test:ci
- 795: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/795-tell-the-user-the-server-is-waking-up.plan.md failed first; runs after the fix: pnpm run lint:icons
- 795: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/795-tell-the-user-the-server-is-waking-up.plan.md failed first; runs after the fix: pnpm run lint:no-native-select
- 795: node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/795-tell-the-user-the-server-is-waking-up.plan.md failed before the slow checks: back to the builder (a bounce, not counted in maxFixRounds); the next gate runs every check
- 795: the folder foodVibe1.0-orch-merge-pilot-w1 was installed (root, scripts, server)
- 788: ask 788-1 answered by the advisor: approved: docs/brain/component-families.md, docs/brain/inventory.md
- 788: scope of plan 788 extended on orch/pilot-w1 by the answer to 788-1: docs/brain/component-families.md, docs/brain/inventory.md
- 788: resumed from park/pilot-w1-788: round 0, tier build, after: asking 788-1: ESCALATE scope: ESCALATE: scope node kit-checks.mjs reports reuse-registry-missing-piece (needs a family heading for server/scripts/count-legacy-p
- 788: the folder foodVibe1.0-orch-pilot-w1-788 was installed (root, scripts, server)
- 788: builder left undone (round 0): pnpm run build, pnpm run test:ci, lint:icons, lint:no-native-select, override-check and the security grep were not run in this resume; the earlier attempt may have run them; scripts/ci-scope-check.mjs --checkout-branch was skipped: it reported branch "" is not feat/NNN-*; scripts/log-query.mjs was n
- 788: GATE: skip pnpm run test:ci — no change under src/**, public/**, shared/**, angular.json, tsconfig*.json, karma.conf.*
- 793: the folder foodVibe1.0-orch-pilot-w1-793 was installed (root, scripts, server)
- 793: builder left undone (round 0): All [human] Done-when items (private repo, secrets, workflow runs, failure email, restore drill): not done, they are the Human's.; The encrypted dump against a real database and `db-restore-business.js --write` were not run, because no database was available here. They have no test beyond argument p
- 793: GATE: skip pnpm run test:ci — no change under src/**, public/**, shared/**, angular.json, tsconfig*.json, karma.conf.*
- 793: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/793-daily-encrypted-backup-and-one-business-restore.plan.md failed first; runs after the fix: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm
- 793: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/793-daily-encrypted-backup-and-one-business-restore.plan.md failed first; runs after the fix: pnpm run build
- 793: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/793-daily-encrypted-backup-and-one-business-restore.plan.md failed first; runs after the fix: pnpm run lint
- 793: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/793-daily-encrypted-backup-and-one-business-restore.plan.md failed first; runs after the fix: pnpm run lint:icons
- 793: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/793-daily-encrypted-backup-and-one-business-restore.plan.md failed first; runs after the fix: pnpm run lint:no-native-select
- 793: node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/793-daily-encrypted-backup-and-one-business-restore.plan.md failed before the slow checks: back to the builder (a bounce, not counted in maxFixRounds); the next gate runs every check
- 793: builder left undone (round 0): Not rerun: build, lint, test:ci, scope-check against the run branch. The scope check may fail until the two paths are approved.
- 793: parked: nothing to save (nothing uncommitted)
- 793: ask 793-1 (scope, the Human or the advisor answers): Add docs/brain/component-families.md and docs/brain/inventory.md to plan 793's scope so the reuse-registry fix passes the scope gate?
- 793: decided without the Human: advisor · scope: ask 793-1 ("Add docs/brain/component-families.md and docs/brain/inventory.md to plan 793's scope so the reuse-registry fix passes the scope gate?") answered: approved: docs/brain/component-families.md, docs/brain/inventory.md
- 796: the folder foodVibe1.0-orch-pilot-w1-796 was installed (root, scripts, server)
- 796: builder left undone (round 0): server/test/admin-businesses.test.js: add 'aiMonthlyCalls' and 'aiCallsThisMonth' to EXPECTED_KEYS (line 29). Needs `approved: server/test/admin-businesses.test.js`.; Not run: node scripts/kit-manifest-check.mjs, the kit scope-check and kit-checks.mjs, ci-scope-check, log-query.; Not rerun after the
- 796: parked: nothing to save (nothing uncommitted)
- 796: ask 796-1 (scope, the Human or the advisor answers): May I add server/test/admin-businesses.test.js to the scope so I can add aiMonthlyCalls and aiCallsThisMonth to its EXPECTED_KEYS?
- 796: decided without the Human: advisor · scope: ask 796-1 ("May I add server/test/admin-businesses.test.js to the scope so I can add aiMonthlyCalls and aiCallsThisMonth to its EXPECTED_KEYS?") answered: approved: server/test/admin-businesses.test.js
- 793: ask 793-1 answered by the advisor: approved: docs/brain/component-families.md, docs/brain/inventory.md
- 793: scope of plan 793 extended on orch/pilot-w1 by the answer to 793-1: docs/brain/component-families.md, docs/brain/inventory.md
- 793: resumed from park/pilot-w1-793: round 0, tier build, after: asking 793-1: replan needed: ESCALATE: scope approved: docs/brain/component-families.md, docs/brain/inventory.md — the kit-checks fix needs both files, and the
- 793: the folder foodVibe1.0-orch-pilot-w1-793 was installed (root, scripts, server)
- 793: builder left undone (round 0): The handoff file `.claude/sessions/orch-pilot-w1/handoff-793.md` was not in the worktree, so I worked from the branch diff against the run branch.; The `orch-state.mjs prepare` check, the `kit-manifest-check.mjs` run from the kit copy and the scope-check run from the kit copy were not run. The kit-m
- 793: GATE: skip pnpm run test:ci — no change under src/**, public/**, shared/**, angular.json, tsconfig*.json, karma.conf.*
- 800: the folder foodVibe1.0-orch-pilot-w1-800 was installed (root, scripts, server)
- 800: builder left undone (round 0): docs/brain/component-families.md family heading for the three scripts (outside scope); scope-check (kit copy) --diff was not run; ci-scope-check --checkout-branch skipped (the branch name was read as empty) and log-query printed 'SKIP: no database configured'; The [human] Done-when item (a restore i
- 800: parked: nothing to save (nothing uncommitted)
- 800: ask 800-1 (scope, the Human or the advisor answers): Add docs/brain/component-families.md to plan 800's scope so I can add the family heading for the three new operator scripts?
- 800: decided without the Human: advisor · scope: ask 800-1 ("Add docs/brain/component-families.md to plan 800's scope so I can add the family heading for the three new operator scripts?") answered: approved: docs/brain/component-families.md
- 796: ask 796-1 answered by the advisor: approved: server/test/admin-businesses.test.js
- 796: scope of plan 796 extended on orch/pilot-w1 by the answer to 796-1: server/test/admin-businesses.test.js
- 796: resumed from park/pilot-w1-796: round 0, tier build, after: asking 796-1: ESCALATE scope: ESCALATE: scope server/test/admin-businesses.test.js — `pnpm run test:server` exits 1, 1 of 2354 tests fails: 'returns exactly the
- 796: the folder foodVibe1.0-orch-pilot-w1-796 was installed (root, scripts, server)
- 796: builder left undone (round 0): [human] items 1-3: need a person to check them; Not rerun after the last commit: test:ci, lint:icons, lint:no-native-select, the scope-check, kit-manifest-check, kit-checks and ci-scope-check checks, and the log-query check. Only the last commit, a one-line test fix and a plan note, came after they
- 796: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/796-monthly-ai-allowance-per-business.plan.md failed first; runs after the fix: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm
- 796: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/796-monthly-ai-allowance-per-business.plan.md failed first; runs after the fix: pnpm run build
- 796: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/796-monthly-ai-allowance-per-business.plan.md failed first; runs after the fix: pnpm run lint
- 796: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/796-monthly-ai-allowance-per-business.plan.md failed first; runs after the fix: pnpm run test:ci
- 796: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/796-monthly-ai-allowance-per-business.plan.md failed first; runs after the fix: pnpm run lint:icons
- 796: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/796-monthly-ai-allowance-per-business.plan.md failed first; runs after the fix: pnpm run lint:no-native-select
- 796: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/796-monthly-ai-allowance-per-business.plan.md failed first; runs after the fix: pnpm run test:server
- 796: node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/796-monthly-ai-allowance-per-business.plan.md failed before the slow checks: back to the builder (a bounce, not counted in maxFixRounds); the next gate runs every check
- 800: ask 800-1 answered by the advisor: approved: docs/brain/component-families.md
- 800: scope of plan 800 extended on orch/pilot-w1 by the answer to 800-1: docs/brain/component-families.md
- 800: resumed from park/pilot-w1-800: round 0, tier build, after: asking 800-1: replan needed: ESCALATE: scope docs/brain/component-families.md — kit-checks.mjs --base origin/orch/pilot-w1 exits with 3 reuse-registry-missing-p
- 800: the folder foodVibe1.0-orch-pilot-w1-800 was installed (root, scripts, server)
- 800: builder left undone (round 0): [human] check against a scratch copy of the pilot data, not run; test:ci and the remaining gate checks not run here; the gate runs them; the full test:server run exited 0, but its counts were cut off
- 800: GATE: skip pnpm run test:ci — no change under src/**, public/**, shared/**, angular.json, tsconfig*.json, karma.conf.*
- 800: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/800-export-and-fully-erase-a-business.plan.md failed first; runs after the fix: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm
- 800: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/800-export-and-fully-erase-a-business.plan.md failed first; runs after the fix: pnpm run build
- 800: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/800-export-and-fully-erase-a-business.plan.md failed first; runs after the fix: pnpm run lint
- 800: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/800-export-and-fully-erase-a-business.plan.md failed first; runs after the fix: pnpm run lint:icons
- 800: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/800-export-and-fully-erase-a-business.plan.md failed first; runs after the fix: pnpm run lint:no-native-select
- 800: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/800-export-and-fully-erase-a-business.plan.md failed first; runs after the fix: pnpm run test:server
- 800: node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-w1 --plan plans/800-export-and-fully-erase-a-business.plan.md failed before the slow checks: back to the builder (a bounce, not counted in maxFixRounds); the next gate runs every check
- 800: GATE: skip pnpm run test:ci — no change under src/**, public/**, shared/**, angular.json, tsconfig*.json, karma.conf.*
- 794: the folder foodVibe1.0-orch-pilot-w1-794 was installed (root, scripts, server)
- 794: builder left undone (round 0): docs/brain/component-families.md needs a family heading naming server/routes/monitor.js. The file is not in the plan's Read-Write Scope, so I did not edit it.; The [human] items (LIVE_HEALTH_URL, MONITOR_TOKEN, the manual workflow runs) wait for the Human after merge.
- 794: parked: nothing to save (nothing uncommitted)
- 794: ask 794-1 (scope, the Human or the advisor answers): Add docs/brain/component-families.md to plan 794's scope so I can add the monitor.js family heading?
- 794: decided without the Human: advisor · scope: ask 794-1 ("Add docs/brain/component-families.md to plan 794's scope so I can add the monitor.js family heading?") answered: approved: docs/brain/component-families.md
- 794: ask 794-1 answered by the advisor: approved: docs/brain/component-families.md
- 794: scope of plan 794 extended on orch/pilot-w1 by the answer to 794-1: docs/brain/component-families.md
- 794: resumed from park/pilot-w1-794: round 0, tier build, after: asking 794-1: replan needed: ESCALATE: scope docs/brain/component-families.md — kit-checks.mjs exits fail with reuse-registry-missing-piece for server/routes/mo
- 794: the folder foodVibe1.0-orch-pilot-w1-794 was installed (root, scripts, server)
- 794: escalated to a fresh judgment-tier builder (round 1): builder: claude exited 1: Failed to authenticate: this login reached its time limit and cannot be renewed. Run `claude auth login` to sign in again, or use `claude setup-token` and set CLAUDE_CODE_OAUTH_TOKEN for unattended jobs
- 794: parked: nothing to save (nothing uncommitted)
- 794: ask 794-2 (technical, the Human or the advisor answers): Plan 794 failed twice for the same reason (builder: claude exited 1: Failed to authenticate: this login reached its time limit and cannot be renewed. Run `claude auth login` to sign in again, or use `claude setup-token` and set CLAUDE_CODE_OAU). Leave it parked, or retry it?
- 794: decided without the Human: advisor · technical: ask 794-2 ("Plan 794 failed twice for the same reason (builder: claude exited 1: Failed to authenticate: this login reached its time limit and cannot be renewed. Run `claud") answered: park: leave the plan parked for the Human to replan
- 794: ask 794-2 answered by the advisor: park: leave the plan parked for the Human to replan
- 794: ask 794-2 answered: park (by the advisor) — plan 794 parked; the question was: Plan 794 failed twice for the same reason (builder: claude exited 1: Failed to authenticate: this login reached its time limit and cannot be renewed. Run `claude auth login` to sign in again, or use `claude setup-token` and set CLAUDE_CODE_OAU). Leave it parked, or retry it?
- make this a default? the restore refuses `--write` into the live database name, or into any database on an atlas target whose URI names none, unless `--allow-live-db` is given — reverse: remove the check in db-restore-bus (trigger: destructive-action) — reply: default yes run-destructive-action
- make this a default? stripSecrets(doc, collection) returns { doc, dropped }, and the collection-specific field lists apply only when the collection name is passed — reverse: change the signature in business-data.js and th (trigger: list) — reply: default yes run-list
- 794: the folder foodVibe1.0-orch-pilot-w1-794 was installed (root, scripts, server)
- 794: builder left undone (round 0): [human] LIVE_HEALTH_URL, MONITOR_TOKEN, manual workflow runs and alert tests: after merge; The workflow itself was not run: it needs GitHub and the live service.
- 794: GATE: skip pnpm run test:ci — no change under src/**, public/**, shared/**, angular.json, tsconfig*.json, karma.conf.*
- FINAL: same tree as plan 794's gate — node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm, pnpm run build, pnpm run lint, node scripts/kit-manifest-check.mjs, node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs

## Models per agent

- 788 builder: sonnet
- 788 builder fix: sonnet
- 788 reviewer: sonnet
- 793 builder: sonnet
- 793 reviewer: sonnet
- 794 builder: sonnet
- 794 reviewer: sonnet
- 795 builder: sonnet
- 795 builder fix: sonnet
- 795 reviewer: sonnet
- 796 builder: sonnet
- 796 builder fix: sonnet
- 796 reviewer: sonnet
- 800 builder: sonnet
- 800 builder fix: sonnet
- 800 reviewer: sonnet

## What only the Human can do

### The plans' [human] items (no UI check ran)

1. 788 Upgrade old unsalted password hashes at login: Before merging to main, run `node server/scripts/count-legacy-password-hashes.js --target=atlas --confirm-host=<host>` and note the number it prints (the check passes when it prints one line with a count and nothing else).
2. 793 Daily encrypted backup and a proven single-business restore: The Human creates the private backups-only GitHub repository, a fine-grained token limited to that one repo (Contents: read and write), the three secrets `BACKUP_MONGO_URI`, `BACKUP_PASSPHRASE`, `BACKUP_REPO_TOKEN` and the repository variable `BACKUP_REPO` (`owner/name`) in this repo's Actions settings, and a new Atlas database user with the `read` role on the live database only (steps in the doc, A6).
3. 793 Daily encrypted backup and a proven single-business restore: The Human starts the workflow once by hand (GitHub → Actions → db-backup → Run workflow) and sees it finish green, and sees in the private backups repo one release `daily-<date>` holding one `.fvbak` file (not readable as text). The public run log shows only collection names with counts and sizes — no business name, no row, no connection string, no file path.
4. 793 Daily encrypted backup and a proven single-business restore: With one secret removed (for example `BACKUP_PASSPHRASE`), the Human runs the workflow by hand and sees it fail at the first step with a message naming the missing secret; then puts the secret back.
5. 793 Daily encrypted backup and a proven single-business restore: The Human switches on GitHub's failure emails (Settings → Notifications → Actions → "Send notifications for failed workflows only"), runs the workflow by hand once with "simulate a failure" ticked, and receives the failure email within a few minutes.
6. 793 Daily encrypted backup and a proven single-business restore: The Human runs the restore drill in `docs/security-go-live.md` ("Backup and restore drill") once against a scratch database: the dry run lists the business's rows, the `--write` run restores them, the counts match, and the Human can sign in to a local app pointed at the scratch database as that business's owner and see the business's recipes.
7. 794 Keep the server awake and alert when it is down or throwing errors: Set the repository variable `LIVE_HEALTH_URL` (GitHub, Settings, Secrets and variables, Actions, Variables) to the live service's health address, for example `https://<live-service>.onrender.com/api/v1/health`. In the Render dashboard, confirm that this is the only free web service of the workspace that receives the ping and that any older second service is not pinged (two awake free services use more than the 750 free hours a month).
8. 794 Keep the server awake and alert when it is down or throwing errors: Create a random token of at least 32 characters. Set it as `MONITOR_TOKEN` in the Render dashboard (live service, Environment) and as a GitHub repository secret of the same name. Then in GitHub Settings, Notifications, System, Actions: email on, "Send notifications for failed workflows only" (and install the GitHub mobile app if you want a phone push).
9. 794 Keep the server awake and alert when it is down or throwing errors: After merge, in GitHub Actions run the `uptime` workflow by hand: both jobs finish green, and the log shows only lines like `health 200 in 1.4s (attempt 1)` and `errors in last 60 min: 3`.
10. 794 Keep the server awake and alert when it is down or throwing errors: Missing setting is loud: remove the variable `LIVE_HEALTH_URL`, run the workflow by hand; the run fails with the line `LIVE_HEALTH_URL is not set (repository variable)` and the issue "Server alert: health check failing" is opened. Put the variable back and run again; the issue closes itself with a "recovered" comment.
11. 794 Keep the server awake and alert when it is down or throwing errors: Down alert: set `LIVE_HEALTH_URL` to a wrong address, run by hand; the run fails, the issue appears and an email arrives. Restore the value, run again; the issue closes.
12. 794 Keep the server awake and alert when it is down or throwing errors: Error-spike alert: run by hand with the input `error_threshold` set to `0`; the error check fails and the issue "Server alert: error spike" appears; run again with the default and it closes.
13. 795 Tell the user when the server is waking up: the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (default loading-and-error-states; with the server held, the waking banner shows first, and the load error with retry belongs to plan 779)
14. 795 Tell the user when the server is waking up: On the live app after the server has slept (disable the uptime workflow for 20 minutes first), open the app: within about 12 seconds the waking banner shows in Hebrew, is readable on a phone (360 px wide) and does not cover the header buttons, and goes away when the page loads.
15. 796 A monthly AI allowance per business that renews, set by the platform admin: As staff of a business whose platform number was set to 2 (use the platform route or the database; the dialog field arrives in plan 797): make two AI recipes, both work; the third shows the toast «נגמרו קריאות ה-AI של החודש. הן מתחדשות ב-… . אפשר להמשיך להזין ידנית…» and the recipe window shows «נגמרו קריאות ה-AI של החודש — אפשר להמשיך ידנית»; the add-recipe button of the page still works by hand.
16. 796 A monthly AI allowance per business that renews, set by the platform admin: With that same business at 2 of 2 used, read one invoice photo or PDF on the price-list import page: it is read as normal and the calls-left count in the AI window does not change.
17. 796 A monthly AI allowance per business that renews, set by the platform admin: A user who had used up the old 100 lifetime calls signs in as staff of a business with calls left and makes an AI recipe: it works (no «מכסת השימוש שלך ב-AI הסתיימה»).
18. 800 Export all of a business's data, and erase a whole business when a pilot ends: Dandan restores a copy of the pilot data into a scratch database, runs the export for one business, opens the folder and checks the manifest, the three CSV files and a few uploaded files; then runs the erase dry run, the wrong-name refusal and the real run against the scratch copy, and confirms the business is gone from `/platform` while another business is intact.

- Review and merge the run branch (PowerShell, one line each):

```powershell
git fetch origin
gh pr create --base main --head orch/pilot-w1 --title "Orchestrator run pilot-w1" --body-file .claude\orchestrator-runs\pilot-w1.md
```

Context added by learning: 3.8k chars across 6 roles

Trend (last 3 runs): ✗ per plan 0 → 0 → - · fix rounds per plan 1 → 0 → 0.17 · parked 0 → 0 → 0
