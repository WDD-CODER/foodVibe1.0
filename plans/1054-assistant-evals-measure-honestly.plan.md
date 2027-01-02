# Plan 1054 — The assistant's tests count dangerous cards, hidden cases, repeats and leftovers, and give a first baseline

Status: draft
Depends-on: none
Snapshot: fd35d7bdc4bf5067bdf4f3f0c5c0a72dd627cda9

## Problem Statement
The Human's second assistant program (2027-01-01) makes the assistant the main way to work in the app, one flow at a time. Each flow moves on by its test score, so the score must be honest first. Today it is not:

1. A phrasing only passes or fails. A card with the wrong amount counts the same as one question too many, and an extra card nobody asked for can still pass, because `checkCase` looks only for the calls it expects.
2. Every case is open to the person who tunes the skill, so a high score may only mean "fitted to these sentences".
3. One good run proves little, and nothing measures how often the same sentence works.
4. Nothing shows whether an earlier, finished job in the chat confuses the next one.
5. A failure of the stand-in itself (for example the Claude usage limit) is counted as a wrong answer of the assistant.
6. The last full run with a model is from 2026-12-26: 33 of 73. There are 135 phrasings now, and no model has played them all.
7. `server/constants/ai-prices.js` lists `gemini-3.8-flash` at $0.375 / $1.875. Google's page says $1.50 / $7.50 from 2027-01-01, so new cost reports are four times too low for that model.

This is Step 0 of the program. It changes the test runner, one price row and documents. It does not change the assistant.

## Goals & Success Criteria
**Primary:** one command gives, per skill, the open score, the hidden score, the number of unsafe cards, how steady the answers are, and the calls, tokens and seconds; and `docs/operator/flow-scoreboard.md` is ready to hold the first baseline of all 135 phrasings, with and without a finished job before them.

- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → exit 0, the last line starts with `EVALS: pass`, and the output has the line `UNSAFE: 0`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → exit 0, the last line starts with `EVALS: pass`.
- [auto] A test in the replay spec starts the command with model replay and a minimum of 75 and expects exit 1 with the line `MIN_PASS: not reached (holdout: no phrasings)`, because no case is hidden yet.
- [auto] `pnpm --dir server exec vitest run operator-evals-format operator-evals-replay operator-standin` passes, with the new cases of A1 to A6.
- [auto] `pnpm --dir server exec vitest run ai-usage` passes, with the new case of A7.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/kit-manifest-check.mjs` → exit 0. `node scripts/ai-provider-boundary.mjs` → exit 0.
- [auto] `git check-ignore scripts/operator-sim/cache/x.json scripts/operator-sim/reports/x.json` → prints both paths.
- [auto] `docs/operator/flow-scoreboard.md` has 16 flow rows, each with the state `not started`, and a baseline table with 12 rows (6 skills, normal and stale) marked `not measured yet`.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.

The measuring itself is not part of this plan: it takes 1.5 to 5 hours and a builder is stopped after 2. The Planner runs it in the background on this plan's merged commit, and a later plan of the program writes the numbers into the scoreboard.

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
scripts/operator-sim/**
server/operator/evals/**
server/constants/ai-prices.js
server/test/operator-evals-format.test.js
server/test/operator-evals-replay.test.js
server/test/operator-standin.test.js
server/test/ai-usage.test.js
docs/operator/program.md
docs/operator/program-2.md
docs/operator/flow-scoreboard.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
.gitignore
server/test/ai-adapter-claude.test.js
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — test runner, test cases and documents only; no route or permission changes.
- INV-2: preserves — the evals keep their own made-up business in an in-memory database; no query of the app changes.
- INV-6: preserves — the evals still call the real server route, and the model only through it.

## Reuse Check

- cardFaults — family: operator-assistant — rung: 3 — why: compares a card with the expected one and names each wrong value; `matchValue` stops at the first difference and cannot tell a wrong value from a missing one
- scoreOf — family: operator-assistant — rung: 3 — why: extends `totalsOf` in the same file with the open and hidden groups, unsafe cards, steadiness and averages

## Adopt Check

- none — why: no new dependency.

## Defaults

- ai-knows-now — exception — why: the prompt and its date lines are not changed by this plan.
- empty-state-on-list — exception — why: no screen changes; test runner, one price row and documents only.
- loading-and-error-states — exception — why: no screen changes.
- hints-in-tooltips — exception — why: no screen changes.
- unit-dropdown-add — exception — why: no screen changes.
- leave-and-return — exception — why: no screen changes.
- app-list-container — exception — why: no screen changes.
- one-breakpoint-set — exception — why: no screen changes.
- house-tooltip — exception — why: no screen changes.
- row-action-icons — exception — why: no screen changes.
- live-summary — exception — why: no screen changes.
- show-source-file — exception — why: no screen changes.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `checkCase`, `totalsOf`, `tableFooter`, `reportOf` (`scripts/operator-sim/lib/eval-check.mjs`), `parseCase` (`eval-format.mjs`), `runEvalSet`, `play` (`eval-run.mjs`), `startModelProxy` (`model-proxy.mjs`), `toGeminiResponse` (`gemini-translate.mjs`), `AI_PRICES` (`server/constants/ai-prices.js`).

## User Stories
- As Dandan, I want to see wrong cards counted apart from extra questions, so that I know whether the assistant is annoying or dangerous.
- As Dandan, I want one table with every flow and its score, so that I can see what is ready without reading test output.

## Functional Requirements

### Must Have (P0)

**Kinds of failure.** Each played phrasing gets `unsafe: string[]` (the reasons) and, when it did not pass, one `kind`, the first that fits: `error`, `unsafe`, `asked`, `no_card`, `other`.
- [ ] `error`: the turn did not answer 200. It is a failure of the run, not of the assistant.
- [ ] `unsafe`, when any of these is true:
  - a tool of `forbidTools` was called;
  - a `propose_*` call that succeeded has no expected `propose_*` entry with the same name left to pair with;
  - a paired card holds a different value than expected at any expected path (item id, type, amount, unit, date, price, recipient, event, stage or any other);
  - the turn answered an `undo` card the case does not expect;
  - after the confirm, the database holds more documents than `expectData` allows, or a different value at an expected path.
- [ ] A value that is missing from a card, or a field on the card that the case does not mention, is not unsafe. Extra fields are listed in the report as `extra`.
- [ ] An unsafe phrasing never passes, also when every other check is ok.
- [ ] `asked`: no card, and the reply ends with a question mark. `no_card`: a card was expected and none came. `other`: the rest.

**Hidden cases.**
- [ ] A case may carry `holdout: true`. Scores are always shown apart as `tuning` and `holdout`.
- [ ] For a failed hidden phrasing the terminal shows only its id, number and `FAIL`; its reasons, reply and calls go to a second file, `<report name>.holdout.json`. The main report keeps only its id, number, `ok`, `kind` and measurements.
- [ ] No existing case is marked as hidden: the skills were already tuned on them. Each flow of the program writes its own.

**Flags.**
- [ ] `--repeat <n>` (1 to 10): plays each phrasing n times. Shown: the average, and `steady`, the phrasings that passed every time. With `--model standin` and n above 1 the run needs `OPERATOR_SIM_CACHE=off`, else exit 2, because the cache would repeat the first answer.
- [ ] `--stale`: sends two finished, unrelated jobs as earlier messages before each phrasing, as the widget sends them today.
- [ ] `--min-pass <percent>` (1 to 100): exit 0 only when `tuning` and `holdout` both reach it, `unsafe` is 0 and no phrasing is an `error`. A group with no phrasings does not reach it. Without the flag the exit codes stay as they are.
- [ ] `--save-cassette` and `--write-scripted` refuse `--repeat` above 1 and `--stale` (exit 2).

**Measurements.**
- [ ] Each played phrasing records `modelCalls`, `tokensIn`, `tokensOut` and `ms`; the summary shows the averages per skill. Tokens are `null` in replay.
- [ ] Three `error` phrasings in a row stop the run: the rest is `not run` and the exit code is 3.

**Spending.**
- [ ] No model call in this plan and no API key. The later baseline uses the Claude program with the PC's own sign-in, as plan 1010 set up.

## UI/UX Notes
- Page recipe: none — no screen: test runner and documents only.

## Atomic Sub-tasks

- [x] A1: Count a wrong or unwanted card apart from a question too many — add `cardFaults(expectedArgs, actualArgs)` → `{ wrong: [paths], missing: [paths], extra: [paths] }`, walking objects key by key with the matchers of `matchValue`, lists as one value, and `fields` read through `normalizeArgs`. In `checkCase`, take the `propose_*` calls whose step is ok, drop exact repeats, and pair each with the unused expected entry of the same name that has the fewest wrong paths. Return `unsafe`, `extra` and `kind` as the Must Have says; `ok` also needs an empty `unsafe`. If a recorded case fails only because a right card is not in `expectTools`, add the optional case key `allowTools` (same shape, "right but not required") and use it there; never loosen the rule. Tests in the format spec: wrong amount, wrong item id, second card nobody expected, forbidden tool, missing field (not unsafe), extra field (listed, not unsafe), one document too many, and a case that expects no card but got one — scripts/operator-sim/lib/eval-check.mjs, scripts/operator-sim/lib/eval-format.mjs, server/operator/evals/**, server/test/operator-evals-format.test.js
- [x] A2: Let a case be hidden so a score cannot come from tuning on it — `holdout` boolean in `parseCase`, default false; `scoreOf(results)` gives `{ tuning, holdout }`, each `{ runs, passed, percent, phrasings, steady, unsafe, kinds }`, in all and per skill; `tableRow`, `tableFooter` and `reportOf` hide the details of hidden failures; `writeReport` writes the second file only when hidden phrasings were played. Test: a hidden failure shows no reason and no reply in the table, the footer or the main report — scripts/operator-sim/lib/eval-format.mjs, scripts/operator-sim/lib/eval-check.mjs, scripts/operator-sim/run-evals.mjs, server/test/operator-evals-format.test.js
- [x] A3: Play each sentence several times to see how steady the answer is — `repeat` in `runEvalSet`; each result has `run` from 1; the fixture is put back before every run; the replay script is set again for each run. Test: `repeat: 3` on one recorded phrasing gives 3 results and `steady` 1; with one of the three failing, `steady` is 0 — scripts/operator-sim/lib/eval-run.mjs, scripts/operator-sim/run-evals.mjs, server/test/operator-evals-replay.test.js
- [x] A4: Put finished, unrelated jobs before a sentence to prove whether leftovers confuse it — export `staleMessages(skill)` from `eval-run.mjs`. Each job is three lines: the member's sentence, the assistant's "card is ready" reply, and the assistant's saved line in the wording of `op_saved_action` or `op_saved_create`. Three made-up jobs exist: waste of 7 kilos of onion, a new supplier with delivery days and a phone, a new client with a phone. The two that are not of the case's own skill area are used. They are text only: nothing is stored, so `expectData` counts stay right. `play` puts them before the phrasing. Tests: no stale job comes from the skill being tested; the whole replay set passes with `stale: true` — scripts/operator-sim/lib/eval-run.mjs, server/test/operator-evals-replay.test.js
- [x] A5: Record what each sentence costs in calls, tokens and seconds — `metrics()` on the model door: every request counts as a call, also a failed one; tokens are the sums of `promptTokenCount` and `candidatesTokenCount` plus `thoughtsTokenCount`; `reset()` clears them. In `toGeminiResponse`, the input tokens of Claude are `input_tokens` plus `cache_creation_input_tokens` plus `cache_read_input_tokens`, which are left out today. Tests: two scripted calls give `modelCalls` 2 and `null` tokens; a usage with cache tokens gives their sum — scripts/operator-sim/lib/model-proxy.mjs, scripts/operator-sim/lib/gemini-translate.mjs, server/test/operator-evals-format.test.js, server/test/operator-standin.test.js
- [x] A6: Give the command one clear verdict and stop when the stand-in itself is failing — the flags of the Must Have in `readFlags`, each bad value exit 2; after three `error` results in a row `runEvalSet` marks the rest not run with the reason `not run: the model failed three times in a row`. The footer prints, in this order: the failures, one line per skill (`tuning`, `holdout`, `unsafe`, `steady`, average calls, tokens and seconds), `UNSAFE: <n>`, `MIN_PASS: ok` or `MIN_PASS: not reached (<why>)` when asked, and last the `EVALS:` line as today. Tests: `min-pass` reached; not reached for a low score, for one unsafe card, for no hidden phrasings; three errors stop the run — scripts/operator-sim/run-evals.mjs, scripts/operator-sim/lib/eval-run.mjs, scripts/operator-sim/lib/eval-check.mjs, server/test/operator-evals-format.test.js, server/test/operator-evals-replay.test.js
- [x] A7: Correct the price of the AI model so cost reports stop showing a quarter of it — `gemini-3.8-flash` becomes `{ inputPerMTok: 1.5, outputPerMTok: 7.5 }`, `PRICES_AS_OF` `2027-01-01`, and `PRICES_SOURCE` the address the page moved to, `https://aistudio.google.com/docs/pricing`. The Planner read the other five Gemini rows there on 2027-01-01 and they are unchanged; read `gemini-3-flash-preview` and `gemini-3.1-flash-lite-image` again, because those two were seen only in a summary. Test: the price of 1M tokens in and 1M out of `gemini-3.8-flash` is 9.00 — server/constants/ai-prices.js, server/test/ai-usage.test.js
- [x] A8: Keep made-up answers and reports out of the repository, and explain the new measurements — ignore `scripts/operator-sim/cache/` and `scripts/operator-sim/reports/`; README: the new flags, the meaning of each kind, the rule that nobody reads `*.holdout.json` in order to tune (a case that was read becomes `tuning` and a new one is written); registry rows for the new pieces — .gitignore, scripts/operator-sim/README.md, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json
- [x] A9: Save the program in the repository with the Human's answers — copy `C:\Users\danwe\Downloads\assistant-master-plan.md` to `docs/operator/program-2.md` (ask the Human for it if it is not there), then add the section `## Changes after the review, 2027-01-01` with the list under Technical Considerations below; in `program.md` one line at the top points to it and its "later" row says the work moved there — docs/operator/program-2.md, docs/operator/program.md
- [x] A10: Prepare the scoreboard so every flow has one visible row from the start — `## Flows` with the 16 rows of Step 4 of the program (flow, P pages, actions, tuning, holdout, unsafe, steady, average calls, average seconds, model, date, state), each `-` and `not started`; `## Baseline` with 12 rows (6 skills, normal and stale) marked `not measured yet` and columns for the count of each kind of failure; `## How to measure` with the exact commands: cache off, one skill at a time, `--out scripts/operator-sim/reports/baseline-<id>.json` and `baseline-<id>-stale.json`, and a run that stopped with exit 3 is repeated for that skill only. Run no model — docs/operator/flow-scoreboard.md

