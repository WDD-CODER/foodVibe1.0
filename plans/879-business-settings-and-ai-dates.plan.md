# Plan 879 — Business settings save every field, a third dealer type, and the AI always knows today's date

Status: draft
Depends-on: none
Snapshot: d52b2a5a

## Problem Statement

Human feedback ㉓ (card 828, VAT) and «extra (AI dates)» of 2026-12-06:

1. **Save stays blocked after a dealer-type or monthly-target change.** The Human: «Toggling only this does not make the save button clickable — it should.» The business tab (`business-settings-tab.component.ts`) computes `canSave`, `saveWhy_` and `hasRealChanges()` from `differs()`. Reading the code at d52b2a5a, `differs()` already compares `dealerType`, the month targets and the commissions; the triage note «compares only the 5 number fields» matches the comments in the spec (lines 227 and 266: «saveWhy_ skips dealerType and monthTargets») but not the current code. So the cause is not proven by reading. The two existing specs (`changing only the dealer type…`, `changing one month target…`) only assert `disabled === false`, which is always true because the button is never natively disabled — they pass without proving anything. Step 0 therefore reproduces it through the real `app-custom-select` and the real `aria-disabled` before any fix.
2. **No third dealer type.** `DEALER_TYPES = ['murshe', 'patur']` (`shared/schemas/entities/business.schema.ts`). The Human: «Add a third option חברה בע״מ — carries VAT too.»
3. **The Human's remark that VAT was «the other way round».** «we got it the other way round: עוסק פטור has no VAT, עוסק מורשה does.» Checked: the code is right — every place treats `'patur'` as no VAT and everything else as VAT (`vatRateOf` in `event-pricing.ts`, `netPriceOf` / `netCostOfVat` in `net-price.ts`, `monthPurchases` in `server/services/month-purchases.js`, `isPatur` in `accounting-export.util.ts`, `restaurant_menu_vat_none`). The dictionary labels are right too (`dealer_type_murshe` «עוסק מורשה», `dealer_type_patur` «עוסק פטור»). The wrong part is the help line `dealer_type_help`: «עוסק מורשה: עלויות נספרות ללא מע״מ. עוסק פטור: עלויות נספרות כולל מע״מ.» — it talks about costs, reads as if the licensed dealer has no VAT, and the card quoted it. It is rewritten to say who charges VAT.
4. **The AI does not know today's date.** `POST /api/v1/ai/generate-menu` and `/patch-menu` (`server/routes/ai.js`) send no date, and the generate-menu prompt shows the example `"eventDate": "<ISO 8601 date string, e.g. 2025-12-31 …>"`; the Human asked the AI to create an event for today and got summer 2025. The front-desk prompt already has `todayBlock(now)` (`server/services/frontdesk-prompt.js`, Jerusalem time).

## Goals & Success Criteria

Done when:

