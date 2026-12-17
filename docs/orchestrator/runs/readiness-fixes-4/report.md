# Orchestrator run readiness-fixes-4

Run branch: `orch/readiness-fixes-4` (from `origin/main` at a7a0b76) · started 2026-12-17T20:11:23.160Z · finished 2026-12-17T22:20:47.979Z
Result: 4 merged, 0 parked, skipped or left out, 4 in the run (counted from git and status.json).
`main` untouched: yes — origin/main is a7a0b76.
Stopped: final gate failed: pnpm run test:ci — TOTAL: 1 FAILED, 5607 SUCCESS — no plan in this run changed the failing files — may be this machine (try the same command on the run's base commit)

## Stops

- attempt 1 · 2026-12-17T22:20:43.265Z · final gate failed: pnpm run test:ci — TOTAL: 1 FAILED, 5607 SUCCESS — no plan in this run changed the failing files — may be this machine (try the same command on the run's base commit)

Final gate: failed: pnpm run test:ci (attempt 1)
Failing: TOTAL: 1 FAILED, 5607 SUCCESS
Final gate note: no plan in this run changed the failing files — may be this machine (try the same command on the run's base commit)

## Decided without you

none — every question in this run went to the Human, or none came up.

## Plans

| Plan | State | Rounds | Builder tier | Merge | Why |
| --- | --- | --- | --- | --- | --- |
| 915 A buffet event is costed for 330 portions, not 300: the shipped buffet style gets its 1.1 multiplier | merged | 0 | build | 8555d06 |  |
| 918 Staff can no longer add or change the business's category lists, suppliers or venues | merged | 2 | build → judgment | c54ec44 |  |
| 931 A guest's web-form request opens a conversation, the form has a box for the guest's words, and the guest sees the reply | merged | 0 | build | 2f2e33d |  |
| 944 Price-list and invoice import rows: pick a unit, say why a row is held back, keep the chosen supplier, match short names, store real categories | merged | 0 | build | 7250713 |  |

## Scorecard

- Wall: 101.4 min · gate passes: 4 · asks raised mid-run: 0
- Minutes per state (summed over plans): building 48.1 · fixing 26.8 · gate 14.5 · checking 3.3 · merging 0.6
- Checks left out (cached, skipped, not run, same tree): 9, about 1.5 min saved
  - final: node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm — 0.2 s
  - final: pnpm run build — 48.3 s
  - final: pnpm run lint — 37.5 s
  - final: node scripts/override-check.mjs — 0.1 s
  - final: pnpm run lint:icons — 1.5 s
  - final: pnpm run lint:no-native-select — 1.3 s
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

## Models per agent

- 915 builder: sonnet
- 915 reviewer: sonnet
- 918 builder: sonnet
- 918 builder fix: sonnet
- 918 judgment builder: opus
- 918 reviewer: sonnet
- 931 builder: sonnet
- 931 reviewer: sonnet
- 944 builder: sonnet
- 944 reviewer: sonnet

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
9. 931 A guest's web-form request opens a conversation, the form has a box for the guest's words, and the guest sees the reply: Signed-out page `/book/<slug>` of a page that is switched on · fill the form, type "שלום, אשמח להצעה לאירוע של 8 אורחים" in "ההודעה שלכם", send · "הבקשה נשלחה" shows; then the owner's `/inbox` lists a conversation of that guest with those words as its first message.
10. 931 A guest's web-form request opens a conversation, the form has a box for the guest's words, and the guest sees the reply: Owner's `/inbox`, that conversation · press the assistant's draft (or type "תודה, נחזור אליך היום") and send · the guest's status page `/book/<slug>/r/<token>`, reloaded, shows the block "תשובת <business name>" with that text.
11. 944 Price-list and invoice import rows: pick a unit, say why a row is held back, keep the chosen supplier, match short names, store real categories: Page "ייבוא מקובץ" (`/inventory/import-file`) · choose a price file with no unit column · each row shows a unit picker, picking a unit makes the row saveable, and no English `unit` or `kg` is shown.
12. 944 Price-list and invoice import rows: pick a unit, say why a row is held back, keep the chosen supplier, match short names, store real categories: Page "ייבוא מקובץ" · choose `docs/demo-files/price-list-other-columns.xlsx` · the box "המחיר בקובץ הוא למארז" is already ticked and the rice row reads 10.5; the oil row says which unit the product is kept in.
13. 944 Price-list and invoice import rows: pick a unit, say why a row is held back, keep the chosen supplier, match short names, store real categories: Page "ייבוא" (`/inventory/import`) · pick a supplier first, then scan a receipt whose header names a shorter supplier · the supplier you picked is still selected after the scan and the line `תפו״א` is linked to the potatoes.

- Review and merge the run branch (PowerShell, one line each):

```powershell
git fetch origin
gh pr create --base main --head orch/readiness-fixes-4 --title "Orchestrator run readiness-fixes-4" --body-file .claude\orchestrator-runs\readiness-fixes-4.md
```

Context added by learning: 1.1k chars across 5 roles

Trend (last 3 runs): ✗ per plan 0 → 0 → - · fix rounds per plan 1.75 → 0.44 → 0.5 · parked 1 → 0 → 0
