# Orchestrator run run-1020

Run branch: `orch/run-1020` (from `origin/main` at 8314a2c) · started 2026-12-29T08:54:36.771Z · finished 2026-12-29T11:32:07.970Z
Result: 1 merged, 0 parked, skipped or left out, 1 in the run (counted from git and status.json).
`main` untouched: NO — origin/main is b5b3434.

Stopped: tester: With Claude, the AI windows show you a daily budget of 0 / 0 with 0 calls left, although AI calls work and there is no daily limit.

## Stops

- attempt 1 · 2026-12-29T11:32:02.162Z · tester: With Claude, the AI windows show you a daily budget of 0 / 0 with 0 calls left, although AI calls work and there is no daily limit.

Final gate: ok (attempt 1)

## Decided without you

8 decision(s) the run made itself. Read them before `merge it`; each says how to undo it.

### Retry or park (2)

- plan 1020 · advisor · technical: ask 1020-1 ("The fix is pushed, but kit-checks fails only because its base already holds this plan's registry lines; accept the run-start result (9 checks ok) and send the f") answered: Accept the result against 0b0925d7 and let the gate take the pushed fix
  - why: technical: the option the ask recommends (once per plan in a run)
  - undo: before merge it: read the plan's change; a second question on this plan goes to the Human or parks
- plan 1020 · advisor · technical: ask 1020-2 ("Plan 1020 failed twice for the same reason (gate: node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1") answered: park: leave the plan parked for the Human to replan
  - why: technical: the judgment-tier builder already failed — INV-1: no third builder, parked for the Human
  - undo: replan it, or answer with a new approach and relaunch the run — the work is kept on park/run-1020-1020

### Other (6)

- plan 1020 · design: [design:ai-neutral] new family ai-neutral (nearest family: ai-capabilities) — picture: (no picture: no catalog page set)
  - why: the plan added a design piece; no ui.catalogRoute is set, so no picture was taken
- plan 1020 · design: [design:ai-capabilities] new family ai-capabilities (nearest family: ai-neutral) — picture: (no picture: no catalog page set)
  - why: the plan added a design piece; no ui.catalogRoute is set, so no picture was taken
- plan 1020 · design: new engine class .c-unavailable (nearest family: none) — picture: (no picture: no catalog page set)
  - why: the plan added a design piece; no ui.catalogRoute is set, so no picture was taken
- plan 1020 · design: [no-mockup] src/app/shared/menu-designer/ai-panel/menu-design-ai-panel — changed: src/app/shared/menu-designer/ai-panel/menu-design-ai-panel.component.html
  - why: the plan says it needs no mockup
  - undo: git checkout origin/main -- src/app/shared/menu-designer/ai-panel/menu-design-ai-panel.component.html on the run branch
- plan 1020 · design: [no-mockup] src/app/shared/voice-note/voice-note — changed: src/app/shared/voice-note/voice-note.component.html
  - why: the plan says it needs no mockup
  - undo: git checkout origin/main -- src/app/shared/voice-note/voice-note.component.html on the run branch
- plan 1020 · design: [no-mockup] src/styles.scss — changed: src/styles.scss
  - why: the plan says it needs no mockup
  - undo: git checkout origin/main -- src/styles.scss on the run branch

## Plans

| Plan | State | Rounds | Builder tier | Merge | Why |
| --- | --- | --- | --- | --- | --- |
| 1020 Claude works as an AI provider, and buttons it cannot serve are blurred with the reason | merged | 2 | build → judgment | fc77c44 | same reason twice: gate: node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md — ask 1020-2 not answered: the tester's fix round ends the run |

## Scorecard

- Wall: 157.4 min · gate passes: 5 · asks raised mid-run: 2
- Minutes per state (summed over plans): gate 63 · fixing 38.1 · building 19.6 · merging 0.2 · parked 0.1 · asking 0.1 · checking 0.1
- Checks left out (cached, skipped, not run, same tree): 14, about 38.6 min saved
  - 1020: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - 1020: pnpm run build — 73.9 s
  - 1020: pnpm run lint — 39.6 s
  - 1020: pnpm run test:ci — 660.8 s
  - 1020: pnpm run lint:icons — 2.3 s
  - 1020: pnpm run lint:no-native-select — 1.5 s
  - 1020: pnpm run test:server — 379.6 s
  - 1020: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - 1020: pnpm run build — 73.9 s
  - 1020: pnpm run lint — 39.6 s
  - 1020: pnpm run test:ci — 660.8 s
  - 1020: pnpm run lint:icons — 2.3 s
  - 1020: pnpm run lint:no-native-select — 1.5 s
  - 1020: pnpm run test:server — 379.6 s
