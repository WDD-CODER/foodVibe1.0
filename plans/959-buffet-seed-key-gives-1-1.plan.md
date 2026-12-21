# Plan 959 — A fresh catalog gives the buffet serving style its 1.1 multiplier, because the seed uses the key the app stores

Status: draft
Track: fix
Depends-on: none
Caused-by: 915
Snapshot: 9666f878
Source: run-4 validation 2026-12-18, FINAL/cards-run4-results.md (card ⑤)

## Problem Statement

Plan 915 added migration 0014 to turn the stored buffet style `buffet_familycc` from multiplier 1 into 1.1. The Human's card ⑤
failed: "מקדם המנה" showed 0.9 where 1.32 was expected (0.9 is the event type `כנסים`; the multiplier of the buffet style was
still 1). Diagnosis A: the local database never got migration 0014, and the code's own seed tables name the buffet style
`buffet_family`, not the key that is stored, `buffet_familycc`.

The two seed tables are `SERVING_COEFFICIENTS` in `server/migrations/0007-coefficients.js` (line 36) and the `MENU_TYPES`
registry in `defaultMasterRegistries` in `server/services/seed-master.js` (line 55). `seedMasterTaxonomy` builds the master
terms from that registry and stamps each with `termPatch(term)` from migration 0007, which looks the multiplier up by key. So
a database seeded from scratch gets a buffet term keyed `buffet_family` (1.1), while the shipped catalog every real business was
made from holds `buffet_familycc`, and any seed that names that key gets the fallback 1. Plan 915 fixed the stored term; this
plan fixes the code that makes the term, so a fresh seed (a new environment, a restored empty database) is right too.

## Goals & Success Criteria

