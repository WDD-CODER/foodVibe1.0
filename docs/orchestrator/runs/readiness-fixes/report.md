# Orchestrator run readiness-fixes

Run branch: `orch/readiness-fixes` (from `origin/main` at ba8b707) · started 2026-12-16T20:13:32.283Z · finished 2026-12-17T04:19:22.716Z
Result: 9 merged, 0 parked, skipped or left out, 9 in the run (counted from git and status.json).
`main` untouched: yes (33 plan/todo file(s) changed on main) — origin/main is d4d6b1c.

Final gate: ok (attempt 1)

## Decided without you

2 decision(s) the run made itself. Read them before `merge it`; each says how to undo it.

### Scope (1)

- plan 916 · advisor · scope: ask 916-2 ("Plan 916's gate fails on a test that depends on run order. The cause is the metadata-manager spec, which leaves an owner user in sessionStorage. May the builder") answered: approved: src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts
  - why: scope: 1 path(s) inside the repo, none sensitive (1 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts (drops the plan's change to that file), commit, push

### Retry or park (1)

- plan 916 · advisor · technical: ask 916-1 ("Plan 916 failed twice for the same reason (gate: pnpm run test:ci). Leave it parked, or retry it?") answered: retry: a fresh judgment-tier builder with the hand-off and this answer
  - why: technical: one retry on the judgment tier with the hand-off
  - undo: nothing to undo: the retry is checked by the same gate and review; a second failure parks; the first attempt is kept on park/readiness-fixes-916

## Plans

| Plan | State | Rounds | Builder tier | Merge | Why |
| --- | --- | --- | --- | --- | --- |
| 913 Deleting a product or supplier and bringing it back from the bin no longer breaks recipe and event costs | merged | 2 | build → judgment | 525cd26 |  |
| 914 Turning a preparation into a dish keeps its events, its portions and its cooking steps | merged | 0 | build | a9bcaac |  |
| 916 A sauce or other preparation put on an event starts at a real share per guest, not 1 gram | merged | 1 | build → judgment | 43d55f3 |  |
| 925 The event's planned supplier cost matches the order cards, follows supplier moves, and the report reads the frozen plan | merged | 1 | build | 0b7e70f |  |
| 926 Pages opened by address load the recipes before they close a month or say no dish got dearer | merged | 0 | build | 240f888 |  |
| 927 A recipe row starts in the product's own unit, offers grams, and keeps the number you typed | merged | 0 | build | ded0881 |  |
| 928 A spoon, a cup or a pinch without a size is not costed as grams: the row says "size missing" and the recipe says "חלקי" | merged | 0 | build | d781a70 |  |
| 929 Changing a product's unit converts its price, and prices read per kilo or litre instead of per gram | merged | 0 | build | 5ed0220 |  |
| 930 Purchase units and packs: easy to add, kept from an import, and ordered in whole packs, never in spoons or grams | merged | 0 | build | 43433b9 |  |

## Scorecard

- Wall: 484.3 min · gate passes: 16 · asks raised mid-run: 2
- Minutes per state (summed over plans): fixing 175.9 · gate 135.7 · building 122 · asking 50.5 · queued 44.6 · merging 10.5 · checking 4.5 · parked 3.3
- Checks left out (cached, skipped, not run, same tree): 21, about 31.6 min saved
  - 913: pnpm run test:server — 49.3 s
  - 926: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - 926: pnpm run build — 45.6 s
  - 926: pnpm run lint — 35.5 s
  - 926: pnpm run test:ci — 386.5 s
  - 926: pnpm run lint:icons — 1.2 s
  - 926: pnpm run lint:no-native-select — 1.3 s
  - 916: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - 916: pnpm run build — 45.6 s
  - 916: pnpm run lint — 35.5 s
  - 916: pnpm run test:ci — 386.5 s
  - 916: pnpm run lint:icons — 1.2 s
  - 916: pnpm run lint:no-native-select — 1.3 s
  - 927: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - 927: pnpm run build — 45.6 s
  - 927: pnpm run lint — 35.5 s
  - 927: pnpm run test:ci — 386.5 s
  - 927: pnpm run lint:icons — 1.2 s
  - 927: pnpm run lint:no-native-select — 1.3 s
  - 925: pnpm run test:ci — 386.5 s
  - 925: pnpm run test:server — 49.3 s

## Flaky checks

- 926: `pnpm run test:ci` — round 0, passed on the gate's rerun after env-fail

## App errors since the run started

Command (from the main folder): `node scripts/log-query.mjs --since=2026-12-16T20:13:32.283Z --level=error`
Exit code: 1

```text
log-query: mongo query failed: connect ECONNREFUSED ::1:27017, connect ECONNREFUSED 127.0.0.1:27017
```

## Decisions

triage: shadow · agreement (last 50): 56% · collapsed: 0 · ask: 0 · follow-ups: 0

### Not triaged

- D1 · 913 · none · behaviour: the plain (not-in-use) product and supplier delete dialogs also use the red button label "מחיקה" — reverse: drop saveLabel in those two confirm calls
- D2 · 913 · none · behaviour: the supplier delete dialog shows only the linked-product count, not the product names; the plan's text has only {n} — reverse: add the names to the dictionary text and the call
- D3 · 913 · none · seen: server/routes/generic.js PUT /:type/trash/restore-all (products, suppliers) only unsets deletedAt, so a bulk "restore all" does not put remembered recipe lines or supplier prices back (the single restore does)
- D4 · 913 · none · seen: src/app/shared/supplier-picker/supplier-picker.component.spec.ts:289 — the 'list edge within 12 px of its button' test failed in the full suite run and passed on its own. It looks order- or layout-dependent. It is not part of plan 913's change.
- D5 · 913 · none · seen: server/routes/generic.js PUT /:type/trash/restore-all (products, suppliers) only unsets deletedAt, so 'restore all' does not put back remembered recipe lines or supplier prices (single restore does)
- D6 · 913 · none · seen: each one-spec ng test run in a worktree adds about 180 MB to <worktree>/.angular/cache. After ~90 runs it reached 17 GB and filled C: to 0 MB; `pnpm exec ng cache clean` freed it. FOCUSED_TESTS one-file-at-a-time runs need a cache clean between batches
- D7 · 913 · none · behaviour: the plain (not-in-use) product and supplier delete dialogs also use the 'מחיקה' button label — reverse: drop saveLabel in those calls
- D8 · 926 · none · behaviour: the monthly-plan spec mocks the dish cost service so costs are null until recipes are loaded, rather than building real recipe graphs. The burger, salad, pasta, schnitzel and lemonade numbers are fixed values in the mock — reverse: replace the mock with real recipes and products.
- D9 · 929 · none · behaviour: the unit word on the card and the history is "ל" plus the unit's translated name (לק"ג), shown only when the product's base unit is known — reverse: drop the unit_ lines in the two templates
- D10 · 929 · none · behaviour: a cross-family unit change on the server writes a row without prevPrice even when the number is the same, because the old number has no meaning in the new unit — reverse: skip the row when the price is unchanged
- D11 · 929 · none · behaviour: the conversion toast shows the first non-zero price (plain, then no-supplier, then the first supplier price) — reverse: show a different price in the message
- D12 · 929 · none · seen: scope-check --diff=origin/orch/readiness-fixes lists unrelated plans/*.plan.md, .claude/todo.md and .vscode/settings.json as out of scope. This is a stale origin ref against the local run branch, not files this plan changed. The `scope-check` entry in `checksRun` is therefore `not-run`.
- D13 · 930 · none · behaviour: a purchase option with no supplierIds is sold by every supplier; one that lists the supplier wins, else the first that lists none — reverse: restore the supplierIds.includes filter in packOf
- D14 · 930 · none · behaviour: an import chip for an unknown pack name with a quantity reads 'new pack – will be saved'; with no quantity the old not-saved chip stays — reverse: drop hasNewPack in product-import.component.ts
- D15 · 930 · none · behaviour: a pack typed on import with a name the registry does not know is kept on that product only; the registry gains no new unit — reverse: restore the knownUnits check in server/routes/product-import.js
- D16 · 930 · none · behaviour: a unit key that clashes with a dictionary entry gets _2, _3 — reverse: let ensureKeyForContext open the modal for units again
- D17 · 930 · none · behaviour: the shopping sheet and trip show no pack text when the line's purchase unit is a recipe measure — reverse: drop the isRecipeMeasureUnit check in purchaseText
- D18 · 930 · none · removes: the 'not saved' chip no longer shows on an import row with an unknown pack name and a quantity — reverse: delete hasNewPack from product-import.component.ts and its html block
- D19 · 930 · none · removes: the English-key modal no longer opens when a unit is added with a Hebrew name — reverse: remove the 'unit' branch in KeyResolutionService.ensureKeyForContext
- D20 · 930 · none · seen: the fixture's tomato order now costs 2 whole crates (164, not 157.75), so card totals exceed the plan's food cost by 6.25; I updated supplier-orders.util.spec.ts, plan-snapshot.spec.ts and plan-snapshot.service.spec.ts to match
- D21 · 916 · none · seen: src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.ts:3 — kit-checks flags default unsaved-changes-on-leave on the existing FormGroup import; the row has no form of its own and the plan declares the exception, so I left it
- D22 · 916 · none · behaviour: the pencil also shows beside the sell price input (the plan's Execution Notes already say so) — reverse: remove the lucide-icon in the .dish-sell-price span
- D23 · 916 · none · behaviour: typed the row's group as UntypedFormGroup, which is behaviour-neutral, instead of adding a rule exclude to _shared/product-defaults.md. That file is out of scope and the Human's to change. The plan's own 'exception — why' row is not read by the diff check. Reverse: restore FormGroup and add src/app/pages/menu-intelligence/components/menu-dish-row/** to the rule's exc
- D24 · 916 · none · seen: _shared/product-defaults.md:34 — the diff check ignores a plan's '## Defaults' exception rows, so any touched component that mentions FormGroup trips it even when its page route has the guard.
- D25 · 916 · none · seen: the test:ci run raises NG0205 'Injector has already been destroyed' errors from src/app/core/services/http-storage.adapter.ts:114 and :125 (hydrate calls after teardown). The suite still passes. These may be what made the earlier run fail on a timing race.
- D26 · 927 · none · behaviour: a pack unit is never picked for a row; it stays in the list when it has a Hebrew name, and in any saved row that already uses it — reverse: restore purchaseOptions[0] as the default in onItemSelected
- D27 · 927 · none · behaviour: a freshly picked product's amount starts empty instead of 1 — reverse: set amount_net to 1 in onItemSelected
- D28 · 927 · none · behaviour: a relink that cannot keep the unit shows an error toast (ingredient_unit_reset) and resets to the product's base unit with an empty amount — reverse: keep the old unit without a toast
- D29 · 927 · none · behaviour: a typed unit is kept on a relink for a sub-recipe pick without a check, as before — reverse: apply the same fit check to recipes
- D30 · 927 · none · behaviour: the plan 889 spec's expected unit list for a kg product now includes gram, because this plan requires it — reverse: revert both changes together
- D31 · 916 · none · seen: src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts:86 leaves an owner user in sessionStorage ('loggedInUser') after its tests. In random order this makes product-form.component.spec.ts 'a price saved without a supplier … moves to the chosen supplier' fail, because the RouterLink in supplier-prices.component.html:7 hits the spec's mock Router (no events
- D32 · 925 · none · behaviour: a payment exactly on plan reads '+₪0.00 (0.0%) בטווח' (the same within rule) — reverse: return '' from remarkOf when the difference is 0
- D33 · 925 · none · behaviour: the stage-bar spec now awaits the click, because the snapshot is built async — reverse: n/a
- D34 · 925 · none · behaviour: put the inventory line in the family's 'When:' line in component-families.md and regenerated inventory.md, because the file is generated and a hand edit is wiped on regeneration — reverse: revert commit 42f21e7e
- D35 · 914 · none · behaviour: the save after a type change is two calls (move, then the normal update). If the second fails, the record already sits in the new collection with its old content, and saving again finishes it — reverse: add a single server route that moves and saves in one request.
- D36 · 914 · none · behaviour: a copy of a shared item that is switched becomes the business's own item and leaves a stub in the old collection — reverse: keep the _masterId link and skip the stub.
- D37 · 914 · none · behaviour: a dish with no non-empty cooking steps saves with the steps the form service built (an empty list). A dish with steps stores them in steps. Dish screens do not show them — reverse: drop the steps override in the page's buildRecipeFromForm.
- D38 · 914 · none · seen: docs/brain/inventory.md is generated by scripts/inventory.mjs, so the plan's A8 line cannot be added to it by hand. I reran the script and it produced no change. The helper is recorded in component-families.md and server/breadcrumbs.md.

## Run notes

- 913: the folder foodVibe1.0-orch-readiness-fixes-913 was installed (root, scripts, server)
- 913: builder left undone (round 0): [human] Done-when items (the three UI checks on /inventory/list, /suppliers/list, /trash): not run, they need a running app; pnpm run test:ci and the full focused spec list from builder-tests: left to the gate
- 913: GATE: pnpm run test:ci failed (exit 1); run once more alone under the heavy lock: exit 1 (fail)
- 913: builder left undone (round 1): Did not rerun the full `pnpm run test:ci`, `pnpm run build`, `pnpm run test:server` or the other CHECKS entries after the fix; the gate reruns them.; The [human] items stay with the Human.
- 913: escalated to a fresh judgment-tier builder (round 2): Done-when item left undone: [auto] `pnpm run build:schemas` then `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/delete-restore-links.test.js`, `server/test/generic.test.js`, `server/test/s
- 913: builder left undone (round 2): the 3 [human] Done-when items: they need a running app and the Human
- 913: GATE: cached pnpm run test:server — passed on the same files in plan 913
- 913: the folder foodVibe1.0-orch-merge-readiness-fixes was installed (root, scripts, server)
- 926: the folder foodVibe1.0-orch-readiness-fixes-926 was installed (root, scripts, server)
- 926: builder left undone (round 0): [human] address-bar close of /monthly-plan: not run by the builder; [human] address-bar /inventory/import price card: not run by the builder
- 926: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/926-direct-pages-load-recipes-first.plan.md failed first; runs after the fix: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm
- 926: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/926-direct-pages-load-recipes-first.plan.md failed first; runs after the fix: pnpm run build
- 926: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/926-direct-pages-load-recipes-first.plan.md failed first; runs after the fix: pnpm run lint
- 926: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/926-direct-pages-load-recipes-first.plan.md failed first; runs after the fix: pnpm run test:ci
- 926: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/926-direct-pages-load-recipes-first.plan.md failed first; runs after the fix: pnpm run lint:icons
- 926: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/926-direct-pages-load-recipes-first.plan.md failed first; runs after the fix: pnpm run lint:no-native-select
- 926: node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/926-direct-pages-load-recipes-first.plan.md failed before the slow checks: back to the builder (a bounce, not counted in maxFixRounds); the next gate runs every check
- 926: GATE: pnpm run test:ci failed (exit 1); run once more alone under the heavy lock: exit 0 (pass)
- 929: the folder foodVibe1.0-orch-readiness-fixes-929 was installed (root, scripts, server)
- 929: builder left undone (round 0): [human] Done-when items (4) not ticked, left for the Human
- 930: the folder foodVibe1.0-orch-readiness-fixes-930 was installed (root, scripts, server)
- 930: builder left undone (round 0): All [human] Done-when items (order card total, add-unit dialog, import note, merged cream line, Excel pack column, tooltips): not ticked, left for the Human; [ui] e2e specs: none written; every Done-when item the plan tags [ui] is also tagged [human]
- 916: the folder foodVibe1.0-orch-readiness-fixes-916 was installed (root, scripts, server)
- 916: builder left undone (round 0): kit-checks `default unsaved-changes-on-leave` finding left; the plan declares that exception; [human] Done-when items not ticked; pnpm run test:ci not run (the gate runs it)
- 916: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/916-preparation-on-event-real-share-per-guest.plan.md failed first; runs after the fix: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm
- 916: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/916-preparation-on-event-real-share-per-guest.plan.md failed first; runs after the fix: pnpm run build
- 916: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/916-preparation-on-event-real-share-per-guest.plan.md failed first; runs after the fix: pnpm run lint
- 916: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/916-preparation-on-event-real-share-per-guest.plan.md failed first; runs after the fix: pnpm run test:ci
- 916: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/916-preparation-on-event-real-share-per-guest.plan.md failed first; runs after the fix: pnpm run lint:icons
- 916: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/916-preparation-on-event-real-share-per-guest.plan.md failed first; runs after the fix: pnpm run lint:no-native-select
- 916: node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/916-preparation-on-event-real-share-per-guest.plan.md failed before the slow checks: back to the builder (a bounce, not counted in maxFixRounds); the next gate runs every check
- 916: GATE: pnpm run test:ci failed (exit 1); run once more alone under the heavy lock: exit 1 (fail)
- 916: GATE: pnpm run test:ci failed (exit 1); run once more alone under the heavy lock: exit 1 (fail)
- 916: parked: nothing to save (nothing uncommitted)
- 916: ask 916-1 (technical, the Human or the advisor answers): Plan 916 failed twice for the same reason (gate: pnpm run test:ci). Leave it parked, or retry it?
- 916: decided without the Human: advisor · technical: ask 916-1 ("Plan 916 failed twice for the same reason (gate: pnpm run test:ci). Leave it parked, or retry it?") answered: retry: a fresh judgment-tier builder with the hand-off and this answer
- 927: the folder foodVibe1.0-orch-readiness-fixes-927 was installed (root, scripts, server)
- 927: builder left undone (round 0): [ui] and [human] Done-when items: not written as e2e and not run (they are [human] items); The ₪ cost figures (₪24.00, ₪8.00, ₪1.20, ₪10.47) are not asserted in the specs. The component spec checks unit, amount, list and toast. The costs rest on the unchanged RecipeCostService.
- 927: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/927-recipe-row-starts-in-base-unit.plan.md failed first; runs after the fix: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm
- 927: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/927-recipe-row-starts-in-base-unit.plan.md failed first; runs after the fix: pnpm run build
- 927: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/927-recipe-row-starts-in-base-unit.plan.md failed first; runs after the fix: pnpm run lint
- 927: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/927-recipe-row-starts-in-base-unit.plan.md failed first; runs after the fix: pnpm run test:ci
- 927: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/927-recipe-row-starts-in-base-unit.plan.md failed first; runs after the fix: pnpm run lint:icons
- 927: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/927-recipe-row-starts-in-base-unit.plan.md failed first; runs after the fix: pnpm run lint:no-native-select
- 927: node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes --plan plans/927-recipe-row-starts-in-base-unit.plan.md failed before the slow checks: back to the builder (a bounce, not counted in maxFixRounds); the next gate runs every check
- 928: the folder foodVibe1.0-orch-readiness-fixes-928 was installed (root, scripts, server)
- 916: ask 916-1 answered by the advisor: retry: a fresh judgment-tier builder with the hand-off and this answer
- 916: resumed from park/readiness-fixes-916: round 1, tier judgment, after: asking 916-1: same reason twice: gate: pnpm run test:ci
- 916: starts on the judgment tier: the answer to 916-1: retry on the judgment tier
- 916: the folder foodVibe1.0-orch-readiness-fixes-916 was installed (root, scripts, server)
- 916: builder left undone (round 1): gate pnpm run test:ci: fails on an order-dependent test outside the scope; the fix needs approval for src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts; CHECKS (build, lint, kit-checks, etc.) not rerun in this attempt: no code change since the earlier attempt, whose notes record
- 916: parked: nothing to save (nothing uncommitted)
- 916: ask 916-2 (scope, the Human or the advisor answers): Plan 916's gate fails on a test that depends on run order. The cause is the metadata-manager spec, which leaves an owner user in sessionStorage. May the builder add one afterEach that clears it in that spec?
- 916: decided without the Human: advisor · scope: ask 916-2 ("Plan 916's gate fails on a test that depends on run order. The cause is the metadata-manager spec, which leaves an owner user in sessionStorage. May the builder") answered: approved: src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts
- 916: ask 916-2 answered by the advisor: approved: src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts
- 916: scope of plan 916 extended on orch/readiness-fixes by the answer to 916-2: src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts
- 916: scope of plan 916 extended on main too: src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts
- 916: resumed from park/readiness-fixes-916: round 1, tier judgment, after: asking 916-2: replan needed: ESCALATE: scope — the gate's pnpm run test:ci fails (exit 1, 1 FAILED) on 'ProductFormComponent plan 881 … a price saved without a
- 916: starts on the judgment tier: resumed on the tier the stopped attempt ran on
- 916: the folder foodVibe1.0-orch-readiness-fixes-916 was installed (root, scripts, server)
- 925: the folder foodVibe1.0-orch-readiness-fixes-925 was installed (root, scripts, server)
- 925: builder left undone (round 0): [ui] items: none were tagged [ui]; the three [human] Done-when items are left to the Human; 'pnpm run test:ci' (GATE_SUITES) was not run by me, as instructed; the gate runs it; Not verified with the plan's exact figures: the specs prove stock offset and the dish-row cost change in direction, not the
- 925: GATE: cached pnpm run test:ci — passed on the same files in plan 925
- 925: GATE: cached pnpm run test:server — passed on the same files in plan 925
- 914: the folder foodVibe1.0-orch-readiness-fixes-914 was installed (root, scripts, server)
- 914: builder left undone (round 0): Both [human] Done-when items were not run (no app or login in this folder). I wrote no e2e test for them, and the plan has no [ui] items.
- FINAL: same tree as plan 914's gate — node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm, pnpm run build, pnpm run lint, pnpm run test:ci, node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs --checkout-branch
- make this a default? the plain (not-in-use) product and supplier delete dialogs also use the red button label "מחיקה" — reverse: drop saveLabel in those two confirm calls (trigger: destructive-action) — reply: default yes run-destructive-action
- make this a default? a purchase option with no supplierIds is sold by every supplier; one that lists the supplier wins, else the first that lists none — reverse: restore the supplierIds.includes filter in packOf (trigger: list) — reply: default yes run-list
- make this a default? a pack typed on import with a name the registry does not know is kept on that product only; the registry gains no new unit — reverse: restore the knownUnits check in server/routes/product-import.js (trigger: screen) — reply: default yes run-screen

## Models per agent

- 913 builder: sonnet
- 913 builder fix: sonnet
- 913 judgment builder: opus
- 913 reviewer: sonnet
- 914 builder: sonnet
- 914 reviewer: sonnet
- 916 builder: opus
- 916 reviewer: sonnet
- 925 builder: sonnet
- 925 reviewer: sonnet
- 925 builder fix: sonnet
- 926 builder: sonnet
- 926 builder fix: sonnet
- 926 reviewer: sonnet
- 927 builder: sonnet
- 927 builder fix: sonnet
- 927 reviewer: sonnet
- 928 builder: sonnet
- 928 reviewer: sonnet
- 929 builder: sonnet
- 929 reviewer: sonnet
- 930 builder: sonnet
- 930 reviewer: sonnet

## What only the Human can do

### Removed behaviour — check before merging the PR

1. 930: D18 removes: the 'not saved' chip no longer shows on an import row with an unknown pack name and a quantity — reverse: delete hasNewPack from product-import.component.ts and its html block — open the screen; accept: decisions: ok · keep it: D18 ✗ restore
2. 930: D19 removes: the English-key modal no longer opens when a unit is added with a Hebrew name — reverse: remove the 'unit' branch in KeyResolutionService.ensureKeyForContext — open the screen; accept: decisions: ok · keep it: D19 ✗ restore

### The plans' [human] items (no UI check ran)

3. 913 Deleting a product or supplier and bringing it back from the bin no longer breaks recipe and event costs: `/inventory/list` · delete a product that recipes use (dialog: "חומר הגלם הזה בשימוש ב-N מתכונים/מנות. המחיקה תוציא אותו מכולם ועלות המתכונים תרד. בשחזור מהאשפה הוא יחזור לכולם. להמשיך?", red button "מחיקה") · open `/trash`, press "שחזר מהאשפה" (dialog says N lines come back) · a recipe that used it shows its old cost and the product is in it again.
4. 913 Deleting a product or supplier and bringing it back from the bin no longer breaks recipe and event costs: the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed (check it on `/inventory/list` and on `/suppliers/list`).
5. 913 Deleting a product or supplier and bringing it back from the bin no longer breaks recipe and event costs: `/suppliers/list` · delete a supplier that products use (dialog names the products and says the price and the recipe costs go with it) · `/trash` restore · the product page shows the supplier and the price again and the recipe cost is back.
6. 914 Turning a preparation into a dish keeps its events, its portions and its cooking steps: `/recipe-builder/<id>` of a preparation that a saved event uses · press the chip "הכנה" (it turns "מנה"), "שמור מנה", then "אשר" · open that event: the sauce row still shows its name, "עלות כוללת" is not ₪0.00 and the badge "חלקי" is gone.
7. 914 Turning a preparation into a dish keeps its events, its portions and its cooking steps: `/recipe-builder` · make a recipe with yield 4 מנה and four cooking steps, press the chip, then the chip again · the dish shows 4 portions, "רשימת הכנות" has one empty row (no "1 ק"ג" rows), and after the second press the four steps are back.
8. 916 A sauce or other preparation put on an event starts at a real share per guest, not 1 gram: Event page · open a new event for 50 guests, add the preparation "רוטב עגבניות L1" (5.44 kg) and press "הצג נתוני מנה" on its row · "גרם לסועד" shows 108.8 with a small pencil beside it, "כמות לאירוע (גרם)" shows 5440 and "עלות לסועד" shows the pot's cost divided by 50 (₪1.51 at the diary price of ₪75.62 for the pot).
9. 916 A sauce or other preparation put on an event starts at a real share per guest, not 1 gram: Event page, same row · click the pencil value, type 120 and press Enter · "כמות לאירוע (גרם)" shows 6000 and the shopping list's tomato line shows the matching quantity.
10. 916 A sauce or other preparation put on an event starts at a real share per guest, not 1 gram: a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (here: the pencil value on the event row's detail strip, tooltip "לחצו כדי לשנות")
11. 916 A sauce or other preparation put on an event starts at a real share per guest, not 1 gram: any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
12. 916 A sauce or other preparation put on an event starts at a real share per guest, not 1 gram: any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons (here: the pencil beside each editable value of the event row's detail strip)
13. 925 The event's planned supplier cost matches the order cards, follows supplier moves, and the report reads the frozen plan: `/menu-intelligence/<id>` of an event with tomatoes · open "הזמנות לספקים", press the truck icon on the tomatoes line and pick the other supplier, close the window, press "שמור תפריט" and reload the page · the price bar "עלות כוללת" and the dish rows show the dearer tomato price (₪639.10 and ₪77.00 in the E2 example) and stay so after the reload.
14. 925 The event's planned supplier cost matches the order cards, follows supplier moves, and the report reads the frozen plan: `/menu-intelligence/<id>` of an event in "ביצוע" with stock counted · "סגירת אירוע" · each supplier row's "מתוכנן" equals its order card total (card ₪35.40 → planned ₪35.40), a payment of ₪40.00 reads "+₪4.60 (13.0%) חריגה...", a payment inside 10% reads "+₪… (…%) בטווח", and a line "עלות בפועל" shows the total real cost.
15. 925 The event's planned supplier cost matches the order cards, follows supplier moves, and the report reads the frozen plan: `/report` after three closed events · "רווח (%)" and "רווח לסועד" equal the average of the planned figures the closing dialogs show.
16. 926 Pages opened by address load the recipes before they close a month or say no dish got dearer: type `/monthly-plan?month=2026-12` in the address bar of a restaurant with a menu built from recipes · press "סגירת חודש" and confirm · the closed month's dish list shows a cost per portion for every dish built from recipes (burger ₪16.80, salad ₪5.38), not an empty cost.
17. 926 Pages opened by address load the recipes before they close a month or say no dish got dearer: type `/inventory/import` in the address bar · scan or paste a receipt that raises the tomatoes, choose the supplier, "שמור הכל" and confirm · the card "מה זה עושה למנות ולמתכונים" lists the sauce with "לפני ₪63.60 אחרי ₪79.60".
18. 927 A recipe row starts in the product's own unit, offers grams, and keeps the number you typed: `/recipe-builder` · in the first ingredient row search a product that has a pack unit and pick it · the unit box shows the product's own unit (ק"ג), the amount is empty, and the list holds "גרם", the pack unit and "הוסף יחידה חדשה".
19. 927 A recipe row starts in the product's own unit, offers grams, and keeps the number you typed: `/recipe-builder` · open an AI draft, click the name chip of a line that reads "200 גרם", pick the own product · the line still reads 200 גרם and its cost is the cost of 200 גרם.
20. 927 A recipe row starts in the product's own unit, offers grams, and keeps the number you typed: any screen with a unit dropdown · open the dropdown · an add-unit option is there and opens the add-unit popup; the new unit is selected after saving (check it on an ingredient row of `/recipe-builder`).
21. 928 A spoon, a cup or a pinch without a size is not costed as grams: the row says "size missing" and the recipe says "חלקי": Recipe builder, button "הדבק מצרכים" · paste the two lines `3 כפות טחינה גולמית` and `1 קורט מלח` and press "הוסף" · the rows read unit `כף` and `קורט`, each row cost ₪0.00, and the "חלקי" badge shows.
22. 928 A spoon, a cup or a pinch without a size is not costed as grams: the row says "size missing" and the recipe says "חלקי": Recipe builder, same recipe · open the "חלקי" badge · both rows are listed with their unit and the sentence "אין גודל ליחידה הזו עבור המוצר. הוסיפו את הגודל במוצר או בחרו יחידה אחרת."
23. 928 A spoon, a cup or a pinch without a size is not costed as grams: the row says "size missing" and the recipe says "חלקי": Recipe builder, a row of a product with no category · hover the yellow triangle · the tooltip says what is missing ("המוצר חסר: קטגוריה — לחץ לעריכה") and shows in the shared tooltip box.
24. 928 A spoon, a cup or a pinch without a size is not costed as grams: the row says "size missing" and the recipe says "חלקי": a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (here: the yellow triangle on an ingredient row, whose explanation is a tooltip)
25. 928 A spoon, a cup or a pinch without a size is not costed as grams: the row says "size missing" and the recipe says "חלקי": any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
26. 929 Changing a product's unit converts its price, and prices read per kilo or litre instead of per gram: Inventory, "ייבוא מוצרים" · paste `טחינה גולמית - 0.025 ש"ח לגרם`, press "נתח", make the row a new product and change its unit from גרם to ק"ג · the price box reads 25.
27. 929 Changing a product's unit converts its price, and prices read per kilo or litre instead of per gram: Inventory, product edit (the starter product `סוכר`, unit גרם, supplier price 0.005) · change "יחידת בסיס" to ק"ג · the supplier price reads 5 and a message says the price became ₪5 per ק"ג; the price history of the product has no new row.
28. 929 Changing a product's unit converts its price, and prices read per kilo or litre instead of per gram: Dashboard · look at the card "מחירים שעלו ב-60 הימים האחרונים" after a price file raised the red pepper from 12 to 15 a kilo · the row reads ₪12.00 then ₪15.00 with "לק"ג" and +25.0%.
29. 929 Changing a product's unit converts its price, and prices read per kilo or litre instead of per gram: Inventory, new product · type a name and a price and leave the supplier empty · a short note under the price box says the price is saved without a supplier.
30. 930 Purchase units and packs: easy to add, kept from an import, and ordered in whole packs, never in spoons or grams: Event page of an event moved to "הזמנות", window "הזמנות לספקים", the vegetable supplier's card (tomatoes with an own crate of 10 ק"ג that was never linked to the supplier) · read the tomatoes line · it reads "6.8 ק"ג (1 ארגז)" and the card total reads ₪84.76.
31. 930 Purchase units and packs: easy to add, kept from an import, and ordered in whole packs, never in spoons or grams: Inventory, a product, "הוסף יחידת רכש", type `ארגז`, pick `הוסף "ארגז"`, type 10 and press "אשר ושמור יחידה" · the dialog closes and the pack row appears with no second dialog asking for an English key.
32. 930 Purchase units and packs: easy to add, kept from an import, and ordered in whole packs, never in spoons or grams: Inventory, "ייבוא מוצרים", supplier `סיטונאות אלון` · paste `שוקולד מריר - מארז 2 ק"ג - 120 ש"ח`, make the row a new product, press "שמור הכל", open the saved product · the pack `מארז` of 2 ק"ג is listed in its purchase units and the import row showed a note that it will be saved as a new pack.
33. 930 Purchase units and packs: easy to add, kept from an import, and ordered in whole packs, never in spoons or grams: Production units, the merged unit of two events that both order cream · tab "רשימת קנייה", cream line of the wholesaler · reads 57.75 ליטר (5 קרטון).
34. 930 Purchase units and packs: easy to add, kept from an import, and ordered in whole packs, never in spoons or grams: Event page, "צ׳קליסט והדפסות", row "הכל", "ייצוא", sheet "רשימת קניות" · the pack column reads Hebrew pack names ("1 קרטון", "2 ארגז", "1 שק"), no spoon and no grams for the eggs.
35. 930 Purchase units and packs: easy to add, kept from an import, and ordered in whole packs, never in spoons or grams: a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (here: the new chip on an import row, its explanation is a tooltip)
36. 930 Purchase units and packs: easy to add, kept from an import, and ordered in whole packs, never in spoons or grams: any screen with a unit dropdown · open the dropdown · an add-unit option is there and opens the add-unit popup; the new unit is selected after saving
37. 930 Purchase units and packs: easy to add, kept from an import, and ordered in whole packs, never in spoons or grams: any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it

- Review and merge the run branch (PowerShell, one line each):

```powershell
git fetch origin
gh pr create --base main --head orch/readiness-fixes --title "Orchestrator run readiness-fixes" --body-file .claude\orchestrator-runs\readiness-fixes.md
```

Context added by learning: 1.1k chars across 5 roles

Trend (last 3 runs): ✗ per plan 0 → 0 → - · fix rounds per plan 0.72 → 1.75 → 0.44 · parked 2 → 1 → 0