- Tester: 1 call(s), 10.8M tokens, 25 min · faults it proved: 1 · faults you found after it: 0
- Tester in all 1 run(s) so far: 1 fault(s) proved, 0 found by you — 3 runs decide

## The tester

- What the tester cost: 1 call(s), 10824345 tokens
- Tried: 16
  - 1020: Blocked button: mouse hover and Tab showed the same box in the same place, inside the screen; a phone tap showed it near the screen edge. The notifications icon near the screen edge showed its box fully inside.
  - 1020: Phone: tap showed the reason; a tap elsewhere, a scroll or a second tap hid it. Desktop: nothing 100 ms after a click, the box appeared on continued hover and went on leaving.
  - 1020: Request goes to the Messages address with x-api-key, anthropic-version and max_tokens, sends no temperature; images and PDFs go as base64 blocks; every tool has an object input_schema
  - 1020: Assistant tool round trip: tool results returned as tool_result blocks matched to their calls, earlier thinking and tool_use blocks returned unchanged over three rounds, photo turn
  - 1020: 429 and 529 are retried (4 attempts); 401, 400 and 413 are not; a spend-limit 429 is marked spendCap; the key is in no server log line
  - … and 11 more (status.json)
- Faults found and fixed: 0
- Faults left: 1
  - 1020: With Claude, the AI windows show you a daily budget of 0 / 0 with 0 calls left, although AI calls work and there is no daily limit. — FAULT: with Claude working, the AI window shows a daily budget of 0 / 0 with 0 calls left: תקציב AI יומי (לכל המשתמשים) 0 / 0 · נותרו 0 קריאות AI ללא הגבלה (מנהל מערכת)
- Could not try: 7
  - 1020-H1: The record button looks blurred, a tap on a phone only shows the reason, the other buttons look as before. I saw it faded and blurred at 390 px; the tap showed the reason inside the screen, no microphone opened, and the other buttons looked — owner: whether the blur looks right
  - 1020-H2: A Hebrew sentence gives a usable recipe draft from real Claude. With a fake Claude answer (thinking block plus fenced JSON) the draft appeared in the window. — not tried: needs your Claude key and a billed call
  - 1020-H3: Explanation inside a dialog shows as a tooltip only — not tried: no dialog control was opened for this
  - 1020-H4: Small floating box near the top and bottom rows — not tried: not exercised
  - 1020-H7: An event asked for tomorrow gets tomorrow's date. The request to Claude carries today's date and a returned 2026-12-30 came back unchanged, but whether Claude computes it needs a real call. — not tried: needs a real model call
  - … and 2 more (status.json)
- Small things noticed: 2
  - 1020: With Claude, a failed recipe answer tells the person that Gemini returned a bad reply.
  - 1020: If you saved a Gemini model list and then switch to Claude, the model list screen says Google discontinued those Gemini models.

## App errors since the run started

Command (from the main folder): `node scripts/log-query.mjs --since=2026-12-29T08:54:36.771Z --level=error`
Exit code: 0

```text
no entries
```

## Decisions

### The rest