- [x] [auto] `pnpm run build` passes.
- [x] [auto] `pnpm exec ng test --include src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.spec.ts --watch=false` passes, with cases that pick a new dealer type through the select (and, separately, change one month target) and then expect `aria-disabled` to be absent on «שמור», `saveWhy_()` to be `null`, and the cleared state (back to the stored values) to show `why_nothing_to_save` again; plus a case choosing «חברה בע״מ» and saving `dealerType: 'company'`.
- [x] [auto] `pnpm exec ng test --include src/app/core/engine/month-plan.spec.ts --watch=false` passes, with `company` priced like `murshe` (gross includes VAT) and `patur` unchanged.
- [x] [auto] `pnpm exec ng test --include src/app/core/utils/accounting-export.util.spec.ts --watch=false` passes, with a `company` case counted with VAT like `murshe`.
- [x] [auto] `pnpm exec ng test --include src/app/core/engine/event-pricing.spec.ts --watch=false` passes, with `vatRateOf({ dealerType: 'company', vatRatePct: 18 })` equal to 18.
- [x] [auto] `pnpm exec ng test --include src/app/pages/monthly-plan/components/dish-price-calc/dish-price-calc.component.spec.ts --watch=false` passes, with `company` showing the with-VAT line.
- [x] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/product-import/product-import.component.spec.ts --watch=false` passes, with a `company` business netting a VAT-included invoice price like `murshe`.
- [x] [auto] `pnpm run test:server` passes, including: `server/test/business-settings.test.js` (PUT with `dealerType: 'company'` is stored and read back; `'bogus'` is refused), `server/test/month-close.test.js` (a `company` month nets invoice VAT like a `murshe` month), `server/test/ai-menu.test.js` (the `generate-menu` request body sent to the mocked Gemini contains today's date in `YYYY-MM-DD`, tomorrow's date and the weekday, and the prompt no longer contains `2025`) and `server/test/ai-menu-patch.test.js` (new: the same for `patch-menu`).
- [ ] [ui] `e2e/ui/879-1.spec.ts` on a seeded slot: Settings → business tab → pick «חברה בע״מ» in «סוג עוסק» and «שמור» is clickable; saving shows the saved toast; reload keeps «חברה בע״מ»; then change only «אחוז רווח» (month target) and «שמור» is clickable.
- [ ] [human] In Settings → business tab, change only the dealer type and see «שמור» become clickable; the dealer-type help reads right; and ask the AI menu box «צור תפריט לאירוע מחר ל־40 איש» and see the event date set to tomorrow's real date.

## Execution Mode
- Parallel: yes with plans that do not touch `server/routes/ai.js` or the settings tab.
- Concurrent plans: 878, 880 (same run pilot-fix2). none known.
- Isolated DB: no.

## Read-Write Scope

```scope
shared/schemas/entities/business.schema.ts
shared/schemas/dish-analysis/net-price.ts
src/app/pages/settings/components/business-settings-tab/**
src/app/core/engine/month-plan.ts
src/app/core/engine/month-plan.spec.ts
src/app/core/engine/event-pricing.ts
src/app/core/engine/event-pricing.spec.ts
src/app/core/utils/accounting-export.util.ts
src/app/core/utils/accounting-export.util.spec.ts
src/app/core/services/menu-dish-cost.service.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/pages/monthly-plan/monthly-plan.page.ts
src/app/pages/monthly-plan/monthly-plan.page.html
src/app/pages/monthly-plan/monthly-plan.page.spec.ts
src/app/pages/monthly-plan/components/dish-price-calc/**
src/app/pages/inventory/components/product-import/invoice-import.util.ts
src/app/pages/inventory/components/product-import/product-import.component.ts
src/app/pages/inventory/components/product-import/product-import.component.spec.ts
src/app/pages/restaurant-menu/restaurant-menu.page.ts
src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts
server/routes/ai.js
server/routes/business.js
server/services/month-purchases.js
server/services/frontdesk-prompt.js
server/test/business-settings.test.js
server/test/business-route.test.js
server/test/month-close.test.js
server/test/month-plans.test.js
server/test/ai-menu.test.js
server/test/ai-menu-patch.test.js
server/test/frontdesk-prompt.test.js
server/breadcrumbs.md
public/assets/data/dictionary.json
e2e/ui/879-1.spec.ts
_shared/product-defaults.md
.claude/todo.md
plans/879-business-settings-and-ai-dates.plan.md
server/test/ai-known-metadata.test.js
server/test/assistant-engine-settings.test.js
server/test/assistant-runs-router.test.js
server/test/frontdesk-turn.test.js
server/test/modules-registry.test.js
server/test/price-list-prompt.test.js
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
src/app/pages/menu-intelligence/services/menu-event-save.service.spec.ts
src/app/pages/monthly-plan/month-draft.spec.ts
src/app/pages/settings/settings.page.spec.ts
src/app/shared/month-figures/month-figures.component.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope
- `server/services/frontdesk-prompt.js` (`todayBlock`), `server/generated/schemas/front-desk/local-time.js` (`jerusalemDateTime`, built from `shared/schemas`), `src/app/shared/tooltip/disabled-why.directive.ts`, `src/app/shared/custom-select/custom-select.component.ts`.
- `C:\Users\danwe\Documents\foodvibe-pilot-audit\feedback-2026-12-06-cards.md` (㉓ and «extra (AI dates)»).

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — `server/routes/business.js` keeps its owner-only gate for settings; only the accepted `dealerType` values grow.
- INV-2: preserves — every read and write stays scoped to the caller's business; no query changes.
- INV-3: preserves — no cross-document write changes; the month's frozen `dealerType` is copied exactly as before.
- INV-4: preserves — the new `company` value is added to the one Zod enum in `shared/schemas/entities/business.schema.ts`; the server keeps validating the write through it and no second copy of the list is made.
- INV-6: preserves — the AI stays behind `server/routes/ai.js`; only the text of two prompts changes and no client-side key appears.

## Reuse Check
- `todayBlock` in `server/services/frontdesk-prompt.js` — family: helpers — rung: 1 — why: used as it is (already exported) by the menu routes; no second date helper.
- Dealer-type VAT rule — family: helpers — rung: 1 — why: the existing `=== 'patur'` test stays; `company` falls into «charges VAT». Places that test `=== 'murshe'` become `!== 'patur'`.
- Business settings form — family: form-field — rung: 1 — why: fixed inside `business-settings-tab.component.ts` with the existing `app-custom-select`; no new component.

## Adopt Check
- none — why: no package is added.

## Defaults
- ai-knows-now — applies (ON) — how: every AI route that reads or writes a date puts the real Jerusalem date (today, tomorrow, weekday) into its prompt through `todayBlock`; an example date in a prompt is never a real year. A server test proves the prompt carries today's date.
- disabled-explains-why — applies — how: «שמור» keeps `[appDisabledWhy]`; the reason clears when any stored value differs, and is `why_nothing_to_save` otherwise.
- hints-in-tooltips — applies — how: the dealer-type explanation stays a help line under the select (existing); nothing new is printed.
- unsaved-changes-on-leave — applies — how: `hasRealChanges()` keeps feeding the leave guard and now provably includes dealer type and targets.
- loading-and-error-states, empty-state-on-list, app-list-container, unit-dropdown-add — exception — why: no list, screen or unit control is added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

Then, before any fix: write the failing spec for item 1 (pick a dealer type through `app-custom-select`'s option, read `saveBtn().getAttribute('aria-disabled')`). If it already passes, look for the cause in this order and write it in Execution Notes: (a) a store refresh that resets the form after the pick (the `effect` that calls `form.reset(stored)` when `!form.dirty`), (b) `form.valid` read inside `canSave` / `saveWhy_` without a signal behind it (it is not tracked — read `form.statusChanges` too), (c) `stored().monthTargets` missing a key the form holds, so `differs` is always true or always false. Fix the cause found; keep the specs honest (`aria-disabled`, not `disabled`).

## User Stories
- As an owner, when I change only my dealer type or a monthly target, «שמור» works.
- As the owner of a limited company, I choose «חברה בע״מ» and my prices and purchases carry VAT like a licensed dealer.
- As an owner, when I tell the AI «tomorrow» or «today» it uses the real date.

## Functional Requirements

1. One `changed_` computed in the business tab: true when any of the five numbers, the dealer type, the five month targets or the two commissions differs from the stored settings. `canSave`, `saveWhy_` and `hasRealChanges()` all read it; `form.status` is tracked through a signal (`toSignal(form.statusChanges)`) so a validity change recomputes them.
2. `DEALER_TYPES = ['murshe', 'patur', 'company']`; `DealerType` follows. The select lists «עוסק מורשה», «עוסק פטור», «חברה בע״מ» (`dealer_type_company`). The server (`business.js` validates through the shared schema) accepts `company`.
3. `company` behaves as `murshe` everywhere: only `'patur'` means no VAT. Types written as `'murshe' | 'patur'` become `DealerType`; `=== 'murshe'` tests (`month-plan.ts` `dishPrice`, `dish-price-calc.component.html`) become `!== 'patur'`; the month label (`monthly-plan.page.ts`) shows the real type's name; `product-import.component.ts` stops coercing `company` to `murshe` by name (it may stay `!== 'patur'`).
4. `dealer_type_help` says: «עוסק מורשה וחברה בע״מ גובים מע״מ — העלויות נספרות ללא מע״מ. עוסק פטור אינו גובה מע״מ — העלויות נספרות כולל מע״מ.» (builder may polish; it must name all three and say who charges VAT).
5. `generate-menu` and `patch-menu` add a `TODAY (data)` block built by `todayBlock(Date.now())` to the user message (not the system prompt, so the prompt stays cacheable), and the prompt tells the model to resolve «today», «tomorrow», weekday names and dates without a year against it, and never to default to a past year. The `2025-12-31` example becomes `YYYY-MM-DD`.
6. Audit every route under `server/routes/ai.js` and `server/routes/ai/**` plus services that build prompts (`grep -rn "system_instruction\|systemInstruction" server/`): list in Execution Notes each route and whether it creates or edits a dated thing. Routes that do (menus; any invoice or schedule prompt that has a date field) get the block; routes that do not are listed as «no date» (recipes, products, stock, voice, diag, menu design). The front-desk prompt already has it; `todayBlock` is exported unchanged.

## UI/UX Notes
- The new option is the third row of the same `app-custom-select`; no new style. Hebrew through `translatePipe` + `dictionary.json` (`dealer_type_company`, edited `dealer_type_help`, month label).

## Atomic Sub-tasks

- [x] 879-1: Prove, in a test, that «שמור» stays blocked after changing only the dealer type or a target — reproduce through the real select and `aria-disabled`, and record the cause — business tab spec — src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.spec.ts
- [x] 879-2: Make «שמור» work for every field the settings form holds — one «changed» check feeds save, the reason and the leave guard — status tracked as a signal; replace the two trivial `disabled` assertions and the stale «known gap» comments — src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.ts
- [x] 879-3: Add «חברה בע״מ» as a third dealer type the server and the form accept — `DEALER_TYPES`, the select option, the dictionary entry and the server test — shared/schemas/entities/business.schema.ts, src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.ts, public/assets/data/dictionary.json, server/test/business-settings.test.js, server/test/business-route.test.js
- [x] 879-4: Count a limited company's VAT like a licensed dealer in prices, plans and exports — widen the types and flip the `=== 'murshe'` tests; only `'patur'` means no VAT — shared/schemas/dish-analysis/net-price.ts, src/app/core/engine/month-plan.ts, src/app/core/engine/event-pricing.ts, src/app/core/utils/accounting-export.util.ts, src/app/core/services/menu-dish-cost.service.ts, src/app/pages/monthly-plan/monthly-plan.page.ts, src/app/pages/monthly-plan/monthly-plan.page.html, src/app/pages/monthly-plan/components/dish-price-calc/**, src/app/pages/inventory/components/product-import/invoice-import.util.ts, src/app/pages/inventory/components/product-import/product-import.component.ts, src/app/pages/restaurant-menu/restaurant-menu.page.ts, server/services/month-purchases.js, server/routes/business.js, plus their specs and `server/test/month-close.test.js`, `server/test/month-plans.test.js`
- [x] 879-5: Say plainly in the dealer-type help who charges VAT — rewrite `dealer_type_help` and check every `dealer_type_*` / `restaurant_menu_vat_*` string against «פטור = no VAT, מורשה and חברה = VAT» — public/assets/data/dictionary.json
- [x] 879-6: Give the menu AI the real date when it builds or edits a menu — add the `TODAY` block to `generate-menu` and `patch-menu`, drop the 2025 example, test the request body — server/routes/ai.js, server/test/ai-menu.test.js, server/test/ai-menu-patch.test.js
- [x] 879-7: Make sure no other AI route that handles dates is left without today's date — audit all prompts, add the block where a date is read or written, list the rest in the notes — server/routes/ai.js, server/services/frontdesk-prompt.js, server/test/frontdesk-prompt.test.js, server/breadcrumbs.md
- [x] 879-8: Record the `ai-knows-now` default and prove the settings flow end to end — add the row if it is missing from the defaults file, add the UI spec — _shared/product-defaults.md, e2e/ui/879-1.spec.ts

## Technical Considerations
- `server/generated/schemas/**` is built from `shared/schemas` by `pnpm run build:schemas` (gitignored); `pnpm run test:server` runs it first. Never edit `server/generated`.
- Existing stored businesses and months keep `murshe` / `patur`; `company` is only new data, so no migration. Frozen months copy `dealerType` as stored, so an old reader that sees `company` must treat it as VAT-charging — all readers use `=== 'patur'` after this plan.
- `todayBlock` is English and uses Jerusalem time on purpose; tests pin `now` (the helper takes `now`), so the new route tests stub `Date.now` or assert the date computed with the same helper.
- In `ai-menu.test.js` Gemini is mocked by stubbing global `fetch`; read the sent body with `JSON.parse(fetchMock.mock.calls[0][1].body)`.
- `ai-menu-patch.test.js` is new; copy the setup of `ai-menu.test.js`.
- `_shared/product-defaults.md` did not list `ai-knows-now` in the main folder when this was drafted (the Human's pending defaults); if it is already there, only fill the Defaults row and leave the file alone.

## Out of Scope
- Changing how VAT is shown on invoices beyond the dealer-type rule; any VAT rate other than the stored `vatRatePct`.
- Letting the AI create events directly (it only drafts menus today).
- The `show-source-file` and other pending defaults.

## Critical Questions
- none.

## Execution Notes
- 2026-12-07: drafted from card feedback ㉓ and «extra (AI dates)». Triage said the save state compares only five numbers; at d52b2a5a `differs()` already compares dealer type, targets and commissions, so Step 0 reproduces first. Which of «mapping» or «UI text» was wrong in the VAT remark: the mapping and the labels are right (patur → no VAT); the help line was the confusing part.
- Step 0 (drift): of the commits after d52b2a5a only three touch scope files — `43c58aed` (`ai-knows-now` is now in `_shared/product-defaults.md`): ok, file left alone; 878 (two dictionary lines, `product-import.component.spec.ts`): ok; the rest are plan files and other folders: ok.
- 879-1 cause: **not reproduced**. With the real `app-custom-select` and `aria-disabled`, picking another dealer type or changing one month target already frees «שמור» at d52b2a5a (31 of 32 passed before any fix; the one failure was the not-yet-added «חברה בע״מ» option). (a) a pick marks the form dirty, so the store effect does not reset it; (b) `form.valid` was untracked, but every validity change here comes with a value change; (c) the server and `stored` fill all five targets. The component was hardened as FR1 says (`changed_`, status signal). If the Human still sees it on a slot, `e2e/ui/879-1.spec.ts` is the next evidence.
- 879-4: `event-pricing.ts`, `accounting-export.util.ts`, `menu-dish-cost.service.ts`, `monthly-plan.page.html`, `restaurant-menu.page.ts`, `month-purchases.js` and `business.js` already test only `'patur'`: no change.
- 879-5: `restaurant_menu_vat_*` and the other `dealer_type_*` strings agree with «פטור = no VAT»; only `dealer_type_help` changed.
- 879-7 audit. Date added: `generate-menu`, `patch-menu`. Already had it: front-desk turn and `/ai/frontdesk/suggest`. No date to resolve: `generate`, `parse-text`, `parse-price-list`, `parse-receipt-photo`, `match-product-names`, `patch-recipe`, `generate-product`, `patch-product`, `generate-from-image`, `generate-product-from-image`, `generate-from-url`, `knowledge-import`, `frontdesk/fix`, `voice`, `logistics`, `diag`, `stock`, `menu-design`, `menu-import`. `invoices/read` has an `invoiceDate` field but only copies the printed text («Do not reformat it»; the server parses it), so it got no block; its file is outside this plan's scope.
- The month-target box the UI spec changes is `business-month-profitPct` (labelled «רווח נקי»).
- Evidence: `pnpm run build` → exit 0. `pnpm exec ng test` with the six spec files of Done-when → exit 0, TOTAL: 175 SUCCESS. `pnpm run test:server` → exit 0, 256 files, 3781 tests passed. `[ui]` item: `e2e/ui/879-1.spec.ts` written, not run.
- Fix round 1 (2026-12-07): the five «left undone» findings were a false match, no code change. The gate matches any backticked word over 6 characters, and the round-0 note on the UI item held the word of the new dealer type. Rerun on b8d0a502: the six Done-when spec files → exit 0, TOTAL: 175 SUCCESS; test:server → exit 0, 256 files, 3781 tests; build → exit 0; lint → exit 0 (0 errors, 75 warnings); test:ci → exit 0, TOTAL: 4894 SUCCESS. The eight automatic Done-when items are ticked.
