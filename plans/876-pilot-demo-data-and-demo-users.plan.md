# Plan 876 — Demo data and demo users so every pilot card can be checked on real-looking data

Status: draft
Depends-on: none
Snapshot: 515448b4

## Problem Statement

The pilot cards (waves 2–3: plans 846, 848, 849, 853, 856, 858, 865, 866, 868) need data the QA demo seed does not
make: no invoices, no month plans, no dish sales, no restaurant-menu dishes, no price history, no supplier orders, no
equipment or dish logistics, no par levels, no stock counts, and the `monthly_plan` / `dish_analysis` modules are off.
The Human had to build the data by hand before each check, and the Planner could not run the checks itself.

The Human (2026-12-06): "create the demo data items, open a demo user for it, apply the card validation yourself with
the demo data … at the end give me the cards when the demo data is already fitted in." Approved with
`approved: demo plan`.

## Goals & Success Criteria

One demo-data builder used by two seeds: the QA account (automated checks) and a new demo owner + demo staff user
(the Human's own clicking). Plus a folder of demo files for the import page.

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `node --test server/test/seed-pilot-demo.test.js server/test/seed-qa-business.test.js` passes: every document the builder makes passes `parseV2` for its collection; a second run inserts 0 documents; no run changes or deletes an existing document except the listed business fields when unset.
- [ ] [auto] `node --test server/test/seed-pilot-demo.test.js` (the same file as above) also has cases that spawn `server/scripts/seed-pilot-demo.js --target=local` (dry run: one `SEED_PILOT_DEMO:` line per collection with a count, exit 0) and `--target=atlas` (exit 1, nothing written).
- [ ] [auto] `node --test scripts/test/demo-files.test.mjs` passes: each file in `docs/demo-files/` parses with `import-file.util.ts`'s rules (header guess finds name + price / name + phone), and the windows-1255 file decodes to Hebrew.
- [ ] [human] Sign in as the demo owner on slot 3: the monthly plan, restaurant menu, dish sales, invoices, par levels, prep sheets and an event's supplier orders and loading list all open with data, none empty.

## Execution Mode
- Parallel: yes with plans that do not edit the seed scripts.
- Concurrent plans: none (its own run `pilot-demo`, cut from the `orch/pilot-w3` tip, beside the wave-3 run).
- Isolated DB: no (seeds write to the slot's local DB only, never Atlas).

## Read-Write Scope

```scope
server/scripts/lib/demo-pilot-data.js
server/scripts/seed-pilot-demo.js
server/scripts/seed-qa-business.js
server/scripts/lib/demo-qa-extras.js
server/test/seed-pilot-demo.test.js
server/test/seed-qa-business.test.js
docs/demo-files/**
scripts/test/demo-files.test.mjs
docs/agent/ui-specs.md
docs/demo-files/README.md
package.json
server/breadcrumbs.md
docs/workflow-kit/manifest.json
docs/brain/inventory.md
.claude/todo.md
plans/876-pilot-demo-data-and-demo-users.plan.md
docs/brain/component-families.md
_shared/debt-baseline.json
```

## Read Scope
- `shared/schemas/entities/*.schema.ts`, `shared/schemas/common.schema.ts`, `shared/schemas/modules-pure.ts`,
  `server/scripts/seed-demo-business.js` (password hash pattern), `src/app/core/utils/import-file.util.ts`,
  `src/app/core/engine/event-plan.engine.ts`, `shared/schemas/logistics/loading-list.ts`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — seed scripts only, local DB only (the existing `--target` guard refuses Atlas); no app route, auth path or write path changes.

## Reuse Check

- The pilot demo builder — family: none — rung: 4 — why: a seed builder, not a component; it follows `lib/demo-data.js` / `lib/demo-qa-extras.js` (fixed string ids, relative dates from `now`) and is called by both seeds, no second copy.
- Demo user password hash — family: none — rung: 4 — why: not a component; reuse `seed-demo-business.js`'s `hashPassword()` format (same as `derivePasswordHash`), password from an env var, never printed.

## Adopt Check
- none — why: no package is added (exceljs is already a dependency for the .xlsx files).

## Defaults
- none triggered — seed data and files only; no screen, form or endpoint changes.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol and print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories

- As the Human, I sign in as «דמו בעלים» and every pilot page already has believable data to judge.
- As the Planner, I run every card check with a script on the QA account, on the same data.
- As the Human, I upload a few different demo files on the import page and see each path (new, update, skip, error).

## Functional Requirements

1. **Builder** `server/scripts/lib/demo-pilot-data.js` → `buildPilotDemo({ now, ownerId, businessId, prefix, suppliers, products, recipes, dishes, events, staffIds })`, fixed ids `<prefix>pilot_*`, every date relative to `now`. It returns:
   - `invoices` (6): 4 dated last month, 2 this month; 3 suppliers; one with `vatIncluded: true`, one with no `supplierTaxId`; lines linked to seeded products, `result` mixed (`updated`, `same_price`, one `unit_mismatch`).
   - `monthPlans` (2): last month `status: 'open'` with `revenue.actual`, `purchases.actual` typed (`source: 'typed'`); two months ago `status: 'closed'` with `closedAt`, `history` [closed] — so close, reopen and the frozen banner can be checked.
   - `menuDishes` (6): one per cost source (`recipe` ×3 linked to seeded dishes, `product`, `typed`, `units`), each with `priceWithVat`.
   - `dishSalesMonths` (1): last month, a row per menu dish with `sold`, one row with `returned` 2 and a `returnReasons` entry.
   - `priceHistory`: one product with 3 rows (`manual`, `invoice` with `invoiceId`, `import`) and `prevPrice`/`changePct`; one named product with none.
   - `purchaseOrders` (3) on `qa_evt_wedding` (or the demo wedding): one `sent` with 3 lines (receiving card), one `draft`, one `partially_received` with a matching `goodsReceipts` document that has a `damaged` line and `creditDue` with `creditStatus: 'open'`.
   - `equipment` (4): chafing dish (owned 2), hot box, serving tongs, gastronorm tray; `dishes` gain `logistics.baseline` — one dish needs 2 chafing dishes per 50 guests so the wedding needs more than owned (the «להשכרה או להשלמה» block).
   - An event dated **today** whose dishes reach preparations (and one dish with `prepItems`), and one event dated today with no prep lines.
   - Par: 3 recipes with `par` (`base` + a Friday value), `shelfLifeDays`, a `yieldAmount` that gives batches; 3 products with `par`; one final `stockCounts` covering 2 of those products, one product never counted.
2. **Business fields** (both seeds): set only when unset — `modules` gains `monthly_plan` and `dish_analysis`; `settings.dealerType: 'murshe'`, `settings.vatRatePct: 18`; `settings.deliveryCommission` stays unset (card ④ needs 0 first; card ① sets it).
3. **QA seed**: `seed-qa-business.js` calls the builder with prefix `qa_` after its existing collections; the new collections join `VALIDATED`; `qa_team_1` stays without a password.
4. **Demo users** — new `server/scripts/seed-pilot-demo.js` (same guards as the QA seed: dry run unless `--write`, local only): creates the business «מטבח דמו — פיילוט», the owner `demo-owner` (`businessRole: 'owner'`) and the staff user `demo-staff` (`businessRole: 'staff'`, same business), passwords from `DEMO_PILOT_OWNER_PASSWORD` / `DEMO_PILOT_STAFF_PASSWORD` (≥ 8 chars, read from env or `server/.env`, never printed; missing → that user is created with no password and a line says so). It then writes `buildDemoData` (prefix `pd_`) and `buildPilotDemo` (prefix `pd_`). Root script `seed:pilot-demo`.
5. **Demo files** in `docs/demo-files/` (made by a small committed generator `docs/demo-files/make.mjs`, output committed):
   - `price-list-hebrew.csv` — template headers, 12 rows, 4 match seeded products (update / same price), 2 with no unit.
   - `price-list-other-columns.xlsx` — English-ish headers in a different order, price per pack (`packUnit`, `packQty`).
   - `price-list-windows1255.csv` — `;` separator, windows-1255 encoding.
   - `suppliers-a.csv` (3 new), `suppliers-b.csv` (2 new + 1 that exists in the seed → skipped).
   - `clients-a.csv` (3 new), `clients-b.csv` (2 new + 1 duplicate phone + 1 with no phone → error row).
   - `README.md` — one line per file: what it should show on the import page.
6. **Docs**: `docs/agent/ui-specs.md` lists the new demo items (names and what each card uses); `server/breadcrumbs.md` gets the new script and lib lines.

## UI/UX Notes
- Hebrew names that read naturally (dishes, suppliers, equipment), prices in a believable range; event names start with «דמו —» so the Human finds them.

## Atomic Sub-tasks

- [x] 876-1: Build one demo-data set that covers every pilot page — invoices, months, menu dishes, sales, price history, orders, equipment, par, counts — server/scripts/lib/demo-pilot-data.js
- [x] 876-2: Load that demo set into the QA account and turn on the modules its pages need — server/scripts/seed-qa-business.js, server/test/seed-qa-business.test.js
- [x] 876-3: Create a demo owner and a demo staff user with their own demo business — passwords from env vars — server/scripts/seed-pilot-demo.js, server/test/seed-pilot-demo.test.js, package.json
- [x] 876-4: Add a folder of different demo files to try on the import page — docs/demo-files/**, scripts/test/demo-files.test.mjs
- [x] 876-5: Write down which demo item each card uses — docs/agent/ui-specs.md, server/breadcrumbs.md

## Technical Considerations

- Seeds insert by fixed `_id` only; the business-field update is `$set` on unset paths only (`{ 'settings.dealerType': { $exists: false } }` style filters), so a re-run changes nothing.
- `purchaseOrders` / `goodsReceipts` must agree: the receipt's `lineIndex` points into the order's `lines`, and the order's `status` matches.
- `menuDishes` is strict per cost source — forbidden fields must be absent, not null.
- Dates: "today" event uses the local date of `now` (`YYYY-MM-DD`), so the seed is re-run on a new day to keep a today-event; the README says so.

## Out of Scope
- Any app code change; per-supplier dealer type (a schema change — note only); Atlas or the live demo business.

## Critical Questions
- none.

## Execution Notes
- 2026-12-06 (Human): approved `approved: demo plan`. After merge the Planner seeds slot 3, runs the 38 pilot card checks itself with a throwaway Playwright config against the slot (QA account), writes fix plans from the failures, and gives the Human the cards with the demo items named.
- 2026-12-06 (builder) evidence: `node --test server/test/seed-pilot-demo.test.js server/test/seed-qa-business.test.js scripts/test/demo-files.test.mjs` → exit 0, pass 20, fail 0; `pnpm run build`, `lint`, `lint:icons`, `lint:no-native-select` → exit 0; `kit-manifest-check` ok (492 classified); `breadcrumbs-check` clean; `plan-ledger-check` OK; `override-check` ok.
- 2026-12-06 (builder) open: `kit-checks` reports `reuse-registry-missing-piece` for the two Reuse Check rows (rung 4) — they need a family heading in `docs/brain/component-families.md`, which is not in the scope; asked as `approved: docs/brain/component-families.md`. The `reuse-copy.tooltip` debt it prints is from HTML files this plan does not touch.
- 2026-12-06 (builder): the `.xlsx` and the windows-1255 file are binary-sensitive: `docs/demo-files/make.mjs` rewrites them identically. The dry run of `seed-pilot-demo.js` opens no database (the CLI test needs none). Par, logistics and prep items go on the base documents by `$set` on unset paths only (`writePatches`).
- 2026-12-06: the Human will add `DEMO_PILOT_OWNER_PASSWORD` / `DEMO_PILOT_STAFF_PASSWORD` to wt-3's `server/.env` themselves.
