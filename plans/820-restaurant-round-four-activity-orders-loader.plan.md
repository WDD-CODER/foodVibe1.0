# Plan 820 — Restaurant validation round four: a clear activity list, packed order cards, clear supplier hints and the page loader inside the page

Status: draft
Depends-on: 819
Snapshot: e88db580

## Problem Statement

Dandan validated plan 819 on `orch/rs-polish` (2026-12-03). Passed: request cards, inbox list, recipe book search,
supplier prices per card, the general rules. Fixes asked:

1. **Team list (settings → «צוות»):** rows with a delete button are taller than rows without one. Every row the same
   height — pick the better of "measured by the tallest" or "one default height" (a row height token is preferred).
2. **Dashboard recent activity** (`dashboard-overview`, `.activity-section` / `.activity-list`): "it looks really awful,
   too simple"; Dandan liked it better two changes ago (before 816 / 819). Rebuild it on the shared list container so a
   user reads at a glance, per row: **when** (date and time it really ran), **the kind of item** (prep, product, recipe,
   dish… with its icon), **the item's name**, **the action** (created, updated, deleted, restored…, as a coloured tag).
   Clicking a row keeps opening what exactly changed; investigate and give that detail a better style — e.g. one line
   per changed field: field name, old value (muted / struck), new value (emphasised) — not plain text. Look at the
   version before 816/819 (`git show 95749b08:src/app/pages/dashboard/components/dashboard-overview/…`) and keep what
   worked there.
3. **Page loader:** reloading a list page (e.g. `/recipe-book`) turns the whole page white with the loader in the
   middle: that is the app's navigation overlay (`src/app/appRoot/app.component.html:8`,
   `<app-loader … [overlay]="true">`), shown while a route resolver loads. Wanted: the header and tabs stay, and the
   loader sits only inside the area that is loading (default `loader-centered`). Fix the overlay so it covers only
   the page content area under the header, centred there; where a list page's resolver only loads the list, let the
   page open and show the list's own centred loader instead — only if that needs no rewrite of an `app.routes.ts`
   entry (else ESCALATE).
4. **"Cheaper elsewhere" hint** (`supplier-orders` `.so-line-hint`, key `cheaper_at_supplier`
   «זול יותר אצל {name}: {price} (חיסכון {saving})»): it shows a per-gram price (₪0.01) and a saving — unreadable.
   Show the cost of this line's exact order amount (e.g. 12 eggs → the price of 12 eggs) at the current supplier and at
   the other one, e.g. «אצל חצי חינם: ₪4.00 במקום ₪5.00»; drop the saving.