Goal: a database seeded from scratch holds the buffet serving style under the stored key `buffet_familycc` with multiplier 1.1,
so a buffet event of a wedding is costed at 1.2 x 1.1 = 1.32 and not at 1.2 or 0.9.
The Human's words (card ⑤): "'מקדם המנה' shows 0.9 (expected 1.32)". Source:
[cards-run4-results.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\cards-run4-results.md).

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/seed-master-taxonomy.test.js` and `server/test/migration-0007-coefficients.test.js`) → all tests pass on the in-memory database. New and changed cases: `seedMasterTaxonomy()` on an empty database seeds the serving styles `{ plated_course: 1, buffet_familycc: 1.1, cocktail_passed: 3, chef_plated_front: 2 }` (the key `buffet_family` is no longer seeded); `seedCoefficient('menuType', 'buffet_familycc')` is 1.1 and `termPatch({ kind: 'menuType', key: 'buffet_familycc' })` is `{ $set: { coefficient: 1.1 } }`; a `buffet_familycc` term that already has a coefficient (5) gets no patch; `seedCoefficient('menuType', 'buffet_family')` is still 1.1 (older databases and events keep working).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Event page of a new event of type `חתונה`, 250 guests, serving style `buffet_familycc` (on the local check database after the loop applied migration 0014 — see Execution Notes) · add one dish with 1 portion per diner and press "הצג נתוני מנה" on its row · "מקדם המנה" reads 1.32 and "מנות לאירוע" reads 330.

Re-checked by: the Human's card ⑤ (re-sent after the run).

## Execution Mode
- Parallel: yes — touches only the seed tables and their two server specs.
- Concurrent plans: 960, 961, 962, 963.
- Isolated DB: yes
- Hold: big check — changes stored data (the local check database still holds the shared term `buffet_familycc` with multiplier 1: migration 0014 of plan 915 must run on it; the code change in this plan alone does not change any stored term, but the card's re-check needs the stored term right)

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/migrations/0007-coefficients.js
server/services/seed-master.js
server/test/seed-master-taxonomy.test.js
server/test/migration-0007-coefficients.test.js
server/test/business-stamp.test.js
server/test/seed-demo-business.test.js
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-2: preserves — the seed writes only `__master__` terms, as before; no business-scoped write is added.
- INV-5: preserves — the taxonomy stays term documents keyed by `key`; only the key of one seeded master term changes to the key the stored catalog already uses.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: two existing seed tables get the stored key.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- empty-state-on-list — exception — why: this plan does not change that behaviour (it only renames a seeded key; the serving-style list on the event page is unchanged)
- app-list-container — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a catering chef, I want a buffet event costed with the buffet multiplier from the first day so that the portions and the price are not short by 10 percent.

## Functional Requirements

### Must Have (P0)
- [ ] `SERVING_COEFFICIENTS` in `server/migrations/0007-coefficients.js` gives `buffet_familycc` the value 1.1 and keeps `buffet_family` at 1.1 (a legacy key stays valid).
- [ ] The seeded `MENU_TYPES` registry in `server/services/seed-master.js` names the buffet style `buffet_familycc`, so a fresh seed makes the master term with coefficient 1.1.

### Should Have (P1)
- [ ] A dictionary label for the key `buffet_familycc` ("בופה / משפחתי", the same words as `buffet_family`) so the serving-style list shows words and not the raw key.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or reframed.
- New key in `public/assets/data/dictionary.json` (append): `buffet_familycc`: "בופה / משפחתי" (same value as the existing `buffet_family`).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Give the stored buffet key its 1.1 multiplier in the shared seed table — add `buffet_familycc: 1.1` to `SERVING_COEFFICIENTS`; keep `buffet_family: 1.1` as a legacy alias with a one-line comment — `server/migrations/0007-coefficients.js`
- [x] A2: Seed the buffet style under the key the app stores, so a fresh database starts right — in `defaultMasterRegistries` change the `MENU_TYPES` item key `buffet_family` to `buffet_familycc` (fields unchanged) — `server/services/seed-master.js`
- [x] A3: Show the buffet style's name in words — append the dictionary key `buffet_familycc` = "בופה / משפחתי" — `public/assets/data/dictionary.json`
- [x] A4: Cover the seed with server specs — update the 4-serving-types expectation to `buffet_familycc: 1.1`; add the `seedCoefficient` / `termPatch` cases of the Done-when for both keys; run the whole of both files — `server/test/seed-master-taxonomy.test.js`, `server/test/migration-0007-coefficients.test.js`

## Technical Considerations
- Dependencies: `seedMasterTaxonomy` requires `termPatch` of migration 0007 lazily; the stored-term fix of plan 915 is migration 0014 (`server/migrations/0014-buffet-coefficient.js`), not touched here.
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: no code in this plan changes stored data. The existing database needs migration 0014 (see Execution Notes).
- Project checks: log-query item present; dictionary key named; no folder gets a new file, so no `breadcrumbs.md` line. The builder's server tests use the in-memory database and never write the local `foodvibe` database.

## Out of Scope
- Running migration 0014 on the local database (the loop does it after the run) or on Atlas.
- The demo-data events that still say `servingType: 'buffet_family'` (`server/scripts/lib/demo-data.js`) and the client option list in `menu-library-list.component.ts`: the legacy key stays valid.
- Renaming the stored key in any existing database.

## Critical Questions
- Q: Rename the seed key to `buffet_familycc`, or only add an alias and keep seeding `buffet_family`? A: decided by Planner (recommended): seed `buffet_familycc` (the Human's diagnosis: the stored key), and keep `buffet_family` in the coefficient table as a legacy alias so demo data, old events and old databases still resolve to 1.1.
- Q: Does this plan run migration 0014 on the local database? A: decided by Planner (recommended): no — the builder never writes the local database; the loop does it after the run (Execution Notes).

## Execution Notes
- behaviour: `SERVING_COEFFICIENTS` keeps `buffet_family: 1.1` next to the new `buffet_familycc: 1.1` (a legacy alias); only the seeded registry key changes.
- behaviour: the dictionary gets a label for `buffet_familycc` (P1) so the style list reads "בופה / משפחתי" instead of a raw key.
- Loop step after the run (Phase 3, run by the loop, not the builder): on the LOCAL database only, never Atlas, run migration 0014 of plan 915: dry run `node server/migrations/0014-buffet-coefficient.js --target=local` (prints how many terms it would change and the saved events still holding `buffet_familycc` = 1), then with a fresh backup `node server/migrations/0014-buffet-coefficient.js --target=local --write=yes --backup-dir=<fresh db-backup.js snapshot>`, then `--verify=yes`. Then the Human's card ⑤ is re-sent. Saved events that hold the old snapshot are listed by the migration, never rewritten: open the event's style chip and pick the style again to refresh its snapshot.
- size: 4 files plus the dictionary hotspot.
- cause note: Caused-by 915 because that plan fixed the stored term only; the tables that make the term were left with the other key.
- evidence: `pnpm --dir server exec vitest run test/seed-master-taxonomy.test.js` → exit 0, 10 passed; `… test/migration-0007-coefficients.test.js` → exit 0, 13 passed; the other 13 server files of builder-tests.mjs → each exit 0, one at a time.
- evidence: `server/services/seed-master.js` seeds `buffet_familycc`; `server/migrations/0007-coefficients.js` holds both keys at 1.1; dictionary key appended.
