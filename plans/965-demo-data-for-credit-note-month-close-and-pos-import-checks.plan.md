# Plan 965 — Demo data so the credit-note, month-close and POS-import checks can be done

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 9666f878
Source: run-4 validation 2026-12-18, FINAL/cards-run4-results.md (㉗, 52–53, 55; diagnosis B 1–3)

## Problem Statement

Four run-4 checks could not be done because the test businesses held no data to check, not because of a bug
(diagnosis B in [cards-run4-results.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\cards-run4-results.md)):

- ㉗ (plan 920, credit notes in the accountant file): the catering business of `rdct_yael` has 5 invoices, all dated
  2027-01, while the export dialog opens on the current month 2026-12, so "הורדת קובץ" is disabled
  (`invoices-list.component.ts`); there is no credit note anywhere (a credit is only made by the scan checkbox).
- 52–53 (plans 926 and 924, closing a month and a flagged receipt line): the restaurant business of `rdrs_owner` has
  its current month 2026-12 closed and only an empty open month 2033-03; no invoice line is flagged `needsReview`
  (the only one is yael's invoice 88140, in a closed month).
- 55 (plan 949, POS sales import): the only sample file `docs/demo-files/sales-pos-demo.csv` carries the demo
  business's dish names and the header "שם פריט", not the restaurant's own dish names and the header
  `תאריך,שם הפריט,כמות,סכום נטו` the card names.

The repo already has seed scripts of one family: `server/scripts/seed-demo-business.js`, `seed-demo-restaurant.js`,
`seed-pilot-demo.js` and `seed-qa-business.js` (plans 575, 674, 876, 823), each local-only, dry run by default,
idempotent by `_id`, validating every document with `parseV2` (INV-4).

## Goals & Success Criteria

Goal: after the loop runs one local seed script, a person can do cards ㉗, 52, 53 and 55 on the existing test
businesses: the catering business of `rdct_yael` holds an invoice and a credit note of ₪118.00 (VAT included) in
the current month, and the restaurant business of `rdrs_owner` holds an open month with an invoice line waiting for
review, and a sales file with the restaurant's own dish names exists in `docs/demo-files/`.

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/seed-readiness-run4.test.js` and `server/test/demo-files.test.js`) passes, on the in-memory test database only (never the shared local database `foodvibe`). The new file proves: a dry run writes nothing and prints one `SEED_R4: <collection> <count>` line per collection; a write for a catering user `rdct_yael` inserts exactly two invoices dated in the clock's current month, one with `total` 118, `vatAmount` 18, `vatIncluded` true and one line of ₪118.00, and one with `isCreditNote: true`, `total` -118, `vatAmount` -18 and one line of -₪118.00; a second run inserts 0 documents ("already seeded"); a write for a restaurant user `rdrs_owner` whose current month plan is closed creates an open month plan for the next month (`status: 'open'`, `month` = next month, targets and VAT copied from the business's latest month plan, `revenue` and `purchases` empty) and inserts one invoice dated in that month with exactly one line `needsReview: true` of ₪85.00 and one line `needsReview: false`; when the current month has no plan it is created open and used instead; an existing open month is reused, never duplicated; every inserted document passes `parseV2`; documents of another business are never written; `--target=atlas`, `--confirm-host`, a missing `--target=local`, and a connection string that is not `localhost`, `127.0.0.1` or `[::1]` (for example `mongodb+srv://x.mongodb.net`) are refused before any connection is opened. `server/test/demo-files.test.js` also proves that `sales-pos-rdrs.csv` is named in the README, has the header `תאריך,שם הפריט,כמות,סכום נטו` and that every item name is one of the restaurant's dish names (המבורגר הבית, סלט יווני, פוקאצ'ה פסטו, פסטה ברוטב עגבניות, שניצל עוף ותפוחי אדמה).
- [auto] `server/test/seed-readiness-run4.test.js` (run by the `pnpm run test:server` line above) also proves that `--target=atlas` exits with code 1 and prints `[seed-readiness-run4] failed: readiness run-4 seed is local only` without opening a database.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] After the loop has run the seed: `/inventory/invoices` as `rdct_yael` · "ייצוא לרואה החשבון", the current month, "הורדת קובץ" is enabled (card ㉗) · the file opens in Excel with every amount as a number; the credit note rows read purchases Credit 100.00, input VAT Credit 18.00, supplier Debit 118.00, and Debit total equals Credit total.
- [human] `/monthly-plan` as `rdrs_owner` · type the address in a fresh tab, press "סגירת חודש", confirm (card 52) · every dish built from recipes shows a cost per portion (burger ₪16.80, salad ₪5.38).
- [human] `/monthly-plan` as `rdrs_owner` on the open month · press "מלא מחשבוניות" (card 53) · one line is listed with invoice number "R4-NR-1" and the amount ₪85.00; "סגירת שורה" closes it and the purchases grow by ₪85.00.
- [human] `/restaurant-menu/sales/import` as `rdrs_owner` · choose `docs/demo-files/sales-pos-rdrs.csv` (card 55) · the four boxes read תאריך, שם הפריט, כמות, סכום נטו, a box's first option reads "ללא", and the five dishes are already linked.