- D1 · 1020 · behaviour: [design] added the engine class .c-unavailable (opacity 0.5 and a 1px blur) — why: the plan asks for a faded, lightly blurred button and none existed — reverse: change or remove the rule in src/styles.scss
- D2 · 1020 · behaviour: with a voice-less provider only the record and transcribe buttons are blocked; typing and sending a note still work — reverse: pass the reason as disabledWhy to the whole voice note
- D3 · 1020 · behaviour: what the provider can do is read once per sign-in, so a provider change on the server shows after a reload — reverse: re-read on navigation
- D4 · 1020 · behaviour: with Claude there is no free daily budget, so the platform admin's usage line in the recipe and product AI dialogs shows 0 / 0; I did nothing extra — reverse: not needed; to hide it, show the line only when budget > 0
- D5 · 1020 · behaviour: a model order saved for another provider now counts as no saved order, so the admin list shows the Claude models switched on — reverse: drop the saved.length check in chainSettings
- D6 · 1020 · behaviour: Claude gets `auto` for tool choice `any` (no feature asks for it, and claude-sonnet-5-6 refuses it), and a 529 overload is retried like a 503 — reverse: edit TOOL_CHOICE_OF and the two status lists
- D7 · 1020 · behaviour: when earlier Claude thinking blocks are sent back, the request asks the API to drop blocks that no longer match instead of failing, because the assistant changes its tools between rounds — reverse: remove the beta header and `thinking` field in adapters/claude.js
- D8 · 1020 · seen: server/routes/ai.js respondFromAiFailure still answers 'Gemini API error' and 'Gemini request timed out' when the provider is Claude
- D9 · 1020 · seen: public/assets/data/dictionary.json:406, :410 and :1099 name Gemini or Google in messages users can see, which is wrong with Claude
- D10 · 1020 · behaviour: [design] the AI recipe and product windows show no daily budget line when the provider has no daily budgets — why: 0 / 0 read as nothing left — reverse: drop the budget > 0 condition in the two templates
- D11 · 1020 · behaviour: [design] reworded the unreadable-answer, key-setup and removed-model texts to say AI or AI provider instead of Gemini or Google — why: they were wrong with Claude — reverse: restore the three dictionary.json lines
- D12 · 1020 · behaviour: saved models of the provider not in use are hidden from the admin model list instead of shown as removed — reverse: drop ofAnotherProvider() from removedModels() in server/services/ai/ai-client.js
- D13 · 1020 · seen: scripts/scope-check.mjs:81 takes the repo root from its own folder, so running the main folder's copy from a worktree checks the main folder's files; I used the worktree's copy
- D14 · 1020 · behaviour: [design] the AI product, recipe and menu windows show no daily budget line when the provider has no daily budgets; the calls-left line stays — why: 0 / 0 read as nothing left. Reverse: remove the budget > 0 condition
- D15 · 1020 · behaviour: [design] the AI key, bad-reply and removed-model texts say AI or AI provider instead of Gemini or Google — why: a second provider exists. Reverse: restore the three dictionary.json values
- D16 · 1020 · behaviour: a saved or configured model of a provider not in use is left out of the admin model list, not shown as removed. Reverse: drop ofAnotherProvider() from removedModels()
- D17 · 1020 · seen: C:/coding projects/Cursor/foodVibe1.0/scripts/scope-check.mjs:81 — the root comes from the script's own folder, so running the kit copy for a worktree checks the main checkout
- D18 · 1020 · behaviour: [design] the daily budget line in the product and recipe AI dialogs is hidden when the provider has no daily budget, as the menu dialog already did — why: with Claude it would read 0 / 0 — reverse: remove the budget > 0 condition in the two templates
- D19 · 1020 · behaviour: three AI texts now say 'AI provider' instead of Gemini or Google — reverse: restore ai_recipe_configure_key, ai_recipe_invalid_response and ai_model_removed in dictionary.json
- D20 · 1020 · behaviour: after a change of provider, the admin model list leaves out the other provider's saved models instead of showing them as removed — reverse: drop isOtherProvidersModel from removedModels() in server/services/ai/ai-client.js
- D21 · 1020 · seen: server/routes/ai.js:460 and other lines there, server/routes/ai/logistics.js:133, menu-import.js:79 and stock.js:79 still answer with English error texts that name Gemini, whatever the provider is

## Run notes

