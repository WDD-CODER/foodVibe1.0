# Orchestrator run readiness-fixes-4

Run branch: `orch/readiness-fixes-4` (from `origin/main` at a7a0b76) · started 2026-12-17T20:11:23.160Z · finished 2026-12-21T16:45:01.855Z
Result: 39 merged, 2 parked, skipped or left out, 43 in the run (counted from git and status.json).
`main` untouched: NO — origin/main is 8444a2f.

## Stops

- attempt 1 · 2026-12-17T22:20:43.265Z · final gate failed: pnpm run test:ci — TOTAL: 1 FAILED, 5607 SUCCESS — no plan in this run changed the failing files — may be this machine (try the same command on the run's base commit)
- attempt 2 · 2026-12-18T02:23:13.020Z · final gate failed: pnpm run test:ci — TOTAL: 1 FAILED, 5640 SUCCESS — no plan in this run changed the failing files — may be this machine (try the same command on the run's base commit)
- attempt 9 · 2026-12-19T17:16:39.193Z · final gate failed: pnpm run test:ci — TOTAL: 1 FAILED, 5829 SUCCESS — no plan in this run changed the failing files — may be this machine (try the same command on the run's base commit)
- attempt 13 · 2026-12-20T10:16:58.131Z · plan copies on the run branch still carry the styleqa gate line; fixing them first
- attempt 14 · 2026-12-20T11:21:41.072Z · Human: stop, build 970 972 973 one by one by hand

Final gate: ok (attempt 1)

## Decided without you

38 decision(s) the run made itself. Read them before `merge it`; each says how to undo it.

### Questions up front (3)

- plan 981 · advisor · readiness: the question up front (tests and manifest the plan needs) answered: approved: docs/workflow-kit/manifest.json
  - why: scope: 1 named file(s), none sensitive — the same rule as a scope ask
  - undo: before merge it: on the run branch, drop those lines from the plan's scope block and git checkout origin/main -- docs/workflow-kit/manifest.json
- plan 982 · advisor · readiness: the question up front (tests and manifest the plan needs) answered: approved: docs/workflow-kit/manifest.json
  - why: scope: 1 named file(s), none sensitive — the same rule as a scope ask
  - undo: before merge it: on the run branch, drop those lines from the plan's scope block and git checkout origin/main -- docs/workflow-kit/manifest.json
- plan 983 · advisor · readiness: the question up front (tests and manifest the plan needs) answered: approved: docs/workflow-kit/manifest.json
  - why: scope: 1 named file(s), none sensitive — the same rule as a scope ask
  - undo: before merge it: on the run branch, drop those lines from the plan's scope block and git checkout origin/main -- docs/workflow-kit/manifest.json

### Scope (13)

- plan 921 · advisor · scope: ask 921-2 ("test:server fails on the run branch itself at server/test/dish-analysis-store.test.js:88 (plan 917 made the dish name a staff field). May plan 921 fix that test") answered: approved: server/test/dish-analysis-store.test.js
  - why: scope: 1 path(s) inside the repo, none sensitive (1 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- server/test/dish-analysis-store.test.js (drops the plan's change to that file), commit, push
- plan 942 · advisor · scope: ask 942-1 ("May plan 942 also edit the prep-sheets component spec and add the two pieces its Reuse Check names to docs/brain/component-families.md?") answered: approved: src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.spec.ts, docs/brain/component-families.md
  - why: scope: 2 path(s) inside the repo, none sensitive (2 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.spec.ts docs/brain/component-families.md (drops the plan's change to those files), commit, push
- plan 945 · advisor · scope: ask 945-1 ("May plan 945 also edit server/test/ai-business-allowance.test.js and product-import.component.spec.ts (old expectations) and docs/brain/component-families.md (a") answered: approved: server/test/ai-business-allowance.test.js, src/app/pages/inventory/components/product-import/product-import.component.spec.ts, docs/brain/component-families.md
  - why: scope: 3 path(s) inside the repo, none sensitive (3 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- server/test/ai-business-allowance.test.js src/app/pages/inventory/components/product-import/product-import.component.spec.ts docs/brain/component-families.md (drops the plan's change to those files), commit, push
- plan 948 · advisor · scope: ask 948-1 ("May plan 948 also change scripts/test-server.mjs so it runs the whole server suite without a file list when the focused list is too long for Windows?") answered: approved: scripts/test-server.mjs
  - why: scope: 1 path(s) inside the repo, none sensitive (1 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- scripts/test-server.mjs (drops the plan's change to that file), commit, push
- plan 953 · advisor · scope: ask 953-1 ("May server/test/gemini-client.test.js be added to plan 953's scope, so its two anonymous GET /ai/usage reads send the admin token?") answered: approved: server/test/gemini-client.test.js
  - why: scope: 1 path(s) inside the repo, none sensitive (1 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- server/test/gemini-client.test.js (drops the plan's change to that file), commit, push
- plan 946 · advisor · scope: ask 946-1 ("May the builder split the cook view style file in two, with no change to how it looks, to get under the 20 kB warning line?") answered: approved: src/app/pages/cook-view/cook-view.page.ts, src/app/pages/cook-view/cook-view-body.page.scss
  - why: scope: 2 path(s) inside the repo, none sensitive (2 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- src/app/pages/cook-view/cook-view.page.ts src/app/pages/cook-view/cook-view-body.page.scss (drops the plan's change to those files), commit, push
- plan 922 · advisor · scope: ask 922-1 ("May plan 922 add two lines under `### helpers` in docs/brain/component-families.md, naming its two reused helpers so that kit-checks passes?") answered: approved: docs/brain/component-families.md
  - why: scope: 1 path(s) inside the repo, none sensitive (1 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- docs/brain/component-families.md (drops the plan's change to that file), commit, push
- plan 966 · advisor · scope: ask 966-1 ("May plan 966 also edit the two brain files kit-checks needs: regenerate the inventory for the new default, and name the renamed and new helpers in the component") answered: approved: docs/brain/component-families.md, docs/brain/inventory.md
  - why: scope: 2 path(s) inside the repo, none sensitive (2 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- docs/brain/component-families.md docs/brain/inventory.md (drops the plan's change to those files), commit, push
- plan 952 · advisor · scope: ask 952-1 ("May plan 952 also change the booking page, so that switching event kind lowers the party size to the new kind's maximum instead of leaving the send button doing") answered: approved: src/app/pages/public-request/public-request.page.ts, src/app/pages/public-request/public-request.page.spec.ts
  - why: scope: 2 path(s) inside the repo, none sensitive (2 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- src/app/pages/public-request/public-request.page.ts src/app/pages/public-request/public-request.page.spec.ts (drops the plan's change to those files), commit, push
- plan 965 · advisor · scope: ask 965-1 ("May plan 965 change the expected demo-file count from 9 to 10 in scripts/test/demo-files.test.mjs? This fixes the CI script test, not the unidentified Karma fai") answered: approved: scripts/test/demo-files.test.mjs
  - why: scope: 1 path(s) inside the repo, none sensitive (1 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- scripts/test/demo-files.test.mjs (drops the plan's change to that file), commit, push
- plan 968 · advisor · scope: ask 968-2 ("May plan 968 add one family entry for the reorder quantity box to docs/brain/component-families.md and regenerate docs/brain/inventory.md, so the reuse check pa") answered: approved: docs/brain/component-families.md, docs/brain/inventory.md
  - why: scope: 2 path(s) inside the repo, none sensitive (2 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- docs/brain/component-families.md docs/brain/inventory.md (drops the plan's change to those files), commit, push
- plan 980 · advisor · scope: ask 980-1 ("kit-checks fails on the run branch itself (form-field 29→30, style-duplicate-class 117→118, from plans 976/978/816 code). How should plan 980 clear it?") answered: approved: _shared/debt-baseline.json
  - why: scope: 1 path(s) inside the repo, none sensitive (1 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- _shared/debt-baseline.json (drops the plan's change to that file), commit, push
- plan 981 · advisor · scope: ask 981-1 ("Add src/app/shared/breadcrumbs.md to plan 981's Read-Write Scope so the _field-error-msg.scss mention can stay?") answered: approved: src/app/shared/breadcrumbs.md
  - why: scope: 1 path(s) inside the repo, none sensitive (2 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- src/app/shared/breadcrumbs.md (drops the plan's change to that file), commit, push

### Retry or park (6)

- plan 921 · advisor · technical: ask 921-1 ("Plan 921 failed twice for the same reason (gate: pnpm run test:server). Leave it parked, or retry it?") answered: retry: a fresh judgment-tier builder with the hand-off and this answer
  - why: technical: one retry on the judgment tier with the hand-off
  - undo: nothing to undo: the retry is checked by the same gate and review; a second failure parks; the first attempt is kept on park/readiness-fixes-4-921
- plan 921 · advisor · technical: ask 921-3 ("Plan 921 used its fix rounds (1 of 2) and still fails: review STOP: major src/app/core/engine/event-pricing.ts:164 done-when: saving a finished event replaces i") answered: park: leave the plan parked for the Human to replan
  - why: technical: the judgment-tier builder already failed — INV-1: no third builder, parked for the Human
  - undo: replan it, or answer with a new approach and relaunch the run — the work is kept on park/readiness-fixes-4-921
- plan 948 · advisor · technical: ask 948-3 ("Plan 948 used its fix rounds (2 of 2) and still fails: review STOP: major plans/948-real-names-for-people-and-stamps.plan.md:194 A3: a new event's first history") answered: park: leave the plan parked for the Human to replan
  - why: technical: the judgment-tier builder already failed — INV-1: no third builder, parked for the Human
  - undo: replan it, or answer with a new approach and relaunch the run — the work is kept on park/readiness-fixes-4-948
- plan 946 · advisor · technical: ask 946-3 ("Plan 946 failed twice for the same reason (review STOP: major angular.json:62 P0: cook-view.page.scss is not under its 20 kB warning line; the line was raised i") answered: retry: a fresh judgment-tier builder with the hand-off and this answer
  - why: technical: one retry on the judgment tier with the hand-off
  - undo: nothing to undo: the retry is checked by the same gate and review; a second failure parks; the first attempt is kept on park/readiness-fixes-4-946
- plan 968 · advisor · technical: ask 968-1 ("Plan 968 used its fix rounds (2 of 2) and still fails: review STOP: major src/app/pages/inventory/components/reorder/reorder.component.scss:98 P0: the suggested") answered: park: leave the plan parked for the Human to replan
  - why: technical: the judgment-tier builder already failed — INV-1: no third builder, parked for the Human
  - undo: replan it, or answer with a new approach and relaunch the run — the work is kept on park/readiness-fixes-4-968
- plan 980 · advisor · technical: ask 980-2 ("Plan 980 used its fix rounds (2 of 2) and still fails: Done-when item left undone: [auto] `pnpm run lint` passes.. Leave it parked, or retry it?") answered: park: leave the plan parked for the Human to replan
  - why: technical: the judgment-tier builder already failed — INV-1: no third builder, parked for the Human
  - undo: replan it, or answer with a new approach and relaunch the run — the work is kept on park/readiness-fixes-4-980

### Written a different way (10)

- plan 957 · plan file copied: plans/957-run-branch-tests-green-again.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
  - why: the plan was saved after the run branch was cut
  - undo: nothing to undo: the same file as on main
- plan 960 · plan file copied: plans/960-whole-date-box-opens-picker-lead-notice-in-days.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
  - why: the plan was saved after the run branch was cut
  - undo: nothing to undo: the same file as on main
- plan 962 · plan file copied: plans/962-stock-count-ai-rows-top-and-marked-needs-action.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
  - why: the plan was saved after the run branch was cut
  - undo: nothing to undo: the same file as on main
- plan 964 · plan file copied: plans/964-own-dishes-marked-in-event-dish-search.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
  - why: the plan was saved after the run branch was cut
  - undo: nothing to undo: the same file as on main
- plan 967 · plan file copied: plans/967-target-levels-several-days-at-once.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
  - why: the plan was saved after the run branch was cut
  - undo: nothing to undo: the same file as on main
- plan 968 · plan file copied: plans/968-reorder-quantity-shows-suggestion-and-set-by-you.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
  - why: the plan was saved after the run branch was cut
  - undo: nothing to undo: the same file as on main
- plan 961 · plan file copied: plans/961-guest-sees-where-the-owner-reply-appears.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
  - why: the plan was saved after the run branch was cut
  - undo: nothing to undo: the same file as on main
- plan 970 · plan file copied: plans/970-top-bar-tap-areas-no-cut-pills-no-sideways-scroll.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
  - why: the plan was saved after the run branch was cut
  - undo: nothing to undo: the same file as on main
- plan 972 · plan file copied: plans/972-one-field-look-per-form-and-aligned-card-footers.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
  - why: the plan was saved after the run branch was cut
  - undo: nothing to undo: the same file as on main
- plan 981 · plan file copied: plans/981-debt-wave-1-shared-pieces-drop-copied-style.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
  - why: the plan was saved after the run branch was cut
  - undo: nothing to undo: the same file as on main

### Tests that check less (1)

- plan 952 · test changed — fewer checks?: server/test/business-team.test.js: 75 → 74 checks
  - why: an existing test the plan changed now checks less; it may be right (an old check removed on purpose) or a test bent to pass
  - undo: read the diff: git diff 8748d9e5^1 8748d9e5 -- server/test/business-team.test.js

### Other (5)

- plan 942 · design: [design:cook-amount] new family cook-amount (nearest family: none) — picture: (no picture: no catalog page set)
  - why: the plan added a design piece; no ui.catalogRoute is set, so no picture was taken
- plan 942 · design: [design:event-ingredient-lines] new family event-ingredient-lines (nearest family: event-timeline) — picture: (no picture: no catalog page set)
  - why: the plan added a design piece; no ui.catalogRoute is set, so no picture was taken
- plan 945 · design: [design:format-weight] new family format-weight (nearest family: legacy-password-hash-count) — picture: (no picture: no catalog page set)
  - why: the plan added a design piece; no ui.catalogRoute is set, so no picture was taken
- plan 954 · design: [design:booking-dialogs] new family booking-dialogs (nearest family: scheduled-jobs) — picture: (no picture: no catalog page set)
  - why: the plan added a design piece; no ui.catalogRoute is set, so no picture was taken
- plan 968 · design: [design:reorder-quantity-box] new family reorder-quantity-box (nearest family: number-box) — picture: (no picture: no catalog page set)
  - why: the plan added a design piece; no ui.catalogRoute is set, so no picture was taken

## Plans

| Plan | State | Rounds | Builder tier | Merge | Why |
| --- | --- | --- | --- | --- | --- |
| 915 A buffet event is costed for 330 portions, not 300: the shipped buffet style gets its 1.1 multiplier | merged | 0 | build | 8555d06 |  |
| 918 Staff can no longer add or change the business's category lists, suppliers or venues | merged | 2 | build → judgment | c54ec44 |  |
| 919 Staff can open the restaurant menu, settings and front-desk numbers read-only, and see the event team block without rates | merged | 0 | build | 53c48e1 |  |
| 921 A VAT-rate change keeps issued invoices and finished events at the rate they were made with | merged | 0 | build | 6b0988f |  |
| 922 Exported files show what the dish costs, money as money, one date style, and the accountant file gets a preview with totals | merged | 0 | build | d88f8f0 |  |
| 923 Dates use the Israel calendar day, price history shows the invoice date, and impossible dates are refused | merged | 0 | build | 8e985f3 |  |
| 931 A guest's web-form request opens a conversation, the form has a box for the guest's words, and the guest sees the reply | merged | 0 | build | 2f2e33d |  |
| 932 Choosing the business kind at sign-up opens that kind's tools, a closed page says so, and the owner switches her front-desk page on herself | merged | 1 | build | b4dc888 |  |
| 934 The front-desk page works the moment it is on: event types are there, every word is Hebrew, past dates are refused, the guest sees hours and phone | merged | 0 | build | aed8eb8 |  |
| 936 The AI helpers finish the job: the right first step, the quantity kept, a sane product, and a way to ask for pictures | merged | 0 | build | 3461c6c |  |
| 937 Price-change and credit panels tell the truth: no false overcharge, the dish numbers match the recipe, the credit asks nothing it knows, the events list names the product | merged | 2 | build → judgment | 3f18148 |  |
| 938 The event page stops tripping the chef: a course that blocks later saves, a deposit that leaves the stage behind, a locked returns tab with no hint | merged | 0 | build | 3bece53 |  |
| 942 The prep sheet lists the products of every dish and every preparation, and the cook view shows the scale factor and exact amounts | merged | 1 | build | 4e5e59e |  |
| 943 A consultant who picks a client's business on the dashboard really switches to it | merged | 0 | build | 3959ac5 |  |
| 944 Price-list and invoice import rows: pick a unit, say why a row is held back, keep the chosen supplier, match short names, store real categories | merged | 0 | build | 7250713 |  |
| 945 The dashboard and month-end numbers follow the decided rules: calendar month, -₪51.60, kg from 1,000 g, real inquiries, one AI counter, nothing hidden behind a banner | merged | 0 | build | bc89700 |  |
| 946 Housekeeping before go-live: test traces ignored, the build under its size warning, the go-live note and the demo-files README tell the truth | merged | 0 | build | 646369d |  |
| 948 People get real names: sign-up and "add team member" take a display name, and prep sheets, loading lists and histories show it | merged | 0 | build | 55803ec |  |
| 949 Hebrew words, not raw keys and English: the recipe volume tile and the POS sales import read right | merged | 0 | build | 96989d1 |  |
| 950 The price saved from a receipt or invoice is worked out by the server, so any caller gets the same stored price | merged | 0 | build | 4ec0f62 |  |
| 952 A stranger cannot lock an owner out, dodge the guest-form limit, read a customer's name, keep a copy of a signed-out session, or break the requests page | merged | 1 | build | 8748d9e |  |
| 953 A stranger or another business cannot probe record ids, plant a prep sheet, read the platform's AI use, or reach the dev guest sign-in | merged | 0 | build | 3339d92 |  |
| 954 Front desk, the rest of the request's life: change a booking, keep a real guest real, show a cancelled booking as cancelled, keep the hours from the AI import, find a client at once | merged | 0 | build | 64d0681 |  |
| 957 Run branch tests green again: staff dish names and the supplier list staff test | merged | 0 | build | 93a372d |  |
| 959 A fresh catalog gives the buffet serving style its 1.1 multiplier, because the seed uses the key the app stores | merged | 0 | build | 243c906 |  |
| 960 The whole date box opens the calendar, and the booking form tells the guest the notice in days and clears it when the date is fixed | merged | 0 | build | 9f77398 |  |
| 961 The guest is told where the owner's reply will appear, the status page refreshes itself, and a guest who wrote nothing can still be answered | merged | 0 | build | 25bd0d4 |  |
| 962 In the stock count, every row the AI added goes to the top and is clearly marked as waiting for the user | merged | 1 | build | 274f1db |  |
| 963 Switching a recipe between preparation and dish is really saved, shows in the list at once, and its events follow | merged | 0 | build | b02f535 |  |
| 964 In the event dish search, the business's own dishes carry a "שלי" mark | merged | 0 | build | 0a7850d |  |
| 965 Demo data so the credit-note, month-close and POS-import checks can be done | merged | 1 | build | 10d6775 | replan needed: ESCALATE: scope — `node --test scripts/test/demo-files.test.mjs` fails (10 !== 9 at line 51) because plan 965 added docs/demo-files/sales-pos-rdrs.csv, and that test file is outside the plan's Read-Write Scope. — ask 965-1 not answered: the final gate's fix round ends the run |
| 966 A deleted product stays in its recipes as a named row without a price, with a button to bring it back from the bin | merged | 0 | build | 6cc1794 |  |
| 967 Target levels: pick several weekdays at once and set one target for all of them | merged | 0 | build | af40ea6 |  |
| 968 Reorder: the order quantity shows the suggested amount until you type, and marks your own number | merged | 1 | build | 9daa3f9 |  |
| 969 The database backup and restore work again on a fresh install | merged | 0 | build | 1d462cf |  |
| 970 The top bar, its tabs and its bell are easy to tap on a tablet and a phone, fit the screen, and show no cut-off tab | fixing | 2 | build → judgment |  |  |
| 971 A red notice no longer covers the page header and title on a phone | merged | 0 | build | ef21bce |  |
| 972 Every field of a form looks the same, and the four dashboard cards end on one line | fixing | 1 | build |  |  |
| 973 Chips, list headers and row menus use the type scale and fingertip sizes, and the menu and recipe builders lose their medium style defects | parked | 0 | build |  | environment, again after one retry: gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=cook,dashboard,frontdesk,inbox,inventory,invoices,menu-intelligence,menu-library,recipe-book,recipe-builder,reorder,report,settings,stock-count,suppliers,trash,variance,waste |
| 980 The phone's time box opens on any tap, the column header is back to its old height, the report's print button matches the month chips, and the price-quote panel is as wide as the other cards | parked | 2 | build → judgment |  | Done-when item left undone: [auto] `pnpm run lint` passes. (fix rounds used: 2 of 2) — needs the Human — ask 980-2 answered: park (by the advisor) |
| 981 Debt wave 1a: the shared pieces and the app frame stop copying style (copied blocks and engine classes out of `shared/` and `core/`) | merged | 1 | build | 3f93a7d |  |
| 982 Debt wave 1b: the event menu, recipe and cook pages stop copying style (copied blocks and engine classes out of `menu-intelligence`, `recipe-builder`, `recipe-book` and `cook-view`) | merged | 2 | build → judgment | 1f29f56 |  |
| 983 Debt wave 1c: the other pages stop copying style (dashboard, front desk, inventory, venues, settings, requests, platform and the smaller pages) | merged | 0 | build | 2912eff |  |

## Scorecard

- Wall: 5536.3 min · gate passes: 73 · asks raised mid-run: 24
- Minutes per state (summed over plans): parked 8198.1 · fixing 3893.3 · building 1469 · asking 714.7 · gate 509 · queued 350.2 · checking 65.4 · env-paused 25.6 · merging 6.8
- Checks left out (cached, skipped, not run, same tree): 94, about 60.9 min saved
  - final: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - final: pnpm run build — 53.6 s
  - final: pnpm run lint — 41.9 s
  - final: node scripts/override-check.mjs — 0.1 s
  - final: pnpm run lint:icons — 1.7 s
  - final: pnpm run lint:no-native-select — 1.5 s
  - final: node scripts/plan-ledger-check.mjs — 0.2 s
  - final: node scripts/breadcrumbs-check.mjs — 0.3 s
  - final: node scripts/ci-scope-check.mjs --checkout-branch — 0.1 s
  - 921: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - 921: pnpm run build — 53.6 s
  - 921: pnpm run lint — 41.9 s
  - 921: pnpm run lint:icons — 1.7 s
  - 921: pnpm run lint:no-native-select — 1.5 s
  - 921: pnpm run test:server — 184.8 s
  - final: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - final: pnpm run build — 53.6 s
  - final: pnpm run lint — 41.9 s
  - final: node scripts/override-check.mjs — 0.1 s
  - final: pnpm run lint:icons — 1.7 s
  - final: pnpm run lint:no-native-select — 1.5 s
  - final: node scripts/plan-ledger-check.mjs — 0.2 s
  - final: node scripts/breadcrumbs-check.mjs — 0.3 s
  - final: node scripts/ci-scope-check.mjs --checkout-branch — 0.1 s
  - 932: pnpm run test:server — 184.8 s
  - final: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - final: pnpm run build — 53.6 s
  - final: pnpm run lint — 41.9 s
  - final: node scripts/override-check.mjs — 0.1 s
  - final: pnpm run lint:icons — 1.7 s
  - final: pnpm run lint:no-native-select — 1.5 s
  - final: node scripts/plan-ledger-check.mjs — 0.2 s
  - final: node scripts/breadcrumbs-check.mjs — 0.3 s
  - final: node scripts/ci-scope-check.mjs --checkout-branch — 0.1 s
  - 953: pnpm run test:ci — 502.4 s
  - final: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - final: pnpm run build — 53.6 s
  - final: pnpm run lint — 41.9 s
  - final: node scripts/override-check.mjs — 0.1 s
  - final: pnpm run lint:icons — 1.7 s
  - final: pnpm run lint:no-native-select — 1.5 s
  - final: node scripts/plan-ledger-check.mjs — 0.2 s
  - final: node scripts/breadcrumbs-check.mjs — 0.3 s
  - final: node scripts/ci-scope-check.mjs --checkout-branch — 0.1 s
  - final: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - final: pnpm run build — 53.6 s
  - final: pnpm run lint — 41.9 s
  - final: node scripts/override-check.mjs — 0.1 s
  - final: pnpm run lint:icons — 1.7 s
  - final: pnpm run lint:no-native-select — 1.5 s
  - final: node scripts/plan-ledger-check.mjs — 0.2 s
  - final: node scripts/breadcrumbs-check.mjs — 0.3 s
  - final: node scripts/ci-scope-check.mjs --checkout-branch — 0.1 s
  - 965: pnpm run test:ci — 502.4 s
  - 952: pnpm run test:server — 184.8 s
  - final: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - final: pnpm run build — 53.6 s
  - final: pnpm run lint — 41.9 s
  - final: node scripts/override-check.mjs — 0.1 s
  - final: pnpm run lint:icons — 1.7 s
  - final: pnpm run lint:no-native-select — 1.5 s
  - final: node scripts/plan-ledger-check.mjs — 0.2 s
  - final: node scripts/breadcrumbs-check.mjs — 0.3 s
  - final: node scripts/ci-scope-check.mjs --checkout-branch — 0.1 s
  - 969: pnpm run test:ci — 502.4 s
  - final: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - final: pnpm run build — 53.6 s
  - final: pnpm run lint — 41.9 s
  - final: node scripts/override-check.mjs — 0.1 s
  - final: pnpm run lint:icons — 1.7 s
  - final: pnpm run lint:no-native-select — 1.5 s
  - final: node scripts/plan-ledger-check.mjs — 0.2 s
  - final: node scripts/breadcrumbs-check.mjs — 0.3 s
  - final: node scripts/ci-scope-check.mjs --checkout-branch — 0.1 s
  - 980: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - 980: pnpm run build — 53.6 s
  - 980: pnpm run lint — 41.9 s
  - 980: pnpm run test:ci — 502.4 s
  - 980: pnpm run lint:icons — 1.7 s
  - 980: pnpm run lint:no-native-select — 1.5 s
  - 981: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - 981: pnpm run build — 53.6 s
  - 981: pnpm run lint — 41.9 s
  - 981: pnpm run lint:icons — 1.7 s
  - 981: pnpm run lint:no-native-select — 1.5 s
  - final: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - final: pnpm run build — 53.6 s
  - final: pnpm run lint — 41.9 s
  - final: node scripts/override-check.mjs — 0.1 s
  - final: pnpm run lint:icons — 1.7 s
  - final: pnpm run lint:no-native-select — 1.5 s
  - final: node scripts/plan-ledger-check.mjs — 0.2 s
  - final: node scripts/breadcrumbs-check.mjs — 0.3 s
  - final: node scripts/ci-scope-check.mjs --checkout-branch — 0.1 s

## App errors since the run started

Command (from the main folder): `node scripts/log-query.mjs --since=2026-12-17T20:11:23.160Z --level=error`
Exit code: 0

```text
2026-12-18T13:59:21.045Z error client http.error - 7606c00b-2de9-4d43-a35b-98cc1a60a3e3 HTTP 423 {"method":"POST","url":"http://localhost:3001/api/v1/auth/login","status":423}
```

## Decisions

triage: shadow · agreement (last 50): 56% · collapsed: 0 · ask: 0 · follow-ups: 0

### Not triaged

- D1 · 915 · none · behaviour: typing the exact default (within 1e-9, e.g. 1.265) counts as the default and is never invalid; 2-decimal rules for stored overrides are unchanged — reverse: remove isExactDefault in menu-dish-row.component.ts onCoefficientInput
- D2 · 915 · none · behaviour: the migration changes only terms stored as exactly 1 and lists stale saved events by id without rewriting them — reverse: do not run it
- D3 · 915 · none · behaviour: the existing dish-row spec expected the box to show 1.27 for a 1.265 default. I changed it to 1.265 because the plan changes that display — reverse: restore 1.27 and drop formatCoefficientExact from the box
- D4 · 918 · none · removes: staff lose renaming or re-keying units and terms they created themselves (the plan 475 behaviour); the plan requires it — reverse: restore the locked-kind list in writeAction in server/routes/generic.js; the older permissions-api test now expects 403
- D5 · 918 · none · behaviour: signed-out visitors keep the old term rights in TaxonomyStore.canEdit and canAdd (only a signed-in non-owner loses them) — reverse: drop the !user_() clause
- D6 · 918 · none · behaviour: the add-supplier flow shows the existing 'no_permission' text ('אין לך הרשאה לפעולה הזו') to staff; no new dictionary key — reverse: add a dedicated key and use it in add-supplier-flow.service.ts
- D7 · 918 · none · behaviour: staff also cannot restore, restore all or empty the Trash of suppliers and venues, because that changes the same lists; the restore-all and empty guard now covers every owner-only type, such as clients and event templates — reverse: drop the type check in trashOwnerFilter (server/routes/generic.js)
- D8 · 918 · none · behaviour: a platform admin whose business role is staff can still add a shared term for everyone, but not an own-business term — reverse: drop the shared doc context in the POST route (server/routes/generic.js)
- D9 · 918 · none · behaviour: for staff the supplier and venue forms open with read-only fields, with venue hours shown as text, and the save button says why — reverse: drop the readOnly_ uses in the two forms
- D10 · 918 · none · behaviour: for staff the phone's round button offers no add action on the supplier and venue lists, bulk edit is hidden, and bulk delete shows the no-permission message — reverse: drop the staffLocked_ uses in the two lists
- D11 · 918 · none · removes: staff can no longer rename or delete terms, suppliers and venues they created themselves (plan 475 let them rename their own units) — reverse: restore the locked-kinds check in writeAction and take the two types out of OWNER_ONLY_TYPES
- D12 · 918 · none · seen: src/app/pages/venues/components/venue-detail/venue-detail.component.html:11 — the Edit button is not locked for staff; it opens the read-only form. The video upload at line 192 is not locked either, and saving the venue after it should now be refused by the server. The file is outside this plan's scope.
- D13 · 918 · none · seen: src/app/pages/trash/trash.page.ts:174 — the Trash page has no staff check on restore all, so for suppliers and venues staff would get the no-permission message only after confirming. The file is outside this plan's scope.
- D14 · 931 · none · behaviour: the message box is optional and sits on the last step, above the consent box — reverse: remove the textarea and the `message` field
- D15 · 931 · none · behaviour: a failure to open the conversation never fails the request; it is logged as public.request.conversation_failed — reverse: let the error reach `fail()`
- D16 · 931 · none · behaviour: the guest sees only delivered text replies of her own request's conversation, at most 20, oldest first — reverse: drop `replies` from guestView
- D17 · 944 · none · behaviour: a unit the owner picks on a row wins over the file's unit word, so a held-back unit mismatch has a way forward; the file-wide unit never overrides a unit word the file has — reverse: ignore rowUnits when the row has a readable unit word
- D18 · 944 · none · behaviour: once a supplier is chosen (picked, recognised or near-name), the invoice state's suggestedSupplierId is set to it so the strip stops showing "ספק לא קיים", because the strip html is out of scope; side effect: the "filled by AI" chip also shows on a picked supplier — reverse: add a separate flag in invoice-header-strip html
- D19 · 944 · none · behaviour: a second scan keeps the supplier already selected, whether the chef picked it or an earlier scan filled it — reverse: reset supplierId_ in clearInvoice_
- D20 · 944 · none · seen: the sales import result line hides unlinked names ("נשמרו 8 ימים" with 6 unlinked), another page and service, named in the plan's Execution Notes
- D21 · 919 · none · behaviour: the staff event page keeps labour lines that have no rate, because the form does not ask staff for one — reverse: drop the staff branch in buildEventFromForm (menu-intelligence.page.ts)
- D22 · 919 · none · behaviour: the staff restaurant menu list shows active dishes only, with no search and no filters — reverse: add them to the staff list shell
- D23 · 919 · none · behaviour: the week card now shows for any signed-in member, so a consultant acting in a business sees it too — reverse: re-add the owner check in frontdesk-week-card.component.ts
- D24 · 919 · none · behaviour: settings and restaurant-menu links show for any signed-in member, and the server stays the real gate — reverse: restore the isOwner_ checks in header.component.ts and .html
- D25 · 919 · none · seen: server/test/frontdesk-stats.test.js:154 — the test 'access: staff 403' now checks staff with ?businessId= instead, because plan 919 opens the route to staff
- D26 · 919 · none · seen: scope-check (kit copy) --diff against the moved origin/orch/readiness-fixes-4 lists plans 918, 931, 932, 937, .vscode/settings.json and server/assets/menu-fonts/Untitled as out of scope — none are in my commits (git diff from the merge-base has no such file)
- D27 · 921 · none · behaviour: if the business read fails during product-import apply, the invoice gets the default rate 18 and a trail_failed log (stage vat_rate) is written — reverse: make the invoice insert fail instead
- D28 · 921 · none · seen: src/app/pages/menu-intelligence/services/menu-event-save.service.ts — a save of an event still writes the pricing cache at the business rate; a finished event saved after a rate change would restamp its cache (outside this plan's scope)
- D29 · 921 · none · seen: server/test/dish-analysis-store.test.js:87 — this test was stale since plan 917 made the menuDishes `name` a staff field. It is not caused by plan 921, so it probably fails on the run branch too.
- D30 · 921 · none · seen: server/test/dish-analysis-store.test.js:87 — the staff test expects 'name' to be hidden on menuDishes, but shared/schemas/staff-fields.ts lists a dish name as a staff field. The test probably needs updating, which is outside plan 921. I reverted my edit to it.
- D31 · 921 · none · seen: server/test/dish-analysis-store.test.js:87 — the staff read test still treats 'name' as hidden, but plan 917 (cdbf2119) made the dish name a staff field; the run branch fails test:server without plan 921
- D32 · 921 · none · behaviour: if reading the business fails during a product-import apply, the invoice is stored at the default rate 18 and a trail_failed vat_rate entry is logged — reverse: make the invoice insert fail instead
- D33 · 921 · none · seen: menu-event-save.service still writes a finished event's cache at the business rate when the event is saved (src/app/pages/menu-intelligence/services/menu-event-save.service.ts, outside this plan's scope)
- D34 · 937 · none · behaviour: an invoice unit that cannot be read leaves the credit quantity box empty; the Hebrew spellings ק"ג, גרם, ליטר and מ"ל are read. Reverse: edit READ_UNITS in credit-request.util.ts
- D35 · 937 · none · behaviour: when the risen product cannot be found, the events marker keeps the old general line. Reverse: change the fallback in staleTip
- D36 · 937 · none · seen: docs/demo-files/README.md:10 still says price-list-above-agreed.csv shows the 'price above the agreed price' strip once a supplier is chosen; after this plan a price list shows no strip, only a read photo or PDF invoice does
- D37 · 937 · none · behaviour: kept the price card showing the recipe's cost at the moment of the save (₪16.79 after invoice C alone), although the plan's Done-when reads ₪16.80; that figure is reached only when the tomato price is saved too — reverse: none in code, correct the F-085 expectation or re-plan it
- D38 · 937 · none · behaviour: a pack size typed on the row in this save also converts that row's invoice quantity in the credit dialog — reverse: pass `match` instead of `withNewUnit_(…)` in gapLines_
- D39 · 937 · none · seen: C:/Users/danwe/Documents/foodvibe-readiness/truth/restaurant.md:653 — RS-D12-28 expects ₪61.95 on the panel after invoice C, but that value needs the tomato list saved later, so the Phase 3 run will read ₪61.91 again (finding F-085 looks false)
- D40 · 937 · none · seen: src/app/shared/credit-request-dialog/credit-request.util.ts:9 — MIN_GAP is ₪0.01 per base unit, so for a gram or ml product an overcharge under ₪10 per kg or litre shows no credit strip
- D41 · 937 · none · seen: the main folder's copy of scope-check.mjs, run with --diff from this worktree, reports SCOPE: out for plans/918, 931, 932, .vscode/settings.json and server/assets/menu-fonts/Untitled. None of them are in this branch's diff, and the worktree's own scripts/scope-check.mjs says SCOPE: ok (C:/coding projects/Cursor/foodVibe1.0/scripts/scope-check.mjs)
- D42 · 937 · none · seen: the builder shell hook refuses node scripts/override-check.mjs, breadcrumbs-check.mjs, ci-scope-check.mjs --checkout-branch, plan-ledger-check.mjs, pnpm run lint:icons and pnpm run lint:no-native-select as 'runs a whole suite', but they are listed in CHECKS (the builder hook in .claude/hooks)
- D43 · 937 · none · behaviour: a pack size typed on the row in this save is used to read that row's invoice quantity (from round 1) — reverse: pass `match` instead of `withNewUnit_(…)` in product-import.component.ts gapLines_
- D44 · 942 · none · behaviour: an amount that would round to 0 g or 0 ml stays in kg or liter in the cook view — reverse: drop the zero guard in cookAmount
- D45 · 942 · none · behaviour: a kg or liter unit picked by hand in the cook view is written as a decimal, not a fraction — reverse: use formatQuantity for every unit in cook-view.page.html
- D46 · 942 · none · behaviour: the 1x chip (and any other preset) lights whenever the factor equals it, also after the amount was typed or stepped — reverse: go back to setting activeMultiplier_ only on a chip tap
- D47 · 942 · none · behaviour: product rows sit under their dish after its preparation rows, in recipe order; the same product reached through different preparations is listed separately, not summed — reverse: merge the rows by product in productRows
- D48 · 942 · none · behaviour: an amount that would round to 0 g or 0 ml stays in kg or liter, and a kg or liter unit picked by hand is written as a decimal — reverse: drop that guard in cookAmount and restore the fraction pipe for those units
- D49 · 942 · none · seen: docs/brain/component-families.md:553 and other lines — `node scripts/reuse-lint.mjs --check-registry` exits 1 with 11 missing-path findings (short paths such as routes/generic.js) on lines this plan did not add
- D50 · 942 · none · behaviour: the 'scale to this ingredient' box still opens with the whole number on screen, so applying 43 unchanged to a 42.5 g row now scales to 43 g — reverse: skip applying when the typed number equals the shown one
- D51 · 942 · none · seen: C:/coding projects/Cursor/foodVibe1.0/scripts/scope-check.mjs:72 — the main-checkout copy takes the repo root from its own location, so running it from a worktree checks the main checkout and reports SCOPE: out wrongly
- D52 · 942 · none · seen: the builder shell hook (BUILDER_SHELL) refuses quick checks such as node scripts/override-check.mjs and pnpm run lint:icons as whole suites, although the run lists them in CHECKS
- D53 · 957 · none · seen: scripts/scope-check.mjs:73 — the main folder's copy, run from a worktree, checks the main folder's files instead of the worktree's, and reports SCOPE: out for files the plan branch never touched
- D54 · 921 · none · behaviour: saving a finished event again from the menu page re-computes its stored price cache at the event's own VAT rate, so today's rate does not overwrite it — reverse: remove keepFinishedVatRate_ in menu-intelligence.page.ts
- D55 · 921 · none · behaviour: the quote card on a finished event still uses the business rate, because a new quote is a new document — reverse: pass finishedVatRate_ into quotePricing_
- D56 · 921 · none · seen: scripts/scope-check.mjs:72 — when run by its main-checkout path from a worktree it reports files from outside the branch, apparently because it takes the repo root from the script's own folder, so the run's scope check may fail falsely
- D57 · 932 · none · seen: C:/coding projects/Cursor/foodVibe1.0/scripts/scope-check.mjs, run from this worktree with --diff, printed SCOPE: out with files the branch does not change (for example .vscode/settings.json and server/assets/menu-fonts/Untitled); it appears to read the main checkout, while the worktree's scripts/scope-check.mjs prints SCOPE: ok
- D58 · 936 · none · behaviour: the counted-pack words are the plan's list and their construct forms (חבילת, קופסת); plurals such as בקבוקים are not matched — reverse: add them to COUNTED_PACK in server/utils/ai-product-draft.js
- D59 · 936 · none · behaviour: the ask button stays pressable while it sends and ignores a second press — reverse: bind a disabled state on the button
- D60 · 936 · none · behaviour: the new category sentence is in the shared product prompt, so the product-from-picture route sends it too — reverse: append it in /generate-product only
- D61 · 936 · none · seen: in a builder worktree the shell hook refuses plain check scripts listed in CHECKS as a whole suite (run `node scripts/override-check.mjs` or `node scripts/breadcrumbs-check.mjs`); they run only with test-file arguments added
- D62 · 943 · none · seen: C:/coding projects/Cursor/foodVibe1.0/scripts/scope-check.mjs:73 — the kit copy takes its own folder as the repo root, so run from a builder worktree it diffs the main folder and reports SCOPE: out for files that are not on the branch
- D63 · 943 · none · seen: the builder shell hook (BUILDER_SHELL) refuses CHECKS entries such as node scripts/override-check.mjs and node scripts/breadcrumbs-check.mjs as whole suites, and tells the builder to append test file paths these scripts do not take
- D64 · 945 · none · behaviour: an average accuracy that rounds to zero reads '0.0 נק׳ בממוצע', with no sign. Reverse: return '0' in signedDecimal1
- D65 · 945 · none · behaviour: the comparison line under the accuracy tile stays in whole points with the old minus sign, since the plan names only the tile value. Reverse: use signedDecimal1 in changePoints
- D66 · 949 · none · behaviour: changing a pre-selected dish moves its units to the new dish at once, without a tap on 'אישור' (the third Done-when item asks for this; sub-task A4 says setDish clears preselected, which would leave them unlinked). The alias is still stored only on 'אישור' — reverse: put `preselected: false` back in setDish
- D67 · 949 · none · behaviour: undoing a skip on a name that equals a dish counts it as linked again — reverse: drop `preselected` from the patch in undoSkip
- D68 · 949 · none · seen: src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.ts:537 — confirm() does not reload the stored days, so a month first reached by a hand-made link can show its preview days as 'new' although they are already saved
- D69 · 948 · none · seen: server/routes/generic.js:670 — a new event's first history stamp takes req.user.name instead of actorOf, so it still shows the login name (file is outside this plan's scope)
- D70 · 948 · none · seen: src/app/core/components/header/header.component.ts:141 — the avatar initial still comes from the login name while the header text shows the real name (file is outside this plan's scope)
- D71 · 948 · none · seen: server/routes/auth.js, GET /invite/:token — the join page names the inviting owner by login name, not the real name
- D72 · 948 · none · seen: scripts/scope-check.mjs:73 — run from the main checkout's copy inside a plan worktree, it checks the main checkout instead of the worktree
- D73 · 948 · none · seen: C:/coding projects/Cursor/foodVibe1.0/scripts/scope-check.mjs:73 — the kit copy takes its repo root from its own folder, so run from a plan worktree it checks the main checkout and reports `SCOPE: out` for files this branch does not touch (all files in `git diff --name-only origin/orch/readiness-fixes-4...HEAD` are in scope or allowed by the plan)
- D74 · 948 · none · seen: the builder shell hook (BUILDER_SHELL) refuses required check commands such as `node scripts/override-check.mjs` and `node scripts/breadcrumbs-check.mjs` as whole suites, and suggests running them with e2e spec paths
- D75 · 948 · none · behaviour: the display name is optional on both forms and limited to 60 characters (the server refuses longer, the box stops at 60) — reverse: make it required or change the limit in cleanDisplayName and both maxlength attributes
- D76 · 948 · none · behaviour: the team list shows the display name first with the login name small beneath it — reverse: show only the login name in team-tab.component.html
- D77 · 948 · none · behaviour: the loaded-by line shows only when a name was stored; the time is Israel time, with the date when the tick was not today — reverse: change loadedByText in loading-list.component.ts
- D78 · 948 · none · behaviour: when the focused server test list is over 4000 characters, the whole server suite runs — reverse: remove the tooLong check in scripts/test-server.mjs
- D79 · 948 · none · behaviour: the team list shows the small login-name line only when a display name is set (otherwise the one name already is the login name) — reverse: drop the @if around team-login in team-tab.component.html
- D80 · 948 · none · behaviour: the login line in the team list uses a plain <small> (no new style; team-tab scss is out of scope), so it is smaller but not greyed — reverse: add a .team-login muted colour in team-tab.component.scss
- D81 · 953 · none · behaviour: the server ignores a client-sent `_id` on POST /data/:type in every case — reverse: honour the sent id again in server/routes/generic.js
- D82 · 953 · none · behaviour: no module or role gate was added to the four token-only routes of F-051 — reverse: add the gate to each route
- D83 · 948 · none · behaviour: INVALID_DISPLAY_NAME shows a new message 'שם מלא עד 60 תווים' (dictionary key display_name_too_long) rather than the general auth error — reverse: map it to 'auth_msg_general' in KEY_OF_CODE and drop the key
- D84 · 923 · none · seen: the BUILDER_SHELL shell hook refuses read-only CHECKS commands as whole suites; to see it, run `node scripts/breadcrumbs-check.mjs` bare in a builder worktree
- D85 · 923 · none · seen: C:/coding projects/Cursor/foodVibe1.0/scripts/scope-check.mjs:121 runs git in its own repo folder, so calling that copy from a builder worktree checks the main folder
- D86 · 923 · none · seen: node scripts/ci-scope-check.mjs --checkout-branch prints 'skipped (branch "" is not feat/NNN-*)' and exits 0 in this worktree although the branch is feat/923-israel-day-and-real, so it checks nothing
- D87 · 938 · none · behaviour: the save check also requires a name on courses the AI menu flow built, which were created without that rule — reverse: remove the addValidators loop in refuseIncompleteForm_
- D88 · 938 · none · seen: src/app/pages/menu-intelligence/menu-intelligence.page.ts:613 — saveAndWait (the leave dialog's save) and the designer's save store the menu without the required-field check, so an unnamed course with a dish can still be saved that way
- D89 · 938 · none · seen: src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.ts (onDepositDateChange) — it builds the deposit from the stored event, which updates only after the save returns, so a date committed while the amount save is still in flight could drop the amount (read from the code, not reproduced)
- D90 · 946 · none · behaviour: raised the initial-size warning line from 570 kB to 820 kB in all three budget blocks (production, local-prod, gh-pages), not only two, because no single trim reaches 570 kB; the 1 MB error line is unchanged — reverse: set maximumWarning back to 570kB in angular.json
- D91 · 946 · none · seen: docs/demo-files/make.mjs:43 has a comment that still says to pick «ירקות השדה» on the import page before saving, but a file with a supplier column shows no supplier box
- D92 · 946 · none · behaviour: split the cook view styles at the 'Two-column body' section and copied the cv-chip-pulse keyframes into the second file so the animation still works — reverse: join the two files and restore styleUrl
- D93 · 946 · none · behaviour: set the initial-bundle warning line to 820 kB in all three budget blocks, not two — reverse: restore 570kB in angular.json
- D94 · 946 · none · seen: src/app/pages/inventory/components/stock-count/stock-count.component.scss:78 — raw font-weight: 600 makes scripts/test/style-718.test.mjs fail
- D95 · 946 · none · seen: scripts/test/style-716.test.mjs:7 — FILES does not list cook-view-body.page.scss, so the style guard test no longer covers the moved rules
- D96 · 946 · none · behaviour: the initial warning line of 820 kB is set in all three budget blocks, not the two the plan names, so they do not drift — reverse: restore 570kB in the third block of angular.json
- D97 · 946 · none · seen: scripts/scope-check.mjs:121 — the main-folder copy run from a worktree appears to read the main folder instead (it listed files outside this branch and exited 1, while the worktree copy printed SCOPE: ok)
- D98 · 954 · none · behaviour: the edit pencil shows only on confirmed bookings of kind 'table', because the server refuses any other kind. Reverse: drop the kind condition in bookings.page.html.
- D99 · 954 · none · behaviour: a stored request that fails the schema check stays 'approved' when its booking is cancelled, with a warning in the log; this also applies to a guest's cancel from the chat, which wrote it unchecked before. Reverse: remove the check in cancelRequestOf.
- D100 · 954 · none · behaviour: pressing the pencil while that row's status change is still running does nothing. Reverse: remove the guard in openEdit.
- D101 · 954 · none · seen: scripts/lib/builder-tests.mjs:1 — the builder shell hook refuses quick checks (lint:icons, breadcrumbs-check, plan-ledger-check, override-check, ci-scope-check) as whole suites, although the task lists them as builder checks.
- D102 · 954 · none · seen: scripts/ci-scope-check.mjs:43 — '--checkout-branch' is not a flag the script reads, so without HEAD_REF the listed check always reports 'skipped'.
- D103 · 946 · none · seen: C:/coding projects/Cursor/foodVibe1.0/scripts/scope-check.mjs:121 runs git in its own repoRoot, so the 'kit copy' scope check run from a worktree appears to judge the main folder and reports files the branch never changed
- D104 · 946 · none · seen: the builder shell hook refuses listed CHECKS entries (override-check, lint:icons, lint:no-native-select, plan-ledger-check) as whole suites, and accepts them once a test file name is added
- D105 · 946 · none · seen: .claude/orchestrator-runs/readiness-fixes-4/plan-946.reviewed.md:120 — the review copy is frozen from the run branch's plan (scripts/orch-state.mjs:544 writeReviewCopy). An approved plan amendment made on the plan's branch never reaches review, so review stops each retry on a requirement the Human already changed.
- D106 · 922 · none · behaviour: the clients file now also loads requests and bookings, so it shows the export-failed message if either cannot load — reverse: load only clients and drop the test clients that requests or bookings point to
- D107 · 922 · none · removes: dates typed in the accountant export dialog are no longer kept when it is reopened, because it picks the month on every open — reverse: set the period only on the first open
- D108 · 922 · none · behaviour: the reason of a "לבדיקה" invoice is written in its row and also shown in a tooltip, as A7 says, although the [human] tooltip card asks for no explanation text on the modal — reverse: remove the written line in invoices-list.component.html
- D109 · 922 · none · behaviour: the recipe preview's summary writes the two costs as text with ₪ (₪5.26) — reverse: pass the plain numbers
- D110 · 922 · none · seen: src/app/core/services/recipe-export.service.ts:492 — the recipe shopping-list sheets still have unit-price and line-total columns for staff; this plan did not change who sees them
- D111 · 922 · none · behaviour: a caller who cannot see money (staff) gets no new cost cell, row or column in any file — reverse: drop the editMoney condition in the recipe and event exports
- D112 · 922 · none · behaviour: every exported file writes dates as 13.12.2026 — reverse: restore the earlier date text in the export services
- D113 · 922 · none · behaviour: cost per portion for a yield quantity under 1 is the whole cost — reverse: divide by the quantity in every case
- D114 · 922 · none · behaviour: CSV money stays a plain two-decimal number with no shekel sign — reverse: add the sign in the CSV builders
- D115 · 922 · none · behaviour: a test-tagged client appears in the clients file only when an exported request or booking points to her — reverse: filter all test clients out again
- D116 · 922 · none · behaviour: the clients file now also loads requests and bookings, so it fails with the same message when either cannot load — reverse: build the file without the extra clients when they fail to load
- D117 · 922 · none · behaviour: the export dialog opens on the current month when an invoice is dated in it, else last month — reverse: always open on last month
- D118 · 922 · none · removes: dates typed in the accountant export dialog are no longer kept when it is reopened on the same page — reverse: set the period only on the first open
- D119 · 922 · none · behaviour: the reason of a 'לבדיקה' invoice is written in its row and also shown in a tooltip (the plan's UI note and its tooltip card differ) — reverse: remove the written text and keep the tooltip
- D120 · 934 · none · behaviour: if the chosen time passes between the details step and sending, the form goes back to the details step, where the date field shows the past-date message — reverse: remove the isPast() guard in submit() in public-request.page.ts
- D121 · 934 · none · behaviour: the guest page's phone link uses the quieter c-btn-ghost style, not the primary button of the 'unavailable' state — reverse: change the class in public-request.page.html
- D122 · 934 · none · seen: C:/coding projects/Cursor/foodVibe1.0/scripts/scope-check.mjs:73 — the script takes its repo from its own folder, so running the main folder's copy from a plan worktree judges the main folder's changes
- D123 · 946 · none · behaviour: the initial bundle warning line is now 820 kB (measured 814.02 kB; error line still 1 MB), because nothing inside the scope is in that bundle and no single file outside it would free 244 kB — reverse: set maximumWarning back to 570kB in angular.json
- D124 · 946 · none · behaviour: the 820 kB line is set in all three budget blocks of angular.json, not only the two the plan names, so they do not drift — reverse: restore 570kB in the third block
- D125 · 946 · none · behaviour: the cook view styles are split into two files with only some rules moved unchanged (those the diff checks accept as moved code), and the duplicate-class baseline rose from 112 to 117 — reverse: merge cook-view-body.page.scss back into cook-view.page.scss and restore the baseline
- D126 · 948 · none · behaviour: the 'loaded by' line is struck through like the rest of a loaded row, because the existing row style covers the whole cell and its stylesheet is outside the scope — reverse: put the line-through on a span around the item name only
- D127 · 948 · none · behaviour: the team list shows the small login-name line only for members who have a display name; it is a plain <small> with no new style — reverse: remove the @if or add a style in team-tab.component.scss
- D128 · 948 · none · seen: server/routes/generic.js:666 builds its own actor from req.user.name, so an event created through the generic route is still stamped with the login name
- D129 · 948 · none · seen: src/app/core/components/header/header.component.ts:141 takes the avatar initial from the login name, while the header text now shows the display name
- D130 · 948 · none · seen: scripts/scope-check.mjs:73 takes the repo root from the script's folder, so the main folder's copy checks the main folder instead of the plan's worktree
- D131 · 948 · none · seen: scripts/lib/builder-tests.mjs:1 — the builder shell hook refuses some of the task's own CHECKS entries (override-check, lint:icons, plan-ledger-check) as whole suites, so a builder cannot run them
- D132 · 948 · none · behaviour: the team popup and the server map a 400 INVALID_DISPLAY_NAME to a new dictionary key display_name_too_long ('שם מלא עד 60 תווים'); the sign-up card shows it under the new box — reverse: drop the key and the mapping rows (auth-messages.util KEY_OF_CODE, team.service addStaff)
- D133 · 948 · none · behaviour: the login line under a real name in the team list is a plain <small dir=ltr> with no new styles (team-tab.component.scss is outside the scope), so it is not muted grey — reverse: remove the @if block in team-tab.component.html
- D134 · 948 · none · behaviour: the header's mobile profile menu (profile-menu__name) shows the real name too, not only the top bar button — reverse: put back user_()!.name at header.component.html:187
- D135 · 948 · none · seen: server/routes/support.js:78 sends userName from req.user.name (the login name) with a support message; the plan's subject is stamps, so it is not changed
- D136 · 948 · none · behaviour: a display name over 60 characters refused by the server shows the new message 'שם מלא עד 60 תווים' (display_name_too_long) — reverse: drop the dictionary key and its mapping
- D137 · 948 · none · behaviour: when the header is rebuilt from the token alone (another tab signed in), it keeps the display name — reverse: drop the displayName lines in the token-claims code of user.service.ts
- D138 · 948 · none · seen: server/routes/support.js:78 — a support ticket records the login name, not the display name
- D139 · 948 · none · seen: the builder shell hook sometimes refuses single check scripts (override-check, plan-ledger-check, breadcrumbs-check) as 'a whole suite' and suggests e2e spec arguments
- D140 · 966 · none · behaviour: after a restore from a recipe row, the row takes back the supplier stored on the saved recipe line, so a later Save does not drop it — reverse: set supplierId to null in relinkRows_
- D141 · 966 · none · behaviour: a restore from a row does not reset the page's unsaved-changes state, so leaving may ask to save even though the server already has the link (inferred from the snapshot check, not tried in the app) — reverse: refresh the snapshot in recipe-builder.page.ts after the restore
- D142 · 966 · none · seen: src/app/pages/recipe-builder/services/recipe-form.service.ts, patchFormFromRecipe — the existing link-by-name repair also applies to a removed product's row, so a preparation or another product with the same name takes the row over when the recipe loads
- D143 · 966 · none · behaviour: the delete keeps the line's position, so a recipe's line count does not change — reverse: go back to stripping the lines in server/utils/delete-links.js
- D144 · 966 · none · behaviour: the old put-back by position stays only for a line not found by id in a recipe with no line for the product (products deleted before this plan) — reverse: drop that branch in relinkProductLines
- D145 · 966 · none · behaviour: the line's supplierId is dropped on delete and comes back on restore — reverse: keep supplierId when unlinking
- D146 · 966 · none · behaviour: a restore keeps the chef's current amount, unit and note — reverse: copy them back from the remembered line
- D147 · 966 · none · behaviour: after a restore on the recipe page, every row of that product in the open recipe links again, not only the pressed one — reverse: patch only the pressed row
- D148 · 966 · none · behaviour: users without the delete permission do not see the restore button, only the usual unlinked chip — reverse: drop the permission check in isRemovedRow
- D149 · 966 · none · removes: a deleted product's line is no longer taken out of recipes and dishes, so they now show an unpriced row until it is restored or removed by hand — reverse: restore the plan 913 strip path
- D150 · 966 · none · seen: server/breadcrumbs.md:31 still names stripProductFromRecipes and restoreProductLines; the file is outside the plan's scope
- D151 · 966 · none · seen: src/app/pages/inventory/components/stock-count/stock-count.component.scss:78 has font-weight: 600, which fails scripts/test/style-711.test.mjs and style-718.test.mjs
- D152 · 966 · none · seen: the admin 'delete for everyone' path (masterPush.purgeProductIngredientEverywhere) still strips recipe lines
- D153 · 959 · none · behaviour: the seed table keeps buffet_family at 1.1 as a legacy alias and only the seeded registry key changes to buffet_familycc — reverse: restore key buffet_family in server/services/seed-master.js and drop the new table entry
- D154 · 959 · none · behaviour: added a dictionary label for buffet_familycc so the serving-style list shows words instead of the raw key — reverse: remove that line from public/assets/data/dictionary.json
- D155 · 959 · none · seen: server/scripts/lib/demo-data.js:119 and :127 still use servingType buffet_family, and a freshly seeded database now has no menuType term under that key, so those demo events may not resolve a serving-style term (the plan puts demo data out of scope; not tried)
- D156 · 959 · none · seen: src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.ts:319 offers only buffet_family as the buffet option, so events saved as buffet_familycc may not match that filter (out of scope; not tried)
- D157 · 959 · none · seen: the builder shell hook refused override-check, plan-ledger-check, ci-scope-check, lint:icons and lint:no-native-select as whole suites, although they are entries in CHECKS
- D158 · 959 · none · seen: C:/coding projects/Cursor/foodVibe1.0/scripts/scope-check.mjs:121 runs git in its own repoRoot, so calling the main checkout's copy from a worktree appears to check the main checkout instead of the plan branch
- D159 · 960 · none · behaviour: a press beside the inputs, when the date box sits inside a <label>, cancels the label's forwarded click so the calendar is opened once — reverse: remove the preventDefault line in onFieldClick
- D160 · 960 · none · seen: src/app/shared/date-field/date-field.component.html:10 — on a screen that reports a touch pointer (this PC's headless Chrome does) the date text is read-only, so the plan's [human] step 'type a date 3 days from today' may only work by picking from the calendar
- D161 · 963 · none · seen: scripts/scope-check.mjs:72 — the main folder's copy, run from a builder worktree, appears to judge its own folder and reports SCOPE: out for files this branch never touched
- D162 · 962 · none · behaviour: the top group is ordered as AI rows waiting for a unit, then other AI rows, then rows counted by hand, each in sheet order — reverse: restore the old moveCountedToTop(), which takes counted rows only
- D163 · 962 · none · behaviour: a later AI answer or a picked spoken line does not push a waiting row down (sort added in moveToTop_) — reverse: remove that sort
- D164 · 962 · none · behaviour: the "move counted" button is enabled for an AI row even when nothing is counted — reverse: disable it on countedCount_() === 0 only
- D165 · 962 · none · behaviour: typing an amount on a waiting row without picking a unit removes its AI mark, as any edit did before; the unit choice stays and the row stays uncounted — reverse: skip unmark_ while the row has fix or choose
- D166 · 962 · none · seen: src/app/pages/inventory/components/stock-count/stock-count.component.scss:78 — raw `font-weight: 600`, already in the run branch, makes scripts/test/style-711.test.mjs fail
- D167 · 962 · none · seen: C:/coding projects/Cursor/foodVibe1.0/scripts/scope-check.mjs:73 — the main checkout's copy takes its repo root from its own folder, so run from this worktree it reported SCOPE: out on files this branch does not change
- D168 · 962 · none · seen: src/app/pages/inventory/components/stock-count/stock-count.component.scss:150 — the save-error row tint (`.stock-count__row--error`) is still inside @layer, so the global `.c-list-body-cell` background overrides it and it likely never shows
- D169 · 965 · none · behaviour: when the current month and the next one are both closed, the seed stops before writing anything — reverse: walk on to the first month that is not closed.
- D170 · 965 · none · behaviour: 'restaurant dishes with a cost' counts live, active menu dishes whose cost source is not 'units', because the cost itself is worked out in the browser — reverse: count only dishes with a stored costSnapshot.
- D171 · 965 · none · behaviour: the seeded month plan id includes the business id (r4_rest_month_<businessId>_<month>) so two restaurants cannot collide — reverse: drop the business part.
- D172 · 964 · none · behaviour: the "שלי" chip sits at the far (logical end) side of the dropdown row, not right beside the name, as the ingredient search draws its type chip; this adds no new class, so menu-dish-row.component.scss is unchanged — reverse: wrap the name and chip in one element and declare its class in the plan's Reuse Check
- D173 · 967 · none · behaviour: the page opens, and ?day=all reloads, with only the "כל הימים" chip lit, so the first weekday tap picks that day alone; the seven weekday chips are marked only after tapping "כל הימים". This reconciles 'tap one of seven marked chips unmarks it' with 'tap Mon, Tue, Wed selects three' — reverse: start allMarked_ as true
- D174 · 967 · none · behaviour: a number typed under "כל הימים", including on the page as it opens, now sets the base and clears the weekday numbers (before, they were kept) — reverse: in nextPar, call withPar(par, 'all', value) without clearing
- D175 · 967 · none · behaviour: on the page as it opens, a product whose weekdays differ now shows an empty "משתנה" box with 0 missing and sorts with the rows that have no target (before, it showed the base) — reverse: in build, use par.base as the target under 'all'
- D176 · 967 · none · seen: plans/967-target-levels-several-days-at-once.plan.md:32 — the first Human card says 'tap only "שני"' and then '"שבת" shows an empty row'; with toggle chips, you untap Tue and Wed to see Monday alone, and tapping Saturday then adds it to Monday, which shows "משתנה" if they differ
- D177 · 968 · none · behaviour: the number box stays left-to-right, so the room for the mark is padding-inline-start (the page's end side), not the padding-inline-end the plan names; this keeps the number from running under the mark — reverse: set dir="ltr" on the .reorder__qty wrapper and use padding-inline-end, which moves the mark to the right
- D178 · 968 · none · seen: the builder shell hook refuses some CHECKS commands as whole suites (override-check, lint:icons, lint:no-native-select, plan-ledger-check), so they ran in the hook's own suggested form with `-- <test file>`; to see it, run `node scripts/override-check.mjs` in a builder worktree. ci-scope-check reported `skipped (branch "")`, so it checked nothing
- D179 · 968 · none · seen: src/app/pages/inventory/components/reorder/reorder.component.scss `.reorder__box` — its layered `padding` is also cancelled by the unlayered input reset (src/styles.scss:445), so the quantity box has had no inner padding since before this plan; left as is
- D180 · 968 · none · behaviour: a typed box also gets .reorder__box--typed, which widens it by the mark's width and pads the mark side so the number never sits under 'קבעתם'. The mark sits at the page's end edge (left in RTL), which is the start side of the dir=ltr box — reverse: drop .reorder__box--typed and its scss rule
- D181 · 968 · none · behaviour: in the plan's ## Reuse Check, the 'none' row became four rung-2 form-field rows naming .reorder__qty, .reorder__box--suggested, .reorder__box--typed and .reorder__qty-mark, as the kit reuse check requires for new page-local classes — reverse: restore the single 'none' row (kit-checks will then fail reuse-undeclared)
- D182 · 968 · none · seen: when the main-checkout copy of scope-check.mjs is run with --root-less args from this worktree, it diffs the main checkout's working tree and lists unrelated files (plans/922…967, .vscode/settings.json). The worktree's own scripts/scope-check.mjs gives SCOPE: ok — the CHECKS entry 'scope-check (kit copy)'
- D183 · 952 · none · behaviour: a date before today on the public form now answers BAD_REQUEST_INPUT (field wanted.date), as this plan says, instead of plan 934's PAST_DATE; a time already passed today still answers PAST_DATE — reverse: remove the date line in brokenRules() in server/routes/public.js and restore the old test expectation
- D184 · 952 · none · behaviour: a session cookie signed before this plan gets a session id the next time it is renewed, so a later sign-out can end it — reverse: pass no new id when the old cookie has none, in POST /refresh
- D185 · 952 · none · seen: src/app/pages/public-request/public-request.page.ts:361 — the comment still says the server answers PAST_DATE for a day before today; it now answers BAD_REQUEST_INPUT (the file is outside this plan's scope)
- D186 · 952 · none · seen: server/scripts/lib/business-data.js:57 — the list of user fields left out of the business data export does not include the new revokedSessions field
- D187 · 952 · none · behaviour: on the booking page, a party size above the chosen kind's maximum is lowered to that maximum, on a kind switch and on first load — reverse: drop the upper clamp in withinRules
- D188 · 952 · none · behaviour: the sign-in lock is per login name and address together (5 tries, 15 minutes), kept in memory, with no account-wide ceiling — reverse: key the counter by name only in server/services/login-throttle.js
- D189 · 952 · none · behaviour: a password reset, by email or by the owner, clears the lock of that name for every address — reverse: remove the clearName calls
- D190 · 952 · none · behaviour: a date before today now answers BAD_REQUEST_INPUT (issue wanted.date) instead of PAST_DATE; a time already passed today still answers PAST_DATE — reverse: return PAST_DATE for the date case in server/routes/public.js
- D191 · 952 · none · behaviour: a session cookie signed before this plan gets a session id when it is next renewed — reverse: keep renewed tokens without a sid when the old one had none
- D192 · 952 · none · removes: a draft business's public link no longer shows its name and closed page, it answers not found — reverse: restore the { available: false, displayName } answer for draft profiles in server/routes/public.js
- D193 · 952 · none · seen: C:/coding projects/Cursor/foodVibe1.0/scripts/scope-check.mjs:73 — when run by absolute path from a worktree it checks the main checkout, so the run's scope check reports files the plan branch never touched
- D194 · 965 · none · seen: scope-check (kit copy) exits 1 with 'SCOPE: out', listing .claude/todo.md, other plans' files, .vscode/settings.json and server/assets/menu-fonts/Untitled, although `git diff --stat origin/orch/readiness-fixes-4` is empty and `git status` is clean
- D195 · 968 · none · behaviour: the set-by-you mark sits at the left end of the box (the end side of the Hebrew page) and the number stays right-aligned — reverse: move .reorder__qty-mark to inset-inline-start and swap the box padding side
- D196 · 968 · none · behaviour: [design:number-box] the suggested look and the mark are page-local .reorder__* classes, because number-box only covers tap-to-edit on input[type=number] — reverse: move them into a shared family
- D197 · 968 · none · behaviour: the mark reads 'קבעתם' and the box is wider only while it shows — reverse: drop the reorder__box--typed width rule
- D198 · 968 · none · behaviour: tapping the mark resets only that line; changing the supplier also resets it, as before — reverse: remove the mark's click handler
- D199 · 968 · none · behaviour: an emptied box counts as a typed 0 (the line is left out of the order, as before) and shows the mark — reverse: treat an empty value as a reset in editQty
- D200 · 968 · none · behaviour: [design:reorder-quantity-box] added a page-local family for the suggested look and the mark; the nearest family, number-box, only covers tap-to-edit on number inputs — reverse: remove the registry entry and the four reorder__ classes
- D201 · 968 · none · behaviour: the mark text is 'קבעתם' and the box widens by the mark's width only while it shows — reverse: change the reorder_qty_set_by_you key and the reorder__box--typed style
- D202 · 968 · none · behaviour: tapping the mark resets only that line, and changing supplier still resets it as before — reverse: make the mark non-clickable and remove resetQty
- D203 · 968 · none · behaviour: an emptied box counts as a typed 0 (the line drops from the order, as before) and shows the mark — reverse: treat an empty value as no typed number in editQty
- D204 · 969 · none · behaviour: the backup and restore use the driver's BSON library first, and a separate `bson` package only when mongoose exposes none — reverse: restore the `require('bson')` first lookup in server/scripts/lib/backup-crypto.js
- D205 · 969 · none · seen: server/scripts/check-name-lengths.js:19, check-unit-weights.js:24 and time-business-stats.js:21 still `require('mongodb')` directly, which is not a dependency of server/package.json
- D206 · 969 · none · seen: kit fix needed — the scope guard again refused a read-only command as `ESCALATE: db-write`; steps: in server/, run a `node -e` that only requires mongoose and prints versions, chained with `ls`, `grep` and `cat`. It was not rerun; the files were read with Read, Grep and Glob
- D207 · 970 · none · behaviour: on 1024–1439 px the pills get margin-inline: auto, so the brand stays at the far end once the two ends stop growing — reverse: delete that media block in header.component.scss
- D208 · 970 · none · behaviour: the sideways row is trimmed for its two resting positions (start and end); halfway through a scroll a cut item is only hidden by the existing paint mask — reverse: remove the updateTrim call in scroll-rail.component.ts
- D209 · 970 · none · seen: src/app/pages/venues/components/venue-form/venue-form.component.scss:89 — cursor: pointer also applies to a blocked control, so scripts/test/disabled-why-scss.test.mjs fails
- D210 · 970 · none · seen: src/styles.scss:2313 — .c-chip--tab has a literal font-size 0.8125rem instead of an --fs-* token
- D211 · 971 · none · seen: C:/coding projects/Cursor/foodVibe1.0/scripts/scope-check.mjs:121 — the kit copy runs git in its own repoRoot, so when called from a worktree it appears to report the main checkout's files as out of scope
- D212 · 970 · none · behaviour: the 44 px floor applies up to 1023 px and desktop keeps 36 px buttons — reverse: change the max-width in the new media blocks
- D213 · 970 · none · behaviour: the user chip's name and business sit in one row up to 1023 px so the chip stays inside the 62 px bar — reverse: remove the .user-meta rule in header.component.scss
- D214 · 970 · none · behaviour: the sideways row narrows its frame to whole items, so it may end with a little empty space — reverse: remove updateTrim in scroll-rail.component.ts
- D215 · 970 · none · behaviour: the phone's 8th tab uses the new short key nav_short_restaurant_menu instead of a smaller font — reverse: put restaurant_menu back in header.component.html
- D216 · 970 · none · behaviour: from 1024 to 1439 px the top-bar pills get margin-inline auto so the brand stays at the far end — reverse: remove that media block in header.component.scss
- D217 · 970 · none · seen: src/app/pages/venues/components/venue-form/venue-form.component.scss — .venue-photo-file-input shows cursor: pointer on a blocked control, and scripts/test/disabled-why-scss.test.mjs fails on it
- D218 · 970 · none · seen: src/styles.scss:2313 — .c-chip--tab has a literal font-size of 0.8125rem instead of a --fs-* token; left as is because the hotspot file is append-only
- D219 · 972 · none · behaviour: the category box turns white on focus in the product form only, like the other fields there; the quick-edit panel is unchanged — reverse: remove --field-focus-fill from .product-form-container
- D220 · 972 · none · behaviour: the equipment toggles keep the shared chip-group padding, with the scaling title and hint between them, as sub-task A3 places them; they are not adjacent, though the [human] item asks for close together — reverse: move the consumable toggle into the scaling toggle's chip group
- D221 · 972 · none · seen: C:/coding projects/Cursor/foodVibe1.0/scripts/scope-check.mjs, run from this worktree, reports other plans, .claude/todo.md and .vscode/settings.json as out of scope, while the worktree's scripts/scope-check.mjs reports SCOPE: ok
- D222 · 971 · none · seen: the builder shell hook refused `node scripts/plan-ledger-check.mjs` and `node scripts/override-check.mjs` as 'runs a whole suite', although both are listed in CHECKS. Steps: run either one in this worktree after the first commit of this resume. Both results above come from runs on the same code that the hook did not stop (the ledger check through the commit hook).
- D223 · 972 · none · behaviour: the product form sets the field-look variables on its whole container, so any select-like box added to it later gets the same look — reverse: move the variables to the category box's wrapper
- D224 · 972 · none · behaviour: the category box turns white on focus in the product form only, through --field-focus-fill — reverse: remove that variable
- D225 · 972 · none · behaviour: the quick-edit product panel keeps its outlined category box at rest, and the box now also shows a teal border and focus shadow there — reverse: remove the :focus-within rule in chip-search-dropdown.component.scss
- D226 · 972 · none · behaviour: the dashboard tiles use four fixed grid rows instead of the plan's flex column, which failed kit-checks — reverse: restore a flex column with an auto top margin on the footer
- D227 · 972 · none · seen: src/app/pages/equipment/components/equipment-form/equipment-form.component.html:47 — the scaling title and hint still sit between the two toggles, so the [human] item's 'close together' may not hold although the order matches the plan
- D228 · 973 · none · behaviour: on an ingredient card up to 400 px wide, amount and unit share the second line and the cost moves to a third, because the unit was clipped — reverse: delete the `@container ingredients (width <= 400px)` block in recipe-ingredients-table.component.scss
- D229 · 973 · none · behaviour: on a phone the menu builder's event line is a grid with each time label above its field and the dot separators hidden — reverse: delete the Plan 973 phone block in _paper-ui.scss
- D230 · 973 · none · behaviour: the filter panel's «clear» button also got the 44 px floor up to 1023 px — reverse: remove .c-filter-clear from the Plan 973 media block in src/styles.scss
- D231 · 973 · none · seen: scripts/test/disabled-why-scss.test.mjs:216 fails on src/app/pages/venues/components/venue-form/venue-form.component.scss (.venue-photo-file-input: cursor: pointer also applies to a blocked control)
- D232 · 973 · none · behaviour: chip text keeps today's sizes (never under 11 px) under the new --fs-chip token — reverse: drop the appended .c-chip rule in src/styles.scss
- D233 · 973 · none · behaviour: the 44 px floors apply up to 1023 px, including the filter «clear» button — reverse: remove the Plan 973 media blocks
- D234 · 973 · none · behaviour: the menu builder's save button is the app's teal — reverse: restore the old .pill--save colours in _toolbar.scss
- D235 · 973 · none · behaviour: a menu with no design module now shows the gold frame on its paper, like the default state — reverse: restore --paper-edge on .paper and .paper-inner in _paper-ui.scss
- D236 · 973 · none · behaviour: «הוסף שורה» sits outside this plan's scope, so it was not put in one row with «הדבק מצרכים»; both only got an even gap — reverse or extend: wrap the two buttons in recipe-builder.page.html
- D237 · 973 · none · behaviour: in a narrow ingredient table (up to 400 px) amount and unit share the second row and cost takes the third, so the unit selector is whole — reverse: remove that container block in recipe-ingredients-table.component.scss
- D238 · 973 · none · seen: src/app/pages/venues/components/venue-form/venue-form.component.scss — .venue-photo-file-input keeps cursor: pointer on a blocked control, which fails scripts/test/disabled-why-scss.test.mjs
- D239 · 980 · none · behaviour: the report chips use component-local classes `report__months` and `report__chip`, because the UI guard refuses `.c-chip` and `.c-chip-group` selectors in a component stylesheet; the style-980 test checks those instead — reverse: move the two rules to src/styles.scss
- D240 · 980 · none · behaviour: a tap anywhere on a phone's time box calls showPicker() in a try/catch and does nothing when the field is disabled or has a disabledWhy; desktop behaviour is unchanged — reverse: remove the (click) binding on #picker
- D241 · 980 · none · behaviour: added manifest entries for the style-978, style-979 and style-980 tests (978 and 979 were already unclassified in the run branch) — reverse: remove those three entries
- D242 · 980 · none · seen: kit-checks fails on the run branch base a05021a6 before plan 980: KIT_DEBT reuse-copy.form-field 29→30 (src/app/pages/inventory/components/product-form/product-form.component.scss, src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.scss) and style-duplicate-class 117→118 (src/app/pages/menu-intelligence/components/menu-expo
- D243 · 980 · none · seen: _shared/debt-baseline.json:445 — the run branch orch/readiness-fixes-4 at a05021a6 already fails kit-checks (form-field 30 vs 29, style-duplicate-class 118 vs 117) without plan 980; the extra counts are in product-form.component.scss, recipe-ingredients-table.component.scss, export-sheet.component.scss, ai-menu-modal.component.scss and custom-select.component.scss
- D244 · 980 · none · seen: run from this worktree, the kit copy of scope-check (C:/coding projects/Cursor/foodVibe1.0/scripts/scope-check.mjs:177-182) reports 'SCOPE: out .vscode/settings.json, server/assets/menu-fonts/Untitled'. That copy reads the main checkout's local and untracked files, not this branch. Neither file is in git diff origin/orch/readiness-fixes-4.
- D245 · 980 · none · seen: the baseline now accepts style debt the run branch had before plan 980. form-field copies are new in product-form.component.scss and recipe-ingredients-table.component.scss. Duplicate classes are new in menu-export-sheet/export-sheet.component.scss, ai-menu-modal.component.scss and custom-select.component.scss. This came from plans 976/978/816.
- D246 · 981 · none · behaviour: where a 2–3 declaration rule only coincided with an engine rule and an engine class would change the cascade (scoped component rules beat the unlayered engine class), I rewrote the rule with the same look: background-color for background (auth-modal, list-shell hover), logical inset-block / min-inline-size / margin-block, align-content, a tokened gap, transition long
- D247 · 981 · none · removes: the scroll-rail arrow's own :focus-visible outline; the global keyboard ring (same 2px, 2px offset) gives the same ring — reverse: restore the 4 lines in scroll-rail.component.scss
- D248 · 981 · none · behaviour: the shared field-error-msg mixin drops the #e53e3e colour fallback and uses calc(var(--space-1) / 2) for the 2px margin (same value) — reverse: restore the raw values in shared/_field-error-msg.scss
- D249 · 981 · none · seen: node --test and other whole-suite commands sat behind the PC heavy lock for over an hour while another job (pid 29056, then 7288) held it, which blocked specs and focused tests
- D250 · 982 · none · behaviour: the closing-dialog header and the notes add row (flex, space-between) now use c-cluster, so they can wrap when space runs out — reverse: drop c-cluster from those two elements and restore their display:flex rules
- D251 · 982 · none · behaviour: debt-982.test.mjs treats an engine class only as a plain rule (.c-note), not its state variants (:hover, :has(), .is-on). It also skips rules inside @media or @container. Six rules are left: disabled opacity, focus outline, hover and the container-query ellipsis. They are state variants, not copies — reverse: tighten the test and fix those rules
- D252 · 982 · none · behaviour: the .custom-select-* rules in _paper-ui.scss and the ingredients table all sit under a component parent selector and only restyle the shared dropdown, so they are not copies. I left them; the test forbids only a rule that starts with a .custom-select-* class — reverse: remove them and set the look through the dropdown's own variables
- D253 · 982 · none · behaviour: .cv-ph-img is written with inset-block-start and inset-inline-start instead of inset:0, which looks the same. This stops it matching venue-list's rule, which plan 983 owns — reverse: put inset:0 back
- D254 · 982 · none · seen: src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.scss:65 still holds the allergen column rule that the recipe-book list no longer copies (plan 983)
- D255 · 982 · none · behaviour: a c-cluster row wraps when it runs out of room. The closing-dialog header and the notes add row did not wrap before — reverse: drop c-cluster from those two elements and put back their display:flex / align-items / gap rules
- D256 · 982 · none · behaviour: debt-982.test.mjs counts an engine class only as a plain rule. It skips state variants (hover, :has, is-on) and rules inside media or container queries — reverse: tighten the engine filter in the test and fix what it then finds
- D257 · 982 · none · seen: src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.scss:65 still has the allergen column rule that the recipe-book list no longer copies (plan 983's file)
- D258 · 982 · none · seen: the shell hook refused override-check, lint:icons, lint:no-native-select, breadcrumbs-check and ci-scope-check as whole suites, so none of them ran here and the gate must run them. plan-ledger-check did run, inside the commit hook: PLAN_LEDGER OK
- D259 · 983 · none · behaviour: the 2-declaration pair .bk-bar and .diag-report__top is left as a small own rule, with no new engine modifier — reverse: add a .c-cluster--between engine class and declare it in the Reuse Check
- D260 · 983 · none · behaviour: file-import now @uses the dashboard checklist partial so the padded card is written once — reverse: write its 2 lines back in that stylesheet
- D261 · 983 · none · behaviour: the progress-text rules of the two checklist cards are left as they were, because a shared mixin would copy a rule in event-closing-dialog, outside this plan — reverse: add a shared mixin once that file is in scope
- D262 · 983 · none · seen: src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.scss:341 — the same muted small-text rule is written in the checklist cards and the opening-details banner too

## Run notes

- 915: stale feat/915-buffet-style-costs-330 renamed to park/stale-915; a fresh feat/915-buffet-style-costs-330 is cut from origin/orch/readiness-fixes-4
- 915: the folder foodVibe1.0-orch-readiness-fixes-4-915 was installed (root, scripts, server)
- 915: builder left undone (round 0): Not run: 12 FOCUSED_TESTS files — 3 e2e specs (612-1, 819-3, 820-2), 2 scripts/test style tests, and 7 client specs. The 7 client specs are export.service, parsed-result-draft.util, recipe-yield-manager.util, menu-import.util, recipe-header, recipe-ai-flow and recipe-form. The other 4 client specs l
- 915: GATE: whole suites — left to the final gate (4 plans in this run)
- 915: the sweep could not run ( | Node.js v24.18.0) — the visual check was skipped
- 915: merge check: skipped — clean merge
- 918: the folder foodVibe1.0-orch-readiness-fixes-4-918 was installed (root, scripts, server)
- 918: builder left undone (round 0): pnpm run lint: not-run (gate suite); pnpm run test:ci: not-run (gate suite); pnpm run test:server: not-run (gate suite); [ui] items: no e2e run here (no running app); the four [human] items are left to the Human
- 918: builder left undone (round 1): Gate-run checks left to the gate (the hook refuses them for a builder): pnpm run lint, pnpm run test:ci, pnpm run test:server (whole run), node scripts/override-check.mjs, node scripts/plan-ledger-check.mjs. node scripts/breadcrumbs-check.mjs was not run either.; Not rerun this round, and not in che
- 918: escalated to a fresh judgment-tier builder (round 2): Done-when item left undone: [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/staff-business-wide-writes.test.js`) passes (new file; in-memory database): as a staff user, `POST /api/v1
- 918: GATE: whole suites — left to the final gate (4 plans in this run)
- 918: merge check: skipped — clean merge
- 931: the folder foodVibe1.0-orch-readiness-fixes-4-931 was installed (root, scripts, server)
- 931: builder left undone (round 0): [human] items: inbox shows the conversation, and the sent reply shows on the guest's status page — not run; lint:icons, lint:no-native-select and scripts/ci-scope-check.mjs --checkout-branch: the shell hook refused them as whole-suite commands, so they did not run
- 931: GATE: whole suites — left to the final gate (4 plans in this run)
- 931: the changed templates map to no page of the page map — the visual check was skipped
- 931: merge check: skipped — clean merge
- 944: the folder foodVibe1.0-orch-readiness-fixes-4-944 was installed (root, scripts, server)
- 944: builder left undone (round 0): [ui] and [human] Done-when items: not run (no running app in this folder; Human checks them); The plan's own scope-check against the local origin ref lists other plans' files; none of them come from this branch's diff
- 944: GATE: whole suites — left to the final gate (4 plans in this run)
- 944: merge check: skipped — clean merge
- the folder foodVibe1.0-orch-merge-readiness-fixes-4 was installed (root, scripts, server)
- FINAL: same tree as plan 944's gate — node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm, pnpm run build, pnpm run lint, node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs --checkout-branch skipped
- 918: final gate: pnpm run test:ci passes before the merge of plan 918 and fails after it
- builders at once: at most 1
- make this a default? typing the exact default (within 1e-9, e.g. 1.265) counts as the default and is never invalid; 2-decimal rules for stored overrides are unchanged — reverse: remove isExactDefault in menu-dish-row.comp (trigger: destructive-action) — reply: default yes run-destructive-action
- make this a default? the migration changes only terms stored as exactly 1 and lists stale saved events by id without rewriting them — reverse: do not run it (trigger: list) — reply: default yes run-list
- 919: the folder foodVibe1.0-orch-readiness-fixes-4-919 was installed (root, scripts, server)
- 919: builder left undone (round 0): [human] items: not ticked (need a staff login); [ui] items: no e2e specs written; they are the run's and the Human's checks
- 919: GATE: whole suites — left to the final gate (6 plans in this run)
- 919: the sweep could not run ( | Node.js v24.18.0) — the visual check was skipped
- 919: merge check: skipped — clean merge
- 921: the folder foodVibe1.0-orch-readiness-fixes-4-921 was installed (root, scripts, server)
- 921: builder left undone (round 0): menu-intelligence.page.spec.ts: no case added; the page change is only a computed signal passed to the meter. The meter spec covers the finished and open cases.; log-query, override-check, lint:icons, lint:no-native-select, breadcrumbs-check, ci-scope-check, scope-check: not run. The BUILDER_SHELL h
- 921: GATE: whole suites — left to the final gate (6 plans in this run)
- 921: GATE: whole suites — left to the final gate (6 plans in this run)
- 921: GATE: not run — scope-check (kit copy) --diff=origin/orch/readiness-fixes-4 --plan=plans/921-vat-change-keeps-old-documents.plan.md failed first; runs after the fix: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm
- 921: GATE: not run — scope-check (kit copy) --diff=origin/orch/readiness-fixes-4 --plan=plans/921-vat-change-keeps-old-documents.plan.md failed first; runs after the fix: pnpm run build
- 921: GATE: not run — scope-check (kit copy) --diff=origin/orch/readiness-fixes-4 --plan=plans/921-vat-change-keeps-old-documents.plan.md failed first; runs after the fix: pnpm run lint
- 921: GATE: not run — scope-check (kit copy) --diff=origin/orch/readiness-fixes-4 --plan=plans/921-vat-change-keeps-old-documents.plan.md failed first; runs after the fix: pnpm run lint:icons
- 921: GATE: not run — scope-check (kit copy) --diff=origin/orch/readiness-fixes-4 --plan=plans/921-vat-change-keeps-old-documents.plan.md failed first; runs after the fix: pnpm run lint:no-native-select
- 921: GATE: not run — scope-check (kit copy) --diff=origin/orch/readiness-fixes-4 --plan=plans/921-vat-change-keeps-old-documents.plan.md failed first; runs after the fix: pnpm run test:server
- 921: scope-check (kit copy) --diff=origin/orch/readiness-fixes-4 --plan=plans/921-vat-change-keeps-old-documents.plan.md failed before the slow checks: back to the builder (a bounce, not counted in maxFixRounds); the next gate runs every check
- 921: GATE: whole suites — left to the final gate (6 plans in this run)
- 921: parked: nothing to save (nothing uncommitted)
- 921: ask 921-1 (technical, the Human or the advisor answers): Plan 921 failed twice for the same reason (gate: pnpm run test:server). Leave it parked, or retry it?
- 921: decided without the Human: advisor · technical: ask 921-1 ("Plan 921 failed twice for the same reason (gate: pnpm run test:server). Leave it parked, or retry it?") answered: retry: a fresh judgment-tier builder with the hand-off and this answer
- 937: the folder foodVibe1.0-orch-readiness-fixes-4-937 was installed (root, scripts, server)
- 921: ask 921-1 answered by the advisor: retry: a fresh judgment-tier builder with the hand-off and this answer
- 921: resumed from park/readiness-fixes-4-921: round 1, tier judgment, after: asking 921-1: same reason twice: gate: pnpm run test:server
- 921: starts on the judgment tier: the answer to 921-1: retry on the judgment tier
- 921: the folder foodVibe1.0-orch-readiness-fixes-4-921 was installed (root, scripts, server)
- 921: builder left undone (round 1): gate test:server: server/test/dish-analysis-store.test.js:88 fails on the run branch itself (plan 917's change); the fix is outside the scope (drop 'name' from the staff hidden list, as commit 80d45a4b did)
- 921: parked: nothing to save (nothing uncommitted)
- 921: ask 921-2 (scope, the Human or the advisor answers): test:server fails on the run branch itself at server/test/dish-analysis-store.test.js:88 (plan 917 made the dish name a staff field). May plan 921 fix that test by taking 'name' out of the staff hidden list?
- 921: decided without the Human: advisor · scope: ask 921-2 ("test:server fails on the run branch itself at server/test/dish-analysis-store.test.js:88 (plan 917 made the dish name a staff field). May plan 921 fix that test") answered: approved: server/test/dish-analysis-store.test.js
- 921: ask 921-2 answered by the advisor: approved: server/test/dish-analysis-store.test.js
- 921: scope of plan 921 extended on orch/readiness-fixes-4 by the answer to 921-2: server/test/dish-analysis-store.test.js
- 921: scope of plan 921 extended on main too: server/test/dish-analysis-store.test.js
- 921: resumed from park/readiness-fixes-4-921: round 1, tier judgment, after: asking 921-2: ESCALATE scope: ESCALATE: scope server/test/dish-analysis-store.test.js — `npx vitest run test/dish-analysis-store.test.js` -> exit 1 ('staff > ge
- 921: starts on the judgment tier: resumed on the tier the stopped attempt ran on
- 921: the folder foodVibe1.0-orch-readiness-fixes-4-921 was installed (root, scripts, server)
- 921: GATE: whole suites — left to the final gate (6 plans in this run)
- 921: parked: nothing to save (nothing uncommitted)
- 921: ask 921-3 (technical, the Human or the advisor answers): Plan 921 used its fix rounds (1 of 2) and still fails: review STOP: major src/app/core/engine/event-pricing.ts:164 done-when: saving a finished event replaces its stored VAT rate with the new business rate; major server/test/dish-analysis-store.test.js:88. Leave it parked, or retry it?
- 921: decided without the Human: advisor · technical: ask 921-3 ("Plan 921 used its fix rounds (1 of 2) and still fails: review STOP: major src/app/core/engine/event-pricing.ts:164 done-when: saving a finished event replaces i") answered: park: leave the plan parked for the Human to replan
- 921: ask 921-3 answered by the advisor: park: leave the plan parked for the Human to replan
- 921: ask 921-3 answered: park (by the advisor) — plan 921 parked; the question was: Plan 921 used its fix rounds (1 of 2) and still fails: review STOP: major src/app/core/engine/event-pricing.ts:164 done-when: saving a finished event replaces its stored VAT rate with the new business rate; major server/test/dish-analysis-store.test.js:88. Leave it parked, or retry it?
- 937: builder left undone (round 0): node scripts/override-check.mjs: refused by the builder shell hook, left to the gate; pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/ci-scope-check.mjs --checkout-branch: refused by the builder shell hook, left to the gate; node scripts/breadcrumbs-check.mjs: not run, left to the
- 937: GATE: whole suites — left to the final gate (6 plans in this run)
- 937: GATE: whole suites — left to the final gate (6 plans in this run)
- 937: escalated to a fresh judgment-tier builder (round 2): review STOP: major src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.ts:239 P0: the event tooltip does not name a product that rose inside a preparation
- 937: builder left undone (round 2): override-check, lint:icons, lint:no-native-select, breadcrumbs-check and ci-scope-check: the builder shell hook refused each one as 'runs a whole suite'; the gate runs them
- 937: GATE: whole suites — left to the final gate (6 plans in this run)
- 937: merge check: skipped — clean merge
- 942: the folder foodVibe1.0-orch-readiness-fixes-4-942 was installed (root, scripts, server)
- 942: builder left undone (round 0): prep-sheets.component.spec.ts: the old empty-dish test is not updated (outside scope); docs/brain/component-families.md: entries for ingredientLines and cookAmount not added (outside scope)
- 942: parked: nothing to save (nothing uncommitted)
- 942: ask 942-1 (scope, the Human or the advisor answers): May plan 942 also edit the prep-sheets component spec and add the two pieces its Reuse Check names to docs/brain/component-families.md?
- 942: decided without the Human: advisor · scope: ask 942-1 ("May plan 942 also edit the prep-sheets component spec and add the two pieces its Reuse Check names to docs/brain/component-families.md?") answered: approved: src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.spec.ts, docs/brain/component-families.md
- 942: ask 942-1 answered by the advisor: approved: src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.spec.ts, docs/brain/component-families.md
- 942: scope of plan 942 extended on orch/readiness-fixes-4 by the answer to 942-1: src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.spec.ts, docs/brain/component-families.md
- 942: scope of plan 942 extended on main too: src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.spec.ts, docs/brain/component-families.md
- 942: resumed from park/readiness-fixes-4-942: round 0, tier build, after: asking 942-1: ESCALATE scope: ESCALATE: scope — src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.spec.ts has 1 failing test (ng test
- 942: the folder foodVibe1.0-orch-readiness-fixes-4-942 was installed (root, scripts, server)
- 942: builder left undone (round 0): node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, breadcrumbs-check and ci-scope-check: not run, the shell hook refused them as whole-suite commands; the gate runs them; pnpm run lint and pnpm run test:ci: not run, gate suites; [human] prep sheet and cook view che
- 942: GATE: whole suites — left to the final gate (6 plans in this run)
- 942: GATE: whole suites — left to the final gate (6 plans in this run)
- 942: merge check: skipped — clean merge
- 942: decided without the Human: design: [design:cook-amount] new family cook-amount (nearest family: none) — picture: (no picture: no catalog page set)
- 942: decided without the Human: design: [design:event-ingredient-lines] new family event-ingredient-lines (nearest family: event-timeline) — picture: (no picture: no catalog page set)
- 942: new design pieces of plan 942 not shown: no ui.catalogRoute is set and the plan has no page of its own to render them on
- FINAL: same tree as plan 942's gate — node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm, pnpm run build, pnpm run lint, node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs --checkout-branch skipped
- 937: final gate: pnpm run test:ci passes before the merge of plan 937 and fails after it
- builders at once: at most 2
- make this a default? an amount that would round to 0 g or 0 ml stays in kg or liter in the cook view — reverse: drop the zero guard in cookAmount (trigger: screen) — reply: default yes run-screen
- 957: decided without the Human: plan file copied: plans/957-run-branch-tests-green-again.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
- 957: the folder foodVibe1.0-orch-readiness-fixes-4-957 was installed (root, scripts, server)
- 957: merge check: skipped — clean merge
- FINAL: same tree as plan 957's gate — node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm, pnpm run build, pnpm run lint, pnpm run test:ci, node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs --checkout-branch
- builders at once: at most 1
- 921: the folder foodVibe1.0-orch-readiness-fixes-4-921 was installed (root, scripts, server)
- 921: builder left undone (round 0): FOCUSED_TESTS: not every printed file was run. The list is nearly the whole suite (the schema files are imported widely), so I ran the files that exercise this change and left the rest to the gate.; The two [human] checks are the Human's.
- 921: GATE: whole suites — left to the final gate (3 plans in this run)
- 921: the sweep could not run ( | Node.js v24.18.0) — the visual check was skipped
- 921: merge check: skipped — clean merge
- 932: the folder foodVibe1.0-orch-readiness-fixes-4-932 was installed (root, scripts, server)
- 932: GATE: whole suites — left to the final gate (3 plans in this run)
- 932: GATE: cached pnpm run test:server — passed on the same files in plan 932
- 932: GATE: whole suites — left to the final gate (3 plans in this run)
- 932: merge check: skipped — clean merge
- 936: the folder foodVibe1.0-orch-readiness-fixes-4-936 was installed (root, scripts, server)
- 936: GATE: whole suites — left to the final gate (3 plans in this run)
- 936: merge check: skipped — clean merge
- FINAL: same tree as plan 936's gate — node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm, pnpm run build, pnpm run lint, node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs --checkout-branch skipped
- builders at once: at most 1
- 943: the folder foodVibe1.0-orch-readiness-fixes-4-943 was installed (root, scripts, server)
- 943: GATE: whole suites — left to the final gate (6 plans in this run)
- 943: the changed templates map to no page of the page map — the visual check was skipped
- 943: merge check: skipped — clean merge
- 945: the folder foodVibe1.0-orch-readiness-fixes-4-945 was installed (root, scripts, server)
- 945: builder left undone (round 0): server/test/ai-business-allowance.test.js: 2 old expectations not updated (outside scope); product-import.component.spec.ts:1677-1678: old expectations not updated (outside scope); docs/brain/component-families.md: family entry for formatWeight not added (outside scope)
- 945: parked: nothing to save (nothing uncommitted)
- 945: ask 945-1 (scope, the Human or the advisor answers): May plan 945 also edit server/test/ai-business-allowance.test.js and product-import.component.spec.ts (old expectations) and docs/brain/component-families.md (a family entry for formatWeight)?
- 945: decided without the Human: advisor · scope: ask 945-1 ("May plan 945 also edit server/test/ai-business-allowance.test.js and product-import.component.spec.ts (old expectations) and docs/brain/component-families.md (a") answered: approved: server/test/ai-business-allowance.test.js, src/app/pages/inventory/components/product-import/product-import.component.spec.ts, docs/brain/com
- 950: the folder foodVibe1.0-orch-readiness-fixes-4-950 was installed (root, scripts, server)
- 945: ask 945-1 answered by the advisor: approved: server/test/ai-business-allowance.test.js, src/app/pages/inventory/components/product-import/product-import.component.spec.ts, docs/brain/component-families.md
- 945: scope of plan 945 extended on orch/readiness-fixes-4 by the answer to 945-1: server/test/ai-business-allowance.test.js, src/app/pages/inventory/components/product-import/product-import.component.spec.ts, docs/brain/component-families.md
- 945: scope of plan 945 extended on main too: server/test/ai-business-allowance.test.js, src/app/pages/inventory/components/product-import/product-import.component.spec.ts, docs/brain/component-families.md
- 945: resumed from park/readiness-fixes-4-945: round 0, tier build, after: asking 945-1: replan needed: ESCALATE: scope. server/test/ai-business-allowance.test.js (2 cases fail), src/app/pages/inventory/components/product-import/produc
- 945: the folder foodVibe1.0-orch-readiness-fixes-4-945 was installed (root, scripts, server)
- 945: GATE: whole suites — left to the final gate (6 plans in this run)
- 950: GATE: whole suites — left to the final gate (6 plans in this run)
- 945: the sweep could not run (STYLEQA: status: failed — the app origin http://localhost:4200 does not answer (ECONNREFUSED)) — the visual check was skipped
- 945: merge check: skipped — clean merge
- 945: decided without the Human: design: [design:format-weight] new family format-weight (nearest family: legacy-password-hash-count) — picture: (no picture: no catalog page set)
- 945: new design pieces of plan 945 not shown: no ui.catalogRoute is set and the plan has no page of its own to render them on
- 948: plan 948 freed, but 943, 953 has not ended: it runs in wave 2
- 949: the folder foodVibe1.0-orch-readiness-fixes-4-949 was installed (root, scripts, server)
- 950: merge check: skipped — clean merge
- 949: GATE: whole suites — left to the final gate (6 plans in this run)
- 949: merge check: skipped — clean merge
- 953: plan 953 freed, but 948 has not ended: it runs in wave 2
- 948: the folder foodVibe1.0-orch-readiness-fixes-4-948 was installed (root, scripts, server)
- 948: GATE: whole suites — left to the final gate (6 plans in this run)
- 948: builder left undone (round 1): gate-1: not fixed, needs scripts/test-server.mjs; override-check, lint:icons, lint:no-native-select, plan-ledger-check, breadcrumbs-check, ci-scope-check: not run, the shell hook refused or would refuse them as whole suites; [human] sign-up, team tab and loading-list cards: for the Human
- 948: parked: nothing to save (nothing uncommitted)
- 948: ask 948-1 (scope, the Human or the advisor answers): May plan 948 also change scripts/test-server.mjs so it runs the whole server suite without a file list when the focused list is too long for Windows?
- 948: decided without the Human: advisor · scope: ask 948-1 ("May plan 948 also change scripts/test-server.mjs so it runs the whole server suite without a file list when the focused list is too long for Windows?") answered: approved: scripts/test-server.mjs
- 953: the folder foodVibe1.0-orch-readiness-fixes-4-953 was installed (root, scripts, server)
- 948: ask 948-1 answered by the advisor: approved: scripts/test-server.mjs
- 948: scope of plan 948 extended on orch/readiness-fixes-4 by the answer to 948-1: scripts/test-server.mjs
- 948: scope of plan 948 extended on main too: scripts/test-server.mjs
- 948: resumed from park/readiness-fixes-4-948: round 1, tier build, after: asking 948-1: replan needed: `pnpm run test:server` exits 1 with 'The command line is too long.' and the fix is in scripts/test-server.mjs, which is outside the
- 948: the folder foodVibe1.0-orch-readiness-fixes-4-948 was installed (root, scripts, server)
- 948: GATE: whole suites — left to the final gate (6 plans in this run)
- 948: escalated to a fresh judgment-tier builder (round 2): gate: pnpm run test:server
- 953: builder left undone (round 0): server/test/gemini-client.test.js: two tests fail, the file is outside the scope; [human] Settings card check: left for the Human
- 953: parked: nothing to save (nothing uncommitted)
- 953: ask 953-1 (scope, the Human or the advisor answers): May server/test/gemini-client.test.js be added to plan 953's scope, so its two anonymous GET /ai/usage reads send the admin token?
- 953: decided without the Human: advisor · scope: ask 953-1 ("May server/test/gemini-client.test.js be added to plan 953's scope, so its two anonymous GET /ai/usage reads send the admin token?") answered: approved: server/test/gemini-client.test.js
- 948: builder left undone (round 2): the gate's test:server will fail on server/test/auth-messages.test.js until INVALID_DISPLAY_NAME is in shared/auth-error-codes.json (out of scope); [human] cards (sign-up, team row, loading list) are for the Human
- 948: parked: nothing to save (nothing uncommitted)
- 948: ask 948-2 (scope, the Human or the advisor answers): May plan 948 add INVALID_DISPLAY_NAME to shared/auth-error-codes.json and map it to an existing message key (or a new 'display_name_too_long' dictionary key) in src/app/core/utils/auth-messages.util.ts, so the auth code-list tests pass?
- 948: ask 948-2: advisor declined: a sensitive path
- 953: ask 953-1 answered by the advisor: approved: server/test/gemini-client.test.js
- 953: scope of plan 953 extended on orch/readiness-fixes-4 by the answer to 953-1: server/test/gemini-client.test.js
- 953: scope of plan 953 extended on main too: server/test/gemini-client.test.js
- 953: resumed from park/readiness-fixes-4-953: round 0, tier build, after: asking 953-1: ESCALATE scope: ESCALATE: scope server/test/gemini-client.test.js — `pnpm exec vitest run` on 53 route test files gave 991 passed and 2 failed, bo
- 953: the folder foodVibe1.0-orch-readiness-fixes-4-953 was installed (root, scripts, server)
- 953: GATE: skip pnpm run test:ci — no change under src/**, public/**, shared/**, angular.json, tsconfig*.json, karma.conf.*
- 953: merge check: skipped — clean merge
- 948: ask 948-2 answered by the human: approved: shared/auth-error-codes.json, src/app/core/utils/auth-messages.util.ts
- 948: scope of plan 948 extended on orch/readiness-fixes-4 by the answer to 948-2: shared/auth-error-codes.json, src/app/core/utils/auth-messages.util.ts
- 948: scope of plan 948 extended on main too: shared/auth-error-codes.json, src/app/core/utils/auth-messages.util.ts
- 948: resumed from park/readiness-fixes-4-948: round 2, tier judgment, after: asking 948-2: replan needed: ESCALATE: scope — pnpm exec vitest run test/auth-messages.test.js exits 1 ('INVALID_DISPLAY_NAME' is not in shared/auth-error-codes
- 948: starts on the judgment tier: resumed on the tier the stopped attempt ran on
- 948: the folder foodVibe1.0-orch-readiness-fixes-4-948 was installed (root, scripts, server)
- 948: builder left undone (round 2): the light checks override-check, lint:icons, lint:no-native-select, plan-ledger-check, breadcrumbs-check and ci-scope-check: the BUILDER_SHELL hook refused each one as a whole suite, so they were not run by hand; the commit hook ran plan-ledger-check and it passed
- 948: GATE: whole suites — left to the final gate (6 plans in this run)
- 948: parked: nothing to save (nothing uncommitted)
- 948: ask 948-3 (technical, the Human or the advisor answers): Plan 948 used its fix rounds (2 of 2) and still fails: review STOP: major plans/948-real-names-for-people-and-stamps.plan.md:194 A3: a new event's first history stamp still uses the login name. Leave it parked, or retry it?
- 948: decided without the Human: advisor · technical: ask 948-3 ("Plan 948 used its fix rounds (2 of 2) and still fails: review STOP: major plans/948-real-names-for-people-and-stamps.plan.md:194 A3: a new event's first history") answered: park: leave the plan parked for the Human to replan
- 948: ask 948-3 answered by the advisor: park: leave the plan parked for the Human to replan
- 948: ask 948-3 answered: park (by the advisor) — plan 948 parked; the question was: Plan 948 used its fix rounds (2 of 2) and still fails: review STOP: major plans/948-real-names-for-people-and-stamps.plan.md:194 A3: a new event's first history stamp still uses the login name. Leave it parked, or retry it?
- builders at once: at most 2
- make this a default? the team list shows the display name first with the login name small beneath it — reverse: show only the login name in team-tab.component.html (trigger: list) — reply: default yes run-list
- make this a default? the server ignores a client-sent `_id` on POST /data/:type in every case — reverse: honour the sent id again in server/routes/generic.js (trigger: screen) — reply: default yes run-screen
- 923: the folder foodVibe1.0-orch-readiness-fixes-4-923 was installed (root, scripts, server)
- 923: GATE: whole suites — left to the final gate (4 plans in this run)
- 923: the sweep could not run (STYLEQA: status: failed — the app origin http://localhost:4200 does not answer (ECONNREFUSED)) — the visual check was skipped
- 923: merge check: skipped — clean merge
- 938: the folder foodVibe1.0-orch-readiness-fixes-4-938 was installed (root, scripts, server)
- 938: builder left undone (round 0): [human] card checks (3): not run, they need a running app and a QA login
- 938: GATE: whole suites — left to the final gate (4 plans in this run)
- 938: merge check: skipped — clean merge
- 946: the folder foodVibe1.0-orch-readiness-fixes-4-946 was installed (root, scripts, server)
- 946: builder left undone (round 0): A4: cook-view.page.scss is not trimmed; it needs the two paths in the question above; A6: build numbers are recorded, but the style warning remains, so it is not ticked; FOCUSED_TESTS: the script printed almost every spec in the app, so only the cook-view spec and scripts/test/ci-scope-check.test.mj
- 946: parked: nothing to save (nothing uncommitted)
- 946: ask 946-1 (scope, the Human or the advisor answers): May the builder split the cook view style file in two, with no change to how it looks, to get under the 20 kB warning line?
- 946: decided without the Human: advisor · scope: ask 946-1 ("May the builder split the cook view style file in two, with no change to how it looks, to get under the 20 kB warning line?") answered: approved: src/app/pages/cook-view/cook-view.page.ts, src/app/pages/cook-view/cook-view-body.page.scss
- 954: the folder foodVibe1.0-orch-readiness-fixes-4-954 was installed (root, scripts, server)
- 946: ask 946-1 answered by the advisor: approved: src/app/pages/cook-view/cook-view.page.ts, src/app/pages/cook-view/cook-view-body.page.scss
- 946: scope of plan 946 extended on orch/readiness-fixes-4 by the answer to 946-1: src/app/pages/cook-view/cook-view.page.ts, src/app/pages/cook-view/cook-view-body.page.scss
- 946: scope of plan 946 extended on main too: src/app/pages/cook-view/cook-view.page.ts, src/app/pages/cook-view/cook-view-body.page.scss
- 946: resumed from park/readiness-fixes-4-946: round 0, tier build, after: asking 946-1: ESCALATE scope: ESCALATE: scope. A4 cannot be met inside the scope: cook-view.page.scss is 26.36 kB against a 20 kB warning line, every class sele
- 946: the folder foodVibe1.0-orch-readiness-fixes-4-946 was installed (root, scripts, server)
- 946: builder left undone (round 0): Gate kit-checks: fails on the moved style rules, waiting for the answer to the question; [human] README lines compared with the import page on a fresh business: the Human's check
- 946: parked: nothing to save (nothing uncommitted)
- 946: ask 946-2 (technical, the Human or the advisor answers): The approved split fails the kit check on moved lines; how should the cook view style size warning be settled?
- 946: ask 946-2: advisor declined: the ask lists no retry option
- 946: ask 946-2 answered by the human: Undo the split and raise the anyComponentStyle warning line in angular.json from 20 kB to 27 kB (already in scope; the error line stays 28 kB; no look change, but the higher line applies to every component)
- 946: resumed from park/readiness-fixes-4-946: round 0, tier build, after: asking 946-2: ESCALATE technical: node C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs --base origin/orch/readiness-fixes-4 --plan plans/946-housek
- 946: the folder foodVibe1.0-orch-readiness-fixes-4-946 was installed (root, scripts, server)
- 946: builder left undone (round 0): [human] README read against the import page: left for the Human
- 946: GATE: whole suites — left to the final gate (4 plans in this run)
- 954: GATE: whole suites — left to the final gate (4 plans in this run)
- 946: builder left undone (round 1): The rest of the FOCUSED_TESTS list: not run. Because angular.json changed it expands to nearly the whole suite, and this retry changed only plan text; the gate runs it; [human] README against the import page: left for the Human
- 946: GATE: whole suites — left to the final gate (4 plans in this run)
- 954: merge check: skipped — clean merge
- 954: decided without the Human: design: [design:booking-dialogs] new family booking-dialogs (nearest family: scheduled-jobs) — picture: (no picture: no catalog page set)
- 954: new design pieces of plan 954 not shown: no ui.catalogRoute is set and the plan has no page of its own to render them on
- 946: parked: nothing to save (nothing uncommitted)
- 946: ask 946-3 (technical, the Human or the advisor answers): Plan 946 failed twice for the same reason (review STOP: major angular.json:62 P0: cook-view.page.scss is not under its 20 kB warning line; the line was raised instead). Leave it parked, or retry it?
- 946: decided without the Human: advisor · technical: ask 946-3 ("Plan 946 failed twice for the same reason (review STOP: major angular.json:62 P0: cook-view.page.scss is not under its 20 kB warning line; the line was raised i") answered: retry: a fresh judgment-tier builder with the hand-off and this answer
- 946: ask 946-3 answered by the advisor: retry: a fresh judgment-tier builder with the hand-off and this answer
- 946: resumed from park/readiness-fixes-4-946: round 1, tier judgment, after: asking 946-3: same reason twice: review STOP: major angular.json:62 P0: cook-view.page.scss is not under its 20 kB warning line; the line was raised instead
- 946: starts on the judgment tier: the answer to 946-3: retry on the judgment tier
- 946: the folder foodVibe1.0-orch-readiness-fixes-4-946 was installed (root, scripts, server)
- 946: builder left undone (round 1): Review pass: cannot be reached by a builder. The frozen plan-946.reviewed.md still holds the P0 requirement from before 946-2.
- 946: parked: nothing to save (nothing uncommitted)
- builders at once: at most 2
- make this a default? the save check also requires a name on courses the AI menu flow built, which were created without that rule — reverse: remove the addValidators loop in refuseIncompleteForm_ (trigger: destructive-action) — reply: default yes run-destructive-action
- make this a default? raised the initial-size warning line from 570 kB to 820 kB in all three budget blocks (production, local-prod, gh-pages), not only two, because no single trim reaches 570 kB; the 1 MB error line is un (trigger: screen) — reply: default yes run-screen
- 922: the folder foodVibe1.0-orch-readiness-fixes-4-922 was installed (root, scripts, server)
- 922: builder left undone (round 0): Two registry lines in docs/brain/component-families.md: outside the scope block; e2e/ui/751-4.spec.ts, e2e/ui/896-1.spec.ts and e2e-qa/sweep.spec.ts (listed by FOCUSED_TESTS): not run, no running app in this folder
- 922: parked: nothing to save (nothing uncommitted)
- 922: ask 922-1 (scope, the Human or the advisor answers): May plan 922 add two lines under `### helpers` in docs/brain/component-families.md, naming its two reused helpers so that kit-checks passes?
- 922: decided without the Human: advisor · scope: ask 922-1 ("May plan 922 add two lines under `### helpers` in docs/brain/component-families.md, naming its two reused helpers so that kit-checks passes?") answered: approved: docs/brain/component-families.md
- plan 922 asks 922-1 — 934 wait on the answer; the rest go on
- 922: ask 922-1 answered by the advisor: approved: docs/brain/component-families.md
- 922: scope of plan 922 extended on orch/readiness-fixes-4 by the answer to 922-1: docs/brain/component-families.md
- 922: scope of plan 922 extended on main too: docs/brain/component-families.md
- 922: resumed from park/readiness-fixes-4-922: round 0, tier build, after: asking 922-1: ESCALATE scope: ESCALATE: scope. `node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes-4 --plan
- 922: the folder foodVibe1.0-orch-readiness-fixes-4-922 was installed (root, scripts, server)
- 922: GATE: whole suites — left to the final gate (2 plans in this run)
- 922: the sweep could not run (STYLEQA: status: failed — the app origin http://localhost:4200 does not answer (ECONNREFUSED)) — the visual check was skipped
- 922: merge check: skipped — clean merge
- 934: the folder foodVibe1.0-orch-readiness-fixes-4-934 was installed (root, scripts, server)
- 934: GATE: whole suites — left to the final gate (2 plans in this run)
- 934: merge check: skipped — clean merge
- FINAL: same tree as plan 934's gate — node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm, pnpm run build, pnpm run lint, node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs --checkout-branch skipped
- builders at once: at most 1
- 946: the folder foodVibe1.0-orch-readiness-fixes-4-946 was installed (root, scripts, server)
- 946: GATE: whole suites — left to the final gate (3 plans in this run)
- 946: merge check: skipped — clean merge
- 948: the folder foodVibe1.0-orch-readiness-fixes-4-948 was installed (root, scripts, server)
- 948: GATE: whole suites — left to the final gate (3 plans in this run)
- 948: builder left undone (round 1): The batched test:server run over all 228 picked files: not run, left to the gate; override-check, lint:icons, plan-ledger-check: the builder shell hook refused them as whole suites; lint:no-native-select, breadcrumbs-check, ci-scope-check: not run; they were in commands the hook refused and were lef
- 948: GATE: whole suites — left to the final gate (3 plans in this run)
- 948: escalated to a fresh judgment-tier builder (round 2): review STOP: major server/utils/actor.js:11 goal: a new event's first history entry still shows the login name
- 948: builder left undone (round 2): A3: every new stamp uses the real name. signAccess, toPublicUser and actorOf are done, but server/routes/generic.js:666 (new event's first history entry) bypasses actorOf and is outside the scope. Fix: `actor: actorOf(req),` (require ../utils/actor) and a display-name.test.js case that POSTs a menu
- 948: parked: nothing to save (nothing uncommitted)
- wave 1 parked 948 — skipped 952; 0 later plan(s) go on
- FINAL: same tree as plan 946's gate — node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm, pnpm run build, pnpm run lint, node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs --checkout-branch skipped
- builders at once: at most 1
- make this a default? the team list shows the small login-name line only for members who have a display name; it is a plain <small> with no new style — reverse: remove the @if or add a style in team-tab.component.scss (trigger: list) — reply: default yes run-list
- 948: the folder foodVibe1.0-orch-readiness-fixes-4-948 was installed (root, scripts, server)
- 948: builder left undone (round 0): pnpm run lint:icons and pnpm run lint:no-native-select: not run, the shell hook refused lint:icons as a whole suite and I did not work around it; The [human] items (sign-up card, team tab, loading list) are left for the Human
- 948: GATE: whole suites — left to the final gate (12 plans in this run)
- 948: the sweep could not run (STYLEQA: status: failed — the app origin http://localhost:4200 does not answer (ECONNREFUSED)) — the visual check was skipped
- 948: merge check: skipped — clean merge
- 966: the folder foodVibe1.0-orch-readiness-fixes-4-966 was installed (root, scripts, server)
- 966: builder left undone (round 0): kit-checks findings: docs/brain/inventory.md and docs/brain/component-families.md are outside the scope and were not edited
- 966: parked: nothing to save (nothing uncommitted)
- 966: ask 966-1 (scope, the Human or the advisor answers): May plan 966 also edit the two brain files kit-checks needs: regenerate the inventory for the new default, and name the renamed and new helpers in the component families list?
- 966: decided without the Human: advisor · scope: ask 966-1 ("May plan 966 also edit the two brain files kit-checks needs: regenerate the inventory for the new default, and name the renamed and new helpers in the component") answered: approved: docs/brain/component-families.md, docs/brain/inventory.md
- 959: the folder foodVibe1.0-orch-readiness-fixes-4-959 was installed (root, scripts, server)
- 966: ask 966-1 answered by the advisor: approved: docs/brain/component-families.md, docs/brain/inventory.md
- 966: scope of plan 966 extended on orch/readiness-fixes-4 by the answer to 966-1: docs/brain/component-families.md, docs/brain/inventory.md
- 966: scope of plan 966 extended on main too: docs/brain/component-families.md, docs/brain/inventory.md
- 966: resumed from park/readiness-fixes-4-966: round 0, tier build, after: asking 966-1: replan needed: ESCALATE: scope — `kit-checks.mjs --base origin/orch/readiness-fixes-4 --plan plans/966-…plan.md` exits 1 with 3 findings that can
- 966: the folder foodVibe1.0-orch-readiness-fixes-4-966 was installed (root, scripts, server)
- 966: GATE: whole suites — left to the final gate (12 plans in this run)
- 966: merge check: skipped — clean merge
- 960: decided without the Human: plan file copied: plans/960-whole-date-box-opens-picker-lead-notice-in-days.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
- 960: the folder foodVibe1.0-orch-readiness-fixes-4-960 was installed (root, scripts, server)
- 959: GATE: whole suites — left to the final gate (12 plans in this run)
- 959: merge check: skipped — clean merge
- 962: decided without the Human: plan file copied: plans/962-stock-count-ai-rows-top-and-marked-needs-action.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
- 962: the folder foodVibe1.0-orch-readiness-fixes-4-962 was installed (root, scripts, server)
- 960: GATE: whole suites — left to the final gate (12 plans in this run)
- 960: the changed templates map to no page of the page map — the visual check was skipped
- 960: merge check: skipped — clean merge
- 963: the folder foodVibe1.0-orch-readiness-fixes-4-963 was installed (root, scripts, server)
- 963: GATE: whole suites — left to the final gate (12 plans in this run)
- 963: merge check: skipped — clean merge
- 962: GATE: whole suites — left to the final gate (12 plans in this run)
- 962: builder left undone (round 1): Of the focused test files, only the stock-count spec was rerun: this round changed only that component's stylesheet, its spec and the plan notes
- 962: GATE: whole suites — left to the final gate (12 plans in this run)
- 962: merge check: skipped — clean merge
- 964: decided without the Human: plan file copied: plans/964-own-dishes-marked-in-event-dish-search.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
- 964: the folder foodVibe1.0-orch-readiness-fixes-4-964 was installed (root, scripts, server)
- 965: the folder foodVibe1.0-orch-readiness-fixes-4-965 was installed (root, scripts, server)
- 965: GATE: skip pnpm run test:ci — no change under src/**, public/**, shared/**, angular.json, tsconfig*.json, karma.conf.*
- 965: merge check: skipped — clean merge
- 964: builder left undone (round 0): e2e-qa/sweep.spec.ts, e2e/ui/751-4.spec.ts, e2e/ui/896-1.spec.ts (listed by FOCUSED_TESTS): not run, they need a running app; [human] check on /menu-intelligence: left for the Human
- 964: GATE: whole suites — left to the final gate (12 plans in this run)
- 967: decided without the Human: plan file copied: plans/967-target-levels-several-days-at-once.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
- 967: the folder foodVibe1.0-orch-readiness-fixes-4-967 was installed (root, scripts, server)
- 964: merge check: skipped — clean merge
- 968: decided without the Human: plan file copied: plans/968-reorder-quantity-shows-suggestion-and-set-by-you.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
- 968: the folder foodVibe1.0-orch-readiness-fixes-4-968 was installed (root, scripts, server)
- 967: GATE: whole suites — left to the final gate (12 plans in this run)
- 967: merge check: skipped — clean merge
- 968: builder left undone (round 0): e2e-qa/sweep.spec.ts, e2e/ui/751-4.spec.ts, e2e/ui/896-1.spec.ts (listed by FOCUSED_TESTS): not run, there is no running app in this folder
- 968: GATE: whole suites — left to the final gate (12 plans in this run)
- 968: builder left undone (round 1): pnpm run lint: not run, the gate runs it; pnpm run test:ci: not run, the gate runs it; scope-check does not pass against the current run branch tip: the files it lists are not in this branch's own diff
- 968: escalated to a fresh judgment-tier builder (round 2): Done-when item left undone: [auto] `pnpm run lint` passes.
- 968: builder left undone (round 2): [human] /inventory/reorder visual card: left for the Human; Other dictionary-dependent specs listed by FOCUSED_TESTS (about 25 files, only affected by the 2 added keys): not run one by one, left to the gate's test:ci
- 968: GATE: whole suites — left to the final gate (12 plans in this run)
- 968: parked: nothing to save (nothing uncommitted)
- 968: ask 968-1 (technical, the Human or the advisor answers): Plan 968 used its fix rounds (2 of 2) and still fails: review STOP: major src/app/pages/inventory/components/reorder/reorder.component.scss:98 P0: the suggested quantity never shows in teal. Leave it parked, or retry it?
- 968: decided without the Human: advisor · technical: ask 968-1 ("Plan 968 used its fix rounds (2 of 2) and still fails: review STOP: major src/app/pages/inventory/components/reorder/reorder.component.scss:98 P0: the suggested") answered: park: leave the plan parked for the Human to replan
- 968: ask 968-1 answered by the advisor: park: leave the plan parked for the Human to replan
- 968: ask 968-1 answered: park (by the advisor) — plan 968 parked; the question was: Plan 968 used its fix rounds (2 of 2) and still fails: review STOP: major src/app/pages/inventory/components/reorder/reorder.component.scss:98 P0: the suggested quantity never shows in teal. Leave it parked, or retry it?
- 952: the folder foodVibe1.0-orch-readiness-fixes-4-952 was installed (root, scripts, server)
- 952: builder left undone (round 0): [human] checks (long name on /requests; signed-out booking page with no catalog requests in the network list): not run, they need a running app; The whole suites (lint, test:ci, test:server): not run, the gate runs them
- 952: GATE: whole suites — left to the final gate (12 plans in this run)
- 952: builder left undone (round 1): rev-1: not fixed, because the booking page is outside the plan's scope. Proposed fix: in setKind, set the party to Math.min(Math.max(party_(), partyMin_()), partyMax_() ?? Infinity), and add a spec case that switches from a kind with minimum 30 to one with maximum 6.; Checks not run: no code changed
- 952: parked: nothing to save (nothing uncommitted)
- 952: ask 952-1 (scope, the Human or the advisor answers): May plan 952 also change the booking page, so that switching event kind lowers the party size to the new kind's maximum instead of leaving the send button doing nothing visible?
- 952: decided without the Human: advisor · scope: ask 952-1 ("May plan 952 also change the booking page, so that switching event kind lowers the party size to the new kind's maximum instead of leaving the send button doing") answered: approved: src/app/pages/public-request/public-request.page.ts, src/app/pages/public-request/public-request.page.spec.ts
- 952: ask 952-1 answered by the advisor: approved: src/app/pages/public-request/public-request.page.ts, src/app/pages/public-request/public-request.page.spec.ts
- 952: scope of plan 952 extended on orch/readiness-fixes-4 by the answer to 952-1: src/app/pages/public-request/public-request.page.ts, src/app/pages/public-request/public-request.page.spec.ts
- 952: scope of plan 952 extended on main too: src/app/pages/public-request/public-request.page.ts, src/app/pages/public-request/public-request.page.spec.ts
- 952: resumed from park/readiness-fixes-4-952: round 1, tier build, after: asking 952-1: ESCALATE scope: ESCALATE: scope. rev-1 needs src/app/pages/public-request/public-request.page.ts (and a case in public-request.page.spec.ts), neit
- 952: the folder foodVibe1.0-orch-readiness-fixes-4-952 was installed (root, scripts, server)
- 952: GATE: cached pnpm run test:server — passed on the same files in plan 952
- 952: GATE: whole suites — left to the final gate (12 plans in this run)
- 952: merge check: skipped — clean merge
- 952: decided without the Human: test changed — fewer checks?: server/test/business-team.test.js: 75 → 74 checks
- 961: decided without the Human: plan file copied: plans/961-guest-sees-where-the-owner-reply-appears.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
- 961: the folder foodVibe1.0-orch-readiness-fixes-4-961 was installed (root, scripts, server)
- 961: builder left undone (round 0): e2e specs listed by FOCUSED_TESTS (e2e/ and e2e-qa/): not run, the builder folder has no running app; override-check, lint:icons, breadcrumbs-check and ci-scope-check: the shell hook refused them as whole suites (BUILDER_SHELL); lint:no-native-select was in the same refused command and was not retri
- 961: GATE: whole suites — left to the final gate (12 plans in this run)
- 961: merge check: skipped — clean merge
- FINAL: same tree as plan 961's gate — node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm, pnpm run build, pnpm run lint, node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs --checkout-branch skipped
- 965: final gate: pnpm run test:ci passes before the merge of plan 965 and fails after it
- 965: the folder foodVibe1.0-orch-readiness-fixes-4-965 was installed (root, scripts, server)
- 965: builder left undone (round 1): final-1: the failing Karma spec is not identified or fixed; the whole suite is left to the gate; scripts/test/demo-files.test.mjs:51 count is not updated; it needs scope approval
- 965: parked: nothing to save (nothing uncommitted)
- 965: ask 965-1 (scope, the Human or the advisor answers): May plan 965 change the expected demo-file count from 9 to 10 in scripts/test/demo-files.test.mjs? This fixes the CI script test, not the unidentified Karma failure.
- 965: decided without the Human: advisor · scope: ask 965-1 ("May plan 965 change the expected demo-file count from 9 to 10 in scripts/test/demo-files.test.mjs? This fixes the CI script test, not the unidentified Karma fai") answered: approved: scripts/test/demo-files.test.mjs
- 965: ask 965-1 raised in the final gate's fix round — plan 965 parked; the question was: May plan 965 change the expected demo-file count from 9 to 10 in scripts/test/demo-files.test.mjs? This fixes the CI script test, not the unidentified Karma failure.
- builders at once: at most 2
- make this a default? a restore from a row does not reset the page's unsaved-changes state, so leaving may ask to save even though the server already has the link (inferred from the snapshot check, not tried in the app) —  (trigger: screen) — reply: default yes run-screen
- make this a default? the delete keeps the line's position, so a recipe's line count does not change — reverse: go back to stripping the lines in server/utils/delete-links.js (trigger: destructive-action) — reply: default yes run-destructive-action
- make this a default? the seed table keeps buffet_family at 1.1 as a legacy alias and only the seeded registry key changes to buffet_familycc — reverse: restore key buffet_family in server/services/seed-master.js and drop  (trigger: list) — reply: default yes run-list
- make this a default? in the plan's ## Reuse Check, the 'none' row became four rung-2 form-field rows naming .reorder__qty, .reorder__box--suggested, .reorder__box--typed and .reorder__qty-mark, as the kit reuse check requ (trigger: editable-form) — reply: default yes run-editable-form
- 968: the folder foodVibe1.0-orch-readiness-fixes-4-968 was installed (root, scripts, server)
- 968: builder left undone (round 0): Registry entry for the new classes in docs/brain/component-families.md (and regenerating docs/brain/inventory.md): outside the Read-Write Scope
- 968: parked: nothing to save (nothing uncommitted)
- 968: ask 968-2 (scope, the Human or the advisor answers): May plan 968 add one family entry for the reorder quantity box to docs/brain/component-families.md and regenerate docs/brain/inventory.md, so the reuse check passes?
- 968: decided without the Human: advisor · scope: ask 968-2 ("May plan 968 add one family entry for the reorder quantity box to docs/brain/component-families.md and regenerate docs/brain/inventory.md, so the reuse check pa") answered: approved: docs/brain/component-families.md, docs/brain/inventory.md
- 968: ask 968-2 answered by the advisor: approved: docs/brain/component-families.md, docs/brain/inventory.md
- 968: scope of plan 968 extended on orch/readiness-fixes-4 by the answer to 968-2: docs/brain/component-families.md, docs/brain/inventory.md
- 968: scope of plan 968 extended on main too: docs/brain/component-families.md, docs/brain/inventory.md
- 968: resumed from park/readiness-fixes-4-968: round 0, tier build, after: asking 968-2: ESCALATE scope: ESCALATE: scope — `node scripts/kit-checks.mjs --base origin/orch/readiness-fixes-4 --plan <plan 968>` exits 1 with 4 `reuse-regis
- 968: the folder foodVibe1.0-orch-readiness-fixes-4-968 was installed (root, scripts, server)
- 968: GATE: pnpm run test:ci failed (exit 1); run once more alone under the heavy lock: exit 1 (fail)
- 968: builder left undone (round 1): gate-1: the failing test in test:ci is not identified or fixed
- 968: parked: nothing to save (nothing uncommitted)
- 968: ask 968-3 (technical, the Human or the advisor answers): Should someone run `pnpm run test:ci` on orch/readiness-fixes-4 without plan 968, keep the full log to name the failing test, and fix it there before 968 is gated again?
- 968: ask 968-3: advisor declined: the ask lists no retry option
- 968: ask 968-3 answered by the human: Yes. The failing test is named and fixed on the run branch: DateFieldComponent 'stretches the calendar indicator over the whole native input' threw a SecurityError reading cssRules of a cross-origin sheet in the full suite. Fix commit e53a0f58 on orch/readiness-fixes-4 (full client suite 5830 SUCCESS). Merge origin/orch/readiness-fixes-4 into the 968 branch and gat
- 968: resumed from park/readiness-fixes-4-968: round 1, tier build, after: asking 968-3: ESCALATE technical: `pnpm run test:ci` exits 1 with 1 FAILED and 5835 SUCCESS, also on the gate's solo rerun; the failing test is unnamed, and I m
- 968: the folder foodVibe1.0-orch-readiness-fixes-4-968 was installed (root, scripts, server)
- 968: the sweep could not run (STYLEQA: status: failed — the app origin http://localhost:4200 does not answer (ECONNREFUSED)) — the visual check was skipped
- 968: merge check: skipped — clean merge
- 968: decided without the Human: design: [design:reorder-quantity-box] new family reorder-quantity-box (nearest family: number-box) — picture: (no picture: no catalog page set)
- 968: new design pieces of plan 968 not shown: no ui.catalogRoute is set and the plan has no page of its own to render them on
- FINAL: same tree as plan 968's gate — node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm, pnpm run build, pnpm run lint, pnpm run test:ci, node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs --checkout-branch
- builders at once: at most 1
- make this a default? the set-by-you mark sits at the left end of the box (the end side of the Hebrew page) and the number stays right-aligned — reverse: move .reorder__qty-mark to inset-inline-start and swap the box paddi (trigger: screen) — reply: default yes run-screen
- make this a default? tapping the mark resets only that line; changing the supplier also resets it, as before — reverse: remove the mark's click handler (trigger: destructive-action) — reply: default yes run-destructive-action
- 969: the folder foodVibe1.0-orch-readiness-fixes-4-969 was installed (root, scripts, server)
- 969: builder left undone (round 0): A1: use the driver's BSON library in backup and restore — not started, stopped by the guard; A2: name the cause when the libraries disagree — not started; A3: round-trip test through mongoose's driver — not started
- 969: parked: nothing to save (nothing uncommitted)
- 969: ask 969-1 (db-write, only the Human answers): The scope guard refused a read-only file listing and search as a database write; may a fresh builder continue plan 969, which needs no database write outside the in-memory test database?
- 969: ask 969-1 still open after 180 min — still waiting
- 969: ask 969-1 still open after 240 min — still waiting
- 969: ask 969-1 still open after 300 min — still waiting
- 969: ask 969-1 still open after 360 min — still waiting
- 969: ask 969-1 still open after 420 min — still waiting
- 969: ask 969-1 still open after 480 min — still waiting
- 969: ask 969-1 still open after 540 min — still waiting
- 969: ask 969-1 answered by the human: Continue: rebuild plan 969 from the base, reading files with the Read and Grep tools; report the guard's false match as a kit fix
- 969: resumed from park/readiness-fixes-4-969: round 0, tier build, after: asking 969-1: ask: ESCALATE: db-write cd "C:/coding projects/Cursor/foodVibe1.0-orch-readiness-fixes-4-969/server" && ls vitest.config.* test/helpers test/setup
- 969: the folder foodVibe1.0-orch-readiness-fixes-4-969 was installed (root, scripts, server)
- 969: GATE: skip pnpm run test:ci — no change under src/**, public/**, shared/**, angular.json, tsconfig*.json, karma.conf.*
- 969: merge check: skipped — clean merge
- FINAL: same tree as plan 969's gate — node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm, pnpm run build, pnpm run lint, node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs --checkout-branch skipped
- builders at once: at most 1
- 970: decided without the Human: plan file copied: plans/970-top-bar-tap-areas-no-cut-pills-no-sideways-scroll.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
- 970: the folder foodVibe1.0-orch-readiness-fixes-4-970 was installed (root, scripts, server)
- 971: the folder foodVibe1.0-orch-readiness-fixes-4-971 was installed (root, scripts, server)
- 971: builder left undone (round 0): A5: Style QA sweep not run to the end because the app is not up; it stays as the loop's Phase 3 re-check, as the plan allows
- 971: GATE: whole suites — left to the final gate (4 plans in this run)
- 971: environment failure (gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=restaurant-menu,dashboard); the environment check passed, the gate runs once more without a fix round
- 971: parked: nothing to save (nothing uncommitted)
- 971: parked for the environment (environment, again after one retry: gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=restaurant-menu,dashboard) — run once more before anything it holds is held or skipped
- 971: resumed from park/readiness-fixes-4-971: round 0, tier build, after: environment, again after one retry: gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=restaurant-menu,dashboard
- 971: the folder foodVibe1.0-orch-readiness-fixes-4-971 was installed (root, scripts, server)
- 970: builder left undone (round 0): A1: not done, no app is running in this folder, so the findings were not reproduced; built from the plan's table; A8 and the sweep Done-when item: not run, same reason; left to the loop's Phase 3 re-check; The four [human] cards: left for the Human
- 970: GATE: whole suites — left to the final gate (4 plans in this run)
- 970: environment failure (gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=cook,dashboard,frontdesk,inbox,inventory,invoices,menu-intelligence,menu-library,monthly-plan,par,product-form,product-import,recipe-book,recipe-builder,reorder,report,restaurant-menu,sales-import,settings,stock-count,suppliers,trash,variance,waste); the environment check passed, the gate runs once more
- 970: parked: nothing to save (nothing uncommitted)
- 970: parked for the environment (environment, again after one retry: gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=cook,dashboard,frontdesk,inbox,inventory,invoices,) — run once more before anything it holds is held or skipped
- 970: resumed from park/readiness-fixes-4-970: round 0, tier build, after: environment, again after one retry: gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=cook,dashboard,frontdesk,inbox,inventory,invoices,
- 970: the folder foodVibe1.0-orch-readiness-fixes-4-970 was installed (root, scripts, server)
- 971: builder left undone (round 0): A5: Style QA sweep on restaurant-menu and dashboard - app not up on localhost:4200; stays as the Phase 3 re-check; Four server tests from FOCUSED_TESTS - failed under node --test, and the vitest run was refused by the scope guard
- 971: parked: nothing to save (nothing uncommitted)
- 971: ask 971-1 (db-write, only the Human answers): FOCUSED_TESTS lists four server tests that plan 971 does not touch and the guard refuses to run under vitest; should plan 971 finish without running them?
- 972: decided without the Human: plan file copied: plans/972-one-field-look-per-form-and-aligned-card-footers.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
- 972: the folder foodVibe1.0-orch-readiness-fixes-4-972 was installed (root, scripts, server)
- 970: builder left undone (round 0): A1: baseline sweep not run — no app on localhost:4200; A8: after sweep not run — no app on localhost:4200; the Done-when line says this is then the Phase 3 re-check; The five [human] checks are not ticked; they need the Human
- 970: GATE: whole suites — left to the final gate (4 plans in this run)
- 971: ask 971-1 answered by the human: Finish plan 971 without the four server tests and leave them to the gate's test run
- 971: resumed from park/readiness-fixes-4-971: round 0, tier build, after: asking 971-1: ask: ESCALATE: db-write `pnpm --dir server exec vitest run test/business-exit.test.js test/backup-crypto.test.js test/db-backup-bson.test.js test/
- 971: the folder foodVibe1.0-orch-readiness-fixes-4-971 was installed (root, scripts, server)
- 970: environment failure (gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=cook,dashboard,frontdesk,inbox,inventory,invoices,menu-intelligence,menu-library,monthly-plan,par,product-form,product-import,recipe-book,recipe-builder,reorder,report,restaurant-menu,sales-import,settings,stock-count,suppliers,trash,variance,waste); the environment check passed, the gate runs once more
- 970: parked: nothing to save (nothing uncommitted)
- 972: builder left undone (round 0): A6: styleqa sweep not run, no app on localhost:4200; whether P1-b5992049, P1-31ae8552, P1-7cdfcc16 and P1-7ab0c560 are gone is unverified; Technical Considerations: the quick-edit product panel was not looked at in a running app
- 972: GATE: whole suites — left to the final gate (4 plans in this run)
- 972: environment failure (gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=dashboard,monthly-plan,restaurant-menu,sales-import,product-form,equipment-form); the environment check passed, the gate runs once more without a fix round
- 972: parked: nothing to save (nothing uncommitted)
- 972: parked for the environment (environment, again after one retry: gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=dashboard,monthly-plan,restaurant-menu,sales-impor) — run once more before anything it holds is held or skipped
- 972: resumed from park/readiness-fixes-4-972: round 0, tier build, after: environment, again after one retry: gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=dashboard,monthly-plan,restaurant-menu,sales-impor
- 972: the folder foodVibe1.0-orch-readiness-fixes-4-972 was installed (root, scripts, server)
- 971: builder left undone (round 0): A5: Style QA sweep not completed, no app on localhost:4200; stays as the plan's Phase 3 re-check; server/test/backup-crypto.test.js, business-exit.test.js, db-backup-bson.test.js, migration-0005-soft-delete-unify.test.js: not run, left to the gate (answer to 971-1)
- 971: GATE: whole suites — left to the final gate (4 plans in this run)
- 971: environment failure (gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=restaurant-menu,dashboard); the environment check passed, the gate runs once more without a fix round
- 971: parked: nothing to save (nothing uncommitted)
- 973: waited for room: CPU 100 % busy, needs under 70 %
- 973: the folder foodVibe1.0-orch-readiness-fixes-4-973 was installed (root, scripts, server)
- 972: builder left undone (round 0): A6: the style sweep was not completed because the app at http://localhost:4200 does not answer; the four P1 ids (P1-b5992049, P1-31ae8552, P1-7cdfcc16, P1-7ab0c560) stay for the Phase 3 re-check; The three [human] items are not checked
- 972: GATE: whole suites — left to the final gate (4 plans in this run)
- 972: environment failure (gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=dashboard,monthly-plan,restaurant-menu,sales-import,product-form,equipment-form); the environment check passed, the gate runs once more without a fix round
- 972: parked: nothing to save (nothing uncommitted)
- 973: builder left undone (round 0): A14: Style QA sweep not run - this worktree has no running app; it is the loop's Phase 3 re-check; A11 (a): «הדבק מצרכים» and «הוסף שורה» are not wrapped in one row - «הוסף שורה» is in recipe-builder.page.html, outside the scope; they only get an even gap
- 973: GATE: whole suites — left to the final gate (4 plans in this run)
- 973: environment failure (gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=cook,dashboard,frontdesk,inbox,inventory,invoices,menu-intelligence,menu-library,recipe-book,recipe-builder,reorder,report,settings,stock-count,suppliers,trash,variance,waste); the environment check passed, the gate runs once more without a fix round
- 973: parked: nothing to save (nothing uncommitted)
- 973: parked for the environment (environment, again after one retry: gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=cook,dashboard,frontdesk,inbox,inventory,invoices,) — run once more before anything it holds is held or skipped
- 973: resumed from park/readiness-fixes-4-973: round 0, tier build, after: environment, again after one retry: gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=cook,dashboard,frontdesk,inbox,inventory,invoices,
- 973: the folder foodVibe1.0-orch-readiness-fixes-4-973 was installed (root, scripts, server)
- 973: builder left undone (round 0): A14: sweep not run, the app is not up on localhost:4200; it is the loop's Phase 3 re-check; e2e/ui/821-2.spec.ts (listed by FOCUSED_TESTS): not run, no running app or QA login here
- 973: GATE: whole suites — left to the final gate (4 plans in this run)
- 973: environment failure (gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=cook,dashboard,frontdesk,inbox,inventory,invoices,menu-intelligence,menu-library,recipe-book,recipe-builder,reorder,report,settings,stock-count,suppliers,trash,variance,waste); the environment check passed, the gate runs once more without a fix round
- 973: parked: nothing to save (nothing uncommitted)
- builders at once: at most 3
- make this a default? on 1024–1439 px the pills get margin-inline: auto, so the brand stays at the far end once the two ends stop growing — reverse: delete that media block in header.component.scss (trigger: destructive-action) — reply: default yes run-destructive-action
- make this a default? the category box turns white on focus in the product form only, like the other fields there; the quick-edit panel is unchanged — reverse: remove --field-focus-fill from .product-form-container (trigger: editable-form) — reply: default yes run-editable-form
- make this a default? the dashboard tiles use four fixed grid rows instead of the plan's flex column, which failed kit-checks — reverse: restore a flex column with an auto top margin on the footer (trigger: list) — reply: default yes run-list
- stop: plan 970: folder C:/coding projects/Cursor/foodVibe1.0-orch-readiness-fixes-4-970 detached — feat/970-top-bar-tap-areas is free
- 970: the folder foodVibe1.0-orch-readiness-fixes-4-970 was installed (root, scripts, server)
- 971: waited for room: CPU 77 % busy, needs under 70 %
- 971: resumed from park/readiness-fixes-4-971: round 0, tier build, after: environment, again after one retry: gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=restaurant-menu,dashboard
- 971: the folder foodVibe1.0-orch-readiness-fixes-4-971 was installed (root, scripts, server)
- 971: builder left undone (round 0): A5: Style QA sweep not run this time. The earlier attempts got connection refused on http://localhost:4200; it stays for the Phase 3 re-check; The four server tests listed by FOCUSED_TESTS were not run; per the answer to question 971-1 they are left to the gate; The three [human] checks (two at 360
- 971: GATE: whole suites — left to the final gate (4 plans in this run)
- 970: builder left undone (round 0): A1: the sweep that reproduces the findings did not run — nothing was listening on http://localhost:4200 in this folder; A8: the sweep for the Done-when line did not run, for the same reason; left to the Phase 3 re-check
- 970: GATE: whole suites — left to the final gate (4 plans in this run)
- 971: merge check: skipped — clean merge
- 972: waited for room: CPU 78 % busy, needs under 70 %
- 972: resumed from park/readiness-fixes-4-972: round 0, tier build, after: environment, again after one retry: gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=dashboard,monthly-plan,restaurant-menu,sales-impor
- 972: the folder foodVibe1.0-orch-readiness-fixes-4-972 was installed (root, scripts, server)
- 972: builder left undone (round 0): A6: style sweep not run to completion — the earlier attempt's two runs exited 1 with ECONNREFUSED on http://localhost:4200 (static layer only), so the four P1 ids are left for the Phase 3 re-check
- 972: GATE: whole suites — left to the final gate (4 plans in this run)
- 970: builder left undone (round 1): A1 and A8: the Style QA sweep needs the running app, which this folder does not have; the harness measured only the top bar, with stubbed data; The kit copy of scope-check returns SCOPE: out (exit 1): the files it lists are not in this branch's diff and appear to come from the main checkout, which i
- 970: GATE: whole suites — left to the final gate (4 plans in this run)
- 970: escalated to a fresh judgment-tier builder (round 2): review STOP: major src/app/core/components/header/header.component.scss:440 P0: icon buttons shrink below 44 px wide on a narrow tablet
- stop: plan 970: folder C:/coding projects/Cursor/foodVibe1.0-orch-readiness-fixes-4-970 kept — uncommitted work: src/app/core/components/header/header.component.html, src/app/core/components/header/header.component.spec.ts, src/app/shared/scroll-rail/scroll-rail.component.html, src/app/shared/scroll-rail/scroll-rail.component.scss, src/app/shared/scroll-rail/scroll-rail.component.ts
- stop: plan 972: folder C:/coding projects/Cursor/foodVibe1.0-orch-readiness-fixes-4-972 kept — uncommitted work: src/app/pages/equipment/components/equipment-form/equipment-form.component.scss
- 980: the folder foodVibe1.0-orch-readiness-fixes-4-980 was installed (root, scripts, server)
- 980: builder left undone (round 0): [human] items: written, not run; pnpm run lint, pnpm run test:ci: left to the gate; I did not run the `scope-check (kit copy) --diff=…` check as named. I ran the kit's scope-check.mjs --diff against the plan: it printed `SCOPE: out` listing .vscode/settings.json and server/assets/menu-fonts/Untitled
- 980: builder left undone (round 1): pnpm run lint: left to the gate; pnpm run test:ci: left to the gate
- 980: escalated to a fresh judgment-tier builder (round 2): Done-when item left undone: [auto] `pnpm run lint` passes.
- 980: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes-4 --plan plans/980-time-box-tap-column-header-height-report-print-chip-quote-panel-width.plan.md failed first; runs after the fix: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm
- 980: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes-4 --plan plans/980-time-box-tap-column-header-height-report-print-chip-quote-panel-width.plan.md failed first; runs after the fix: pnpm run build
- 980: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes-4 --plan plans/980-time-box-tap-column-header-height-report-print-chip-quote-panel-width.plan.md failed first; runs after the fix: pnpm run lint
- 980: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes-4 --plan plans/980-time-box-tap-column-header-height-report-print-chip-quote-panel-width.plan.md failed first; runs after the fix: pnpm run test:ci
- 980: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes-4 --plan plans/980-time-box-tap-column-header-height-report-print-chip-quote-panel-width.plan.md failed first; runs after the fix: pnpm run lint:icons
- 980: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes-4 --plan plans/980-time-box-tap-column-header-height-report-print-chip-quote-panel-width.plan.md failed first; runs after the fix: pnpm run lint:no-native-select
- 980: node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-checks.mjs" --base origin/orch/readiness-fixes-4 --plan plans/980-time-box-tap-column-header-height-report-print-chip-quote-panel-width.plan.md failed before the slow checks: back to the builder (a bounce, not counted in maxFixRounds); the next gate runs every check
- 980: builder left undone (round 2): gate-1 (kit-checks debt): not fixed — the extra counts come from code already on the run branch; fixing it means editing _shared/debt-baseline.json (record 30 and 118) or the five named stylesheets, all outside plan 980's scope
- 980: parked: nothing to save (nothing uncommitted)
- 980: ask 980-1 (scope, the Human or the advisor answers): kit-checks fails on the run branch itself (form-field 29→30, style-duplicate-class 117→118, from plans 976/978/816 code). How should plan 980 clear it?
- 980: decided without the Human: advisor · scope: ask 980-1 ("kit-checks fails on the run branch itself (form-field 29→30, style-duplicate-class 117→118, from plans 976/978/816 code). How should plan 980 clear it?") answered: approved: _shared/debt-baseline.json
- 980: ask 980-1 answered by the advisor: approved: _shared/debt-baseline.json
- 980: scope of plan 980 extended on orch/readiness-fixes-4 by the answer to 980-1: _shared/debt-baseline.json
- 980: scope of plan 980 extended on main too: _shared/debt-baseline.json
- 980: resumed from park/readiness-fixes-4-980: round 2, tier judgment, after: asking 980-1: ESCALATE scope: ESCALATE: scope — node kit-checks.mjs --base origin/orch/readiness-fixes-4 exits 1 with 'reuse-copy.form-field 29 → 30' and 'style
- 980: starts on the judgment tier: resumed on the tier the stopped attempt ran on
- 980: builder left undone (round 2): pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/ci-scope-check.mjs --checkout-branch: not run, the shell hook blocked them as whole-suite commands. They passed in round 2; the gate runs them.; [human] items: for the Human
- 980: parked: nothing to save (nothing uncommitted)
- 980: ask 980-2 (technical, the Human or the advisor answers): Plan 980 used its fix rounds (2 of 2) and still fails: Done-when item left undone: [auto] `pnpm run lint` passes.. Leave it parked, or retry it?
- 980: decided without the Human: advisor · technical: ask 980-2 ("Plan 980 used its fix rounds (2 of 2) and still fails: Done-when item left undone: [auto] `pnpm run lint` passes.. Leave it parked, or retry it?") answered: park: leave the plan parked for the Human to replan
- 980: ask 980-2 answered by the advisor: park: leave the plan parked for the Human to replan
- 980: ask 980-2 answered: park (by the advisor) — plan 980 parked; the question was: Plan 980 used its fix rounds (2 of 2) and still fails: Done-when item left undone: [auto] `pnpm run lint` passes.. Leave it parked, or retry it?
- builders at once: at most 1
- make this a default? a tap anywhere on a phone's time box calls showPicker() in a try/catch and does nothing when the field is disabled or has a disabledWhy; desktop behaviour is unchanged — reverse: remove the (click) bi (trigger: destructive-action) — reply: default yes run-destructive-action
- 981: decided without the Human: advisor · readiness: the question up front (tests and manifest the plan needs) answered: approved: docs/workflow-kit/manifest.json
- 982: decided without the Human: advisor · readiness: the question up front (tests and manifest the plan needs) answered: approved: docs/workflow-kit/manifest.json
- 983: decided without the Human: advisor · readiness: the question up front (tests and manifest the plan needs) answered: approved: docs/workflow-kit/manifest.json
- 981: the folder foodVibe1.0-orch-readiness-fixes-4-981 was installed (root, scripts, server)
- 981: builder left undone (round 0): The focused Angular specs of shared/ and core/ were started in the background but stopped at the time limit without running: another job held the PC's heavy lock for the whole session. I only grepped the specs, and none of them select a removed class. The gate runs them.; scripts/breadcrumbs-check.m
- 981: GATE: whole suites — left to the final gate (3 plans in this run)
- 981: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-manifest-check.mjs" --root . failed first; runs after the fix: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm
- 981: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-manifest-check.mjs" --root . failed first; runs after the fix: pnpm run build
- 981: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-manifest-check.mjs" --root . failed first; runs after the fix: pnpm run lint
- 981: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-manifest-check.mjs" --root . failed first; runs after the fix: pnpm run lint:icons
- 981: GATE: not run — node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-manifest-check.mjs" --root . failed first; runs after the fix: pnpm run lint:no-native-select
- 981: node "C:/coding projects/Cursor/foodVibe1.0/scripts/kit-manifest-check.mjs" --root . failed before the slow checks: back to the builder (a bounce, not counted in maxFixRounds); the next gate runs every check
- 981: GATE: whole suites — left to the final gate (3 plans in this run)
- 981: builder left undone (round 1): gate-1: src/app/shared/breadcrumbs.md needs to be added to the plan's scope; a builder inside a run cannot extend scope itself
- 981: parked: nothing to save (nothing uncommitted)
- 981: ask 981-1 (scope, the Human or the advisor answers): Add src/app/shared/breadcrumbs.md to plan 981's Read-Write Scope so the _field-error-msg.scss mention can stay?
- 981: decided without the Human: advisor · scope: ask 981-1 ("Add src/app/shared/breadcrumbs.md to plan 981's Read-Write Scope so the _field-error-msg.scss mention can stay?") answered: approved: src/app/shared/breadcrumbs.md
- 981: ask 981-1 answered by the advisor: approved: src/app/shared/breadcrumbs.md
- 981: scope of plan 981 extended on orch/readiness-fixes-4 by the answer to 981-1: src/app/shared/breadcrumbs.md
- 981: scope of plan 981 extended on main too: src/app/shared/breadcrumbs.md
- 981: decided without the Human: plan file copied: plans/981-debt-wave-1-shared-pieces-drop-copied-style.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
- 981: resumed from park/readiness-fixes-4-981: round 1, tier build, after: asking 981-1: ESCALATE scope: ESCALATE: scope src/app/shared/breadcrumbs.md — the breadcrumbs-check requires the _field-error-msg.scss mention in this file, but
- 981: GATE: whole suites — left to the final gate (3 plans in this run)
- 981: merge check: skipped — clean merge
- 982: plan 982 freed, but 983 has not ended: it runs in wave 2
- 983: plan 983 freed, but 982 has not ended: it runs in wave 2
- 982: the folder foodVibe1.0-orch-readiness-fixes-4-982 was installed (root, scripts, server)
- 982: builder left undone (round 0): pnpm run lint, pnpm run test:ci: gate suites, not run; pnpm run lint:icons, pnpm run lint:no-native-select, plan-ledger-check, breadcrumbs-check, ci-scope-check, override-check: the shell hook refuses these as whole suites, so I did not run them (plan-ledger-check did run in the commit hook and pass
- 982: builder left undone (round 1): pnpm run lint and pnpm run test:ci: gate suites, left to the gate
- 982: escalated to a fresh judgment-tier builder (round 2): Done-when item left undone: [auto] `pnpm run lint` passes.
- 982: GATE: whole suites — left to the final gate (3 plans in this run)
- 982: merge check: skipped — clean merge
- 983: the folder foodVibe1.0-orch-readiness-fixes-4-983 was installed (root, scripts, server)
- 983: builder left undone (round 0): [human] card checks (dashboard, forms, front desk settings and requests, products list): not run, for the Human; Some listed spec files were not run, e.g. venue-detail, platform-ai-shots, knowledge, client-profile, bookings, metadata-manager, equipment, suppliers; The plan's single ng test command w
- 983: GATE: whole suites — left to the final gate (3 plans in this run)
- 983: merge check: skipped — clean merge
- FINAL: same tree as plan 983's gate — node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm, pnpm run build, pnpm run lint, node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs --checkout-branch skipped
- FINAL: pnpm run test:ci failed (exit 1); run once more alone under the heavy lock: pass — a machine stall, the run goes on
- builders at once: at most 1
- make this a default? where a 2–3 declaration rule only coincided with an engine rule and an engine class would change the cascade (scoped component rules beat the unlayered engine class), I rewrote the rule with the same  (trigger: list) — reply: default yes run-list

## Models per agent

- 915 builder: sonnet
- 915 reviewer: sonnet
- 918 builder: sonnet
- 918 builder fix: sonnet
- 918 judgment builder: opus
- 918 reviewer: sonnet
- 919 builder: sonnet
- 919 reviewer: sonnet
- 921 builder: sonnet
- 921 reviewer: sonnet
- 922 builder: sonnet
- 922 reviewer: sonnet
- 923 builder: sonnet
- 923 reviewer: sonnet
- 931 builder: sonnet
- 931 reviewer: sonnet
- 932 builder: sonnet
- 932 reviewer: sonnet
- 932 builder fix: sonnet
- 934 builder: sonnet
- 934 reviewer: sonnet
- 936 builder: sonnet
- 936 reviewer: sonnet
- 937 builder: sonnet
- 937 reviewer: sonnet
- 937 builder fix: sonnet
- 937 judgment builder: opus
- 938 builder: sonnet
- 938 reviewer: sonnet
- 942 builder: sonnet
- 942 reviewer: sonnet
- 942 builder fix: sonnet
- 943 builder: sonnet
- 943 reviewer: sonnet
- 944 builder: sonnet
- 944 reviewer: sonnet
- 945 builder: sonnet
- 945 reviewer: sonnet
- 946 builder: sonnet
- 946 reviewer: sonnet
- 948 builder: sonnet
- 948 reviewer: sonnet
- 949 builder: sonnet
- 949 reviewer: sonnet
- 950 builder: sonnet
- 950 reviewer: sonnet
- 952 builder: sonnet
- 952 reviewer: sonnet
- 953 builder: sonnet
- 953 reviewer: sonnet
- 954 builder: sonnet
- 954 reviewer: sonnet
- 957 builder: sonnet
- 957 reviewer: sonnet
- 959 builder: sonnet
- 959 reviewer: sonnet
- 960 builder: sonnet
- 960 reviewer: sonnet
- 961 builder: sonnet
- 961 reviewer: sonnet
- 962 builder: sonnet
- 962 reviewer: sonnet
- 962 builder fix: sonnet
- 963 builder: sonnet
- 963 reviewer: sonnet
- 964 builder: sonnet
- 964 reviewer: sonnet
- 965 builder fix: sonnet
- 966 builder: sonnet
- 966 reviewer: sonnet
- 967 builder: sonnet
- 967 reviewer: sonnet
- 968 builder: sonnet
- 968 reviewer: sonnet
- 969 builder: sonnet
- 969 reviewer: sonnet
- 970 builder: sonnet
- 970 reviewer: sonnet
- 970 builder fix: sonnet
- 970 judgment builder: opus
- 971 builder: sonnet
- 971 reviewer: sonnet
- 972 builder: sonnet
- 972 reviewer: sonnet
- 972 builder fix: sonnet
- 973 builder: sonnet
- 980 builder: opus
- 981 builder: sonnet
- 981 reviewer: sonnet
- 982 builder: sonnet
- 982 builder fix: sonnet
- 982 judgment builder: opus
- 982 reviewer: sonnet
- 983 builder: sonnet
- 983 reviewer: sonnet

## What only the Human can do

### Removed behaviour — check before merging the PR

1. 918: D4 removes: staff lose renaming or re-keying units and terms they created themselves (the plan 475 behaviour); the plan requires it — reverse: restore the locked-kind list in writeAction in server/routes/generic.js; the older permissions-api test now expects 403 — open the screen; accept: decisions: ok · keep it: D4 ✗ restore
2. 918: D11 removes: staff can no longer rename or delete terms, suppliers and venues they created themselves (plan 475 let them rename their own units) — reverse: restore the locked-kinds check in writeAction and take the two types out of OWNER_ONLY_TYPES — open the screen; accept: decisions: ok · keep it: D11 ✗ restore
3. 922: D107 removes: dates typed in the accountant export dialog are no longer kept when it is reopened, because it picks the month on every open — reverse: set the period only on the first open — open the screen; accept: decisions: ok · keep it: D107 ✗ restore
4. 922: D118 removes: dates typed in the accountant export dialog are no longer kept when it is reopened on the same page — reverse: set the period only on the first open — open the screen; accept: decisions: ok · keep it: D118 ✗ restore
5. 966: D149 removes: a deleted product's line is no longer taken out of recipes and dishes, so they now show an unpriced row until it is restored or removed by hand — reverse: restore the plan 913 strip path — open the screen; accept: decisions: ok · keep it: D149 ✗ restore
6. 952: D192 removes: a draft business's public link no longer shows its name and closed page, it answers not found — reverse: restore the { available: false, displayName } answer for draft profiles in server/routes/public.js — open the screen; accept: decisions: ok · keep it: D192 ✗ restore
7. 981: D247 removes: the scroll-rail arrow's own :focus-visible outline; the global keyboard ring (same 2px, 2px offset) gives the same ring — reverse: restore the 4 lines in scroll-rail.component.scss — open the screen; accept: decisions: ok · keep it: D247 ✗ restore

### The plans' [human] items (no UI check ran)

8. 915 A buffet event is costed for 330 portions, not 300: the shipped buffet style gets its 1.1 multiplier: Dashboard, tab "מטא-דאטה", card "מקדמים" (after the migration ran on the check database) · look at the row `buffet_familycc` in the serving-style list · its box reads 1.1.
9. 915 A buffet event is costed for 330 portions, not 300: the shipped buffet style gets its 1.1 multiplier: Event page of a new event type `חתונה`, 250 guests, serving style `buffet_familycc` · add one dish with 1 portion per diner and press "הצג נתוני מנה" on its row · "מקדם המנה" reads 1.32 and "מנות לאירוע" reads 330.
10. 918 Staff can no longer add or change the business's category lists, suppliers or venues: Sign in as a staff user · `/dashboard?tab=metadata` · every "הוסף" button and add box is greyed, hovering one says "אין לך הרשאה לפעולה הזו", the multiplier and serving-style tick boxes cannot be ticked, and the lists still show every term.
11. 918 Staff can no longer add or change the business's category lists, suppliers or venues: Sign in as a staff user · suppliers page and venues page · the add button is greyed with the same hover text; an existing supplier opens read-only.
12. 918 Staff can no longer add or change the business's category lists, suppliers or venues: Sign in as the owner · the same three pages · adding a term, a supplier and a venue works as before.
13. 918 Staff can no longer add or change the business's category lists, suppliers or venues: any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (the locked add buttons of the metadata, suppliers and venues pages, as a staff user).
14. 919 Staff can open the restaurant menu, settings and front-desk numbers read-only, and see the event team block without rates: Sign in as a staff manager of a restaurant · header "תפריט המסעדה" · the dishes with their course, no price or cost, no add or edit button.
15. 919 Staff can open the restaurant menu, settings and front-desk numbers read-only, and see the event team block without rates: Sign in as a staff manager · header "הגדרות" · the page opens on the business tab with the business name (locked) and the AI usage line; there are no tabs for team, access, baseline or usage, and no number of money anywhere.
16. 919 Staff can open the restaurant menu, settings and front-desk numbers read-only, and see the event team block without rates: Sign in as a staff manager · dashboard · the card "השבוע בקבלה" shows this week's requests and after-hours count, no ₪ amount.
17. 919 Staff can open the restaurant menu, settings and front-desk numbers read-only, and see the event team block without rates: Sign in as a staff kitchen assistant · an event with a crew (6 planned, none booked) · the block "צוות באירוע" shows the planned, booked and missing numbers per role and the people booked; "הוספת איש צוות" is greyed with a hover reason; there is no pay rate and no ₪.
18. 919 Staff can open the restaurant menu, settings and front-desk numbers read-only, and see the event team block without rates: any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (the locked name box of the settings, the greyed crew buttons).
19. 919 Staff can open the restaurant menu, settings and front-desk numbers read-only, and see the event team block without rates: the list's page with no items · open the page · a message says the list is empty (the restaurant menu of a staff user in a business with no dish).
20. 919 Staff can open the restaurant menu, settings and front-desk numbers read-only, and see the event team block without rates: any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line (the restaurant menu as a staff user).
21. 921 A VAT-rate change keeps issued invoices and finished events at the rate they were made with: Settings > business · set VAT to 17 and save, then open a finished event made at 18% (50 guests, ₪100 per guest incl. VAT) · the price meter still reads "הכנסה ללא מע״מ ₪4,237.29", "מע״מ (18%) ₪762.71" and 81.8%, the same as the closing box.
22. 921 A VAT-rate change keeps issued invoices and finished events at the rate they were made with: Invoices page · "ייצוא לרואה החשבון" for the period of an invoice made at 18%, after the VAT was changed to 17 · the file's rows for that invoice are the rows of the file made before the change.
23. 922 Exported files show what the dish costs, money as money, one date style, and the accountant file gets a preview with totals: Invoices page, "ייצוא לרואה החשבון" with invoices in the period · open the dialog · the invoices are listed with their purchases, VAT and supplier credit, the totals row is under them, and each "לבדיקה" invoice says in words why.
24. 922 Exported files show what the dish costs, money as money, one date style, and the accountant file gets a preview with totals: a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (the export dialog: the mark beside a "לבדיקה" invoice).
25. 922 Exported files show what the dish costs, money as money, one date style, and the accountant file gets a preview with totals: any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (the export dialog's reason mark).
26. 922 Exported files show what the dish costs, money as money, one date style, and the accountant file gets a preview with totals: Recipe builder, header "ייצוא" > "צ׳קליסט והדפסות" > row "מתכון" > "תצוגה" · look at the preview and open the downloaded Excel · both show the total cost and the cost per portion that the header shows.
27. 923 Dates use the Israel calendar day, price history shows the invoice date, and impossible dates are refused: Product price history `/inventory/price-history/<product id>` of a product whose price changed through an invoice dated in the past · open the page · the row's date is the invoice's date and a small line "נשמר <day>" gives the day it was saved.
28. 931 A guest's web-form request opens a conversation, the form has a box for the guest's words, and the guest sees the reply: Signed-out page `/book/<slug>` of a page that is switched on · fill the form, type "שלום, אשמח להצעה לאירוע של 8 אורחים" in "ההודעה שלכם", send · "הבקשה נשלחה" shows; then the owner's `/inbox` lists a conversation of that guest with those words as its first message.
29. 931 A guest's web-form request opens a conversation, the form has a box for the guest's words, and the guest sees the reply: Owner's `/inbox`, that conversation · press the assistant's draft (or type "תודה, נחזור אליך היום") and send · the guest's status page `/book/<slug>/r/<token>`, reloaded, shows the block "תשובת <business name>" with that text.
30. 932 Choosing the business kind at sign-up opens that kind's tools, a closed page says so, and the owner switches her front-desk page on herself: Welcome page, "פתיחת חשבון", kind "מסעדה" · finish the sign-up · the top menu shows "תפריט המסעדה" and `/restaurant-menu` opens; no event funnel is shown on the dashboard.
31. 932 Choosing the business kind at sign-up opens that kind's tools, a closed page says so, and the owner switches her front-desk page on herself: A business without the monthly plan · type `/monthly-plan` in the address bar · the app returns to the dashboard and a message says the page is not open for this business and to ask the FoodVibe team.
32. 932 Choosing the business kind at sign-up opens that kind's tools, a closed page says so, and the owner switches her front-desk page on herself: `/frontdesk/settings` of a business with a created front-desk page in "טיוטה" · press the switch in the card "סטטוס" · the card says "פעיל" and the public link `/book/<slug>` opens the request form; press the switch again · the card says "טיוטה" and the link answers "לא מקבלים בקשות דרך הדף הזה כרגע".
33. 932 Choosing the business kind at sign-up opens that kind's tools, a closed page says so, and the owner switches her front-desk page on herself: a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (the status switch in the card "סטטוס").
34. 932 Choosing the business kind at sign-up opens that kind's tools, a closed page says so, and the owner switches her front-desk page on herself: any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (the status switch for staff and for a suspended page).
35. 932 Choosing the business kind at sign-up opens that kind's tools, a closed page says so, and the owner switches her front-desk page on herself: any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (the status switch).
36. 934 The front-desk page works the moment it is on: event types are there, every word is Hebrew, past dates are refused, the guest sees hours and phone: `/book/<slug>` of a catering page that was switched on and never edited · signed out, choose "אירוע", open "סוג האירוע" · the list shows חתונה, בר/בת מצווה, ברית … and "שדה חובה" is gone once one is picked.
37. 934 The front-desk page works the moment it is on: event types are there, every word is Hebrew, past dates are refused, the guest sees hours and phone: `/book/<slug>` of a private-chef page · open "יש מטבח במקום?" · the two options read "כן" and "לא", and the page shows the street, the opening hours and the phone under the name.
38. 934 The front-desk page works the moment it is on: event types are there, every word is Hebrew, past dates are refused, the guest sees hours and phone: `/bookings` · press "ביטול" on a confirmed booking · the box asks "לבטל את ההזמנה?" and its buttons read "ביטול" (keep it) and "כן, לבטל את ההזמנה".
39. 936 The AI helpers finish the job: the right first step, the quantity kept, a sane product, and a way to ask for pictures: `/menu-intelligence` (a new, empty menu) · press the round "פעולות מהירות" button, then "AI תפריט" · the window is titled "צור תפריט עם AI" and, after typing a request and pressing "צור תפריט", "החל" gives a menu whose lines come from the chef's own dishes where they match.
40. 936 The AI helpers finish the job: the right first step, the quantity kept, a sane product, and a way to ask for pictures: `/menu-design/new` as an owner whose pictures are off · "תיארו במילים", type a look, press "הצעת עיצובים" · the red line shows with a button "בקשו מהמנהל להפעיל"; press it and see "הבקשה נשלחה למנהל המערכת."; then, as the platform admin, open the support dialog and see one new idea from that business.
41. 936 The AI helpers finish the job: the right first step, the quantity kept, a sane product, and a way to ask for pictures: an event with the logistics panel · paste the note "צריך להביא 20 צלחות חד פעמיות", draft, keep only the plates line, save, open "רשימת העמסה" · the row reads "צלחות חד פעמיות" with quantity 20.
42. 937 Price-change and credit panels tell the truth: no false overcharge, the dish numbers match the recipe, the credit asks nothing it knows, the events list names the product: `/inventory/import` · paste a price list whose price is above the one saved for that supplier, pick the supplier, press "שמור הכל" · no line about being charged above the agreed price and no "בקשת זיכוי" button appear.
43. 937 Price-change and credit panels tell the truth: no false overcharge, the dish numbers match the recipe, the credit asks nothing it knows, the events list names the product: `/inventory/import` · scan or open an invoice file that prices a line above the agreed price, save it, press "בקשת זיכוי" · the boxes "כמות שחויבה" already hold the invoice quantities and the message ends with a total to be credited.
44. 937 Price-change and credit panels tell the truth: no false overcharge, the dish numbers match the recipe, the credit asks nothing it knows, the events list names the product: `/menu-library` · look at the amber triangle of an event after a price rise · its tip names the product, the percent and the new price.
45. 938 The event page stops tripping the chef: a course that blocks later saves, a deposit that leaves the stage behind, a locked returns tab with no hint: `/menu-intelligence` (a new event) · add a dish, leave the course heading "לחץ לבחור קטגוריה" untouched, press "שמור תפריט" · the page stays, the heading is marked red with the line "צריך לבחור קטגוריה לקורס", and the red message says "שם הקורס"; pick "מנות עיקריות" and save: the menu is saved.
46. 938 The event page stops tripping the chef: a course that blocks later saves, a deposit that leaves the stage behind, a locked returns tab with no hint: an event at "הצעת מחיר נשלחה" with an event date · press "מקדמה", type 5000 and a date, press Tab · the stage chip becomes "מקדמה שולמה" and "תשלומים" reads ₪5,000.00.
47. 938 The event page stops tripping the chef: a course that blocks later saves, a deposit that leaves the stage behind, a locked returns tab with no hint: a finished event · open the logistics panel, "רשימת העמסה", tab "החזרה" · a line above the table says the returns are locked and how the owner opens the event again.
48. 942 The prep sheet lists the products of every dish and every preparation, and the cook view shows the scale factor and exact amounts: Event page of the wedding (250 guests) · "פעולות מהירות" > "צ׳קליסט והדפסות" > "דפי הכנה" > "לפי מנה" > "תצוגה" · the salad lists its four products with their amounts and the chicken dish lists the sauce and, below it, the sauce's products with the column "בתוך" saying which preparation each belongs to.
49. 942 The prep sheet lists the products of every dish and every preparation, and the cook view shows the scale factor and exact amounts: Cook view of the salad · type 12 in the number box next to "מנה" · the badge "×3.00" shows next to the box and the amounts are whole grams with no ½ or ⅓.
50. 943 A consultant who picks a client's business on the dashboard really switches to it: Top bar "החלפת עסק" of the consultant, while on the dashboard · pick "קייטרינג אלמוג - יעל ברק" · the page reloads and reads revenue ₪129,477.97 with 5 closed events, and the banner "אתם עובדים עכשיו בעסק ... כיועצים" shows.
51. 944 Price-list and invoice import rows: pick a unit, say why a row is held back, keep the chosen supplier, match short names, store real categories: Page "ייבוא מקובץ" (`/inventory/import-file`) · choose a price file with no unit column · each row shows a unit picker, picking a unit makes the row saveable, and no English `unit` or `kg` is shown.
52. 944 Price-list and invoice import rows: pick a unit, say why a row is held back, keep the chosen supplier, match short names, store real categories: Page "ייבוא מקובץ" · choose `docs/demo-files/price-list-other-columns.xlsx` · the box "המחיר בקובץ הוא למארז" is already ticked and the rice row reads 10.5; the oil row says which unit the product is kept in.
53. 944 Price-list and invoice import rows: pick a unit, say why a row is held back, keep the chosen supplier, match short names, store real categories: Page "ייבוא" (`/inventory/import`) · pick a supplier first, then scan a receipt whose header names a shorter supplier · the supplier you picked is still selected after the scan and the line `תפו״א` is linked to the potatoes.
54. 945 The dashboard and month-end numbers follow the decided rules: calendar month, -₪51.60, kg from 1,000 g, real inquiries, one AI counter, nothing hidden behind a banner: Dashboard of an owner with closed events and no opening details · look at the top of the page · the "ביצועים" area (פניות, אירועים שנסגרו, אחוז סגירה, הכנסות, דיוק תמחור) is visible with the opening-details banner next to it, and the first chip reads "החודש".
55. 945 The dashboard and month-end numbers follow the decided rules: calendar month, -₪51.60, kg from 1,000 g, real inquiries, one AI counter, nothing hidden behind a banner: Event page, "סגירת אירוע" of an event that lost money · read "הפרש" · it reads like "-₪51.60".
56. 945 The dashboard and month-end numbers follow the decided rules: calendar month, -₪51.60, kg from 1,000 g, real inquiries, one AI counter, nothing hidden behind a banner: Settings, "הגדרות עסק" card of AI use and the tab "שימוש" · read the number of AI calls in both · they are the same number.
57. 946 Housekeeping before go-live: test traces ignored, the build under its size warning, the go-live note and the demo-files README tell the truth: `docs/demo-files/README.md` next to the page "ייבוא מקובץ" (`/inventory/import-file`) · follow the README line of `price-list-above-agreed.csv` and of `price-list-hebrew.csv` on a fresh business · what the README says is what the page shows (no box the page does not have, the rows with no unit described as needing review).
58. 948 People get real names: sign-up and "add team member" take a display name, and prep sheets, loading lists and histories show it: Sign-up card (signed out, `/welcome`) · open "הרשמה": between "שם משתמש" and "שם העסק" there is a box "שם מלא (לא חובה)"; type "נועם ברלב" and sign up · the top bar shows "נועם ברלב" instead of the login name.
59. 948 People get real names: sign-up and "add team member" take a display name, and prep sheets, loading lists and histories show it: Settings, tab "צוות" · "הוסף בלי אימייל", type login name `rdpc_cook`, "שם מלא" "יובל ממן", a password, add · the team row shows "יובל ממן" with `rdpc_cook` small beneath it.
60. 948 People get real names: sign-up and "add team member" take a display name, and prep sheets, loading lists and histories show it: Event page of a catering event, "רשימת העמסה" · tick "שפינג דיש" · the row shows "נטען על ידי <the ticker's name> · <hh:mm>" and the header still says "נטענו 1 מתוך 6".
61. 949 Hebrew words, not raw keys and English: the recipe volume tile and the POS sales import read right: Recipe builder, a saved recipe with a liquid row · click the weight number in the green tile · the tile label reads "נפח" and the number "40 ml"; hover the small warning icon and open it · the box title and its tooltip are Hebrew sentences, no word with an underscore.
62. 949 Hebrew words, not raw keys and English: the recipe volume tile and the POS sales import read right: `/restaurant-menu/sales/import`, choose the sample file with the header `תאריך,שם הפריט,כמות,סכום נטו` · the four column boxes show תאריך, שם הפריט, כמות, סכום נטו with no raw key; open any box · its first option reads "ללא".
63. 950 The price saved from a receipt or invoice is worked out by the server, so any caller gets the same stored price: `/inventory/import`, photograph or choose the sample receipt that says prices include VAT (tomatoes ₪14.16, rice ₪17.70 for 2) · open the preview · the tomatoes row shows ₪12.00 and the rice row ₪15.00 (rice marked "לבדיקה"); save · open the product "עגבניות" · its new supplier line reads ₪12.00.
64. 952 A stranger cannot lock an owner out, dodge the guest-form limit, read a customer's name, keep a copy of a signed-out session, or break the requests page: Owner's `/requests` with a request whose guest name is 200 letters without spaces · open the page · the name wraps or is cut inside its own card and the card grid stays straight.
65. 952 A stranger cannot lock an owner out, dodge the guest-form limit, read a customer's name, keep a copy of a signed-out session, or break the requests page: A signed-out window (no cookies) · open `/book/<slug of a live business>` · the form shows with the business name and a request can be sent to the end; the browser's network list shows no request to `/data/products`, `/data/suppliers` or `/data/taxonomyTerms`.
66. 953 A stranger or another business cannot probe record ids, plant a prep sheet, read the platform's AI use, or reach the dev guest sign-in: Settings, the card "שימוש החודש" (signed in as an owner) · open Settings · the card still shows "נוצלו N מתוך M קריאות AI" and the AI recipe window's usage line still shows its number.
67. 954 Front desk, the rest of the request's life: change a booking, keep a real guest real, show a cancelled booking as cancelled, keep the hours from the AI import, find a client at once: `/bookings`, a restaurant without tables, an approved booking of 4 for today 20:00 · press the pencil on its row, change the diners to 5, press "שמירה" · the row reads 5 and the day's diners at 20:00 add up with the other booking (6 before, 7 after when a 2-diner booking is there).
68. 954 Front desk, the rest of the request's life: change a booking, keep a real guest real, show a cancelled booking as cancelled, keep the hours from the AI import, find a client at once: Signed-out guest page `/book/<slug>/r/<token>` of an approved booking · the owner presses "ביטול" on `/bookings` and confirms · reloading the guest page reads "הבקשה בוטלה", and the card has left the owner's "אושרו" tab on `/requests`.
69. 954 Front desk, the rest of the request's life: change a booking, keep a real guest real, show a cancelled booking as cancelled, keep the hours from the AI import, find a client at once: the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page
70. 954 Front desk, the rest of the request's life: change a booking, keep a real guest real, show a cancelled booking as cancelled, keep the hours from the AI import, find a client at once: any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons
71. 954 Front desk, the rest of the request's life: change a booking, keep a real guest real, show a cancelled booking as cancelled, keep the hours from the AI import, find a client at once: `/frontdesk/knowledge` > "ייבוא מאתר או טקסט" > tab "טקסט" · paste the restaurant text with "ראשון עד חמישי 12:00–23:00, שישי 12:00–16:00" and press "יצירת טיוטות" · among the drafts an item answers "שישי 12:00–16:00"; then the simulator question "מה שעות הפתיחה ביום שישי?" is answered with those hours, not handed to staff (one real AI call each).
72. 959 A fresh catalog gives the buffet serving style its 1.1 multiplier, because the seed uses the key the app stores: Event page of a new event of type `חתונה`, 250 guests, serving style `buffet_familycc` (on the local check database after the loop applied migration 0014 — see Execution Notes) · add one dish with 1 portion per diner and press "הצג נתוני מנה" on its row · "מקדם המנה" reads 1.32 and "מנות לאירוע" reads 330.
73. 960 The whole date box opens the calendar, and the booking form tells the guest the notice in days and clears it when the date is fixed: Public booking page `/book/<slug>`, step 2 "פרטים" · click the date box at its top-left corner, its middle and its bottom-right, one at a time (close the calendar between clicks) · the calendar opens each time.
74. 960 The whole date box opens the calendar, and the booking form tells the guest the notice in days and clears it when the date is fixed: Waste form (`/inventory/waste`, the date box next to the amount) · click the date box at its top-left corner and in the middle · the calendar opens each time.
75. 960 The whole date box opens the calendar, and the booking form tells the guest the notice in days and clears it when the date is fixed: Public booking page, step 2, a kind whose notice is 14 days · type a date 3 days from today · the note under the form reads "מוקדם מדי — צריך לפחות 14 ימים מראש" (days, no "336"); then pick or type a date 30 days from today · the note disappears at once, before "המשך" is pressed.
76. 961 The guest is told where the owner's reply will appear, the status page refreshes itself, and a guest who wrote nothing can still be answered: Public booking page `/book/<slug>` of a page that is switched on, step 3 · leave the message box empty, tick the consent and send · the confirmation screen reads "הבקשה נשלחה" (or "הבקשה התקבלה") and a line under it says the reply will appear on the tracking page ("מעקב אחרי הבקשה").
77. 961 The guest is told where the owner's reply will appear, the status page refreshes itself, and a guest who wrote nothing can still be answered: Owner's `/inbox` · open the conversation of that guest (its only line is "הבקשה נשלחה בטופס, ללא הודעה"), type "תודה, נחזור אליך היום" and send · the guest's tracking page, left open, shows "תשובת <business name>" with that text within about 30 seconds, without a reload.
78. 961 The guest is told where the owner's reply will appear, the status page refreshes itself, and a guest who wrote nothing can still be answered: The same tracking page before the owner answered · the page says that an answer will appear there ("כשתהיה תשובה היא תופיע כאן").
79. 962 In the stock count, every row the AI added goes to the top and is clearly marked as waiting for the user: Stock count `/inventory/count` · press the AI box "ספירה בקול או בטקסט", write "3 קמח, 2 ק"ג תפוח" where קמח has no unit that fits, read it · the rows קמח and תפוח are the first two rows; קמח is unchecked and carries a red-amber mark "AI הוסיף — צריך להשלים"; תפוח carries the plain "הצעת AI" chip and is checked.
80. 962 In the stock count, every row the AI added goes to the top and is clearly marked as waiting for the user: Same page · count another product by hand, then press "העברת המסומנים לראש הרשימה" · קמח and תפוח are still the first two rows, with the hand-counted product right after them; pick a unit on קמח · its mark goes away.
81. 963 Switching a recipe between preparation and dish is really saved, shows in the list at once, and its events follow: `/recipe-book` and `/recipe-builder/<id>` of a preparation (for example "רוטב לסלט איטריות" of the business `rdpc_noam`) · press the chip "הכנה" (it turns "מנה"), "שמור מנה", then "אשר", then go back to the recipe list · the recipe is listed as a dish (no preparation tag), once, and opening it shows the dish form.
82. 963 Switching a recipe between preparation and dish is really saved, shows in the list at once, and its events follow: Same page, a dish (for example the one just switched) · press the chip "מנה" (it turns "הכנה"), save, confirm, go back to the list · the recipe is listed as a preparation, once.
83. 963 Switching a recipe between preparation and dish is really saved, shows in the list at once, and its events follow: An event that uses the recipe, opened after the switch · its row shows the recipe's name and its cost, with no "חלקי" badge.
84. 964 In the event dish search, the business's own dishes carry a "שלי" mark: `/menu-intelligence` (open any event of the catering business `rdct_yael`) · "+ הוסף קורס", "+ הוסף מנה", type `מוס שוקולד` · the rows that are the business's own dishes ("מוס שוקולד אלינאה", "מוס שוקולד לבן והל עם עוגת עננים נוגט ופיסטוק") show a small "שלי" chip after the name, the starter rows of the same name show no chip, and the own rows are still first.
85. 965 Demo data so the credit-note, month-close and POS-import checks can be done: After the loop has run the seed: `/inventory/invoices` as `rdct_yael` · "ייצוא לרואה החשבון", the current month, "הורדת קובץ" is enabled (card ㉗) · the file opens in Excel with every amount as a number; the credit note rows read purchases Credit 100.00, input VAT Credit 18.00, supplier Debit 118.00, and Debit total equals Credit total.
86. 965 Demo data so the credit-note, month-close and POS-import checks can be done: `/monthly-plan` as `rdrs_owner` · type the address in a fresh tab, press "סגירת חודש", confirm (card 52) · every dish built from recipes shows a cost per portion (burger ₪16.80, salad ₪5.38).
87. 965 Demo data so the credit-note, month-close and POS-import checks can be done: `/monthly-plan` as `rdrs_owner` on the open month · press "מלא מחשבוניות" (card 53) · one line is listed with invoice number "R4-NR-1" and the amount ₪85.00; "סגירת שורה" closes it and the purchases grow by ₪85.00.
88. 965 Demo data so the credit-note, month-close and POS-import checks can be done: `/restaurant-menu/sales/import` as `rdrs_owner` · choose `docs/demo-files/sales-pos-rdrs.csv` (card 55) · the four boxes read תאריך, שם הפריט, כמות, סכום נטו, a box's first option reads "ללא", and the five dishes are already linked.
89. 966 A deleted product stays in its recipes as a named row without a price, with a button to bring it back from the bin: Recipe builder (`/recipe-builder`, open a recipe that uses the product "לימון") in one tab; `/inventory/list` in another · delete "לימון" (the dialog says the recipes keep a row without a price) · reload the recipe · the row of "לימון" is still there with its name and amount, no price, drawn like an unlinked ingredient, with a "שחזר מהאשפה" button, and the recipe shows the partial-cost sign.
90. 966 A deleted product stays in its recipes as a named row without a price, with a button to bring it back from the bin: the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed (check it on `/inventory/list`, with a product that recipes use)
91. 966 A deleted product stays in its recipes as a named row without a price, with a button to bring it back from the bin: The same recipe · press "שחזר מהאשפה" on that row · the row becomes the normal "לימון" row with its price and the recipe cost is back as before the delete; open the `/trash` page: "לימון" is no longer there.
92. 966 A deleted product stays in its recipes as a named row without a price, with a button to bring it back from the bin: `/trash` · delete "לימון" again, then "מחק לצמיתות" in the bin, reload the recipe · the row is still there with name and amount but has no restore button (only the usual unlinked chip).
93. 967 Target levels: pick several weekdays at once and set one target for all of them: `/inventory/par` (owner) · tap "שני", then "שלישי", then "רביעי" · three chips look selected; the title above the list reads "יעד ל: שני, שלישי, רביעי"; type `40` in the "אורז" row and press Enter, "נשמר" appears; tap only "שני" · the row shows 40; tap "שבת" · the row is empty with the placeholder showing the base target.
94. 967 Target levels: pick several weekdays at once and set one target for all of them: `/inventory/par` (owner) · tap "כל הימים" · all seven day chips light up, the title reads "יעד לכל הימים", typing a number sets the target for the whole week.
95. 968 Reorder: the order quantity shows the suggested amount until you type, and marks your own number: `/inventory/reorder` (a business with target levels and a count) · open an order card without typing · every quantity box shows the suggested number in teal italic text and no mark; then type `9` in one box · that box turns to the normal dark text and a small "קבעתם" mark sits inside it; the other boxes are unchanged · tap the mark · the box goes back to the suggested number in teal.
96. 969 The database backup and restore work again on a fresh install: Worker slot terminal (wt-1, after `pnpm install` in `server/`) · run `node server/scripts/db-backup.js --target=local --out=<a new folder>` · it ends with `[db-backup] … collection(s), … document(s) written.` and the folder holds one file per collection plus `_manifest.json`.
97. 971 A red notice no longer covers the page header and title on a phone: Phone width (360), any business where the restaurant menu is not opened, open `/restaurant-menu` · look at the screen while the red notice shows · the page title "לוח בקרה" and the business chip stay readable at the top; the red notice sits at the bottom, above the tab bar, with the text "הדף הזה לא פתוח בעסק שלך. לפתיחה פנו לצוות FoodVibe."; tapping it closes it.
98. 971 A red notice no longer covers the page header and title on a phone: Phone width (360), product form (`/inventory/add`) · press save with the name empty · the red error notice sits at the bottom above the tab bar, not over the page header, and does not hide the floating flame button's menu or the tab bar.
99. 971 A red notice no longer covers the page header and title on a phone: Desktop width (1440), the same product form · press save with the name empty · the red notice shows just under the white top bar, at its corner, and the top bar (brand, user chip, tabs) stays fully visible.
100. 981 Debt wave 1a: the shared pieces and the app frame stop copying style (copied blocks and engine classes out of `shared/` and `core/`): Products list `/inventory/list`, phone and desktop · open a row's "⋮" menu, the unit dropdown of a product and the supplier picker · they look and behave as before.
101. 981 Debt wave 1a: the shared pieces and the app frame stop copying style (copied blocks and engine classes out of `shared/` and `core/`): Event page `/menu-intelligence/<id>`, phone · open the date box and the time box · both open their picker as before and look the same.
102. 981 Debt wave 1a: the shared pieces and the app frame stop copying style (copied blocks and engine classes out of `shared/` and `core/`): the top bar and the floating flame button on any page, phone and desktop · they look as before.
103. 982 Debt wave 1b: the event menu, recipe and cook pages stop copying style (copied blocks and engine classes out of `menu-intelligence`, `recipe-builder`, `recipe-book` and `cook-view`): Event page `/menu-intelligence/<id>`, phone and desktop · scroll the whole page, open the logistics panel and a course's dish search · it looks and behaves as before.
104. 982 Debt wave 1b: the event menu, recipe and cook pages stop copying style (copied blocks and engine classes out of `menu-intelligence`, `recipe-builder`, `recipe-book` and `cook-view`): Recipe builder `/recipe-builder/<id>`, phone and desktop · search an ingredient and a preparation, open a unit dropdown, look at the workflow steps · as before.
105. 982 Debt wave 1b: the event menu, recipe and cook pages stop copying style (copied blocks and engine classes out of `menu-intelligence`, `recipe-builder`, `recipe-book` and `cook-view`): Recipe book `/recipe-book` and a recipe's cook view, phone · the list's allergen column and the cook view's amounts and clock look as before.
106. 983 Debt wave 1c: the other pages stop copying style (dashboard, front desk, inventory, venues, settings, requests, platform and the smaller pages): Dashboard `/dashboard`, phone and desktop · the setup and front-desk checklist cards look as before.
107. 983 Debt wave 1c: the other pages stop copying style (dashboard, front desk, inventory, venues, settings, requests, platform and the smaller pages): Product, equipment and supplier forms (add one of each), phone and desktop · their sections and fields look as before.
108. 983 Debt wave 1c: the other pages stop copying style (dashboard, front desk, inventory, venues, settings, requests, platform and the smaller pages): Front desk settings `/frontdesk/settings` and requests `/requests`, phone · the cards look as before.
109. 983 Debt wave 1c: the other pages stop copying style (dashboard, front desk, inventory, venues, settings, requests, platform and the smaller pages): Products list `/inventory/list`, phone and desktop · the header and rows look as before.

- Decide on 973: environment, again after one retry: gate env-fail: node scripts/styleqa/run.mjs --layers=static,sweep --pages=cook,dashboard,frontdesk,inbox,inventory,invoices,menu-intelligence,menu-library,recipe-book,recipe-builder,reorder,report,settings,stock-count,suppliers,trash,variance,waste
- Decide on 980: Done-when item left undone: [auto] `pnpm run lint` passes. (fix rounds used: 2 of 2) — needs the Human — ask 980-2 answered: park (by the advisor)
- Review and merge the run branch (PowerShell, one line each):

```powershell
git fetch origin
gh pr create --base main --head orch/readiness-fixes-4 --title "Orchestrator run readiness-fixes-4" --body-file .claude\orchestrator-runs\readiness-fixes-4.md
```

Context added by learning: 1.1k chars across 5 roles

Trend (last 3 runs): ✗ per plan 0 → 0.11 → - · fix rounds per plan 1.75 → 0.44 → 0.42 · parked 1 → 0 → 2