Re-checked by: the Human's cards ㉗, 52, 53 and 55 (re-sent after the run).

## Execution Mode
- Parallel: yes — adds new files and one line in two shared docs; no other plan of this batch shares them.
- Concurrent plans: 964, 966, 967, 968.
- Isolated DB: yes
- Hold: big check — changes stored data (local demo records: two invoices on the catering business of `rdct_yael`, one open month plan and one invoice on the restaurant business of `rdrs_owner`; written only by the seed script when the loop runs it)
- Who runs it: the loop, in Phase 3, after the builder's tests pass: `node server/scripts/seed-readiness-run4.js --target=local --write` against the local database `foodvibe`, never Atlas (the script refuses a non-local connection string). The builder never runs it with `--write`; its tests use the in-memory test database.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/scripts/seed-readiness-run4.js
server/scripts/lib/readiness-run4-data.js
server/test/seed-readiness-run4.test.js
server/test/demo-files.test.js
server/breadcrumbs.md
docs/demo-files/sales-pos-rdrs.csv
docs/demo-files/README.md
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the script writes only into the business of the named user (found by name or email), stamps `businessId` and `createdBy` from that user, and reads and writes no other business.
- INV-2: preserves — no `__master__` item and no taxonomy term is read or written.
- INV-4: preserves — every inserted document is checked with `parseV2` against the shared schema before any write; a failing document stops the run.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: one more script in the existing seed-script family (`server/scripts/seed-*.js`, copying the argument rules, the dry-run and `parseV2` pattern of `seed-qa-business.js`) and its data builder in `server/scripts/lib/`; nothing else imports them. uses: none (server script and a CSV file, no template or stylesheet)

## Adopt Check
- none — why: no rung-4 row and no package.json change (the script is run by its path, not through a new package script).

## Defaults

- empty-state-on-list — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: this plan does not change that behaviour
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- show-source-file — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As the Human validating run 4, I want the test businesses to hold a credit note, an open month with a flagged receipt line and a restaurant sales file so that I can do cards ㉗, 52, 53 and 55 instead of reporting "no data".

## Functional Requirements

