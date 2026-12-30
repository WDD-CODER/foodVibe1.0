# Plan 1035 — First-visit tours of the weekly and set-up pages

Status: done
Track: feature
Depends-on: 1034
Snapshot: 0d8f55edeff7ce94401bc3e5b6b8c9eb03efdd69

## Problem Statement

These pages are used once a week or while setting up: invoices, target quantities, the supplier form, and everything that
teaches the front desk assistant. Their order of work is not visible on the screen, so each gets a short tour.

## Goals & Success Criteria

**Primary:** the first visit to each page below opens its short tour, for the people who can see that page.

- [auto] `node scripts/app-guide.mjs --check` exits 0 with these pages `live: true`: `invoices`, `par-levels`, `stock-variance`, `supplier-form`, `menu-import`, `day-schedule`, `client-profile`, `knowledge`, `frontdesk-settings`, `frontdesk-onboarding`, `simulator`, `floor-plan`.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` exits 0.
- [auto] `pnpm run test:ci` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `/inventory/par` · with `localStorage.fv_tour_force` set to `1` before the page loads, open the page · the text «כמויות יעד» is visible.
- [ui] `/frontdesk/knowledge` · with `localStorage.fv_tour_force` set to `1` before the page loads, open the page · the text «מה העוזר יודע» is visible.
- [human] On a computer and on a phone, each step points at the right control, the box does not cover it, and the texts read naturally in Hebrew.
- [human] A staff account sees no step about prices or about a control staff do not have.

## Execution Mode
- Parallel: no
- Concurrent plans: none — every plan of this set writes `public/assets/data/tours.he.json`.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing
entry without escalating).

```scope
docs/app-guide/**
public/assets/data/tours.he.json
src/app/pages/clients/components/client-profile/client-profile.component.html
src/app/pages/day-schedule/day-schedule.page.html
src/app/pages/frontdesk/floor-plan/floor-plan.page.html
src/app/pages/frontdesk/frontdesk-onboarding/frontdesk-onboarding.page.html
src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.html
src/app/pages/frontdesk/knowledge/knowledge.page.html
src/app/pages/frontdesk/simulator/simulator.page.html
src/app/pages/inventory/components/invoices-list/invoices-list.component.html
src/app/pages/inventory/components/par-levels/par-levels.component.html
src/app/pages/inventory/components/stock-variance/stock-variance.component.html
src/app/pages/recipe-book/components/menu-import/menu-import.component.html
src/app/pages/suppliers/components/supplier-form/supplier-form.component.html
e2e/ui/1035-*.spec.ts
e2e/helpers/qa-session.ts
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside the
`## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope; offer
`approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — attributes in templates and a static file of texts; no server code, no schema, no data access.

## Reuse Check

- none — pages of the guide and `data-tour` attributes for the `tour` family; no new shared piece — uses: none (no styling)

## Adopt Check

- none — why: no new family and no `package.json` in scope

## Defaults

- loading-and-error-states — exception — why: attributes only; no loading or error state changes
- app-list-container — exception — why: attributes only; every list keeps its shell
- one-breakpoint-set — exception — why: no stylesheet and no @media is written
- empty-state-on-list — exception — why: attributes only; the empty states are unchanged
- row-action-icons — exception — why: no row action is added or changed
- house-column-carousel — exception — why: attributes only; the columns are unchanged
- house-tooltip — exception — why: no control with an explanation is added
- tooltip-tap-dismiss — exception — why: no tooltip is added
- hints-in-tooltips — exception — why: no dialog text is added
- house-keyboard-focus — exception — why: no control is added
- anchored-popup — exception — why: the tour box is placed by the package (accepted for plan 1031)
- modal-centered — exception — why: no modal is added or changed
- modal-scrollable — exception — why: no modal is added or changed
- confirm-destructive-action — exception — why: nothing is deleted
- disabled-explains-why — exception — why: no control is disabled
- deleted-product-keeps-recipe-row — exception — why: no product or recipe data is touched
- unsaved-changes-on-leave — exception — why: no form changes
- ai-knows-now — exception — why: no AI request changes
- show-source-file — exception — why: no upload changes
- live-summary — exception — why: no form changes
- house-scroll — exception — why: no scroll area changes
- loader-centered — exception — why: no loader changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one line
per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As an owner who sets up the assistant, I want to know that a draft is not used until I approve it so that I do not wonder why it does not answer.

## Functional Requirements

### Must Have (P0)
- [x] Every page below has its tour, exactly as its guide page writes it (texts, order, anchors):

| Guide page | Route | Module | Steps |
| --- | --- | --- | --- |
| `invoices` | /inventory/invoices | — | 3 |
| `par-levels` | /inventory/par | — | 3 |
| `stock-variance` | /inventory/variance | — | 2 |
| `supplier-form` | /suppliers/add, /suppliers/edit/:id | — | 3 |
| `menu-import` | /recipe-book/import | ai_create | 3 |
| `day-schedule` | /day-schedule | events | 2 |
| `client-profile` | /clients/:id | events or frontdesk | 3 |
| `knowledge` | /frontdesk/knowledge | frontdesk | 3 |
| `frontdesk-settings` | /frontdesk/settings | frontdesk | 3 |
| `frontdesk-onboarding` | /frontdesk/onboarding | frontdesk | 3 |
| `simulator` | /frontdesk/simulator | frontdesk | 2 |
| `floor-plan` | /frontdesk/floor-plan | tables | 3 |

- [x] No behaviour of any page changes: the plan adds attributes only.

## UI/UX Notes
- Page recipe: recipe-list — invoices, target quantities, stock gaps and knowledge (no frame change: attributes only)
- Page recipe: recipe-form — supplier form, menu import, front desk settings and set-up form (no frame change: attributes only)
- Page recipe: recipe-board — day schedule, client card, simulator and floor plan (no frame change: attributes only)
- Texts, order and anchors: `docs/app-guide/<guide page>.md`, section `## Tour`.

## Mockups
- none — the approved tour box of plan 1031 as it is; only its texts and the control it points at differ

## Atomic Sub-tasks

- [x] A1: Anchors of the first pages — for `invoices`, `par-levels`, `stock-variance`, `supplier-form`, `menu-import`, `day-schedule`: put each step's anchor as `data-tour="…"` on the element its `on` names. The line numbers are from commit 0d8f55ed: find the element by its description. Read the code behind the step: when a text says something the control does not do, correct the text in the guide page and log it as `behaviour:`. An anchor must have a size on a page with no data; where that is impossible on a phone, the step is dropped there by the engine — `src/app/pages/day-schedule/day-schedule.page.html`, `src/app/pages/inventory/components/invoices-list/invoices-list.component.html`, `src/app/pages/inventory/components/par-levels/par-levels.component.html`, `src/app/pages/inventory/components/stock-variance/stock-variance.component.html`, `src/app/pages/recipe-book/components/menu-import/menu-import.component.html`, `src/app/pages/suppliers/components/supplier-form/supplier-form.component.html`, `docs/app-guide/**`
- [x] A2: Anchors of the other pages — for `client-profile`, `knowledge`, `frontdesk-settings`, `frontdesk-onboarding`, `simulator`, `floor-plan`: put each step's anchor as `data-tour="…"` on the element its `on` names. The line numbers are from commit 0d8f55ed: find the element by its description. Read the code behind the step: when a text says something the control does not do, correct the text in the guide page and log it as `behaviour:`. An anchor must have a size on a page with no data; where that is impossible on a phone, the step is dropped there by the engine — `src/app/pages/clients/components/client-profile/client-profile.component.html`, `src/app/pages/frontdesk/floor-plan/floor-plan.page.html`, `src/app/pages/frontdesk/frontdesk-onboarding/frontdesk-onboarding.page.html`, `src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.html`, `src/app/pages/frontdesk/knowledge/knowledge.page.html`, `src/app/pages/frontdesk/simulator/simulator.page.html`, `docs/app-guide/**`
- [x] A3: Switch the tours on — set `live: true` in the pages of A1 and A2, run `node scripts/app-guide.mjs --write`, then `--check`. — `docs/app-guide/**`, `public/assets/data/tours.he.json`
- [x] A4: The `[ui]` tests — `e2e/ui/1035-1.spec.ts` (/inventory/par), `e2e/ui/1035-2.spec.ts` (/frontdesk/knowledge): sign in with `signInQa` (`e2e/helpers/qa-session.ts`), set `localStorage.fv_tour_force` to `1` with an init script, open the page, expect the quoted text of the Done-when item and save a screenshot. — `e2e/ui/1035-1.spec.ts`, `e2e/ui/1035-2.spec.ts`

## Technical Considerations
- Dependencies: the engine and the script of plan 1033; the guide pages on the run branch.
- New files needed: the `[ui]` tests only.
- Model changes: none. Backend / API: none. Auth and validation: none. Security surface: none. Data / migration: none.
- Project checks: the error-log item; page recipe lines. Model option: not relevant, fixed texts.

## Out of Scope
- Any change to the engine, the tour box or a page's behaviour.
- Fixing the oddities the guide pages list under Good to know.

## Critical Questions
- none

## Execution Notes
- Planner 2026-12-30: `test:server`, `test:ci`, the build and the lint are run by the gate, after the builder. List each one only in checksRun, with status not-run, never in notDone.
- Planner 2026-12-30: the guide pages in `docs/app-guide` are on the run branch `orch/app-guide`, written before the run. The Human chose: every page opens its tour once, on the first visit; one run branch; no merge to main before his word.

- Closed 2026-12-30: built by hand (anchors by script), all tours walked in the running app; merged to main in #839.
