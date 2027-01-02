# Plan 1047 — The dashboard, the client page and the shared rows look right at every screen width

Status: draft
Track: design
Depends-on: 1045, 1046
Caused-by: 1045
Snapshot: 0f5e17d8

## Problem Statement

Plan 1045 was built from pictures, without a mockup at each width. The Human saw on 2026-12-31 that the pages do not hold at other widths. Measured on branch `orch/rows-shared`, from 390 to 1920 px:

- Dashboard, 1024 px and wider: "אירועים קרובים" is shorter than its neighbour and leaves a hole; "אבחונים" and "הקמת העסק" are stretched and half empty; the price table keeps to one side of its card; the gaps between cards are 12 px in one place and 24 px in another.
- Dashboard, tablet: nearly every card is a full-width, mostly empty strip.
- Dashboard and client page, phone: the value boxes have uneven widths.
- Client page: at 390 and 1024 px the content touches the screen edges, because the page has no `c-page` frame; the history table keeps to one side of its panel; a closed details panel keeps empty space.
- Supplier orders: the cards have different widths and leave the other half of a wide screen empty.

The Human was shown the five mockups below at 360, 390, 600, 768, 1024, 1440 and 1920 px and replied `build the mockups` on 2026-12-31.

## Goals & Success Criteria

**Primary:** the built pages match the mockups at the seven widths.

- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts --include=src/app/pages/dashboard/components/business-performance/business-performance.component.spec.ts --include=src/app/pages/clients/components/client-profile/client-profile.component.spec.ts --include=src/app/pages/inventory/components/reorder/reorder.component.spec.ts` passes.
- [auto] `node --test scripts/test/style-709.test.mjs scripts/test/breakpoints-no-literals.test.mjs` → exit 0.
- [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `/dashboard` at 360, 390, 600, 768, 1024, 1440 and 1920 px · open the page · nothing scrolls sideways, and from 1024 px "אירועים לפי שלב" and "אירועים קרובים" have the same height (`e2e/ui/1047-1.spec.ts`).
- [ui] `/clients/:id` at the same seven widths · open the page · nothing scrolls sideways and the panels keep at least 12 px from both screen edges (`e2e/ui/1047-2.spec.ts`).
- [ui] `/clients/:id` at 1440 px · hover the call button "התקשרות" · a tooltip shows the client's phone number, which is not written in the contact line before the hover (`e2e/ui/1047-2.spec.ts`).
- [human] `/dashboard` · compare with the mockup `dashboard` on a phone, a tablet and a computer width · the cards sit in the same places with the same gaps, and no card is stretched mostly empty.
- [human] `/clients/:id` · compare with the mockup `client-page` on a phone, a tablet and a computer width · the same layout, and on a phone the arrow opens and closes the details.
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (`/clients/:id`, the call button "התקשרות", which shows the phone number).
- [human] the list's page with no items · open the page · a message says the list is empty (`/clients/:id` of a client with no history, the panel "היסטוריה").
- [human] `/inventory/reorder` · compare with the mockup `rows-with-fields` on a phone, a tablet and a computer width · the cards are equally wide, and typing a quantity works as before.
- [human] another screen with the shared rows, `/production-units/:id` and `/settings?tab=usage`, on a phone · look at one row · the values sit in equal boxes, two a line, and nothing is cut off.

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

The one exception to append-only in this plan: the rows blocks of plans 1041, 1042 and 1045 in `src/styles.scss` (added on this same run branch and not yet on main) may be edited.

```scope
src/styles.scss
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.scss
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts
src/app/pages/dashboard/components/business-performance/business-performance.component.html
src/app/pages/dashboard/components/business-performance/business-performance.component.scss
src/app/pages/dashboard/components/business-performance/business-performance.component.spec.ts
src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.scss
src/app/pages/dashboard/components/diagnosis-card/diagnosis-card.component.scss
src/app/pages/dashboard/components/frontdesk-week-card/frontdesk-week-card.component.scss
src/app/pages/dashboard/components/setup-checklist-card/setup-checklist-card.component.scss
src/app/pages/dashboard/components/front-desk-checklist-card/front-desk-checklist-card.component.scss
src/app/pages/dashboard/components/_checklist-card.scss
src/app/pages/clients/components/client-profile/client-profile.component.html
src/app/pages/clients/components/client-profile/client-profile.component.scss
src/app/pages/clients/components/client-profile/client-profile.component.spec.ts
src/app/pages/inventory/components/reorder/reorder.component.html
src/app/pages/inventory/components/reorder/reorder.component.scss
src/app/pages/inventory/components/reorder/reorder.component.spec.ts
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.html
src/app/pages/inventory/components/product-import/price-impact-panel/price-impact-panel.component.html
src/app/pages/inventory/components/stock-count/stock-count.component.html
src/app/pages/inventory/components/stock-count/stock-ai-draft/stock-ai-draft.component.html
src/app/pages/menu-intelligence/components/event-dietary-panel/event-dietary-panel.component.html
src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.html
src/app/pages/production-units/production-units.page.html
src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.html
src/app/pages/venues/components/venue-detail/venue-detail.component.html
e2e/ui/1047-1.spec.ts
e2e/ui/1047-2.spec.ts
scripts/test/breakpoints-no-literals.test.mjs
scripts/test/style-709.test.mjs
docs/app-guide/dashboard.md
docs/app-guide/client-profile.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Writing outside the scope requires explicit consent: STOP, name the file and the change, offer `approved: <path>`.