### Must Have (P0)
- [ ] `server/scripts/seed-readiness-run4.js`: arguments `--target=local` (required), `--db=<name>` (letters, digits, `_`, `-`), `--catering-user=<name or email>` (default `rdct_yael`), `--restaurant-user=<name or email>` (default `rdrs_owner`), `--write` (dry run without it); `--target=atlas` and `--confirm-host` are refused; the connection string from `mongoUri('local')` must name `localhost`, `127.0.0.1` or `[::1]`, otherwise the run stops before connecting; message "readiness run-4 seed is local only".
- [ ] Catering part: the user is found in `users` by `name`, or `email` equal to the argument or to `<argument>@example.com`, `removedAt: null`, with a `businessId`; one supplier of that business (the first live one by name) gives `supplierId` and `supplierName`, else the name "ספק הדגמה — קייטרינג"; two invoices with fixed `_id`s per month (`r4_cat_invoice_<month>`, `r4_cat_credit_<month>`), `invoiceDate` the first day of the current month in the Israel date, `vatIncluded: true`, `source: 'text'`, invoice numbers `R4-INV-1` and `R4-CR-1`, the amounts under Done-when; a line has `needsReview: false`, `result: 'no_price'`, `price: null` and no `productId`, so no price history or product changes.
- [ ] Restaurant part: the user as above; the target month is the current month when it has no month plan (created open) or an open plan, else the next month (created open when missing, reused when open); a created plan copies `targets`, `vatRatePct` and `dealerType` from the business's most recent month plan (defaults when none: 32/33/65/25/10, 18, `murshe`) and starts with `revenue: { plan: null, actual: null }` and no `purchases`; one invoice `r4_rest_invoice_<month>` dated the 2nd of that month, invoice number `R4-NR-1`, supplier as above (else "ספק הדגמה — מסעדה"), `vatIncluded: false`, a flagged line "שמן זית כתית" 2 kg at ₪42.50 = ₪85.00 (`needsReview: true`, `result: 'unit_pending'`, `price: null`) and an approved line "לימון" 4 kg at ₪30.00 = ₪120.00 (`needsReview: false`, `result: 'no_price'`, `price: null`).
- [ ] Idempotent: only documents whose `_id` is missing (and a month with no plan yet) are inserted; nothing existing is changed; a second run prints "already seeded".
- [ ] The run prints counts only (`SEED_R4: <collection> <count>`), never a name, an email or a hash; it prints one extra line `SEED_R4: restaurant dishes with a cost: <n>` (a read of `menuDishes`) so a business with no dishes is seen at once; it writes nothing for that.
- [ ] `docs/demo-files/sales-pos-rdrs.csv`: UTF-8 with the same byte-order mark as `sales-pos-demo.csv`, header `תאריך,שם הפריט,כמות,סכום נטו`, dates as `DD/MM/YYYY` in November 2026 (a past month without a month plan, so no day is in the future or in a closed month), the five dish names above on days 3 to 9, about 25 rows, whole quantities and plausible net sums; the README names it in the folder table and the list.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or changed.
- No dictionary key and no template change.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Write the data builder for the catering invoice and credit note and the restaurant open month and flagged invoice — pure functions that take the clock, the business id, the user id and the found supplier, and return the documents of the Functional Requirements (no database access); month and date helpers reuse `jerusalemDate` and `monthBefore` style helpers of `server/scripts/lib/demo-pilot-data.js` when exported, else small local ones — `server/scripts/lib/readiness-run4-data.js`
- [x] A2: Write the seed script in the family's shape — argument parsing and the local-only refusals (`--target=atlas`, `--confirm-host`, non-local connection string), user lookup, supplier and latest month-plan reads, `parseV2` validation of every document, insert-if-missing by `_id` and by month, dry run by default and `--write`, count-only output, and `module.exports = { parseArgs, assertLocalUri, seedReadinessRun4 }` for the test — `server/scripts/seed-readiness-run4.js`
- [x] A3: Add the restaurant sales sample file and list it — about 25 rows with the five restaurant dish names, header `תאריך,שם הפריט,כמות,סכום נטו`, BOM like the demo file; one line in the README folder table and list — `docs/demo-files/sales-pos-rdrs.csv`, `docs/demo-files/README.md`
- [x] A4: Prove the script and the file on the in-memory test database — the cases listed under Done-when, in the shape of the existing QA-seed test (a `MongoMemoryServer`, a fixed clock such as 2026-12-19, two users with two businesses and a closed December plan for the restaurant); extend `server/test/demo-files.test.js` with the checks for `sales-pos-rdrs.csv` — `server/test/seed-readiness-run4.test.js`, `server/test/demo-files.test.js`
- [x] A5: Record the new files in the folder map — one line for `scripts/seed-readiness-run4.js` and one for `scripts/lib/readiness-run4-data.js` in the scripts table — `server/breadcrumbs.md`