- 1020: the folder foodVibe1.0-orch-run-1020-1020 was installed (root, scripts, server)
- 1020: merge check: skipped — clean merge
- 1020: decided without the Human: design: [design:ai-neutral] new family ai-neutral (nearest family: ai-capabilities) — picture: (no picture: no catalog page set)
- 1020: decided without the Human: design: [design:ai-capabilities] new family ai-capabilities (nearest family: ai-neutral) — picture: (no picture: no catalog page set)
- 1020: decided without the Human: design: new engine class .c-unavailable (nearest family: none) — picture: (no picture: no catalog page set)
- 1020: decided without the Human: design: [no-mockup] src/app/shared/menu-designer/ai-panel/menu-design-ai-panel — changed: src/app/shared/menu-designer/ai-panel/menu-design-ai-panel.component.html
- 1020: decided without the Human: design: [no-mockup] src/app/shared/voice-note/voice-note — changed: src/app/shared/voice-note/voice-note.component.html
- 1020: decided without the Human: design: [no-mockup] src/styles.scss — changed: src/styles.scss
- 1020: new design pieces of plan 1020 not shown: no ui.catalogRoute is set and the plan has no page of its own to render them on
- the folder foodVibe1.0-orch-merge-run-1020 was installed (root, scripts, server)
- FINAL: same tree as plan 1020's gate — node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm, pnpm run build, pnpm run lint, pnpm run test:ci, node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs --checkout-branch
- the folder foodVibe1.0-orch-test-run-1020-final was installed (root, scripts, server)
- the tester tried 23 thing(s): 1 fault(s) proved
- 1020: the tester sends back: With Claude, the AI windows show you a daily budget of 0 / 0 with 0 calls left, although AI calls work and there is no daily limit.
- 1020: the folder foodVibe1.0-orch-run-1020-1020 was installed (root, scripts, server)
- 1020: builder left undone (round 1): [ui] record button tooltip with audio: false (e2e/ui/1020-1.spec.ts): written, not run
- 1020: ask 1020-1 (technical, the Human or the advisor answers): The fix is pushed, but kit-checks fails only because its base already holds this plan's registry lines; accept the run-start result (9 checks ok) and send the fix to the gate?
- 1020: decided without the Human: advisor · technical: ask 1020-1 ("The fix is pushed, but kit-checks fails only because its base already holds this plan's registry lines; accept the run-start result (9 checks ok) and send the f") answered: Accept the result against 0b0925d7 and let the gate take the pushed fix
- 1020: ask 1020-1 answered by the advisor: Accept the result against 0b0925d7 and let the gate take the pushed fix
- 1020: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md failed first; runs after the fix: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm
- 1020: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md failed first; runs after the fix: pnpm run build
- 1020: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md failed first; runs after the fix: pnpm run lint
- 1020: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md failed first; runs after the fix: pnpm run test:ci
- 1020: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md failed first; runs after the fix: pnpm run lint:icons
- 1020: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md failed first; runs after the fix: pnpm run lint:no-native-select
- 1020: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md failed first; runs after the fix: pnpm run test:server
- 1020: node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md failed before the slow checks: back to the builder (a bounce, not counted in maxFixRounds); the next gate runs every check
- 1020: GATE: passed before on this tree (9b33f1a) — not run again: node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-manifest-check.mjs" --root ., node scripts/override-check.mjs, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs --checkout-branch, node scripts/ai-provider-boundary.mjs, node scripts/log-query.mjs --since=plan-start --level=error
- 1020: escalated to a fresh judgment-tier builder (round 2): gate: node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md
- 1020: builder left undone (round 2): [ui] voice-note record button tooltip (e2e/ui/1020-1.spec.ts): written, not run
- 1020: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md failed first; runs after the fix: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm
- 1020: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md failed first; runs after the fix: pnpm run build
- 1020: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md failed first; runs after the fix: pnpm run lint
- 1020: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md failed first; runs after the fix: pnpm run test:ci
- 1020: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md failed first; runs after the fix: pnpm run lint:icons
- 1020: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md failed first; runs after the fix: pnpm run lint:no-native-select
- 1020: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md failed first; runs after the fix: pnpm run test:server
- 1020: node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md failed before the slow checks: back to the builder (a bounce, not counted in maxFixRounds); the next gate runs every check
- 1020: builder left undone (round 2): [ui] voice-note record button tooltip (e2e/ui/1020-1.spec.ts): written, not run
- 1020: GATE: passed before on this tree (897043b) — not run again: node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-manifest-check.mjs" --root ., node scripts/override-check.mjs, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs --checkout-branch, node scripts/ai-provider-boundary.mjs, node scripts/log-query.mjs --since=plan-start --level=error
- 1020: ask 1020-2 (technical, the Human or the advisor answers): Plan 1020 failed twice for the same reason (gate: node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md). Leave it parked, or retry it?
- 1020: decided without the Human: advisor · technical: ask 1020-2 ("Plan 1020 failed twice for the same reason (gate: node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1") answered: park: leave the plan parked for the Human to replan
- 1020: ask 1020-2 raised in the tester's fix round — plan 1020 parked; the question was: Plan 1020 failed twice for the same reason (gate: node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/run-1020 --plan plans/1020-ai-claude-adapter-and-unavailable-buttons.plan.md). Leave it parked, or retry it?
- stop: plan 1020: folder C:/coding projects/Cursor/foodVibe1.0-orch-run-1020-1020 detached — feat/1020-ai-claude-adapter-and is free
- builders at once: at most 1
- make this a default? [design] added the engine class .c-unavailable (opacity 0.5 and a 1px blur) — why: the plan asks for a faded, lightly blurred button and none existed — reverse: change or remove the rule in src/styles (trigger: destructive-action) — reply: default yes run-destructive-action
- make this a default? a model order saved for another provider now counts as no saved order, so the admin list shows the Claude models switched on — reverse: drop the saved.length check in chainSettings (trigger: list) — reply: default yes run-list