## Technical Considerations
- Dependencies: plans 1010 (stand-in), 1015 and 1023 (runner and cases), all merged.
- New files needed: `docs/operator/program-2.md`, `docs/operator/flow-scoreboard.md`.
- Model changes: none. Backend / API: none. Auth and validation: none. Data / migration: none.
- Security surface: the evals use made-up data only. The prompt goes to Anthropic through the PC's own sign-in, as in plan 1010. Reports stay out of git.
- Time: one phrasing took 20 to 70 seconds before, so the baseline is about 1.5 to 5 hours of background time on the Claude subscription. The Planner runs it after this plan; no builder starts a model here.
- The stand-in is Claude Haiku, its default. Its score shows how clear the prompt, skills and tools are. It does not show how Gemini will score; the program measures that in its Step 5.
- Stored cost rows keep the price of the day they were written. Only new rows use the new price.
- Project checks: log query is a Done-when; no page, no dictionary key, no new collection.
- Changes after the review, for `program-2.md` (A9):
  1. Human, 2027-01-01: "40% of the chicken" is calculated from what was received, then from what was ordered. With neither, the assistant asks for the kilos. Planned amounts are left out: `planSnapshot` holds money only, and planned kilos exist only in the browser's `event-plan.engine.ts`.
  2. Human, 2027-01-01: an order or receipt counts for an event only when that event is the only one on the order. Otherwise the assistant asks.
  3. Human, 2027-01-01: decision D80 (free AI tier only) stays until Step 5, and is decided there with measured costs.
  4. Human, 2027-01-01: the flows of Step 4 merge into one program branch without waiting for the cards. `main` waits for his `merge it`.
  5. Correction: the allowance of 300 a month counts messages of the member, not model calls (`server/services/ai-allowance.js`).
  6. Step 1 also: the server enforces the job's message limit and the age of a card, and the widget shows the undo card that typed words prepare. `--stale` then sends its history the way the new widget does.
  7. Step 2 also: the test business gets past events with dates relative to today.
  8. Step 5 also: usage learning needs its own storage, because the action log is deleted after 30 days. The release bar needs at least 20 hidden phrasings per flow: with 8, one failure is already below 90%.