## Technical Considerations
- Dependencies: `server/utils/db-target.js` (`loadServerEnv`, `mongoUri`), `server/utils/schema-check.js` (`parseV2`), the `invoices` and `monthPlans` schemas in `shared/schemas/entities/`.
- New files needed: `server/scripts/seed-readiness-run4.js`, `server/scripts/lib/readiness-run4-data.js`, `server/test/seed-readiness-run4.test.js`, `docs/demo-files/sales-pos-rdrs.csv`.
- Model changes: none.
- Backend / API: none (a script, not a route).
- Auth and validation: no credential is read or printed; the user is only looked up; documents are validated before insert.
- Security surface: a script that writes to a database — local only by three refusals (flags, connection string host, `--target=local` required); no secret in the CSV or the script.
- Data / migration: new demo records only, in the local database, by the loop (see Execution Mode); nothing existing is changed.
- Project checks: `server/breadcrumbs.md` in scope for the new files; the README line the folder test demands; log-query item present; the dry-run and in-memory rules of the seed family.

## Out of Scope
- Reopening the restaurant's closed December month, or changing any existing month, invoice or dish.
- Making the credit note through the scan screen (the seed writes the stored document directly; the scan path is plan 920's own test).
- Seeding the Atlas database, the staff users, or any other business.
- Fixing the date-picker, lead-time, stock-count and other failures of the same validation (their own plans).
- Dishes and recipe costs for the restaurant: they exist already (burger ₪16.80, salad ₪5.38 in diagnosis B); the script only reports how many dishes carry a cost.

## Critical Questions
- Q: Which month does the restaurant's open month take? A: decided by Planner (recommended): the current month when it has no plan or an open one; otherwise the next month. On 2026-12-19 that is 2027-01, because December is closed.
- Q: Which dates does the sales file use, given that the open month may lie in the future? A: decided by Planner (recommended): November 2026 — a past month with no month plan — because the import refuses a date after today (`future_date`) and card 55 only needs the header, the boxes and the dish names to be read.
- Q: One script or two? A: decided by Planner (recommended): one script with two named users, because the loop runs them together in one step and the pieces are small.
- Q: Does the script also create the flagged line on the catering business? A: decided by Planner (recommended): no — yael's invoice 88140 already has one (closed month); card 53 is a restaurant card.

## Execution Notes
- behaviour: the credit note stores negative `total`, `vatAmount` and line sums, as plan 881 and `demo-pilot-data.js` do for a credit note.
- behaviour: invoice and credit-note lines have no `productId` and `result: 'no_price'`, so the seed touches no product, price history or alert.
- behaviour: the script finds the user by exact name or email only, never by pattern, so the script businesses of the same run (for example `rdct_yael_912301`) are never matched.
- behaviour: a user not found, or without a business, stops the run with a message that names the argument but no personal data.
- size: 4 new files, 3 edited; the data builder is separate so the test can call it without a database.
- Who runs it: the loop, Phase 3 (see Execution Mode).
- behaviour: when the current month and the next one are both closed, the script stops before writing anything — reverse: walk on to the first month that is not closed.
- behaviour: "restaurant dishes with a cost" counts the live, active `menuDishes` whose cost source is not `units` (the cost itself is worked out in the browser) — reverse: count only dishes with a stored `costSnapshot`.
- behaviour: the month plan id carries the business id (`r4_rest_month_<businessId>_<month>`) so two restaurants never collide — reverse: drop the business part.
- evidence: `npx vitest run test/seed-readiness-run4.test.js` -> 7 passed; `npx vitest run test/demo-files.test.js` -> 5 passed; kit-manifest-check -> ok, 0 unclassified (no manifest change needed). The script was never run with `--write`.
