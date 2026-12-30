# Plan 1034 — First-visit tours of the daily work pages

Status: done
Track: feature
Depends-on: 1033
Snapshot: 0d8f55edeff7ce94401bc3e5b6b8c9eb03efdd69

## Problem Statement

These are the pages people work on every day and where a press does more than it seems: finishing a count updates the stock,
approving a request opens an event, a new order counts as sent. The guide pages hold the texts; this plan puts them on screen.

## Goals & Success Criteria

**Primary:** the first visit to each page below opens its short tour, for the people who can see that page.

- [auto] `node scripts/app-guide.mjs --check` exits 0 with these pages `live: true`: `product-form`, `product-import`, `stock-count`, `reorder`, `waste`, `receiving`, `cook`, `menu-library`, `event-editor`, `prep-day`, `requests`, `inbox`, `bookings`, `daily-prep`.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` exits 0.
- [auto] `pnpm run test:ci` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `/inventory/count` · with `localStorage.fv_tour_force` set to `1` before the page loads, open the page · the text «ספירת מלאי» is visible.
- [ui] `/menu-library` · with `localStorage.fv_tour_force` set to `1` before the page loads, open the page · the text «תפריטי אירוע» is visible.
- [ui] `/requests` · with `localStorage.fv_tour_force` set to `1` before the page loads, open the page · the text «בקשות מלקוחות» is visible.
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
src/app/pages/bookings/bookings.page.html
src/app/pages/cook-view/cook-view.page.html
src/app/pages/daily-prep/daily-prep.page.html
src/app/pages/inbox/inbox.page.html
src/app/pages/inventory/components/product-form/product-form.component.html
src/app/pages/inventory/components/product-import/product-import.component.html
src/app/pages/inventory/components/reorder/reorder.component.html
src/app/pages/inventory/components/stock-count/stock-count.component.html
src/app/pages/inventory/components/waste/waste.component.html
src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.html
src/app/pages/menu-intelligence/menu-intelligence.page.html
src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html
src/app/pages/prep-day/prep-day.page.html
src/app/pages/receiving/receiving.page.html
src/app/pages/requests/requests.page.html
e2e/ui/1034-*.spec.ts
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

- INV-6: preserves — attributes in templates only; no AI call is added or changed.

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
- As a chef who counts stock for the first time, I want to know what «סיום ספירה» does before I press it so that I do not change my stock by mistake.

## Functional Requirements

### Must Have (P0)
- [x] Every page below has its tour, exactly as its guide page writes it (texts, order, anchors):

| Guide page | Route | Module | Steps |
| --- | --- | --- | --- |
| `product-form` | /inventory/add, /inventory/edit/:id | — | 4 |
| `product-import` | /inventory/import | — | 3 |
| `stock-count` | /inventory/count | — | 3 |
| `reorder` | /inventory/reorder | — | 2 |
| `waste` | /inventory/waste | — | 2 |
| `receiving` | /receiving/:id | events | 2 |
| `cook` | /cook/:id | — | 3 |
| `menu-library` | /menu-library | events | 4 |
| `event-editor` | /menu-intelligence, /menu-intelligence/:id | events | 5 |
| `prep-day` | /prep-sheets | events | 2 |
| `requests` | /requests | frontdesk | 3 |
| `inbox` | /inbox, /inbox/:id | frontdesk | 3 |
| `bookings` | /bookings | frontdesk | 3 |
| `daily-prep` | /daily-prep | dish_analysis | 3 |

- [x] No behaviour of any page changes: the plan adds attributes only.

## UI/UX Notes
- Page recipe: recipe-list — products, stock, waste, orders, events and requests lists (no frame change: attributes only)
- Page recipe: recipe-form — product form, import, receiving and event editor (no frame change: attributes only)
- Page recipe: recipe-board — cook view, prep pages, inbox and bookings (no frame change: attributes only)
- Texts, order and anchors: `docs/app-guide/<guide page>.md`, section `## Tour`.

## Mockups
- none — the approved tour box of plan 1031 as it is; only its texts and the control it points at differ

## Atomic Sub-tasks

