# Plan 819 — Restaurant validation round three: real lists, request cards, centred loaders, one search box, bookings link and steady supplier orders

Status: draft
Depends-on: 812, 816
Snapshot: 342d3dc4

## Problem Statement

Dandan validated the restaurant run branch (`orch/rs-polish`, plans 812 + 786) on 2026-12-03 and confirmed this list
("confirmed"). Plan 812 claimed "real list containers" but most pages did not change:

1. **Lists.**
   - Menu library: correct, no change.
   - Requests (`/requests`): must NOT be a list container. Back to one card per request (rounded, theme glass,
     like before 812), arranged in a dense grid.
   - Inbox (`/inbox`): today each conversation looks like its own card on a white box. It must be a real list
     container, the same look as the menu library list.
   - Settings → team tab (`/settings`): same, a real list container like the menu library.
   - Dashboard: only the recent activity box gets the list-container look; the rest stays.
2. **Bookings link.** `/book/<slug>` says «… לא מקבלים בקשות דרך הדף הזה כרגע» for both the dev guest and the demo
   host, and both users reach the same address. Local data (`foodvibe.frontDeskProfiles`, 2026-12-03): the guest
   business profile `ddddd` is `status: draft`; `demo-catering` / `demo-restaurant` are `pilot`. Find why both users get
   the same link, make each user's booking link (front-desk settings `publicLink_`) point to its own business, and make
   the dev/demo seed leave each test business with a public page that takes bookings.
3. **Recipe book search** has its own focus ring. Inventory and recipe book use the same `c-input-wrapper` search, but
   `recipe-book-list.component.html:19` adds `class="c-input"` to the input, which draws a second ring. One search
   box, the inventory one.
4. **Loader placement.** `app-loader` (`src/app/shared/loader/loader.component.scss` `.loader-wrap`) draws its own glass
   box with padding and is not centred in the loading area, so on lists it sits in a small box at the edge. Dandan:
   "every container that is loading … the loader needs to be centered in that loading container" — new rule and
   default `loader-centered`, turned on by the Planner in the run branch (see Execution Notes).
5. **Supplier orders popup** (`supplier-orders`, menu editor → «הזמנות לספקים»):
   - An item inside a supplier's card always shows that supplier's price, never the average. By default it sits in
     its cheapest supplier's card at that supplier's price; moving it to another supplier puts it in that card at that
     supplier's price.
   - The supplier button stays on every item that has more than one supplier, also after a choice, so it can be
     changed any time (today it disappears after the first choice).
   - The button tooltip says only «בחירת ספק» (today «בחירת ספק: ממוצע (אוטומטי)», key `supplier_cheapest_auto`).
   - Card rows: one grid with columns name | amount | button slot; amounts line up in one column; equal row height and
     gap; the button slot is kept (empty) when an item has no button, so rows never shift. Built only with the app's
     spacing/size tokens and a flexible grid (`minmax`, `auto`, `1fr`), no fixed pixel widths; the name wraps on a
     narrow screen.

## Goals & Success Criteria

Goal: every page Dandan named looks as agreed, loaders sit in the middle of what is loading, and supplier orders are
steady and priced by their supplier.

Done when:
- [auto] `pnpm run build`, `pnpm run lint`, `pnpm run test:ci`, `pnpm run test:scripts` pass.
- [auto] `git grep -n "class=\"c-input\"" -- src/app/pages/recipe-book/components/recipe-book-list/recipe-book-list.component.html` prints no line.
- [ui] `e2e/ui/819-1.spec.ts`: `/inbox` and `/settings` (team tab) → the rows sit inside one `.c-list-container`
  (or `app-list-shell`) frame; `/requests` with mocked requests → each request is its own card and the cards share a
  grid (two cards on one row at 1280 px).
- [ui] `e2e/ui/819-2.spec.ts`: `/inventory` with a delayed product response → the `app-loader` box centre is within
  8 px of the loading area's centre on both axes, and the loader has no own background box.