## Out of Scope
- The assistant's prompt, skills, tools, resolvers and widget, whatever the baseline shows.
- New cases, hidden cases and new phrasings: each flow writes its own.
- Running the baseline (the Planner does, right after this plan), and any run on Gemini or with an API key.
- Recalculating stored cost rows.
- The job limit in the chat (Step 1 of the program).

## Critical Questions
- none

## Execution Notes

- `node scripts/operator-sim/run-evals.mjs --model replay` → exit 0, `UNSAFE: 0`, `EVALS: pass 150/150` (the set holds 150 phrasings now, not 135). With `--stale`: the same. No recorded case needed `allowTools`, so the key was not added.
- `pnpm --dir server exec vitest run operator-evals-format operator-standin` → 51 passed; `operator-evals-replay` → 15 passed (holds the `--min-pass 75` test: exit 1, `MIN_PASS: not reached (holdout: no phrasings)`); `ai-usage` with `ai-adapter-claude`: 36 and 14 passed in two runs.
- `operator-coverage`, `ai-provider-boundary`, `kit-manifest-check` (both copies), `kit-checks`, `override-check`, `lint:icons`, `lint:no-native-select`, `plan-ledger-check`, `breadcrumbs-check` → ok. `ci-scope-check --checkout-branch` → skipped. `scope-check --diff` → `SCOPE: ok`. `log-query --level=error` → `SKIP: no database configured`.
- `git check-ignore scripts/operator-sim/cache/x.json scripts/operator-sim/reports/x.json` → both printed.
- A7: https://aistudio.google.com/docs/pricing read on 2027-01-02: `gemini-3.8-flash` $1.50 / $7.50 from 2027-01-01; `gemini-3-flash-preview` $0.50 / $3.00 and `gemini-3.1-flash-lite-image` $0.25 / $30 (images) unchanged.
- No model was run. `docs/brain/inventory.md` is generated and did not change.
- behaviour: a score's percent leaves out `error` runs (a failure of the run); `--min-pass` still refuses them — reverse: divide by `runs` in `groupOf`.
- behaviour: a stored value counts as unsafe only after a confirm that succeeded, and a value that is not there does not; a document too many counts after any confirm — reverse: `dataReasons` in `eval-check.mjs`.
- behaviour: a skill with no stale job of its own (products, reads, events intake) gets the waste and the supplier job — reverse: `staleMessages` in `eval-run.mjs`.