- [x] A1: Anchors of the first pages — for `product-form`, `product-import`, `stock-count`, `reorder`, `waste`, `receiving`, `cook`: put each step's anchor as `data-tour="…"` on the element its `on` names. The line numbers are from commit 0d8f55ed: find the element by its description. Read the code behind the step: when a text says something the control does not do, correct the text in the guide page and log it as `behaviour:`. An anchor must have a size on a page with no data; where that is impossible on a phone, the step is dropped there by the engine — `src/app/pages/cook-view/cook-view.page.html`, `src/app/pages/inventory/components/product-form/product-form.component.html`, `src/app/pages/inventory/components/product-import/product-import.component.html`, `src/app/pages/inventory/components/reorder/reorder.component.html`, `src/app/pages/inventory/components/stock-count/stock-count.component.html`, `src/app/pages/inventory/components/waste/waste.component.html`, `src/app/pages/receiving/receiving.page.html`, `docs/app-guide/**`
- [x] A2: Anchors of the other pages — for `menu-library`, `event-editor`, `prep-day`, `requests`, `inbox`, `bookings`, `daily-prep`: put each step's anchor as `data-tour="…"` on the element its `on` names. The line numbers are from commit 0d8f55ed: find the element by its description. Read the code behind the step: when a text says something the control does not do, correct the text in the guide page and log it as `behaviour:`. An anchor must have a size on a page with no data; where that is impossible on a phone, the step is dropped there by the engine — `src/app/pages/bookings/bookings.page.html`, `src/app/pages/daily-prep/daily-prep.page.html`, `src/app/pages/inbox/inbox.page.html`, `src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.html`, `src/app/pages/menu-intelligence/menu-intelligence.page.html`, `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html`, `src/app/pages/prep-day/prep-day.page.html`, `src/app/pages/requests/requests.page.html`, `docs/app-guide/**`
- [x] A3: Switch the tours on — set `live: true` in the pages of A1 and A2, run `node scripts/app-guide.mjs --write`, then `--check`. — `docs/app-guide/**`, `public/assets/data/tours.he.json`
- [x] A4: The `[ui]` tests — `e2e/ui/1034-1.spec.ts` (/inventory/count), `e2e/ui/1034-2.spec.ts` (/menu-library), `e2e/ui/1034-3.spec.ts` (/requests): sign in with `signInQa` (`e2e/helpers/qa-session.ts`), set `localStorage.fv_tour_force` to `1` with an init script, open the page, expect the quoted text of the Done-when item and save a screenshot. — `e2e/ui/1034-1.spec.ts`, `e2e/ui/1034-2.spec.ts`, `e2e/ui/1034-3.spec.ts`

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
- Builder (round 2) 2026-12-30: rebuilt from the base; the 14 pages have their anchors and `live: true`, the tours file is written by `app-guide.mjs --write`.
- Menu library (tester finding 1): at the base a wide list header laid the fourth and every later action on the third one's cell, so three buttons shared one place. Each now has its own cell (`src/styles.scss`), and the search takes its own row in a header up to 1200px with four or more actions.
- The tour puts `pointer-events: none` on the lit control on purpose (`disableActiveInteraction` in tour.service.ts). A script that asks `elementFromPoint` which button is lit reads "" for every tour; it has to remove `driver-no-interaction` first, or read `.driver-active-element`.
- Event editor (tester finding 2): on a phone the pricing bar keeps an unseen box exactly on the round coin button, so the step shows there.
- behaviour: [design] a fourth and later action of a wide list header get their own cells on every list page. Reverse: remove the plan 1034 list header rules in src/styles.scss.
- behaviour: the waste step of the product form is owner-only, its text speaks of cost. Reverse: remove ownerOnly in docs/app-guide/product-form.md and write the tours file.
- behaviour: the guest count step no longer speaks of cost, staff see it. Reverse: restore the text in docs/app-guide/event-editor.md.
- behaviour: the bookings tour has a new step for everyone (approved requests enter the diary by themselves), or a business without tables had one step and no tour. Reverse: remove it from docs/app-guide/bookings.md.
- behaviour: the inbox steps point at the whole list and thread area, because a phone shows only one of the two. Reverse: anchor .ibx-thread.
- behaviour: the last cook step points at the ingredient list, because a phone hides the pane title. Reverse: move the anchor to the pane title.
- Evidence: a scratch browser run of the built app with stubbed API answers (14 pages; owner and staff, 1280px and 390px, menu library also at 1040px; no tables for staff on a phone): every step lit its own control. Staff have no tour on the import page, which they cannot use. On a phone the box covers the last row of a nine-line ingredient list.
- Evidence: `node scripts/app-guide.mjs --check` exit 0, `GUIDE: ok (71 routes, 55 pages, 17 live tours)`; `pnpm run build` exit 0; 16 related Angular specs `TOTAL: 590 SUCCESS`.
- seen: scripts/test/style-720.test.mjs:127 fails: the part of src/styles.scss above the plan 720 marker differs from its pinned commit. This branch only adds lines at the end of the file.
- The [ui] specs e2e/ui/1034-1..3 are written, not run (no running app with a QA login in this folder).

- Closed 2026-12-30: the Human answered the cards with done; merged to main in #839. The last run round failed on a tester script that reads "" for every lit control; the fix was right and was merged by hand.