- [ui] `e2e/ui/819-3.spec.ts`: event with a product that has two priced suppliers → supplier orders popup → the item
  is in its cheapest supplier's card with that supplier's price; choose the other supplier → it moves to that card
  with that price and the supplier button is still there; the button's tooltip text is «בחירת ספק»; the amount
  cells of one card share the same inline start (±1 px) and every row has the same height.
- [human] Requests, inbox, settings team list, dashboard recent activity, recipe book search, a loading list, and the
  supplier orders popup on desktop and phone width · each looks as described in the Problem Statement.
- [human] the list's page with no items · open the page · a message says the list is empty
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own
- [human] Log in as the dev guest, then as the demo host · open each one's booking link from front-desk settings · each opens its own business page and takes a booking.

## Execution Mode
- Parallel: no — runs in run `rs-polish` after 816.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/requests/**
src/app/pages/inbox/**
src/app/pages/settings/components/team-tab/**
src/app/pages/dashboard/components/dashboard-overview/**
src/app/pages/recipe-book/components/recipe-book-list/**
src/app/shared/loader/**
src/app/shared/list-shell/**
src/app/pages/menu-intelligence/components/supplier-orders/**
src/app/core/utils/supplier-orders.util.ts
src/app/core/utils/supplier-orders.util.spec.ts
src/app/pages/public-request/**
src/app/pages/frontdesk/frontdesk-settings/**
server/routes/public.js
server/scripts/seed-demo-business.js
server/scripts/seed-demo-restaurant.js
server/scripts/lib/demo-data.js
server/scripts/lib/demo-restaurant-data.js
server/test/**
public/assets/data/dictionary.json
_shared/debt-baseline.json
e2e/ui/819-1.spec.ts
e2e/ui/819-2.spec.ts
e2e/ui/819-3.spec.ts
scripts/test/style-*.test.mjs
docs/workflow-kit/manifest.json
docs/brain/inventory.md
docs/brain/component-families.md
src/app/shared/supplier-picker/supplier-picker.component.ts
src/app/shared/supplier-picker/supplier-picker.component.html
src/app/shared/supplier-picker/supplier-picker.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — presentation, and the order lines read prices that already exist.
- INV-2: preserves — the public page still resolves the business from the slug on the server; the fix only makes each
  business's link carry its own slug and the seed give each test business its own public profile.
- INV-3: preserves — the supplier choice stays on the event (`supplierMoves`); no cross-document write.
- INV-6: preserves — no AI call is added or moved.
- INV-7: preserves — `server/routes/public.js` may only change how the business profile is found or reported; no
  table offer, claim or hold path changes.

## Reuse Check

- .ibx-frame — family: list-container — rung: 1 — why: the list container frame (clip) around the shared list
- .team-frame — family: list-container — rung: 1 — why: the list container frame (clip) around the shared list
- .rb-wait — family: loader — rung: 1 — why: the area the shared app-loader centres in
- .so-line-slot — family: list-container — rung: 1 — why: the kept button slot of the order row grid
- No new component, util, pipe, service or `.c-*` class. Lists use the list container (family
  `list-container`, rung 1); request cards keep `request-card` (family `card`, rung 1); the loader is the shared
  `app-loader` (family `loader`, rung 1); the search box is the shared `c-input-wrapper` search (family `form-field`,
  rung 1).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- app-list-container — applies — how: inbox, settings team list and dashboard recent activity sit in the list container; requests are an exception (cards in a grid, Dandan 2026-12-03)
- loading-and-error-states — applies — how: the shared loader is centred in its loading area
- loader-centered — applies — how: the shared app-loader (src/app/shared/loader/) loses its own box and centres in its container
- house-keyboard-focus — applies — how: the recipe book search shows the wrapper's ring only, like inventory
- empty-state-on-list — applies — how: the empty state stays centred in each list
- hints-in-tooltips — applies — how: the supplier button hint is the shared tooltip «בחירת ספק»
- unsaved-changes-on-leave — exception — why: no form behaviour changes
- confirm-destructive-action — exception — why: nothing is deleted
- disabled-explains-why — exception — why: no disabled control added
- one-breakpoint-set — exception — why: no new `@media` rule; the order grid flexes by itself
- anchored-popup — exception — why: the supplier popup placement is unchanged
- row-action-icons — exception — why: row icons unchanged
- dropdown-opens-down — exception — why: no dropdown changes
- modal-centered — exception — why: the supplier orders popup keeps its modal shell; only its rows change
- modal-scrollable — exception — why: the popup body scroll is unchanged
- house-column-carousel — exception — why: no list columns are added; inbox and team rows keep their content
- house-tooltip — applies — how: the shared tooltip [appTooltip] on the supplier button
- tooltip-tap-dismiss — exception — why: the tooltip directive is unchanged
- house-scroll — exception — why: no scroller is added

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a host, I want lists, requests and orders to look steady and clear, and my booking link to open my own business.

## Functional Requirements

### Must Have (P0)
- [ ] Requests: one card per request in a dense grid (`grid-template-columns: repeat(auto-fill, minmax(<token>, 1fr))`), not a list container.
- [ ] Inbox and settings team tab: real list container like the menu library list (frame, rows, dividers).
- [ ] Dashboard recent activity: list-container look.
- [ ] Recipe book search: drop the input's `c-input` class; same markup as inventory.
- [ ] `app-loader` (non-overlay, non-inline): no own glass box; fills its container and centres the pot on both axes; every list or panel that shows it centres it in its loading area.
- [ ] Booking link: each business's link uses its own slug; find and fix why the dev guest and demo host get the same address; the seed leaves each test business's public profile taking bookings.
- [ ] Supplier orders: priced by the card's supplier; default card = cheapest supplier; the button stays while the product has more than one supplier; tooltip «בחירת ספק»; steady token-based grid rows.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Hebrew RTL; logical properties only; tokens only (no fixed px widths in the order rows).
- Request cards look like before plan 812 (rounded, theme glass), only denser.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Put the inbox, the team list and the dashboard activity in real lists, and give requests their cards back — 819-1 — src/app/pages/inbox/**, src/app/pages/settings/components/team-tab/**, src/app/pages/dashboard/components/dashboard-overview/**, src/app/pages/requests/**, e2e/ui/819-1.spec.ts
- [x] A2: Centre every loader in the area that is loading and give the recipe book the inventory search box — 819-2 — src/app/shared/loader/**, src/app/shared/list-shell/**, src/app/pages/recipe-book/components/recipe-book-list/**, e2e/ui/819-2.spec.ts
- [x] A3: Make each business's booking link open its own page that takes bookings — src/app/pages/frontdesk/frontdesk-settings/**, src/app/pages/public-request/**, server/routes/public.js, server/scripts/**
- [x] A4: Price each supplier order by its own supplier and keep its rows and supplier button steady — 819-3 — src/app/pages/menu-intelligence/components/supplier-orders/**, src/app/core/utils/supplier-orders.util.ts, public/assets/data/dictionary.json, e2e/ui/819-3.spec.ts

## Technical Considerations
- Runs on `orch/rs-polish` after 816 (816 also touches `dashboard-overview` and `list-shell` scss).
- The loader change is shared: check pages that relied on the glass box (e.g. overlay/inline variants stay as they are).
- Specs mock data with `page.route` (the test account has no requests or supplier data), like 812's specs.
- New files needed: `e2e/ui/819-1.spec.ts`, `e2e/ui/819-2.spec.ts`, `e2e/ui/819-3.spec.ts`.

## Out of Scope
- The screenshot style review (plan 817 and after).

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-03, round-three validation of rs-polish; summary confirmed with "confirmed". Loader rule: "make it a rule and a default … the loader needs to be centered in that loading container". Order rows: "not hard coded … flexible and reactive to the screen's width".
- default `loader-centered`: the Planner turns it on in `orch/rs-polish` with `product-defaults.mjs add` before this plan starts (Dandan's words above); it is not on main yet, so it is not in `## Defaults`.
- review (Architect + PM, Planner 2026-12-03): shared pieces (loader, list container, search box) fixed once; requests are a declared exception to app-list-container. open: none.
- A4: added plainTitle input to supplier-picker (scope approved 819-1 by advisor); supplier orders sets it.
