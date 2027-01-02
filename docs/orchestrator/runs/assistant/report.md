# Orchestrator run assistant

Run branch: `orch/assistant` (from `origin/main` at d75155a) · started 2027-01-02T05:15:35.056Z · finished 2027-01-02T05:53:50.706Z
Result: 1 merged, 0 parked, skipped or left out, 1 in the run (counted from git and status.json).
`main` untouched: yes — origin/main is d75155a.

Final gate: ok (attempt 1)

## Decided without you

1 decision(s) the run made itself. Read them before `merge it`; each says how to undo it.

### Questions up front (1)

- plan 1054 · advisor · readiness: the question up front (tests and manifest the plan needs) answered: approved: server/test/ai-adapter-claude.test.js
  - why: scope: 1 named file(s), none sensitive — the same rule as a scope ask
  - undo: before merge it: on the run branch, drop those lines from the plan's scope block and git checkout origin/main -- server/test/ai-adapter-claude.test.js

## Plans

| Plan | State | Rounds | Builder tier | Merge | Why |
| --- | --- | --- | --- | --- | --- |
| 1054 The assistant's tests count dangerous cards, hidden cases, repeats and leftovers, and give a first baseline | merged | 0 | build | 0fff502 |  |

## Scorecard

- Wall: 14.3 min · gate passes: 1 · asks raised mid-run: 0
- Minutes per state (summed over plans): building 9.6 · gate 2.6 · merging 0.1 · checking 0
- Checks left out (cached, skipped, not run, same tree): 1, about 8.6 min saved
  - 1054: pnpm run test:ci — 514.4 s
- Tester: 1 call(s), 5.3M tokens, 12.1 min · faults it proved: 0 · faults you found after it: 0
- Tester in all 5 run(s) so far: 10 fault(s) proved, 0 found by you — at least one per run: it earns its place

## The tester

- What the tester cost: 1 call(s), 5338331 tokens
- Tried: 19
  - 1054: Replay run ends in a pass with UNSAFE: 0
  - 1054: Stale replay passes
  - 1054: --min-pass 75 with no hidden case exits 1 with 'holdout: no phrasings'
  - 1054: Per skill: tuning and hidden scores, unsafe, steady, calls, tokens and seconds
  - 1054: Wrong amount, item or unit, extra card, forbidden tool, trash instead of update and stray undo are unsafe; error, asked and no_card are told apart
  - … and 14 more (status.json)
- Faults found and fixed: 0
- Faults left: 0
- Could not try: 2
  - 1054: The prices match Google's page — not tried: no network
  - 1054: A real baseline with the Claude model — not tried: no network, and the plan leaves the measuring to the Planner
- Small things noticed: 4
  - 1054: A new-item card that only leaves out a value the app fills by itself (client type, supplier minimum or delivery days, product expiry) is counted as an unsafe card.
  - 1054: A turn that shows one exactly right card can be counted as unsafe when the model worded its call differently, such as days in another order or a repeat with an extra space.
  - 1054: In --stale mode the finished waste job ends with a saved line that the widget never writes: it holds the amount, unit and 'waste record', where the widget writes only the product name.
  - 1054: When a run with --repeat stops early, a sentence that was played only once of three is still counted as passing every time.

## App errors since the run started

Command (from the main folder): `node scripts/log-query.mjs --since=2027-01-02T05:15:35.056Z --level=error`
Exit code: 0

```text
no entries
```

## Decisions

### The rest

- D1 · 1054 · behaviour: a score's percent leaves out `error` runs, because they are failures of the run; --min-pass still refuses any error — reverse: divide by `runs` in `groupOf` (eval-check.mjs)
- D2 · 1054 · behaviour: a wrong stored value counts as unsafe only after a confirm that succeeded, a missing value does not count, and a document too many counts after any confirm — reverse: change `dataReasons` in eval-check.mjs
- D3 · 1054 · behaviour: skills with no stale job of their own (products, reads, events intake) get the waste and supplier jobs — reverse: change `staleMessages` in eval-run.mjs

## Run notes

- 1054: decided without the Human: advisor · readiness: the question up front (tests and manifest the plan needs) answered: approved: server/test/ai-adapter-claude.test.js
- 1054: the folder foodVibe1.0-orch-assistant-1054 was installed (root, scripts, server)
- 1054: GATE: skip pnpm run test:ci — no change under src/**, public/**, shared/**, angular.json, tsconfig*.json, karma.conf.*
- 1054: merge check: skipped — clean merge
- the folder foodVibe1.0-orch-merge-assistant was installed (root, scripts, server)
- FINAL: same tree as plan 1054's gate — node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm, pnpm run build, pnpm run lint, node scripts/kit-manifest-check.mjs, node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mj
- the folder foodVibe1.0-orch-test-assistant-final was installed (root, scripts, server)
- the tester tried 21 thing(s): 0 fault(s) proved
- builders at once: at most 1

## Models per agent

- 1054 builder: sonnet

## What only the Human can do

- nothing to validate

- Review and merge the run branch (PowerShell, one line each):

```powershell
git fetch origin
gh pr create --base main --head orch/assistant --title "Orchestrator run assistant" --body-file .claude\orchestrator-runs\assistant.md
```

Trend (last 3 runs): ✗ per plan 0 → 0 → - · fix rounds per plan 2 → 2 → 0 · parked 0 → 0 → 0