5. **Order cards (`.so-card`):**
   - the actions row (`.so-actions`: copy + WhatsApp) always sits at the bottom of its card;
   - from tablet width up, each card is as tall as its own content (no stretch to the row's tallest), all cards the same
     width, packed into the free space so a short card leaves no empty block — grid with `grid-auto-flow: dense` and a
     per-card row span from its measured height (small `grid-auto-rows` unit), or CSS columns if that packs better;
     tokens and flexible tracks only.
6. **Booking page counter** (`/book/<slug>`, «מספר סועדים»): it already uses `app-counter`
   (`public-request.page.html:103`) but does not look like the shared counter in `/bookings`; find the local override
   (page scss / `c-input-stack` / public theme) and make it look and behave exactly like the shared one.

## Goals & Success Criteria

Goal: every item Dandan named looks as agreed and reads clearly.

Done when:
- [auto] `pnpm run build`, `pnpm run lint`, `pnpm run test:ci`, `pnpm run test:scripts` pass.
- [ui] `e2e/ui/820-1.spec.ts`: settings team tab with one owner row (no delete button) and two member rows → all rows
  have the same height (±1 px); dashboard with mocked activity → each activity row shows a time, a kind icon, a name
  and an action tag inside one list container, and clicking a row with changes shows one line per changed field.
- [ui] `e2e/ui/820-2.spec.ts`: supplier orders with mocked data (a 12-unit line, two suppliers) → the hint text holds
  both line totals and no «חיסכון»; at 1280 px a one-line card is shorter than a five-line card beside it and each
  card's `.so-actions` bottom is within 24 px of its card's bottom.
- [ui] `e2e/ui/820-3.spec.ts`: `/recipe-book` with the first recipes read held for 3 s → the app header stays visible
  and the loader centre is inside the page content area, below the header.
- [human] Dashboard recent activity · read a few rows and open one · you can tell at a glance when, what kind, which item and what happened, and the change details look clean.
- [human] Supplier orders on desktop and phone · the cards pack without empty blocks, buttons at each card's bottom, the hint shows two clear prices.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own
- [human] the list's page with no items · open the page · a message says the list is empty
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal
- [human] The booking page party-size counter looks and works like the one in /bookings.

## Execution Mode
- Parallel: no — runs in run `rs-polish` after 819.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/settings/components/team-tab/**
src/app/pages/dashboard/components/dashboard-overview/**
src/app/appRoot/**
src/app/shared/loader/**
src/app/pages/recipe-book/**
src/app/pages/inventory/components/inventory-product-list/**
src/app/pages/menu-intelligence/components/supplier-orders/**
src/app/core/utils/supplier-orders.util.ts
src/app/core/utils/supplier-orders.util.spec.ts
src/app/pages/public-request/**
src/app/shared/counter/**
public/assets/data/dictionary.json
_shared/debt-baseline.json
e2e/ui/820-1.spec.ts
e2e/ui/820-2.spec.ts
e2e/ui/820-3.spec.ts
scripts/test/style-*.test.mjs
docs/workflow-kit/manifest.json
docs/brain/inventory.md
docs/brain/component-families.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — presentation; the hint reads line totals that already exist.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.
- INV-6: preserves — no AI call is added or moved.
- INV-7: preserves — the booking page only changes how its counter looks; no table path changes.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. Activity uses the list container (family
  `list-container`, rung 1) and the chip tags; the loader is `app-loader` (family `loader`, rung 1); the counter is
  `app-counter` (family `counter`, rung 1).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- app-list-container — applies — how: recent activity and the team rows sit in the list container, one row height
- loading-and-error-states — applies — how: the loader stays, now inside the content area
- loader-centered — applies — how: the navigation loader and the list loader centre in the area that is loading
- empty-state-on-list — applies — how: activity keeps its empty state
- house-keyboard-focus — applies — how: activity rows open with Enter/Space and keep the shared ring
- hints-in-tooltips — applies — how: no new hint text on the page
- house-tooltip — applies — how: any icon hint uses [appTooltip]
- unsaved-changes-on-leave — exception — why: no form behaviour changes
- confirm-destructive-action — exception — why: nothing is deleted
- disabled-explains-why — exception — why: no disabled control added
- one-breakpoint-set — exception — why: only the existing tablet breakpoint token is used
- anchored-popup — exception — why: no floating box changes
- row-action-icons — exception — why: the team row delete icon is unchanged
- dropdown-opens-down — exception — why: no dropdown changes
- modal-centered — exception — why: the supplier orders popup keeps its shell
- modal-scrollable — exception — why: the popup body scroll is unchanged
- house-column-carousel — exception — why: no list columns added
- tooltip-tap-dismiss — exception — why: the tooltip directive is unchanged
- house-scroll — exception — why: no scroller added
- unit-dropdown-add — exception — why: no unit dropdown is added or changed
- live-summary — exception — why: no summary of a draft is shown

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As an owner, I want to read the activity, the orders and the loading pages at a glance.

## Functional Requirements

### Must Have (P0)
- [ ] Team rows: one height for all rows (row height token or measured).
- [ ] Recent activity: list container rows — time, kind icon, name, action tag; styled change details on click.
- [ ] Navigation loader inside the content area; list pages show their own centred loader where possible.
- [ ] Cheaper hint: two line totals for the exact order amount, no saving.
- [ ] Order cards: actions at the bottom; content height; packed, same width, from tablet up.
- [ ] Booking page counter identical to the shared counter.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Hebrew RTL; logical properties; tokens only.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Give every team row one height and rebuild the recent activity as a clear list with styled change details — 820-1 — src/app/pages/settings/components/team-tab/**, src/app/pages/dashboard/components/dashboard-overview/**, e2e/ui/820-1.spec.ts
- [x] A2: Show two clear prices in the cheaper-supplier hint and pack the order cards with their buttons at the bottom — 820-2 — src/app/pages/menu-intelligence/components/supplier-orders/**, src/app/core/utils/supplier-orders.util.ts, public/assets/data/dictionary.json, e2e/ui/820-2.spec.ts
- [x] A3: Keep the header while a page loads and put the loader only in the area that is loading — 820-3 — src/app/appRoot/**, src/app/shared/loader/**, src/app/pages/recipe-book/**, src/app/pages/inventory/components/inventory-product-list/**, e2e/ui/820-3.spec.ts
- [x] A4: Make the booking page counter look and work like the shared counter — src/app/pages/public-request/**, src/app/shared/counter/**

## Technical Considerations
- Specs mock data with `page.route` (qa-bot has no data); exact URL mocks, not wildcards that also catch `/:id` reads
  (see 819's spec fix b9609e27).
- New files needed: `e2e/ui/820-1.spec.ts`, `e2e/ui/820-2.spec.ts`, `e2e/ui/820-3.spec.ts`.

## Out of Scope
- Changing what the activity log records (server side).

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-03, round-four validation of rs-polish (cards ⑪ ⑫ ⑭ ⑮-hint ⑯ ⑰). On ⑪: "set a default height
  … pick the best option"; on ⑫ details: "investigate … a little bit better style, right now it looks really awful";
  on ⑮: the difference is for the exact amount ordered (12 eggs → 12 eggs' price), confirmed by the Planner.
- review (Architect + PM, Planner 2026-12-03): shared pieces (list container, loader, counter) fixed once. open: none.
- `loader-centered` is on in `orch/rs-polish` (e324844b), not on main yet: main's defaults gate reports it unknown;
  the run branch's contract has it.
- builder: A3 — the navigation overlay is now absolute inside .app-content (sized to the window under the header while loading). Not done: a list page opening before its resolver ends — that needs the app.routes.ts resolve entry rewritten, which the plan forbids; the overlay fix covers it.
- builder: A4 — cause: .c-input-stack input (styles.scss) restyled the counter's inner input; the page now uses app-form-field like /bookings.