## Architecture Impact

- INV-6: preserves — only the row markup of the stock count's AI draft may get a class; no AI call, route or key is touched.
- INV-none: preserves — templates and style rules only; no data, service, route or server change.

## Reuse Check

- `.c-grid-12` — family: engine-classes — rung: 3 — why: the dashboard and the client page share the 12-column panel grid — uses: none
- `.c-phone-pairs` — family: engine-classes — rung: 3 — why: two equal buttons a line on a phone, on the client contact line — uses: .c-cluster
- `.dash-side` — family: engine-classes — rung: 3 — why: the side column that holds the week and diagnosis cards — uses: .c-stack
- `.c-rows__value--full` (modifier of the plan 1041 rows piece) — family: engine-classes — rung: 3 — why: on a phone a value with a field and a button needs the whole line, while the others sit two a line — uses: .c-rows__value

## Adopt Check

- none — why: the project's own classes and components

## Defaults

- one-breakpoint-set — applies — how: `$break-phone-max`, `$break-tablet-min` and `$break-tablet-max` from the shared breakpoint names
- empty-state-on-list — applies — how: the client history keeps `app-empty-state` inside its panel
- loading-and-error-states — exception — why: no data request is added or changed
- confirm-destructive-action — exception — why: no delete, merge or block behaviour changes, only where the buttons sit
- app-list-container — exception — why: rows inside a panel, not a list page
- house-column-carousel — exception — why: not a list page; values stack under the name on a phone
- row-action-icons — exception — why: no row action is added
- deleted-product-keeps-recipe-row — exception — why: no product is touched
- unit-dropdown-add — exception — why: no unit dropdown
- house-scroll — exception — why: no scrolling block is added
- unsaved-changes-on-leave — exception — why: no form or field changes
- hints-in-tooltips — exception — why: no explanation text is added; the phone number in the call button's tooltip has its own [ui] check
- anchored-popup — exception — why: no popup is added
- house-tooltip — applies — how: the call button uses the shared `[appTooltip]`
- live-summary — exception — why: no summary changes
- tooltip-tap-dismiss — exception — why: the tooltip directive is not changed
- dropdown-opens-down — exception — why: the tags dropdown keeps its behaviour
- disabled-explains-why — exception — why: no disabled state is added or changed

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`.

## User Stories
- As an owner, I want the dashboard to be tidy on every screen I use so that I find a number at a glance.
- As a phone user, I want the client page to keep its margins and large buttons so that I can call a client with one press.

## Functional Requirements

### Must Have (P0)
- [ ] The built pages follow the mockups in all five width bands: small phone, phone, tablet, desktop, large screen.
- [ ] A missing or hidden dashboard card leaves no hole: the cards left fill the line.
- [ ] Every action, link, test id, tour mark and disabled state stays.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-board — `/dashboard`.
- Page recipe: recipe-detail — `/clients/:id`.
- Page recipe: recipe-board — `/inventory/reorder` keeps its layout; only its width and spacing change.
- The mockups are the reference; when the worktree lacks `plans/mockups/1047/`, read it in the main folder. `plans/mockups/1047/new.css` holds the exact rules from its "NEW" mark on; the app's top menu in them is simplified and does not change.
- The mockups type their widths; the app uses the breakpoint names. Hebrew RTL; logical properties only. No new translation key.

## Mockups
- dashboard — page: dashboard — change — file: plans/mockups/1047/dashboard.html — covers: src/styles.scss, src/app/pages/dashboard/** — does: every button and link does what it does today; only places and sizes change
- dashboard-fewer-cards — page: dashboard without price rises and with one checklist — change — file: plans/mockups/1047/dashboard-fewer-cards.html — covers: src/app/pages/dashboard/** — does: the cards left fill the line; every button and link does what it does today
- client-page — page: client page — change — file: plans/mockups/1047/client-page.html — covers: src/app/pages/clients/components/client-profile/** — does: every button does what it does today; on a phone the arrow opens and closes the details, drawn closed
- client-page-new — page: client page with no history — change — file: plans/mockups/1047/client-page-new.html — covers: src/app/pages/clients/components/client-profile/** — does: the history panel says that it is empty; every button does what it does today
- rows-with-fields — page: supplier orders, the sample of the shared rows — change — file: plans/mockups/1047/rows-with-fields.html — covers: src/styles.scss, src/app/pages/inventory/components/reorder/** — does: typing a quantity, saving a draft and sending work as today

Mockups-approved: Human 2026-12-31 — 8f5fdc964363b910

## Atomic Sub-tasks

- [x] A1: Give every dashboard card its place on one grid with one gap — `.dashboard-main` becomes a grid of 12 columns (`repeat(12, minmax(0, 1fr))`, gap `--space-4`, `--space-3` on a phone); children take the full line unless named; `.dash-wide` (prices) spans 8 and `.dash-half` (checklists) spans 6 from desktop up, everything takes the full line on tablet and phone. A new `div.dash-side` holds `app-frontdesk-week-card` then `app-diagnosis-card` and stands before `app-price-rises-card`: a 4-column stack on desktop where the last visible card grows, side by side on tablet, stacked on a phone. Keep every `data-tour`, `data-testid` and module condition — dashboard-overview files in scope
- [x] A2: Leave no hole when a dashboard card is missing — hosts that draw nothing are `:empty` (Angular comments do not count): keep hiding them, also inside `.dash-side`; hide `.dash-side` when both its cards are empty; with no prices card `.dash-side` takes the full line as a row, week to diagnoses 1 to 2 (stacked on a phone); with no side cards the prices take the full line; one visible checklist takes the full line. Write it with `:has()` in the stylesheet, no TypeScript. Extend the spec: the side wrapper holds the two cards in that order — dashboard-overview files in scope
- [x] A3: Make the numbers and event panels follow the same grid — in business-performance use gap `--space-4` (`--space-3` on a phone) for the cards, the lists and the stack; `.perf__lists` stretches both panels to one height on desktop and is one column on tablet and phone. Dashboard KPI tiles: gap `--space-4`, four a line on desktop, two a line on tablet and phone; on a phone the foot buttons take the tile's width, may wrap their text and keep `--tap` height — business-performance and dashboard-overview files in scope
- [x] A4: Fill the checklist and week cards with their content — the front desk checklist has two columns from tablet up and one on a phone; the setup checklist has one column when it shares a line and two when it takes the full line from tablet up; the week card's sentence sits at the start under its title, no longer centred; card headings may wrap — the checklist, week and `_checklist-card.scss` files in scope
- [x] A5: Spread a rows table over its whole card and even out the phone boxes — in `src/styles.scss`: `.c-rows-card--fill .c-rows` gets `justify-content: space-between`; on a phone `.c-rows__values` is a grid of two equal columns, the label sits on its own line above its value, an odd first visible value takes the whole line (`:nth-child(1 of :not(:empty)):nth-last-child(odd of :not(:empty))`), and the new `.c-rows__value--full` takes the whole line. On tablet the stacked `.c-rows--wide` shows its values as equal boxes with the same look (`repeat(auto-fit, minmax(6rem, 1fr))`). Then go through every screen that uses the rows piece at 360 px and add `c-rows__value--full` where a value holds a field or buttons that do not fit half a line — `src/styles.scss`, the rows templates in scope
- [x] A6: Give the client page its side margins and the approved panels — wrap the page in `c-page` (drop the header and section margins it replaces); `.profile-panels` is a 12-column grid: details 4, history 8 on desktop, both the full line below; history takes the full line when there is no details panel. Details list: label and value in two pairs a line on tablet. Remove the phone number (`.profile-phone`, the span and its style) from the contact line at every width; the call button shows it in the shared tooltip (`[appTooltip]` with a small template that holds the number in `dir="ltr"`) and keeps its `tel:` link; the unit spec checks both. Contact line on a phone: call and WhatsApp as two equal buttons, then a thin line and merge and do-not-contact as two equal buttons; a do-not-contact note takes its own line; one lone button takes the whole line. A closed details panel keeps no space under its heading. Keep the not-found and merged states as they are — client-profile files in scope
- [x] A7: Make the supplier order cards equally wide and centred — `/inventory/reorder` uses `c-page c-page--narrow`, its cards fill that width (`c-rows-card--fill`), and on tablet the quantity value gets twice the width of the others; a product with no price shows no price box — reorder files in scope
- [ ] A8: Prove the layout at seven widths and update the guides — `e2e/ui/1047-1.spec.ts` and `e2e/ui/1047-2.spec.ts` sign in with `signInQa`, set each width, check the numbers of the `[ui]` items and save one screenshot per width; open each saved picture beside its mockup and fix what differs; update `docs/app-guide/dashboard.md` and `docs/app-guide/client-profile.md` where a place changed, the rows line in `docs/brain/component-families.md`, and run `node scripts/inventory.mjs` — the e2e and docs files in scope

## Technical Considerations
- New files needed: the two e2e specs.
- Component styles sit in a cascade layer while `src/styles.scss` does not, so an engine rule wins over a component rule on the same element: change the engine or use a modifier, never `!important`.
- Model, backend, auth, security, data: none.

## Out of Scope
- The top menu, the round quick-actions button and the phone bar.
- The sideways scroll of `/diagnosis/:id` on a phone.
- A new layout for the other rows screens: they only get the shared phone and tablet boxes.

## Critical Questions
- none

## Execution Notes
- The Human's words on 2026-12-31 after seeing the five mockups at seven widths: `build the mockups`.
- The Human's change on 2026-12-31: the phone number is removed and shows as a tooltip on hover of the call button (A6). The message named the mockup `rows-with-fields`, which holds no phone number; it was applied to `client-page` and `client-page-new`, the only ones that do. Where a mockup file still draws the number in the contact line, A6 wins.
- `next-plan-number.mjs` printed 1000 because it reads three-digit numbers only; 1047 was checked free on main and on every branch.

### Build (2026-12-31)
- `pnpm run build` → exit 0.
- `pnpm exec ng test` on the four specs of the first [auto] line → exit 0, TOTAL: 108 SUCCESS.
- `node --test scripts/test/style-709.test.mjs scripts/test/breakpoints-no-literals.test.mjs` → pass 12, fail 0.
- A5: the other rows screens were checked by reading their templates, not on a screen; `--full` went on the quote actions, the AI draft's choice, and reorder's quantity and price when a supplier picker is shown.
- A6: the tooltip is bound with `[disabledWhyTip]` (the same shared tooltip as `[appTooltip]`), because `client-profile.component.ts` is outside the scope and already imports that directive.
- A8 open: the two e2e specs are written, not run (no app or QA login in the builder folder), so no screenshot was compared with its mockup. The guides and the families line are updated and `node scripts/inventory.mjs` ran.
