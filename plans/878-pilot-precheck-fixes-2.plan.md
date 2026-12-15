# Plan 878 — Fixes the second card pre-check found: crew rows, order-by date, sent amounts, stale stock, offline prep, tooltips

Status: draft
Depends-on: none
Snapshot: a749263c

## Problem Statement

The agent pre-check of batch 2 (2026-12-07, slot 3, orch/pilot-w3 a749263c, QA + demo-owner data) found these defects:

1. **852 — the crew panel cannot add a person.** Pressing «הוספת איש צוות» on any event adds no row; the console throws NG0309 (`_TooltipDirective` matches multiple times on the same element — an element with both `appTooltip` and `appDisabledWhy`, which also applies the tooltip). The whole crew flow is unreachable.
2. **852 — the event page shows nothing readable when the event request fails** (`/api/v1/data/menuEvents/<id>` → 500): no error, no retry.
3. **847 — order-by after delivery.** `qa_evt_wedding` (14.12) → «הזמנות לספקים» → «ירקות השדה» shows «אספקה הבאה: יום ג 08.12.2026» and «להזמין עד: יום ש 12.12.2026». The order-by date is computed from a different delivery (13.12) than the one printed.
4. **850 — a changed unit line does not say what was sent and what is needed now.** After copying a unit's supplier card and raising one event's guests, «השתנה מאז השליחה» shows but the line reads «פילה סלמון: נשלח 8.8 …» with no «עכשיו Y». The per-event split also prints raw decimals («10.521739»).
5. **854 — an old stock count is not marked.** With a count older than 7 days the line «במלאי 12 ק"ג» has no clock marker and no tooltip.
6. **857 — the price-gap strip has no «המחיר המוסכם» explanation tooltip.**
7. **859 — the daily prep sheet's tick boxes are 13×13 px at phone width** (not thumb-sized), and «למתכון» links render as default blue underlined links.
8. **869 — offline, the prep sheets page has no saved copy.** A fresh offline load of `/prep-sheets` is blank; navigating away and back offline shows no «מוצג מהשמירה האחרונה».
9. **877 follow-up — re-importing the downloaded price list leaves 1 row «דורשות בדיקה»** (3633 «ללא שינוי»).
10. **864 (low confidence) — the portion-factor tooltip shows on hover but not on keyboard focus.**

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/menu-intelligence/components/event-crew-panel/event-crew-panel.component.spec.ts --watch=false` passes, with a case that clicks «הוספת איש צוות» and finds one new row.
- [ ] [auto] `pnpm exec ng test --include src/app/core/utils/supplier-schedule.util.spec.ts --watch=false` passes, with a case: next delivery 08.12 → order-by is on or before 08.12, computed from that same delivery.
- [ ] [auto] `pnpm run test:ci` passes, including new unit cases for 850 (changed line «נשלח X · עכשיו Y», split rounded to at most 2 decimals), 854 (count older than 7 days → marker with tooltip), 857 (strip tooltip present), 869 (prep sheets list shown from the saved copy offline with «מוצג מהשמירה האחרונה»), and the price list (`priceListCsv` → re-parse → 0 rows need review, including a product whose unit is a pack).
- [ ] [ui] `e2e/ui/878-1.spec.ts` on a seeded slot: add a crew person on `qa_evt_wedding` and see «משובצים 1»; the wedding's «ירקות השדה» card shows order-by on or before the next delivery; at 360px a daily-prep tick target is at least 32 px.
- [ ] [human] The crew panel, the daily prep sheet on a phone and the supplier cards look right.

## Execution Mode
- Parallel: yes with server-only plans.
- Concurrent plans: 879, 880 (same run pilot-fix2). none (its own run `pilot-fix2`, cut from the `orch/pilot-w3` tip once wave 3b ends).
- Isolated DB: no.

## Read-Write Scope

```scope
src/app/pages/menu-intelligence/**
src/app/pages/daily-prep/**
src/app/pages/prep-day/**
src/app/pages/restaurant-menu/**
src/app/pages/inventory/**
src/app/core/utils/**
src/app/core/services/**
src/app/shared/tooltip/**
src/styles.scss
public/assets/data/dictionary.json
e2e/ui/878-1.spec.ts
docs/brain/remarks/**
_shared/debt-baseline.json
.claude/todo.md
plans/878-pilot-precheck-fixes-2.plan.md
src/app/core/components/terms-gate/terms-gate.component.spec.ts
src/app/core/components/terms-modal/terms-modal.component.spec.ts
src/app/core/engine/plan-snapshot.spec.ts
src/app/core/pipes/activity-value.pipe.spec.ts
src/app/core/resolvers/product.resolver.spec.ts
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
src/app/pages/recipe-builder/services/recipe-builder-export.service.spec.ts
docs/workflow-kit/manifest.json
src/app/pages/production-units/production-units.page.ts
src/app/pages/production-units/production-units.page.spec.ts
docs/brain/inventory.md
```

## Read Scope
- The findings are copied above; screenshots were local to the Planner.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-6: preserves — the `src/app/pages/**` and `src/app/core/**` globs reach *ai* files only by pattern; no AI call is added or moved.
- INV-1: preserves — `src/app/core/services/**` reaches permission and data services by glob only; no ownership or role rule changes (staff still see no crew panel).
- INV-2: preserves — no business scoping change; client-side fixes only.
- INV-3: preserves — no cross-document write moves to the client; kitchen-state is read, not changed in how it saves.
- INV-5: preserves — `src/app/core/services/**` reaches the taxonomy and registry services by glob only; no taxonomy write path changes.

## Reuse Check
- none — why: fixes inside existing components, utils and directives; no new shared piece.

## Adopt Check
- none — why: no package is added.

## Defaults
- tooltip, row actions, phone tap size: the existing house rules apply; no new default.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## Functional Requirements

1. Crew panel: one tooltip source per element (drop `[appTooltip]` where `[appDisabledWhy]` already gives it, or the reverse); a row is added and focusable.
2. Event page: a failed event load shows the house error with retry (the pattern the other pages use).
3. Order-by is computed from the delivery the card prints (that delivery day minus lead time, at the cutoff hour); never after that delivery.
4. Unit changed lines read «נשלח X · עכשיו Y» with units; split amounts round like other amounts (at most 2 decimals, trailing zeros dropped).
5. Stock offset: a count older than 7 days shows a clock marker on the line with tooltip «ספירה מ־<date> — ייתכן שהמלאי השתנה».
6. Price-gap strip: «המחיר המוסכם» explained by a tooltip on the strip.
7. Daily prep at phone width: tick targets at least 32 px (the house checkbox), recipe links in the house link style.
8. Prep sheets offline: the last loaded list is kept (as the prep-day page does) and shown with «מוצג מהשמירה האחרונה» when offline.
9. Price-list round trip: the one row that needs review (reproduce with demo-owner data; likely a pack or empty unit) re-imports as unchanged.
10. Portion-factor tooltip: on a focusable element, so Tab shows it.

## Atomic Sub-tasks

- [x] 878-1: Let the owner add people to an event's crew again — one tooltip per control — src/app/pages/menu-intelligence/components/event-crew-panel/**
- [x] 878-2: Show a readable error with retry when an event cannot load — src/app/pages/menu-intelligence/**
- [x] 878-3: Make the order-by date come from the delivery the card shows — src/app/core/utils/supplier-schedule.util.ts
- [x] 878-4: Say what was sent and what is needed now on a changed unit line, with rounded amounts — production unit page
- [x] 878-5: Mark stock that was counted more than a week ago on the order sheet — supplier orders sheet
- [x] 878-6: Explain the agreed price on the price-gap strip with a tooltip — price-gap strip
- [x] 878-7: Make the daily prep sheet easy to tick on a phone — src/app/pages/daily-prep/**
- [x] 878-8: Keep the prep sheets list readable without signal — prep-sheets page and service
- [x] 878-9: Make every row of the downloaded price list re-import as unchanged — src/app/core/utils/import-file.util.ts
- [x] 878-10: Show the portion-factor explanation on keyboard focus too — sales import page

## Technical Considerations
- 1 likely affects every control where `[appTooltip]` and `[appDisabledWhy]` sit together; check the crew panel template first, then grep the pair app-wide and list other hits in Execution Notes.

## Out of Scope
- Invoice photo reading (supplier left «ללא ספק» though the invoice names it; a credit note read as a purchase; totals/VAT not shown) — goes to the card-fix plan for invoice import and supplier choice.
- Card wording (the Planner rewrites 852-8, 854-5, 855-3/6/9, 869-6).

## Critical Questions
- none.

## Execution Notes
- 2026-12-07: from the batch-2 pre-check (12 plans, 111 items; ~67 min, 190 tool calls, ~337k tokens). Human: `save as new`.
- 2026-12-07 build (claude-sonnet-5-5): Step 0 — `REALITY: drift` lists plan and feature commits already in the run branch; no symbol this plan names was removed: ok.
- `[appTooltip]` + `[appDisabledWhy]` on one element, app-wide: only the three crew panel controls (name input, WhatsApp, remove); all three now use `[disabledWhyTip]`.
- 878-4 NOT done: the changed unit line and the per-event split are built in `src/app/pages/production-units/production-units.page.ts` (`split_` uses `cleanFloat`, 6 decimals), outside the scope. The «נשלח X · עכשיו Y» template already exists there (`production_unit_sent_now`, tested).
- 878-9: the demo data was not available; fixed the two causes the code allows (a stored unit outside gram/ml/kg/liter/unit, or empty; one supplier listed twice on a product). Not confirmed against the one demo row.
- 878-8: a copy already existed (plan 869). Added: the last list read stands in for a period never read, and a 504 (service worker offline) counts as no signal.
- Before the commit: `pnpm run test:ci` -> TOTAL: 4888 SUCCESS; `pnpm run build` -> exit 0; `pnpm run lint` -> 0 errors, 75 warnings.
- `kit-checks` -> `inventory-stale docs/brain/inventory.md`: already stale on orch/pilot-fix2 (no input of it differs on this branch); the file is outside the scope.
- 2026-12-07 resume: ask 878-1 answered `approved:` (production unit page, its spec, inventory). 878-4 done: the split rounds to 2 decimals; «נשלח X · עכשיו Y» with units was already rendered, now covered by a DOM case. This replaces the "878-4 NOT done" and "inventory-stale" lines above.
- `node scripts/inventory.mjs` -> `docs/brain/inventory.md` regenerated.
- At 15c4649c: `pnpm run build` -> exit 0; `pnpm run lint` -> exit 0 (0 errors, 75 warnings); `pnpm run test:ci` -> exit 0, TOTAL: 4889 SUCCESS.
