# Plan 887 — Demo data for every card the Human could not run

Status: draft
Depends-on: none
Caused-by: 876, 861, 862, 863, 864, 866, 867, 850, 857, 830, 852
Snapshot: a74780bab40ed8afb42cff740ba41ab39560e295
Source: Human card feedback 2026-12-09 (B2, F3, G3, G5, D6, H4, L ㊽)

## Problem Statement

Seven cards could not be run because the demo data does not hold what they need. This plan adds that data to the pilot demo business («מטבח דמו — פיילוט») and to the QA business, and lists every demo file and demo item in one place so the Human knows which card uses what. It changes seed scripts, demo files and one doc; no app code.

What is missing, read in `orch/pilot-w3`:

1. **B2 — the public request form says the business takes no requests.** `buildDemoData` (`server/scripts/lib/demo-data.js:303-310`) already makes a `frontDeskProfiles` document `demo_cat_profile` (status `pilot`, slug `demo-catering`, catering template), but `BASE_COLLECTIONS` in `server/scripts/seed-pilot-demo.js:29` and `DEMO_COLLECTIONS` in `server/scripts/seed-qa-business.js:19` leave `frontDeskProfiles` out, so neither seeded business has a page. The public route (`server/routes/public.js`) answers «not available» unless the profile status is `pilot` or `active`, and refuses a kind with `KIND_DISABLED` unless `requestKinds[kind].enabled`. The kinds are `table`, `event`, `tasting`, `consultation`.
2. **F3 — stock variance has nothing to compare.** The variance screen (`stock-variance.component.ts`, `stock-variance.util.ts`) compares two final counts over the days between them: receipts (`stockMovements`, kind `receipt`), waste (`wasteEntries`, not voided) and sales (`dishSalesDays`), turned into expected use through the menu dishes' recipes. The pilot seed has one count (3 days ago, onion and tomato), no movements, no waste and one sales day.
3. **G3 — crew shortage never shows.** Planned = the event's `labour` lines; assigned = `crew` rows with a `roleKey`; the shortage shows only when both exist (`crewByRole` in `crew-schedule.util.ts`). The role dropdown lists the business's `settings.labourRates`, empty in the demo, and no demo event has `labour` or `crew`.
4. **G5 — production units have no data.** A production unit (`productionUnits`, plan 850) groups events bought and prepped together; none is seeded.
5. **D6 / ㉕ — the «price above the agreed price» strip never shows.** `gapLines_()` in `product-import.component.ts` lists a saved row only when it is an update against the same supplier's own saved price (`comparedName` not null) and the new price is at least 0.01 higher (`priceGap`), and the user has money rights. No demo file makes that happen on a seeded product.
6. **H4 / (63) — there is no demo POS sales file** for the sales import page (plan 864).
7. **㊽ — no product with an old count.** The marker is on the reorder page (`/inventory/reorder`, `staleDays` in `reorder-suggestions.util.ts`, text `reorder_stale_hint` «הספירה בת {n} ימים — ייתכן שהמלאי השתנה»): a product with a par whose latest count row is older than 7 days. The only count is 3 days old, so no product shows it.

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `node --test server/test/seed-pilot-demo.test.js server/test/seed-qa-business.test.js server/test/seed-demo-business.test.js server/test/seed-demo-restaurant.test.js` passes, with new cases in the first two: the seeded data holds a `frontDeskProfiles` document with status `pilot` and the kinds `table`, `event`, `tasting`, `consultation` enabled, whose slug differs between the pilot demo and the QA business; two final counts of the same business at least 8 and about 3 days old with at least 4 products counted in both; receipt movements, non-voided waste entries and sales days dated between the two counts; the QA and pilot business `settings.labourRates` hold at least 3 roles, and two events carry `labour` lines and a `crew` with fewer people than planned in at least one role; exactly one production unit over 3 events with a `sent` snapshot for one supplier; one product counted only in the old count; every seeded document passes its shared schema (the existing validation step), and a second run inserts nothing.
- [ ] [auto] `node docs/demo-files/make.mjs` exits 0 and `docs/demo-files/sales-pos-demo.csv` exists with a header row and at least 20 data rows dated in last month, none on the day the seed already holds.
- [ ] [auto] `node --test server/test/demo-files.test.js` passes: every file named in `docs/demo-files/README.md` exists, and every file in `docs/demo-files/` (except `make.mjs` and `README.md`) is named there.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/product-import/product-import.component.spec.ts --watch=false` passes, with a case that loads the demo price file `price-list-above-agreed.csv`'s rows against the seeded products and shows the strip's lines (the case reads the real file; it is the proof that the demo data triggers the strip).
- [ ] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ ] [ui] `e2e/ui/887-1.spec.ts` on a slot seeded with `pnpm run seed:pilot-demo -- --write` (sign in with `signInQa`): open the public page `/book/pilot-catering` (see Execution Notes: `demo-catering` belongs to the plain demo business) (route `book/:slug`) and see the request form, not the text «… לא מקבלים בקשות דרך הדף הזה כרגע» (`pb_not_available`).
- [ ] [human] Stock → variance, opening count about 9 days ago, closing count 3 days ago · the table shows received, waste, used, expected and counted per product, with at least one product missing and one over, a total in money, and no «לא נקרא» marker.
- [ ] [human] An event with a crew shortage · open the wedding event, the crew panel · a line says a role has fewer people than planned, and the role dropdown lists the roles.
- [ ] [human] Production units · open the saved unit · it lists its three events, the merged shopping per supplier and the merged prep; one supplier shows as already sent.
- [ ] [human] Product import · load `price-list-above-agreed.csv`, save · the «price above the agreed price» strip lists the product with the old price, the new price and the supplier.
- [ ] [human] Restaurant menu → sales import · load `sales-pos-demo.csv` · the columns are found, the dish names link, and the days can be saved.
- [ ] [human] Reorder page (`/inventory/reorder`) · the product counted only in the old count shows «הספירה בת 9 ימים — ייתכן שהמלאי השתנה» on hover of its marker, and the products counted 3 days ago do not.

## Execution Mode
- Parallel: yes with plans that do not touch `server/scripts/**` or `docs/demo-files/**`.
- Concurrent plans: 886, 888, 889 (no shared files).
- Isolated DB: no — the seeds are local only and insert only missing documents; running them twice changes nothing.

## Read-Write Scope

```scope
server/scripts/seed-pilot-demo.js
server/scripts/seed-qa-business.js
server/scripts/lib/demo-pilot-data.js
server/scripts/lib/demo-data.js
server/scripts/lib/demo-qa-extras.js
server/test/seed-pilot-demo.test.js
server/test/seed-qa-business.test.js
server/test/seed-demo-business.test.js
server/test/seed-demo-restaurant.test.js
server/test/demo-files.test.js
docs/demo-files/README.md
docs/demo-files/make.mjs
docs/demo-files/sales-pos-demo.csv
docs/demo-files/price-list-above-agreed.csv
src/app/pages/inventory/components/product-import/product-import.component.spec.ts
e2e/ui/887-1.spec.ts
docs/brain/remarks/**
.claude/todo.md
plans/887-demo-data-for-unrun-cards.plan.md
```

## Read Scope
- `server/scripts/lib/demo-data.js` (events `corporate`, `wedding`, `barmitzvah`; the front-desk profile at the end), `server/routes/public.js`, `shared/schemas/entities/front-desk-profile.schema.ts`, `shared/schemas/front-desk-templates.ts`, `src/app/core/utils/stock-variance.util.ts`, `src/app/pages/inventory/components/stock-variance/stock-variance.component.ts`, `shared/schemas/entities/stock-movement.schema.ts`, `waste-entry.schema.ts`, `stock-count.schema.ts`, `production-unit.schema.ts`, `menu-event.schema.ts` (`labourLineSchema`, `crewMemberSchema`), `business.schema.ts` (`labourRateSchema`), `src/app/core/utils/crew-schedule.util.ts`, `src/app/shared/credit-request-dialog/credit-request.util.ts`, `src/app/pages/restaurant-menu/dish-sales/import/`, `src/app/pages/inventory/components/stock-count/` (the old-count marker), `docs/brain/invariants.md`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — every seeded document carries the target business id and `createdBy` the owner; the seeds stay local only (`--target=atlas` is refused) and never write to another business.
- INV-2: preserves — the seeds write only into the one business they were given (the pilot demo business, or the QA user's own); no `__master__` item is touched and no master sync runs.
- INV-4: preserves — every seeded document is checked with `parseV2` against its shared schema before it is written (the seeds' existing validation step), and the new collections join that check; no schema changes.
- INV-7: preserves — no table, booking or hold is created; the profile only enables the request kinds.

## Reuse Check
- none — no new component, util, pipe, service or `.c-*` class; the plan adds seed rows, two demo files and one test file.

## Adopt Check
- none — why: no package is added.

## Defaults
- show-source-file — exception — why: the demo files are inputs for import cards, not things the app made from an upload.
- ai-knows-now — exception — why: no AI request is added.
- unit-dropdown-add — exception — why: no unit dropdown is touched.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories
- As the Human, I want the demo business to hold what every card needs, so I can run each card once and answer it.
- As the Human, I want one list of every demo file and demo item with the card that uses it, so I never ask where the data is.
- As a restaurant owner trying the app, I want the public request page of the demo business to take a request.

## Functional Requirements

### Must Have (P0)
1. **B2 — a public page for both demo businesses.** `frontDeskProfiles` joins the seeded collections of `seed-pilot-demo.js` and `seed-qa-business.js` (and their validated lists). Status `pilot`, request kinds `table`, `event`, `tasting`, `consultation` all `enabled`, a unique slug per business (`demo-catering` for the pilot demo, `qa-catering` for the QA business — the slug index is global, so two businesses never share one). The QA copy follows the `qa_` re-prefix. Idempotent on `_id`.
2. **F3 — a variance that shows loss, surplus and a clean line.** Two final counts: an opening count about 9 days before the seed day and the existing count 3 days ago (kept). Both count the same at least 4 products that dishes use (for example tomato, onion, chicken breast, flour) plus the closing count's own two; the opening count also holds the product for ㊽ below. Between them: `stockMovements` of kind `receipt` (a delivery of chicken breast and flour), two `wasteEntries` (one of tomato, one of chicken breast), and `dishSalesDays` for each day in between (rows for the menu dishes that use those products, sold counted so one product ends missing, one over, one close to expected). Movements and waste entries are written straight by the seed with the shape of their shared schemas (`sourceType`/`sourceId` pointing at the seeded goods receipt where it fits).
3. **G3 — roles, planned and assigned.** `settings.labourRates` is set only while unset (like the other business fields in `businessFieldSets`): at least three roles — מלצר (hour), טבח (hour), מנהל משמרת (event) — with rates. The wedding event gets `labour` lines (for example 8 waiters, 3 cooks) and a `crew` of named people with `roleKey` (5 waiters, 3 cooks), so the waiter line shows a shortage of 3 and the cook line shows none; a second event has labour lines and no crew. Written as unset-only patches on the seeded events.
4. **G5 — one production unit.** One `productionUnits` document over the three base events (corporate, wedding, a third seeded event), with `dateFrom`/`dateTo` covering them and `sent` holding one supplier's snapshot (the meat supplier: its card's lines at the time). Events must exist and be in a stage the screen lists; if one is not, use the events that are.
5. **D6 / ㉕ — a file that triggers the strip.** New `docs/demo-files/price-list-above-agreed.csv` (made by `make.mjs`): rows for the seeded supplier whose price is above that same supplier's saved price of a product with exactly that one source — at least two rows (one with a rise of about 10%, one of about 25%). First reproduce why the existing `price-list-hebrew.csv` (tomato 6.8 from «ירקות השדה») does not show the strip (candidates: the supplier column is not read as the saved row's supplier on the price-list path, the money-rights gate, or the seeded price is already 6.8) and write the finding in Execution Notes; if the cause is the seed (a product's saved price), fix the seed, not the app. A client spec reads the real file and proves the strip lines.
6. **H4 — a demo POS sales file.** New `docs/demo-files/sales-pos-demo.csv` (made by `make.mjs`): columns date, item name, quantity, amount; at least 20 rows over about 8 days of last month (an open month, none on the day the seed already holds), item names matching the seven standing menu dishes plus two names that match nothing (so the linking step has work); amounts consistent with the dishes' prices.
7. **㊽ — an old count for one product.** One product that has a par (rice, with a new unset-only par patch of base 20, because only products with a par reach the reorder list) appears only in the opening count (9 days old) and in no later one, so its latest count row is older than 7 days and the reorder line carries `staleDays`; every other product counted in the opening count is counted again in the closing count. The product never counted at all (`neverCountedProduct`, chicken breast) stays never counted.
8. **One list of demo files and items.** `docs/demo-files/README.md` is extended (kept short) with a table: file or seeded item → what it is → the card that uses it (the card numbers of the 2026-12-08 list and the feedback item ids): every file in `docs/demo-files/`, the demo users, the public page slug, the two counts, the movements/waste/sales days, the labour roles and the crew, the production unit, and the old-count product. `server/test/demo-files.test.js` keeps README and folder in step.
9. **Seed tests keep passing and grow.** `seed-pilot-demo.test.js` and `seed-qa-business.test.js` (counts of collections change: stock counts 1 → 2, new collections `frontDeskProfiles`, `stockMovements`, `wasteEntries`, `productionUnits`) keep their other assertions; `seed-demo-business.test.js` and `seed-demo-restaurant.test.js` run unchanged and must pass.

### Should Have (P1)
- The seeds print one line per new collection in the dry run (the existing `SEED_PILOT_DEMO: <collection> <count>` format).

## UI/UX Notes
- Page recipe: none — no screen is added or changed; the plan only seeds data and adds demo files.
- No dictionary keys.

## Atomic Sub-tasks

- [x] 887-1: Give both demo businesses a public request page that takes requests — seed the front-desk profile, status pilot, four kinds enabled, a slug per business — server/scripts/seed-pilot-demo.js, server/scripts/seed-qa-business.js, server/scripts/lib/demo-data.js, server/test/seed-pilot-demo.test.js, server/test/seed-qa-business.test.js
- [x] 887-2: Give the stock variance two counts and what happened between them — an older count, receipts, waste and sales days, so one product is missing, one over — server/scripts/lib/demo-pilot-data.js, server/scripts/seed-pilot-demo.js, server/scripts/seed-qa-business.js, server/test/seed-pilot-demo.test.js, server/test/seed-qa-business.test.js
- [x] 887-3: Let the old-count marker show on one product — one product only in the older count — server/scripts/lib/demo-pilot-data.js, server/test/seed-pilot-demo.test.js
- [x] 887-4: Seed roles with rates and an event with fewer crew than planned — settings.labourRates, labour lines and crew on the wedding — server/scripts/lib/demo-pilot-data.js, server/scripts/lib/demo-data.js, server/test/seed-pilot-demo.test.js, server/test/seed-qa-business.test.js
- [x] 887-5: Seed one production unit over three events with a sent supplier snapshot — server/scripts/lib/demo-pilot-data.js, server/scripts/seed-pilot-demo.js, server/scripts/seed-qa-business.js, server/test/seed-pilot-demo.test.js
- [x] 887-6: Find why the price-above strip never showed, and give it a file that shows it — reproduce on the existing price list, write the finding, add the demo file and a spec on the real file — docs/demo-files/make.mjs, docs/demo-files/price-list-above-agreed.csv, src/app/pages/inventory/components/product-import/product-import.component.spec.ts, server/scripts/lib/demo-pilot-data.js
- [x] 887-7: Add a demo POS sales file for the sales import — docs/demo-files/make.mjs, docs/demo-files/sales-pos-demo.csv
- [x] 887-8: List every demo file and demo item with the card that uses it, and keep the list true — docs/demo-files/README.md, server/test/demo-files.test.js
- [x] 887-9: Add the sign-in card for the public request page — e2e/ui/887-1.spec.ts

## Technical Considerations
- Dependencies: `buildDemoData` (ids `demo_…`), `buildPilotDemo` (ids `<prefix>pilot_…`), `reprefix`, `applyPatches`/`writePatches`/`writeBusinessFields` (unset-only), `parseV2` validation.
- New files: `docs/demo-files/sales-pos-demo.csv`, `docs/demo-files/price-list-above-agreed.csv`, `server/test/demo-files.test.js`, `e2e/ui/887-1.spec.ts`.
- Backend / API: none. Movements and waste entries are normally written only by their routers; the seed writes the same documents directly, as it already does for `goodsReceipts` and `purchaseOrders`.
- Money and dates: seeded dates are relative to `now` (the seed day) like the existing data; the README says to re-seed on a new day. The demo files are dated by `make.mjs` against the day it runs; the README says to re-run it, as it already says for the events.
- `decision:` the pilot demo business gets the profile with its own slug `demo-catering`, the QA business `qa-catering`, because the slug index is global.
- `decision:` the existing 3-day-old count stays as the closing count; the new count is the older one, so the two cards that already use the 3-day count keep working.
- `decision:` the demo-files test only compares the README with the folder; it does not parse the files.
- Project checks: `docs/agent/plan-checks.md` — the `log-query` Done-when item is above; the `[ui]` card uses `signInQa`; Reuse Check is `none`.

## Out of Scope
- Changing the public page's rule or message (the Human's B2 asked to find what must be on; the answer is the missing profile, so the demo data is fixed, not the rule). An owner notice «the page is in draft» is a separate plan.
- Any app code, including the strip logic, unless 887-6 proves the strip itself is wrong (then stop with an `approved:` ask for the file).
- Seeding Atlas or any non-local database.
- The cards that need an offline phone or a server down (⑪ ⑲ ㉜ ㉟ ㊺ ㊿) and e-mails (71)–(74).

## Critical Questions
- none. Choices the Human did not state are `decision:` lines in Technical Considerations and Execution Notes.

## Execution Notes
- 2026-12-09: drafted from the Human's card feedback of 2026-12-09 (B2, F3, G3, G5, D6, H4, ㊽) and the investigation findings. Code read on `orch/pilot-w3` at `686dc4b6`.
- decision: if a collection the seed needs (`productionUnits`, `stockMovements`, `wasteEntries`) is not in the `parseV2` registry, the seed skips the validation for that name and the test validates it with the shared schema directly.
- decision: the old-count product is rice with a new par of 20, since the reorder list only holds products with a par; chicken breast stays the never-counted one. Rice is not used by a menu dish, so it does not disturb the variance rows.
- 2026-12-09 (built in wt-3 by the Planner session): all `[auto]` items green — build, seed tests (node --test 17 + 4, vitest 24), demo-files test 4/4, product-import spec 95/95, log-query no entries. The `[ui]` spec is written, not yet run (needs a seeded slot).
- decision: behaviour: the pilot demo's public page is `/book/pilot-catering`, not `demo-catering` — `seed:demo` already gives `demo-catering` to the plain demo business and the slug index is global; the QA business gets `qa-catering` — reverse: change `PUBLIC_SLUG` in the two seeds.
- decision: behaviour: a seed skips the profile (with a printed line) when its business already has one or the slug is taken, instead of failing on the unique index — reverse: drop `insertableProfiles`.
- decision: behaviour: the closing count (seeded before with 2 lines) gets the lines it lacks on a re-run (`writeAppends`, once) so existing local databases show the variance — reverse: remove the `appends` entry.
- decision: chicken breast must stay never counted (P0 7), so the counts use tomato, onion, salmon, cucumber, potato and chocolate; the deliveries are tomato and salmon, the waste tomato and salmon (the plan's chicken breast and flour would have counted chicken breast).
- decision: all four collections are in the `parseV2` registry, so the seed validates them like the others. The base events were silently not validated before (two `menuEvents` lists, `Object.fromEntries` kept the last); `byCollection` joins them.
- finding (887-6): the strip never showed because a pasted or loaded price list does not choose a supplier: the page compares against the supplier chosen in its supplier box (`supplierId_`), which only an invoice read sets; with none chosen `comparedName` is null and the average is nobody's agreed price. The seed prices were right. Fix here: the README and the card say to choose «ירקות השדה» first. Reading the supplier from the file is an app change for its own plan.
- decision: Karma cannot read repo files outside `public/`, so the spec carries the file's data rows word for word and `server/test/demo-files.test.js` fails when they drift from the real file; it also checks each row against the seeded supplier price.
- decision: the vitest-only seed tests (`seed-demo-business`, `seed-demo-restaurant`) do not run under `node --test` (no `node:test` fallback); they pass under `vitest run`.