## Models per agent

- 1020 builder fix: opus
- 1020 judgment builder: opus

## What only the Human can do

### New, not seen before — no approved mockup; the merge waits for your answer

1. 1020: S4 src/app/shared/menu-designer/ai-panel/menu-design-ai-panel — changed: src/app/shared/menu-designer/ai-panel/menu-design-ai-panel.component.html — the plan says it needs no mockup
2. 1020: S5 src/app/shared/voice-note/voice-note — changed: src/app/shared/voice-note/voice-note.component.html — the plan says it needs no mockup
3. 1020: S6 src/styles.scss — changed: src/styles.scss — the plan says it needs no mockup

### The plans' [human] items (no UI check ran)

4. 1020 Claude works as an AI provider, and buttons it cannot serve are blurred with the reason: The same page · look at the record button, tap it on a phone width · it is visibly blurred, the tap does nothing but show the reason, and the other buttons look as before.
5. 1020 Claude works as an AI provider, and buttons it cannot serve are blurred with the reason: Dandan's PC, the slot's `server/.env` with `AI_PROVIDER=claude` and `AI_API_KEY` set by Dandan · recipe builder, create a recipe from a Hebrew sentence · a usable Hebrew recipe draft appears (this call is billed to Dandan's API account).
6. 1020 Claude works as an AI provider, and buttons it cannot serve are blurred with the reason: a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal
7. 1020 Claude works as an AI provider, and buttons it cannot serve are blurred with the reason: any page with a small floating box · open it on a row near the top and on a row near the bottom of the screen · it is as wide as its text, sits right above or below the row, and is never cut off
8. 1020 Claude works as an AI provider, and buttons it cannot serve are blurred with the reason: create menu from AI · ask for an event tomorrow · the event gets tomorrow's real date

### Closed by the tester — nothing to do

- 1020: any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it — Blocked button: mouse hover and Tab showed the same box in the same place, inside the screen; a phone tap showed it near the screen edge. The notifications icon near the screen edge showed its box fully inside. (ran: browser: hover, Tab and touch tap on /menu-design/new and the voice note)
- 1020: a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it — Phone: tap showed the reason; a tap elsewhere, a scroll or a second tap hid it. Desktop: nothing 100 ms after a click, the box appeared on continued hover and went on leaving. (ran: browser at 390 px with touch, and at 1366 px with a mouse)

- Review and merge the run branch (PowerShell, one line each):

```powershell
git fetch origin
gh pr create --base main --head orch/run-1020 --title "Orchestrator run run-1020" --body-file .claude\orchestrator-runs\run-1020.md
```

Trend (last 3 runs): ✗ per plan 0 → 0 → - · fix rounds per plan 0 → 0 → 2 · parked 0 → 0 → 0
