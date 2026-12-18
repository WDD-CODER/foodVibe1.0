# Orchestrator run readiness-fixes-4

Run branch: `orch/readiness-fixes-4` (from `origin/main` at a7a0b76) · started 2026-12-17T20:11:23.160Z · finished 2026-12-18T04:58:29.797Z
Result: 11 merged, 0 parked, skipped or left out, 11 in the run (counted from git and status.json).
`main` untouched: yes (4 plan/todo file(s) changed on main) — origin/main is 86f59b6.

## Stops

- attempt 1 · 2026-12-17T22:20:43.265Z · final gate failed: pnpm run test:ci — TOTAL: 1 FAILED, 5607 SUCCESS — no plan in this run changed the failing files — may be this machine (try the same command on the run's base commit)
- attempt 2 · 2026-12-18T02:23:13.020Z · final gate failed: pnpm run test:ci — TOTAL: 1 FAILED, 5640 SUCCESS — no plan in this run changed the failing files — may be this machine (try the same command on the run's base commit)

Final gate: ok (attempt 1)

## Decided without you

7 decision(s) the run made itself. Read them before `merge it`; each says how to undo it.

### Scope (2)

- plan 921 · advisor · scope: ask 921-2 ("test:server fails on the run branch itself at server/test/dish-analysis-store.test.js:88 (plan 917 made the dish name a staff field). May plan 921 fix that test") answered: approved: server/test/dish-analysis-store.test.js
  - why: scope: 1 path(s) inside the repo, none sensitive (1 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- server/test/dish-analysis-store.test.js (drops the plan's change to that file), commit, push
- plan 942 · advisor · scope: ask 942-1 ("May plan 942 also edit the prep-sheets component spec and add the two pieces its Reuse Check names to docs/brain/component-families.md?") answered: approved: src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.spec.ts, docs/brain/component-families.md
  - why: scope: 2 path(s) inside the repo, none sensitive (2 of 5 for this plan)
  - undo: before merge it: on the run branch, git checkout origin/main -- src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.spec.ts docs/brain/component-families.md (drops the plan's change to those files), commit, push

### Retry or park (2)

- plan 921 · advisor · technical: ask 921-1 ("Plan 921 failed twice for the same reason (gate: pnpm run test:server). Leave it parked, or retry it?") answered: retry: a fresh judgment-tier builder with the hand-off and this answer
  - why: technical: one retry on the judgment tier with the hand-off
  - undo: nothing to undo: the retry is checked by the same gate and review; a second failure parks; the first attempt is kept on park/readiness-fixes-4-921
- plan 921 · advisor · technical: ask 921-3 ("Plan 921 used its fix rounds (1 of 2) and still fails: review STOP: major src/app/core/engine/event-pricing.ts:164 done-when: saving a finished event replaces i") answered: park: leave the plan parked for the Human to replan
  - why: technical: the judgment-tier builder already failed — INV-1: no third builder, parked for the Human
  - undo: replan it, or answer with a new approach and relaunch the run — the work is kept on park/readiness-fixes-4-921

### Written a different way (1)

- plan 957 · plan file copied: plans/957-run-branch-tests-green-again.plan.md was on main but not on orch/readiness-fixes-4: the run copied it there (one commit) instead of asking
  - why: the plan was saved after the run branch was cut
  - undo: nothing to undo: the same file as on main

### Other (2)

- plan 942 · design: [design:cook-amount] new family cook-amount (nearest family: none) — picture: (no picture: no catalog page set)
  - why: the plan added a design piece; no ui.catalogRoute is set, so no picture was taken
- plan 942 · design: [design:event-ingredient-lines] new family event-ingredient-lines (nearest family: event-timeline) — picture: (no picture: no catalog page set)
  - why: the plan added a design piece; no ui.catalogRoute is set, so no picture was taken

## Plans

| Plan | State | Rounds | Builder tier | Merge | Why |
| --- | --- | --- | --- | --- | --- |
| 915 A buffet event is costed for 330 portions, not 300: the shipped buffet style gets its 1.1 multiplier | merged | 0 | build | 8555d06 |  |
| 918 Staff can no longer add or change the business's category lists, suppliers or venues | merged | 2 | build → judgment | c54ec44 |  |
| 919 Staff can open the restaurant menu, settings and front-desk numbers read-only, and see the event team block without rates | merged | 0 | build | 53c48e1 |  |
| 921 A VAT-rate change keeps issued invoices and finished events at the rate they were made with | merged | 0 | build | 6b0988f |  |
| 931 A guest's web-form request opens a conversation, the form has a box for the guest's words, and the guest sees the reply | merged | 0 | build | 2f2e33d |  |
| 932 Choosing the business kind at sign-up opens that kind's tools, a closed page says so, and the owner switches her front-desk page on herself | merged | 1 | build | b4dc888 |  |
| 936 The AI helpers finish the job: the right first step, the quantity kept, a sane product, and a way to ask for pictures | merged | 0 | build | 3461c6c |  |
| 937 Price-change and credit panels tell the truth: no false overcharge, the dish numbers match the recipe, the credit asks nothing it knows, the events list names the product | merged | 2 | build → judgment | 3f18148 |  |
| 942 The prep sheet lists the products of every dish and every preparation, and the cook view shows the scale factor and exact amounts | merged | 1 | build | 4e5e59e |  |
| 944 Price-list and invoice import rows: pick a unit, say why a row is held back, keep the chosen supplier, match short names, store real categories | merged | 0 | build | 7250713 |  |
| 957 Run branch tests green again: staff dish names and the supplier list staff test | merged | 0 | build | 93a372d |  |

## Scorecard

- Wall: 519 min · gate passes: 19 · asks raised mid-run: 4
- Minutes per state (summed over plans): building 222.8 · parked 169.1 · gate 118.4 · fixing 69.8 · queued 62.8 · checking 17.7 · asking 7.8 · merging 1.7
- Checks left out (cached, skipped, not run, same tree): 34, about 12.1 min saved
  - final: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - final: pnpm run build — 47.7 s
  - final: pnpm run lint — 38 s
  - final: node scripts/override-check.mjs — 0.1 s
  - final: pnpm run lint:icons — 1.6 s
  - final: pnpm run lint:no-native-select — 1.4 s
  - final: node scripts/plan-ledger-check.mjs — 0.2 s
  - final: node scripts/breadcrumbs-check.mjs — 0.2 s
  - final: node scripts/ci-scope-check.mjs --checkout-branch — 0.1 s
  - 921: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - 921: pnpm run build — 47.7 s
  - 921: pnpm run lint — 38 s
  - 921: pnpm run lint:icons — 1.6 s
  - 921: pnpm run lint:no-native-select — 1.4 s
  - 921: pnpm run test:server — 184.8 s
  - final: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - final: pnpm run build — 47.7 s
  - final: pnpm run lint — 38 s
  - final: node scripts/override-check.mjs — 0.1 s
  - final: pnpm run lint:icons — 1.6 s
  - final: pnpm run lint:no-native-select — 1.4 s
  - final: node scripts/plan-ledger-check.mjs — 0.2 s
  - final: node scripts/breadcrumbs-check.mjs — 0.2 s
  - final: node scripts/ci-scope-check.mjs --checkout-branch — 0.1 s
  - 932: pnpm run test:server — 184.8 s
  - final: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - final: pnpm run build — 47.7 s
  - final: pnpm run lint — 38 s
  - final: node scripts/override-check.mjs — 0.1 s
  - final: pnpm run lint:icons — 1.6 s
  - final: pnpm run lint:no-native-select — 1.4 s
  - final: node scripts/plan-ledger-check.mjs — 0.2 s
  - final: node scripts/breadcrumbs-check.mjs — 0.2 s
  - final: node scripts/ci-scope-check.mjs --checkout-branch — 0.1 s

## App errors since the run started

Command (from the main folder): `node scripts/log-query.mjs --since=2026-12-17T20:11:23.160Z --level=error`
Exit code: 0

```text
no entries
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
- 931 builder: sonnet
- 931 reviewer: sonnet
- 932 builder: sonnet
- 932 reviewer: sonnet
- 932 builder fix: sonnet
- 936 builder: sonnet
- 936 reviewer: sonnet
- 937 builder: sonnet
- 937 reviewer: sonnet
- 937 builder fix: sonnet
- 937 judgment builder: opus
- 942 builder: sonnet
- 942 reviewer: sonnet
- 942 builder fix: sonnet
- 944 builder: sonnet
- 944 reviewer: sonnet
- 957 builder: sonnet
- 957 reviewer: sonnet

## What only the Human can do

### Removed behaviour — check before merging the PR

1. 918: D4 removes: staff lose renaming or re-keying units and terms they created themselves (the plan 475 behaviour); the plan requires it — reverse: restore the locked-kind list in writeAction in server/routes/generic.js; the older permissions-api test now expects 403 — open the screen; accept: decisions: ok · keep it: D4 ✗ restore
2. 918: D11 removes: staff can no longer rename or delete terms, suppliers and venues they created themselves (plan 475 let them rename their own units) — reverse: restore the locked-kinds check in writeAction and take the two types out of OWNER_ONLY_TYPES — open the screen; accept: decisions: ok · keep it: D11 ✗ restore

### The plans' [human] items (no UI check ran)

3. 915 A buffet event is costed for 330 portions, not 300: the shipped buffet style gets its 1.1 multiplier: Dashboard, tab "מטא-דאטה", card "מקדמים" (after the migration ran on the check database) · look at the row `buffet_familycc` in the serving-style list · its box reads 1.1.
4. 915 A buffet event is costed for 330 portions, not 300: the shipped buffet style gets its 1.1 multiplier: Event page of a new event type `חתונה`, 250 guests, serving style `buffet_familycc` · add one dish with 1 portion per diner and press "הצג נתוני מנה" on its row · "מקדם המנה" reads 1.32 and "מנות לאירוע" reads 330.
5. 918 Staff can no longer add or change the business's category lists, suppliers or venues: Sign in as a staff user · `/dashboard?tab=metadata` · every "הוסף" button and add box is greyed, hovering one says "אין לך הרשאה לפעולה הזו", the multiplier and serving-style tick boxes cannot be ticked, and the lists still show every term.
6. 918 Staff can no longer add or change the business's category lists, suppliers or venues: Sign in as a staff user · suppliers page and venues page · the add button is greyed with the same hover text; an existing supplier opens read-only.
7. 918 Staff can no longer add or change the business's category lists, suppliers or venues: Sign in as the owner · the same three pages · adding a term, a supplier and a venue works as before.
8. 918 Staff can no longer add or change the business's category lists, suppliers or venues: any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (the locked add buttons of the metadata, suppliers and venues pages, as a staff user).
9. 919 Staff can open the restaurant menu, settings and front-desk numbers read-only, and see the event team block without rates: Sign in as a staff manager of a restaurant · header "תפריט המסעדה" · the dishes with their course, no price or cost, no add or edit button.
10. 919 Staff can open the restaurant menu, settings and front-desk numbers read-only, and see the event team block without rates: Sign in as a staff manager · header "הגדרות" · the page opens on the business tab with the business name (locked) and the AI usage line; there are no tabs for team, access, baseline or usage, and no number of money anywhere.
11. 919 Staff can open the restaurant menu, settings and front-desk numbers read-only, and see the event team block without rates: Sign in as a staff manager · dashboard · the card "השבוע בקבלה" shows this week's requests and after-hours count, no ₪ amount.
12. 919 Staff can open the restaurant menu, settings and front-desk numbers read-only, and see the event team block without rates: Sign in as a staff kitchen assistant · an event with a crew (6 planned, none booked) · the block "צוות באירוע" shows the planned, booked and missing numbers per role and the people booked; "הוספת איש צוות" is greyed with a hover reason; there is no pay rate and no ₪.
13. 919 Staff can open the restaurant menu, settings and front-desk numbers read-only, and see the event team block without rates: any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (the locked name box of the settings, the greyed crew buttons).
14. 919 Staff can open the restaurant menu, settings and front-desk numbers read-only, and see the event team block without rates: the list's page with no items · open the page · a message says the list is empty (the restaurant menu of a staff user in a business with no dish).
15. 919 Staff can open the restaurant menu, settings and front-desk numbers read-only, and see the event team block without rates: any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line (the restaurant menu as a staff user).
16. 921 A VAT-rate change keeps issued invoices and finished events at the rate they were made with: Settings > business · set VAT to 17 and save, then open a finished event made at 18% (50 guests, ₪100 per guest incl. VAT) · the price meter still reads "הכנסה ללא מע״מ ₪4,237.29", "מע״מ (18%) ₪762.71" and 81.8%, the same as the closing box.
17. 921 A VAT-rate change keeps issued invoices and finished events at the rate they were made with: Invoices page · "ייצוא לרואה החשבון" for the period of an invoice made at 18%, after the VAT was changed to 17 · the file's rows for that invoice are the rows of the file made before the change.
18. 931 A guest's web-form request opens a conversation, the form has a box for the guest's words, and the guest sees the reply: Signed-out page `/book/<slug>` of a page that is switched on · fill the form, type "שלום, אשמח להצעה לאירוע של 8 אורחים" in "ההודעה שלכם", send · "הבקשה נשלחה" shows; then the owner's `/inbox` lists a conversation of that guest with those words as its first message.
19. 931 A guest's web-form request opens a conversation, the form has a box for the guest's words, and the guest sees the reply: Owner's `/inbox`, that conversation · press the assistant's draft (or type "תודה, נחזור אליך היום") and send · the guest's status page `/book/<slug>/r/<token>`, reloaded, shows the block "תשובת <business name>" with that text.
20. 932 Choosing the business kind at sign-up opens that kind's tools, a closed page says so, and the owner switches her front-desk page on herself: Welcome page, "פתיחת חשבון", kind "מסעדה" · finish the sign-up · the top menu shows "תפריט המסעדה" and `/restaurant-menu` opens; no event funnel is shown on the dashboard.
21. 932 Choosing the business kind at sign-up opens that kind's tools, a closed page says so, and the owner switches her front-desk page on herself: A business without the monthly plan · type `/monthly-plan` in the address bar · the app returns to the dashboard and a message says the page is not open for this business and to ask the FoodVibe team.
22. 932 Choosing the business kind at sign-up opens that kind's tools, a closed page says so, and the owner switches her front-desk page on herself: `/frontdesk/settings` of a business with a created front-desk page in "טיוטה" · press the switch in the card "סטטוס" · the card says "פעיל" and the public link `/book/<slug>` opens the request form; press the switch again · the card says "טיוטה" and the link answers "לא מקבלים בקשות דרך הדף הזה כרגע".
23. 932 Choosing the business kind at sign-up opens that kind's tools, a closed page says so, and the owner switches her front-desk page on herself: a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (the status switch in the card "סטטוס").
24. 932 Choosing the business kind at sign-up opens that kind's tools, a closed page says so, and the owner switches her front-desk page on herself: any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (the status switch for staff and for a suspended page).
25. 932 Choosing the business kind at sign-up opens that kind's tools, a closed page says so, and the owner switches her front-desk page on herself: any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (the status switch).
26. 936 The AI helpers finish the job: the right first step, the quantity kept, a sane product, and a way to ask for pictures: `/menu-intelligence` (a new, empty menu) · press the round "פעולות מהירות" button, then "AI תפריט" · the window is titled "צור תפריט עם AI" and, after typing a request and pressing "צור תפריט", "החל" gives a menu whose lines come from the chef's own dishes where they match.
27. 936 The AI helpers finish the job: the right first step, the quantity kept, a sane product, and a way to ask for pictures: `/menu-design/new` as an owner whose pictures are off · "תיארו במילים", type a look, press "הצעת עיצובים" · the red line shows with a button "בקשו מהמנהל להפעיל"; press it and see "הבקשה נשלחה למנהל המערכת."; then, as the platform admin, open the support dialog and see one new idea from that business.
28. 936 The AI helpers finish the job: the right first step, the quantity kept, a sane product, and a way to ask for pictures: an event with the logistics panel · paste the note "צריך להביא 20 צלחות חד פעמיות", draft, keep only the plates line, save, open "רשימת העמסה" · the row reads "צלחות חד פעמיות" with quantity 20.
29. 937 Price-change and credit panels tell the truth: no false overcharge, the dish numbers match the recipe, the credit asks nothing it knows, the events list names the product: `/inventory/import` · paste a price list whose price is above the one saved for that supplier, pick the supplier, press "שמור הכל" · no line about being charged above the agreed price and no "בקשת זיכוי" button appear.
30. 937 Price-change and credit panels tell the truth: no false overcharge, the dish numbers match the recipe, the credit asks nothing it knows, the events list names the product: `/inventory/import` · scan or open an invoice file that prices a line above the agreed price, save it, press "בקשת זיכוי" · the boxes "כמות שחויבה" already hold the invoice quantities and the message ends with a total to be credited.
31. 937 Price-change and credit panels tell the truth: no false overcharge, the dish numbers match the recipe, the credit asks nothing it knows, the events list names the product: `/menu-library` · look at the amber triangle of an event after a price rise · its tip names the product, the percent and the new price.
32. 942 The prep sheet lists the products of every dish and every preparation, and the cook view shows the scale factor and exact amounts: Event page of the wedding (250 guests) · "פעולות מהירות" > "צ׳קליסט והדפסות" > "דפי הכנה" > "לפי מנה" > "תצוגה" · the salad lists its four products with their amounts and the chicken dish lists the sauce and, below it, the sauce's products with the column "בתוך" saying which preparation each belongs to.
33. 942 The prep sheet lists the products of every dish and every preparation, and the cook view shows the scale factor and exact amounts: Cook view of the salad · type 12 in the number box next to "מנה" · the badge "×3.00" shows next to the box and the amounts are whole grams with no ½ or ⅓.
34. 944 Price-list and invoice import rows: pick a unit, say why a row is held back, keep the chosen supplier, match short names, store real categories: Page "ייבוא מקובץ" (`/inventory/import-file`) · choose a price file with no unit column · each row shows a unit picker, picking a unit makes the row saveable, and no English `unit` or `kg` is shown.
35. 944 Price-list and invoice import rows: pick a unit, say why a row is held back, keep the chosen supplier, match short names, store real categories: Page "ייבוא מקובץ" · choose `docs/demo-files/price-list-other-columns.xlsx` · the box "המחיר בקובץ הוא למארז" is already ticked and the rice row reads 10.5; the oil row says which unit the product is kept in.
36. 944 Price-list and invoice import rows: pick a unit, say why a row is held back, keep the chosen supplier, match short names, store real categories: Page "ייבוא" (`/inventory/import`) · pick a supplier first, then scan a receipt whose header names a shorter supplier · the supplier you picked is still selected after the scan and the line `תפו״א` is linked to the potatoes.

- Review and merge the run branch (PowerShell, one line each):

```powershell
git fetch origin
gh pr create --base main --head orch/readiness-fixes-4 --title "Orchestrator run readiness-fixes-4" --body-file .claude\orchestrator-runs\readiness-fixes-4.md
```

Context added by learning: 1.1k chars across 5 roles

Trend (last 3 runs): ✗ per plan 0 → 0 → - · fix rounds per plan 1.75 → 0.44 → 0.55 · parked 1 → 0 → 0
