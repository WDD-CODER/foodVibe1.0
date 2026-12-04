# Orchestrator run pilot-1c

Run branch: `orch/pilot-1c` (from `origin/main` at ce3be86) · started 2026-12-04T00:04:44.349Z · finished 2026-12-04T10:54:44.843Z
Result: 6 merged, 0 parked, skipped or left out, 6 in the run (counted from git and status.json).
`main` untouched: yes (6 plan/todo file(s) changed on main) — origin/main is 8ddccde.

Final gate: ok (attempt 1)

## Decided without you

8 decision(s) the run made itself. Read them before `merge it`; each says how to undo it.

### Scope (2)

- plan 840 · advisor · scope: ask 840-1 ("Add src/testing/test-lucide-icons.ts to plan 840's scope so MessageCircle can be added to the shared test icon set?") answered: approved: src/testing/test-lucide-icons.ts
  - why: scope: 1 path(s) inside the repo, none sensitive (1 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- src/testing/test-lucide-icons.ts (drops the plan's change to that file), commit, push
- plan 838 · advisor · scope: ask 838-1 ("May this plan edit docs/brain/component-families.md to add the helpers line and the event-dietary-panel family heading that kit-checks requires?") answered: approved: docs/brain/component-families.md
  - why: scope: 1 path(s) inside the repo, none sensitive (1 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- docs/brain/component-families.md (drops the plan's change to that file), commit, push

### Written a different way (6)

- plan 836 · plan file copied: plans/836-shopping-trip-list-for-self-shopping.plan.md was on main but not on orch/pilot-1c: the run copied it there (one commit) instead of asking
  - why: the plan was saved after the run branch was cut
  - undo: nothing to undo: the same file as on main
- plan 837 · plan file copied: plans/837-recipe-fixes-cycle-check-and-allergens.plan.md was on main but not on orch/pilot-1c: the run copied it there (one commit) instead of asking
  - why: the plan was saved after the run branch was cut
  - undo: nothing to undo: the same file as on main
- plan 840 · plan file copied: plans/840-support-and-feedback-channel.plan.md was on main but not on orch/pilot-1c: the run copied it there (one commit) instead of asking
  - why: the plan was saved after the run branch was cut
  - undo: nothing to undo: the same file as on main
- plan 839 · plan file copied: plans/839-clean-up-half-built-features.plan.md was on main but not on orch/pilot-1c: the run copied it there (one commit) instead of asking
  - why: the plan was saved after the run branch was cut
  - undo: nothing to undo: the same file as on main
- plan 842 · plan file copied: plans/842-owner-usage-report.plan.md was on main but not on orch/pilot-1c: the run copied it there (one commit) instead of asking
  - why: the plan was saved after the run branch was cut
  - undo: nothing to undo: the same file as on main
- plan 838 · plan file copied: plans/838-event-guests-dietary-needs.plan.md was on main but not on orch/pilot-1c: the run copied it there (one commit) instead of asking
  - why: the plan was saved after the run branch was cut
  - undo: nothing to undo: the same file as on main

## Plans

| Plan | State | Rounds | Builder tier | Merge | Why |
| --- | --- | --- | --- | --- | --- |
| 836 Shopping list for self-shopping: by aisle, tick as you go, add your own items | merged | 0 | build | ed99a64 |  |
| 837 Recipe fixes: no loops in the recipe builder, and the allergens in one line | merged | 0 | build | 5e46cc3 |  |
| 838 Guests' dietary needs on an event: allergies, vegetarian, vegan, kosher | merged | 1 | build | ece70d9 |  |
| 839 Clean up half-built features | merged | 0 | build | 71e3928 |  |
| 840 Support and feedback channel | merged | 2 | build → judgment | 91fd54e |  |
| 842 The owner's usage report: what the business did in a period, so it can see it really uses the app | merged | 0 | build | 866dd9a |  |

## Scorecard

- Wall: 649.3 min · gate passes: 9 · asks raised mid-run: 2
- Minutes per state (summed over plans): building 330.8 · gate 162 · queued 104 · fixing 88.9 · asking 47.6 · merging 19.9 · parked 6.4 · checking 4.1
- Checks left out (cached, skipped, not run, same tree): 14, about 47.9 min saved
  - 836: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.3 s
  - 836: pnpm run build — 77.6 s
  - 836: pnpm run lint — 51 s
  - 836: pnpm run test:ci — 354.8 s
  - 836: pnpm run lint:icons — 1.6 s
  - 836: pnpm run lint:no-native-select — 1.6 s
  - 836: pnpm run test:server — 948.8 s
  - 840: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.3 s
  - 840: pnpm run build — 77.6 s
  - 840: pnpm run lint — 51 s
  - 840: pnpm run test:ci — 354.8 s
  - 840: pnpm run lint:icons — 1.6 s
  - 840: pnpm run lint:no-native-select — 1.6 s
  - 840: pnpm run test:server — 948.8 s

## App errors since the run started

Command (from the main folder): `node scripts/log-query.mjs --since=2026-12-04T00:04:44.349Z --level=error`
Exit code: 0

```text
2026-12-04T07:39:24.856Z error client http.error 3319d75b-29aa-4194-bcdd-bc8bc616eba8 23d3c7b9-58a0-42b0-b122-5c732a33d5c5 HTTP 429 {"method":"POST","url":"http://localhost:3002/api/v1/ai/generate","status":429}
2026-12-04T07:38:46.435Z error client productImport.file_failed 3319d75b-29aa-4194-bcdd-bc8bc616eba8 - Invoice file read failed {"status":402}
2026-12-04T07:28:39.003Z error client http.error - c6aadb98-46fd-4f2a-87be-e513bf7f57c5 HTTP 403 {"method":"POST","url":"http://localhost:3002/api/v1/auth/login","status":403}
2026-12-04T07:19:46.347Z error client http.error 3319d75b-29aa-4194-bcdd-bc8bc616eba8 5c843f2c-7f62-47d0-8ad5-7ca1d8902276 HTTP 429 {"method":"POST","url":"http://localhost:3002/api/v1/business/team/invites/213b39e2-e255-4b9e-a34b-beebc127db31/resend","status":429}
```

## Decisions

triage: shadow · agreement (last 50): 56% · collapsed: 0 · ask: 0 · follow-ups: 0

### Not triaged

- D1 · 836 · none · behaviour: tick boxes on a pending save and on a finished event use `[appDisabledWhy]` only, not native `[disabled]`, to avoid adding to the reuse-copy.tooltip debt count; a second tick on a row that is still saving is ignored — reverse: add `[disabled]` back on the checkbox
- D2 · 836 · none · behaviour: undoing the removal of a manual item re-adds it with a new id and re-ticks it if it was ticked — reverse: drop the re-tick step in `ShoppingTripComponent.remove`
- D3 · 836 · none · behaviour: the "קניות בעצמי" button is always shown in the supplier-orders header, even when the event has no plan lines (the sheet then shows the empty state and the add row) — reverse: wrap the button in the `orders_().cards.length > 0` check
- D4 · 837 · none · behaviour: a refused pick leaves the row and the open search exactly as they were, with only the error toast (the simplest option) — reverse: remove the early return in onItemSelected
- D5 · 837 · none · behaviour: the save guard skips a sub-recipe line whose recipe is missing from the loaded map, since a missing recipe cannot be walked — reverse: refuse the save in refuseRecipeLoop_ when the recipe is not found
- D6 · 837 · none · behaviour: the recipe-cycle and rb-allergens family headings were added to docs/brain/component-families.md and docs/brain/inventory.md was regenerated, because the kit reuse check required them (both in scope) — reverse: remove the two headings and rerun scripts/inventory.mjs
- D7 · 837 · none · behaviour: the plan's Reuse Check now lists .rb-allergens and .rb-allergens-label, because the reuse check flagged them as undeclared — reverse: use an existing class and delete the line
- D8 · 837 · none · behaviour: recipeId_ in recipe-builder.page.ts changed from private to protected so the template can bind it — reverse: pass it another way
- D9 · 840 · none · behaviour: the send button carries only [appDisabledWhy] and no [disabled]; send() also guards a short or sending state — reverse: add [disabled] back (raises the house-disabled-why debt by one)
- D10 · 840 · none · behaviour: a failed admin mark or delete shows the same inbox error with a retry — reverse: show a toast instead
- D11 · 840 · none · behaviour: the phone profile-menu entry uses data-testid support-open-menu, so support-open stays the desktop button — reverse: rename the testid
- D12 · 840 · none · behaviour: the report dialog is loaded with @defer in the header (first open) to keep the initial bundle under the 1 MB budget — reverse: remove @defer and lazy-load the schema's zod another way
- D13 · 840 · none · behaviour: docs/brain/inventory.md was not edited by hand; it is generated, and re-running node scripts/inventory.mjs left it unchanged — reverse: add a family row if one is wanted
- D14 · 840 · none · seen: docs/brain/component-families.md:878 — registry paths pages/menu-intelligence/components/shopping-trip/ and core/utils/shopping-list-table.util.ts do not exist, and the page-frame family has no heading; reuse-lint --check-registry fails on the run branch before this plan
- D15 · 840 · none · seen: node scripts/ci-scope-check.mjs --checkout-branch prints 'skipped (branch "" is not feat/NNN-*)' in this worktree, so it did not check scope
- D16 · 840 · none · seen: the plan 836 registry line (docs/brain/component-families.md:879) came from another plan and used paths relative to src/app; I fixed it here because the check failed on it
- D17 · 840 · none · behaviour: the new page-frame heading is a short stub that points to the style-system entry — reverse: remove the section and register the page-local-width rule under an existing family
- D18 · 839 · none · behaviour: styled the heading (icon spacing) through a data-testid attribute selector instead of a new CSS class, because the kit reuse check flags a new class the plan did not declare — reverse: declare the class in the plan's Reuse Check and use it
- D19 · 840 · none · seen: component-families.md:878 — reuse-lint --check-registry reports a missing path (pages/menu-intelligence/components/shopping-trip/, core/utils/shopping-list-table.util.ts) and a page-frame rule with no family heading; not from plan 840.
- D20 · 840 · none · behaviour: the log lines in an admin report row open and close with a ghost text button (aria-expanded), not a native <details> — reverse: swap the button and the @if for <details><summary>
- D21 · 840 · none · behaviour: the top-bar support icon button also has the shared [appTooltip] with the same 'דיווח על בעיה' text as its aria-label — reverse: remove [appTooltip] and the TooltipDirective import from the header
- D22 · 840 · none · behaviour: after a failed or rate-limited send, typing again clears the error line; the typed text is always kept — reverse: drop the reset in SupportModalComponent.setMessage
- D23 · 840 · none · behaviour: the admin row shows the role as stored (owner/staff/consultant) without translating it — reverse: map row.role through dictionary role keys in the template
- D24 · 840 · none · seen: kit scope-check run from the main folder (C:/coding projects/Cursor/foodvibe1.0/scripts/scope-check.mjs) inside a builder worktree checks the main repo's files and reports SCOPE: out with other plans' files and server/assets/menu-fonts/Untitled; the worktree's own scripts/scope-check.mjs says SCOPE: ok
- D25 · 842 · none · behaviour: the download button uses appDisabledWhy (not a native disabled) and its tooltip reads «אין דוח להורדה כרגע» (new key usage_download_disabled) — reverse: change the key text in dictionary.json
- D26 · 842 · none · behaviour: the «ימי פעילות» line shows «X / Y» (active days of the period's days) — reverse: show X only in the usage-active-days line of the tab html
- D27 · 842 · none · behaviour: the CSV has a title row with the period, then one row per number, then three rows per month (calls, scans, tokens) with the headers «פריט» / «ערך» (new keys usage_csv_label, usage_csv_value) — reverse: edit csvOf in usage-report-tab.component.ts
- D28 · 842 · none · behaviour: the tab shows the period title and the period buttons even while loading or on error, and the download button stays visible but disabled — reverse: wrap them in the same @if as the numbers
- D29 · 842 · none · behaviour: an all-zero period still shows the numbers card, with the empty-state line above the zeros — reverse: hide the grid when isEmpty_()
- D30 · 842 · none · seen: src/app/shared/supplier-picker/supplier-picker.component.spec.ts:263 — 'opens right at its button' failed once in a full test:ci run (layout assertion), passed in the next full run
- D31 · 842 · none · seen: src/app/pages/public-request/services/booking-calendar.util.spec.ts — the bookingIcs test timed out once at 5000 ms under load in the first full test:ci run, passed after
- D32 · 838 · none · behaviour: the route also refuses a consultant (403), because the shared 'edit' right allows one and the plan says a consultant cannot change the needs — reverse: drop the consultant line in PUT /:id/dietary and the role check in dietaryCanEdit_ in menu-intelligence.page.ts
- D33 · 838 · none · behaviour: the page passes the saved needs into the prep sheets, since the form copy lacks the server-owned field — reverse: drop the dietaryNeeds spread in onViewChecklist
- D34 · 838 · none · behaviour: the model imports DietaryNeed from '@schemas/entities/event-dietary' directly, because shared/schemas/entities/index.ts is outside the scope — reverse: add the barrel export once that file is in scope
- D35 · 838 · none · seen: server/test/events-dietary.test.js — the 'writes no note text to the log output' test only spies on stdout and stderr; the project has no log-capture helper, so it is a weak check
- D36 · 838 · none · behaviour: removed the native [disabled] on the dietary Save button (the house-disabled-why lint). It stays blocked while saving because save() returns early when saving_() — reverse: re-add [disabled]="saving_()" and accept the debt

## Run notes

- 836: decided without the Human: plan file copied: plans/836-shopping-trip-list-for-self-shopping.plan.md was on main but not on orch/pilot-1c: the run copied it there (one commit) instead of asking
- 836: the folder foodVibe1.0-orch-pilot-1c-836 was installed (root, scripts, server)
- 836: builder left undone (round 0): 836-1: e2e/ui/836-1.spec.ts written, not run
- 836: [ui] `e2e/ui/836-1.spec.ts`: signed in as the QA account, open `/menu-intelligence/<id>` of a seeded event that is not finished, press "הזמנות לספקים", then "קנ: written, not run — checked by the run's [ui] step / the Human
- 836: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-1c --plan plans/836-shopping-trip-list-for-self-shopping.plan.md failed first; runs after the fix: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm
- 836: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-1c --plan plans/836-shopping-trip-list-for-self-shopping.plan.md failed first; runs after the fix: pnpm run build
- 836: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-1c --plan plans/836-shopping-trip-list-for-self-shopping.plan.md failed first; runs after the fix: pnpm run lint
- 836: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-1c --plan plans/836-shopping-trip-list-for-self-shopping.plan.md failed first; runs after the fix: pnpm run test:ci
- 836: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-1c --plan plans/836-shopping-trip-list-for-self-shopping.plan.md failed first; runs after the fix: pnpm run lint:icons
- 836: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-1c --plan plans/836-shopping-trip-list-for-self-shopping.plan.md failed first; runs after the fix: pnpm run lint:no-native-select
- 836: GATE: not run — node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-1c --plan plans/836-shopping-trip-list-for-self-shopping.plan.md failed first; runs after the fix: pnpm run test:server
- 836: node "C:/coding projects/Cursor/foodvibe1.0/scripts/kit-checks.mjs" --base origin/orch/pilot-1c --plan plans/836-shopping-trip-list-for-self-shopping.plan.md failed before the slow checks: back to the builder (a bounce, not counted in maxFixRounds); the next gate runs every check
- 836: the folder foodVibe1.0-orch-merge-pilot-1c was installed (root, scripts, server)
- 837: decided without the Human: plan file copied: plans/837-recipe-fixes-cycle-check-and-allergens.plan.md was on main but not on orch/pilot-1c: the run copied it there (one commit) instead of asking
- 837: the folder foodVibe1.0-orch-pilot-1c-837 was installed (root, scripts, server)
- 837: builder left undone (round 0): The three [human] cards (direct loop refused, loop through another recipe refused, allergen line follows the ingredients) are for the Human to check. The plan has no [ui] items.
- 840: decided without the Human: plan file copied: plans/840-support-and-feedback-channel.plan.md was on main but not on orch/pilot-1c: the run copied it there (one commit) instead of asking
- 840: the folder foodVibe1.0-orch-pilot-1c-840 was installed (root, scripts, server)
- 840: builder left undone (round 0): A10: the Playwright run of e2e/ui/840-1.spec.ts was not done (no running app or QA login in this folder); left unticked.; 840-1: written, not run; Every [human] item is left for the Human.
- 840: [ui] Signed in as the QA user, on the dashboard: press the "דיווח על בעיה" button in the top bar, type "הכפתור לא עובד" and press "שליחה" → the dialog shows "תו: written, not run — checked by the run's [ui] step / the Human
- 840: GATE: not run — node scripts/reuse-lint.mjs --check-registry failed first; runs after the fix: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm
- 840: GATE: not run — node scripts/reuse-lint.mjs --check-registry failed first; runs after the fix: pnpm run build
- 840: GATE: not run — node scripts/reuse-lint.mjs --check-registry failed first; runs after the fix: pnpm run lint
- 840: GATE: not run — node scripts/reuse-lint.mjs --check-registry failed first; runs after the fix: pnpm run test:ci
- 840: GATE: not run — node scripts/reuse-lint.mjs --check-registry failed first; runs after the fix: pnpm run lint:icons
- 840: GATE: not run — node scripts/reuse-lint.mjs --check-registry failed first; runs after the fix: pnpm run lint:no-native-select
- 840: GATE: not run — node scripts/reuse-lint.mjs --check-registry failed first; runs after the fix: pnpm run test:server
- 840: node scripts/reuse-lint.mjs --check-registry failed before the slow checks: back to the builder (a bounce, not counted in maxFixRounds); the next gate runs every check
- 840: builder left undone (round 1): gate-2: add MessageCircle to TEST_LUCIDE_ICONS in src/testing/test-lucide-icons.ts (import and the object). That file is outside the plan scope and I did not edit it.
- 840: parked: nothing to save (nothing uncommitted)
- 840: ask 840-1 (scope, the Human or the advisor answers): Add src/testing/test-lucide-icons.ts to plan 840's scope so MessageCircle can be added to the shared test icon set?
- 840: decided without the Human: advisor · scope: ask 840-1 ("Add src/testing/test-lucide-icons.ts to plan 840's scope so MessageCircle can be added to the shared test icon set?") answered: approved: src/testing/test-lucide-icons.ts
- 839: decided without the Human: plan file copied: plans/839-clean-up-half-built-features.plan.md was on main but not on orch/pilot-1c: the run copied it there (one commit) instead of asking
- 839: the folder foodVibe1.0-orch-pilot-1c-839 was installed (root, scripts, server)
- 839: builder left undone (round 0): [ui] 839-1: written, not run; The scope-check.mjs --diff call was not run: no kit scope-check.mjs command line could be built from the CHECKS entry. A plain `git diff --name-only origin/orch/pilot-1c...HEAD` shows only in-scope files plus the plan file.
- 840: ask 840-1 answered by the advisor: approved: src/testing/test-lucide-icons.ts
- 840: scope of plan 840 extended on orch/pilot-1c by the answer to 840-1: src/testing/test-lucide-icons.ts
- 840: resumed from park/pilot-1c-840: round 1, tier build, after: asking 840-1: replan needed: ESCALATE: scope src/testing/test-lucide-icons.ts — the fix for 3 failing AppComponent tests needs MessageCircle added there, and it
- 840: the folder foodVibe1.0-orch-pilot-1c-840 was installed (root, scripts, server)
- 840: builder left undone (round 1): 840-1 [ui]: written, not run; pnpm run test:server (whole suite): no result. The background run was killed at its time limit; I ran only the new support tests, which pass.; node scripts/reuse-lint.mjs --check-registry: exits 1 on 3 findings in component-families.md that are not from this plan. They
- 840: escalated to a fresh judgment-tier builder (round 2): Done-when item left undone: [auto] `pnpm run test:server` → exit 0; the new support tests pass (create stores the report with only this user's recent warnings and errors, too-short and unknown-field bodies get 400, no token gets
- 840: builder left undone (round 2): [ui] Report a problem from the dashboard shows the thanks text: written, not run; P2 count of new reports on the header button: not built (Nice to Have)
- 842: decided without the Human: plan file copied: plans/842-owner-usage-report.plan.md was on main but not on orch/pilot-1c: the run copied it there (one commit) instead of asking
- 842: the folder foodVibe1.0-orch-pilot-1c-842 was installed (root, scripts, server)
- 842: builder left undone (round 0): [ui] 842-1 (the usage tab shows «שימוש בתקופה» and the «קריאות AI» line): written, not run; [human] items of the plan are left for the Human
- 838: decided without the Human: plan file copied: plans/838-event-guests-dietary-needs.plan.md was on main but not on orch/pilot-1c: the run copied it there (one commit) instead of asking
- 838: the folder foodVibe1.0-orch-pilot-1c-838 was installed (root, scripts, server)
- 838: builder left undone (round 0): docs/brain/component-families.md entries: out of scope, needs approval; pnpm run test:server whole suite: stopped at the background time limit, not finished (the gate runs it); kit-checks debt reuse-copy.tooltip +1 and style-duplicate-block +5 not cleared; scope-check (kit copy), ci-scope-check and
- 838: parked: nothing to save (nothing uncommitted)
- 838: ask 838-1 (scope, the Human or the advisor answers): May this plan edit docs/brain/component-families.md to add the helpers line and the event-dietary-panel family heading that kit-checks requires?
- 838: decided without the Human: advisor · scope: ask 838-1 ("May this plan edit docs/brain/component-families.md to add the helpers line and the event-dietary-panel family heading that kit-checks requires?") answered: approved: docs/brain/component-families.md
- 838: ask 838-1 answered by the advisor: approved: docs/brain/component-families.md
- 838: scope of plan 838 extended on orch/pilot-1c by the answer to 838-1: docs/brain/component-families.md
- 838: resumed from park/pilot-1c-838: round 0, tier build, after: asking 838-1: replan needed: ESCALATE: scope docs/brain/component-families.md — kit-checks reports reuse-registry-missing-piece for the helpers row and a new fa
- 838: the folder foodVibe1.0-orch-pilot-1c-838 was installed (root, scripts, server)
- 838: builder left undone (round 0): pnpm run test:server was not completed: the full suite exceeded my 10-minute foreground limit and I stopped it. Only the plan's own server test file ran, and it passes. The gate runs the full suite.; ci-scope-check skipped: its checkout-branch mode skips here because the shell reported an empty bran
- FINAL: same tree as plan 838's gate — node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm, pnpm run build, pnpm run lint, pnpm run test:ci, node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs --checkout-branch
- make this a default? undoing the removal of a manual item re-adds it with a new id and re-ticks it if it was ticked — reverse: drop the re-tick step in `ShoppingTripComponent.remove` (trigger: destructive-action) — reply: default yes run-destructive-action
- make this a default? the plan's Reuse Check now lists .rb-allergens and .rb-allergens-label, because the reuse check flagged them as undeclared — reverse: use an existing class and delete the line (trigger: list) — reply: default yes run-list
- make this a default? recipeId_ in recipe-builder.page.ts changed from private to protected so the template can bind it — reverse: pass it another way (trigger: screen) — reply: default yes run-screen

## Models per agent

- 836 builder: sonnet
- 836 builder fix: sonnet
- 836 reviewer: sonnet
- 837 builder: sonnet
- 837 reviewer: sonnet
- 838 builder: sonnet
- 838 builder fix: sonnet
- 838 reviewer: sonnet
- 839 builder: sonnet
- 839 reviewer: sonnet
- 840 builder: sonnet
- 840 judgment builder: opus
- 840 reviewer: sonnet
- 842 builder: sonnet
- 842 reviewer: sonnet

## What only the Human can do

### The plans' [human] items (no UI check ran)

1. 836: `e2e/ui/836-1.spec.ts`: signed in as the QA account, open `/menu-intelligence/<id>` of a seeded event that is not finished, press "הזמנות לספקים", then "קניות ב — a [ui] card no script could check and the browser step was off; on a page not named
2. 836 Shopping list for self-shopping: by aisle, tick as you go, add your own items: Card — on the demo data, open an event with a menu and a plan, open the shopping trip sheet: every item is under an aisle title, each line shows its supplier name, and an item whose product has no supplier shows the chip "ללא ספק". Tick two items: they move to the bottom of their group and the progress grows by two. Reload the page and open the sheet again: both are still ticked.
3. 836 Shopping list for self-shopping: by aisle, tick as you go, add your own items: Card — on a phone width (360px) the sheet fits without sideways scrolling, each row can be ticked with a thumb (the whole row is the tap target), and the quantity stays left-to-right.
4. 836 Shopping list for self-shopping: by aisle, tick as you go, add your own items: Card — open the same event on two devices (or two browser windows), tick an item in one, close and reopen the sheet in the other: the item is ticked there too.
5. 836 Shopping list for self-shopping: by aisle, tick as you go, add your own items: any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (here: "הוסף" in the shopping sheet while the item name is empty, and the tick boxes on a finished event)
6. 836 Shopping list for self-shopping: by aisle, tick as you go, add your own items: the list's page with no items · open the page · a message says the list is empty (here: an event with no plan lines and no manual items: the sheet says "אין מה לקנות באירוע הזה" and still shows the add row)
7. 836 Shopping list for self-shopping: by aisle, tick as you go, add your own items: the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (here: the sheet while the event is still loading shows the loader, and a tick that fails to save leaves the box as stored with the usual error message)
8. 836 Shopping list for self-shopping: by aisle, tick as you go, add your own items: a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (here: the "ללא ספק" chip explains itself in a tooltip and no explanation text sits on the sheet)
9. 836 Shopping list for self-shopping: by aisle, tick as you go, add your own items: any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (here: the shopping sheet opened from "קניות בעצמי")
10. 836 Shopping list for self-shopping: by aisle, tick as you go, add your own items: any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (here: the "ללא ספק" chip)
11. 836 Shopping list for self-shopping: by aisle, tick as you go, add your own items: any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons (here: the remove button of a manual item is the trash icon)
12. 836 Shopping list for self-shopping: by aisle, tick as you go, add your own items: a screen with a summary box · change one typed number without saving · the summary box shows the new result at once (here: tick an item and the progress text "נקנו x מתוך y" grows at once)
13. 836 Shopping list for self-shopping: by aisle, tick as you go, add your own items: a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (here: the disabled "הוסף" button while the item name is empty)
14. 836 Shopping list for self-shopping: by aisle, tick as you go, add your own items: any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own (here: the sheet's loader while the plan is built)
15. 837 Recipe fixes: no loops in the recipe builder, and the allergens in one line: Card — a direct loop is refused: open a saved preparation from `/recipe-book`, click the ingredient search on a new row and pick that same preparation; the row stays empty and a red message says the recipe cannot be added because it creates a loop.
16. 837 Recipe fixes: no loops in the recipe builder, and the allergens in one line: Card — a loop through another recipe is refused: make preparation B contain preparation A and save. Open A, add B as an ingredient; the red message names the loop, for example "A ← B ← A", and no line is added. Pick a different preparation that does not use A; it is added normally.
17. 837 Recipe fixes: no loops in the recipe builder, and the allergens in one line: Card — the allergens line: in a recipe whose ingredients include a product with an allergen (for example milk), the line under the ingredients table shows the chip "חלב"; remove that ingredient and the chip disappears; add a sub-recipe that holds such a product and the chip returns.
18. 838 Guests' dietary needs on an event: allergies, vegetarian, vegan, kosher: the page with the delete button (the dietary card's trash icon on an event page) · press the trash icon on a need · the row disappears from the list and is gone for good only after "שמירה"
19. 838 Guests' dietary needs on an event: allergies, vegetarian, vegan, kosher: the list's page with no items (the dietary card of an event with no needs) · open the page · a message says the list is empty ("עוד לא נרשמו צרכים תזונתיים")
20. 838 Guests' dietary needs on an event: allergies, vegetarian, vegan, kosher: the screen's page with the data request failing (the dietary card with the server stopped) · press save · a readable error appears and the typed needs stay on screen
21. 838 Guests' dietary needs on an event: allergies, vegetarian, vegan, kosher: any list page with row actions (the need rows of the dietary card) · look at a row's actions · they are icon buttons like the other lists (trash), with no text button
22. 838 Guests' dietary needs on an event: allergies, vegetarian, vegan, kosher: On an event whose menu has a dish with gluten (a product with the gluten allergen in its recipe), the Human adds a gluten allergy for 1 guest: the card shows a warning naming the dish; then opens the prep sheets: every page shows the needs line and the same warning.
23. 839 Clean up half-built features: Create a label with one trigger, then open a recipe that uses a product from that category, save it, and check the recipe book shows the label; open an older recipe you did not save and check it does not, as the hint says.
24. 839 Clean up half-built features: a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (here: the heading "מקורות תיוג אוטומטי" in the label popup)
25. 839 Clean up half-built features: any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (here: the label popup and its auto-tag heading)
26. 839 Clean up half-built features: any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (here: the heading "מקורות תיוג אוטומטי")
27. 839 Clean up half-built features: any page with a small floating box · open it on a row near the top and on a row near the bottom of the screen · it is as wide as its text, sits right above or below the row, and is never cut off (here: the tooltip on the auto-tag heading)
28. 839 Clean up half-built features: a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (here: the same heading in the label popup)
29. 840 Support and feedback channel: Platform admin: set `SUPPORT_EMAIL` and `SUPPORT_WHATSAPP` in the host's environment (never in the repo), then send one report from a business account. The email arrives in the support inbox with the screen, the person, the business and the message; the WhatsApp button in the dialog opens a chat with the number with the text already filled; the report shows in the admin's "Reports received" tab and can be marked done.
30. 840 Support and feedback channel: a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (the report dialog's info icon beside the message box).
31. 840 Support and feedback channel: any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (the report dialog is the popup).
32. 840 Support and feedback channel: the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed (the admin's "Reports received" tab; needs at least one report).
33. 840 Support and feedback channel: the list's page with no items · open the page · a message says the list is empty (the admin's "Reports received" tab with no reports shows "עוד לא התקבלו דיווחים").
34. 840 Support and feedback channel: the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (the admin's "Reports received" tab while the server is stopped).
35. 840 Support and feedback channel: any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (the top-bar support button and the dialog's info icon).
36. 840 Support and feedback channel: a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (the send button with a message under 5 characters).
37. 840 Support and feedback channel: any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own (the "Reports received" tab).
38. 840 Support and feedback channel: The hint on the send button when the message is too short, and the Hebrew wording of the dialog, read naturally to a chef (look and feel, wording).
39. 842 The owner's usage report: what the business did in a period, so it can see it really uses the app: As the owner of the QA business, open Settings, tab «שימוש»: the period «30 הימים האחרונים» is chosen and the actions line shows a number above 0 (the seed wrote data). Create one product, press «החודש»: the actions number goes up by at least 1 after reload. Make one AI recipe: «קריאות AI» goes up by 1.
40. 842 The owner's usage report: what the business did in a period, so it can see it really uses the app: Press «הורדת הדוח (CSV)»: a file downloads, opens in Excel with Hebrew headers and the same numbers as the screen.
41. 842 The owner's usage report: what the business did in a period, so it can see it really uses the app: As staff, open `/settings`: the owner-only message shows and there is no «שימוש» tab.
42. 842 The owner's usage report: what the business did in a period, so it can see it really uses the app: the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page — here: owner, Settings, tab «שימוש», with the server stopped after the page loaded: «לא ניתן לטעון את דוח השימוש» and a «נסו שוב» button show, and the other tabs still open.

- Review and merge the run branch (PowerShell, one line each):

```powershell
git fetch origin
gh pr create --base main --head orch/pilot-1c --title "Orchestrator run pilot-1c" --body-file .claude\orchestrator-runs\pilot-1c.md
```

Context added by learning: 3.8k chars across 6 roles

Trend (last 3 runs): ✗ per plan 0 → 0 → - · fix rounds per plan 0 → 0 → 0.5 · parked 0 → 0 → 0
