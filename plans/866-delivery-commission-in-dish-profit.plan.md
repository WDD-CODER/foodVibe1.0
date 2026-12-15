# Plan 866 — Delivery-platform commission (Wolt, 10bis) in the profit of a menu dish

Status: draft
Depends-on: 834
Snapshot: 055badcd

## Problem Statement
A restaurant that sells through Wolt or 10bis hands the platform a commission, often 25–30% of the order. The standing-menu page shows each dish's profit as if every plate were sold at the table, so a dish that earns well in the dining room can lose money on a delivery app and nobody sees it. The owner has nowhere to say what each platform charges, and no way to see the profit of a dish "as sold on Wolt" or the price the dish would need on the platform to earn what it earns in the room. This plan lets the owner enter the commission of Wolt and of 10bis once, and adds a "sold through" choice on the restaurant menu page that shows each dish's profit after the commission, and the platform price that keeps the in-house profit. It builds on plan 834, which put the over-target flag and the suggested price on the same page and the same cost service.

## Goals & Success Criteria
**Primary:** with a Wolt commission saved in the business settings, choosing "Wolt" on `/restaurant-menu` shows every dish's profit and profit percent after the commission, and a hover on the profit shows the commission amount and the platform price that keeps the in-house profit.

- [auto] `pnpm run test:server` → exit 0, including the new cases in `server/test/business-settings.test.js` (the commission is stored, kept when a later body leaves it out, read back with `0` / `0` when nothing is stored, and refused at 100, below 0 or with a missing key) and the changed expected settings in `server/test/business-route.test.js`.
- [auto] `pnpm run test:ci` → exit 0, including the new cases in `src/app/core/services/menu-dish-cost.service.spec.ts` (commission amount, profit after the commission, platform price that keeps the profit, commission 0, partial cost, no price, `patur` dealer), `src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts` (the choice is hidden with no commission set, shown with one; the profit cells change with the choice; back to "in the restaurant" restores them) and `src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.spec.ts` (the two fields load, save and refuse 100).
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] Page `/restaurant-menu` (given a business with a Wolt commission of 25 and one standing dish priced ₪118 with VAT that costs ₪10): choose "Wolt" in the "נמכר דרך" control → the profit cell of that dish shows "₪65.00" (net ₪100.00 − commission ₪25.00 − cost ₪10.00); spec `e2e/ui/866-1.spec.ts`.
- [human] Card — enter the commissions: in Settings, on the business tab, under "עמלות פלטפורמות משלוח" type 25 in the Wolt box and 28 in the 10bis box and press Save; the green message "settings_saved" text appears, and after a page reload both boxes still show 25 and 28.
- [human] Card — profit as sold on a platform: on `/restaurant-menu` the control "נמכר דרך" offers "במסעדה", "Wolt" and "10bis"; pick "Wolt" and the profit and profit-percent columns drop for every dish; hover a profit and the tooltip says the commission amount and "מחיר בפלטפורמה לשמירת הרווח" with a price higher than the dish's menu price; pick "במסעדה" and the numbers return to what they were.
- [human] Card — nothing set, nothing shown: with both commissions at 0 the "נמכר דרך" control does not appear on the menu page.
- [human] a page with an explained control · hover the profit cell with the mouse, then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it

## Execution Mode
- Parallel: yes — shares `public/assets/data/dictionary.json` (append only) with sibling plans.
- Concurrent plans: 834 (built first: this plan adds beside its flag and reads its cost-service methods), 828 (VAT convention), open plans 826 and 759 (edit `restaurant-menu.page.*`), 842 (reads settings), siblings 857–869.
- Isolated DB: no — a business without the new setting reads `0` / `0`; nothing is rewritten.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/business.schema.ts
server/routes/business.js
server/test/business-settings.test.js
server/test/business-route.test.js
src/app/core/services/menu-dish-cost.service.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/pages/restaurant-menu/restaurant-menu.page.ts
src/app/pages/restaurant-menu/restaurant-menu.page.html
src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts
src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.ts
src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.html
src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.spec.ts
public/assets/data/dictionary.json
e2e/ui/866-1.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-3: preserves — the commission, the profit after it and the platform price are computed in `MenuDishCostService` from the existing `netPrice` and `leftPerDish`; the page only displays them and nothing is written across documents.
- INV-4: preserves — the one new stored value is part of the business settings document, validated by the shared Zod schema; no new collection.
- INV-1: preserves — the menu page and the settings tab are owner or consultant screens already; no per-person data and no role change.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the figures are methods on the existing `MenuDishCostService`, the choice reuses `CustomSelectComponent`, the settings boxes reuse the month-targets group markup and the tooltip is `[appTooltip]`.

## Adopt Check
- none — why: no npm package is added; the maths is one multiplication and one division on existing helpers.

## Defaults

- empty-state-on-list — exception — why: no list or empty state is added; the menu page keeps its own.
- loading-and-error-states — exception — why: no new load is shown; the commission comes with the business document the app already loads.
- loader-centered — exception — why: no loader is added.
- hints-in-tooltips — applies — how: the profit cell explains the commission and the platform price in `[appTooltip]`; the settings boxes use a help line like their neighbours.
- disabled-explains-why — exception — why: no control is disabled by this plan; the save button keeps its existing reason.
- app-list-container — exception — why: the existing list shell is kept.
- unit-dropdown-add — exception — why: the "sold through" control is a fixed list of three, not a unit or search picker.
- one-breakpoint-set — exception — why: no media query is added.
- anchored-popup — exception — why: the tooltip is the shared one; no new popup.
- house-tooltip — applies — how: the profit tooltip uses `[appTooltip]`, never a browser `title`.
- row-action-icons — exception — why: no row action is added.
- live-summary — exception — why: the screens read saved data, with no open form beyond the settings form that already exists.
- house-column-carousel — exception — why: no column is added; the existing profit and profit-percent cells change their numbers.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `MenuDishCostService.netPrice`, `leftPerDish`, `isOverTarget`, `suggestedPrice` (added by plan 834); `rows_` and the `menu-dish-profit-pct` cell in `restaurant-menu.page.*`; `BUSINESS_SETTINGS_DEFAULTS`, `businessSettingsSchema` and `monthTargetsSchema` in `business.schema.ts`; `OPTIONAL_SETTINGS_KEYS` in `server/routes/business.js`; `stored`, `differs`, `saveWhy_` and the `monthTargets` form group in the settings tab.

## User Stories
- As a restaurant owner who sells on Wolt, I want to type what Wolt takes from each order once, so that every number on the menu page can use it.
- As a restaurant owner, I want to see each dish's profit as sold on Wolt next to what it earns in the room, so that I find the dishes that lose money on delivery.
- As a restaurant owner, I want to see the price a dish needs on the platform to earn what it earns at the table, so that I can set the platform menu without a calculator.
- As an owner who sells on both Wolt and 10bis, I want a different commission for each.
- As an exempt dealer (עוסק פטור), I want the same view with no VAT in it.
- As a consultant, I want to see the same view as the owner; staff do not reach these screens (unchanged).

## Functional Requirements

### Must Have (P0)
- [ ] The business settings gain `deliveryCommission: { woltPct, tenBisPct }`, each a number from 0 up to but not including 100 (percent of the price without VAT). Absent on older documents; reads fill `{ woltPct: 0, tenBisPct: 0 }`. A save without the key keeps the stored value (like `monthTargets`).
- [ ] The settings tab shows a group "עמלות פלטפורמות משלוח" with two number boxes (Wolt, 10bis), each with a "%" suffix and a help line; saving follows the tab's existing rules (valid and different from stored). A value of 100 or more, below 0 or empty shows the field error and blocks Save.
- [ ] `MenuDishCostService.commissionPct(platform)` reads the stored percent for `'wolt' | 'tenbis'` (0 when absent). `commissionOf(dish, platform)` = net price × percent ÷ 100, rounded to 2 decimals; null without a price.
- [ ] `MenuDishCostService.leftOnPlatform(dish, platform)` = net price − commission − cost per portion, only for a fully costed dish with a price; otherwise null. Same rounding as `leftPerDish`.
- [ ] `MenuDishCostService.platformPrice(dish, platform)` = the price with VAT at which the dish, after the commission, leaves the same profit as in the room: net ÷ (1 − percent ÷ 100), then with VAT as the business rate and dealer type give (no VAT for `patur`); null without a price or at percent 0 (nothing to change).
- [ ] The restaurant menu page shows a "נמכר דרך" choice (במסעדה · Wolt · 10bis) only when at least one commission is above 0, default "במסעדה". With a platform chosen, the profit cell shows `leftOnPlatform`, the profit-percent cell shows that profit ÷ net price (the in-room base), and the profit cell's tooltip says "עמלת {platform} {amount} · מחיר בפלטפורמה לשמירת הרווח {price}". A dish whose cost is partial or unknown shows what it shows today ("לא ידוע" / "—"). With "במסעדה" chosen every cell is as before.
- [ ] A platform whose commission is 0 is not offered in the choice. If the chosen platform's commission is later set to 0 (settings changed), the choice falls back to "במסעדה".

### Should Have (P1)
- [ ] A dish that earns in the room but loses on the chosen platform (profit after commission below 0) shows its profit in the existing negative style of the cell if the page already has one; no new style is added.

### Nice to Have (P2)
- [ ] A delivery price per dish, the share of orders sold through each platform and a month figure of commissions paid — follow-up.

## UI/UX Notes
- Page recipe: none — no page is added; the menu page keeps its frame and gains one control in its header actions; the settings tab gains one group.
- Menu page: the choice is a `CustomSelectComponent` (`ngModel`, options built from the platforms with a commission above 0, plus "במסעדה") in the `shell-actions` slot before the add button, `data-testid="menu-dish-sold-through"`, with a visible label "נמכר דרך" (`visually-hidden` label tied to it is not enough: the label text shows next to it). The profit cell gets `[appTooltip]` and `tabindex="0"` only while a platform is chosen. No new CSS class and no `.scss` change.
- Settings tab: a group like `business-month-targets` (`<h3 class="business-group__title">`, then one `business-field` per platform with `c-input-wrapper`, `type="number"`, `step="0.1"`, `dir="ltr"`, `data-testid="business-commission-wolt"` and `business-commission-tenbis`); help line "כמה אחוז מהמחיר ללא מע״מ הפלטפורמה לוקחת מכל הזמנה. 0 = לא מוכרים שם".
- New keys in `public/assets/data/dictionary.json` (append): `menu_sold_through` "נמכר דרך"; `menu_sold_in_restaurant` "במסעדה"; `delivery_platform_wolt` "Wolt"; `delivery_platform_tenbis` "10bis"; `menu_platform_profit_tip` "עמלת {{platform}} {{commission}} · מחיר בפלטפורמה לשמירת הרווח {{price}}"; `delivery_commission_title` "עמלות פלטפורמות משלוח"; `delivery_commission_wolt` "עמלת Wolt"; `delivery_commission_tenbis` "עמלת 10bis"; `delivery_commission_help` "כמה אחוז מהמחיר ללא מע״מ הפלטפורמה לוקחת מכל הזמנה. 0 = לא מוכרים שם"; `delivery_commission_range` "אחוז בין 0 ל־99.9".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Store the commission of each delivery platform in the business settings — add `deliveryCommissionSchema` (strict object, `woltPct` and `tenBisPct`, each `min(0).lt(100)`), the optional `deliveryCommission` key on `businessSettingsSchema`, and `deliveryCommission: { woltPct: 0, tenBisPct: 0 }` in `BUSINESS_SETTINGS_DEFAULTS`; add `'deliveryCommission'` to `OPTIONAL_SETTINGS_KEYS` so an older form keeps the stored value; add server test cases (stored and read back, kept when a later body leaves it out, 0 / 0 on read when nothing stored, 100 / -1 / missing `tenBisPct` refused with 400) and update the two expected-settings objects that list the defaults — shared/schemas/entities/business.schema.ts, server/routes/business.js, server/test/business-settings.test.js, server/test/business-route.test.js
- [x] A2: Give the dish cost service the commission, the profit after it and the platform price — add `commissionPct(platform)`, `commissionOf`, `leftOnPlatform` and `platformPrice` as described in Functional Requirements, reading the percents from the business settings (0 when absent) and the VAT rate and dealer type exactly as `netPrice` does; add spec cases for commission 25 on a ₪118 dish (net 100, commission 25), profit after commission, the platform price that keeps the profit (net 100 at 25% → ₪133.33 net, ₪157.33 with VAT), commission 0 (price null), partial cost (profit null), no price (all null) and `patur` — src/app/core/services/menu-dish-cost.service.ts, src/app/core/services/menu-dish-cost.service.spec.ts
- [x] A3: Let the owner type the commissions in the settings — add the `deliveryCommission` form group (two controls with `Validators.required`, min 0, max 99.9), include it in `stored`, `differs` (so a commission-only change enables Save and `saveWhy_` no longer says "nothing to save" for it) and the saved body; add the group markup described in UI/UX Notes; add spec cases: the boxes show stored values, a changed box enables Save and the save body carries it, 100 shows `delivery_commission_range` and blocks Save — src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.ts, src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.html, src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.spec.ts
- [x] A4: Show the profit as sold on a platform on the restaurant menu — add a `soldThrough_` signal (`'room' | 'wolt' | 'tenbis'`), the options computed from the commissions above 0, an effect-free fallback to `'room'` when the chosen platform is no longer offered (a `linkedSignal` over the options), and in `rows_` the platform profit, profit percent and tooltip text when a platform is chosen; render the choice in the header actions and the tooltip on the profit cell as described in UI/UX Notes; add spec cases: the choice is hidden with both commissions 0, shown with one; choosing Wolt changes the profit and profit-percent cells and puts the tooltip on the profit cell; choosing "במסעדה" restores them; a partial-cost dish keeps its text — src/app/pages/restaurant-menu/restaurant-menu.page.ts, src/app/pages/restaurant-menu/restaurant-menu.page.html, src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts
- [x] A5: Add the Hebrew texts — append the ten keys named in UI/UX Notes — public/assets/data/dictionary.json
- [x] A6: Write the one UI check — the spec signs in with `signInQa`, mocks the exact URLs `**/api/v1/business` (a business with `settings.deliveryCommission.woltPct = 25`, with whatever module the restaurant-menu route needs: read the route's guard to find out) and `**/api/v1/data/menuDishes` (one standing dish with `costSource: 'typed'`, `typedCost: 10`, `priceWithVat: 118`), opens `/restaurant-menu`, picks "Wolt" in `menu-dish-sold-through`, asserts the `menu-dish-left` cell reads "₪65.00" and saves a screenshot — e2e/ui/866-1.spec.ts

## Technical Considerations
- Dependencies: plan 834 (`MenuDishCostService` methods and the page's existing flag); `netPriceOf` (`shared/schemas/dish-analysis/net-price.ts`); `BusinessService.business_` and `updateSettings`; `CustomSelectComponent`; `[appTooltip]`.
- New files needed: `e2e/ui/866-1.spec.ts` only.
- Model changes: `BusinessSettings` gains optional `deliveryCommission`; `BUSINESS_SETTINGS_DEFAULTS` gains it (the settings tab's `Required<BusinessSettings>` then still type-checks). `server/generated/schemas` is rebuilt by `pnpm run build:schemas`, which `pnpm run test:server` runs first.
- Backend / API: no new endpoint; `PUT /api/v1/business/settings` accepts the new optional key and `GET /api/v1/business` returns it filled.
- Auth and validation: only the owner may save settings (`editSettings`, existing); the server schema refuses a percent below 0, at or above 100, a missing key inside the group, or an extra key (strict object). The client ranges are slightly stricter (max 99.9) as the other settings are.
- Security surface: none — no new input channel, secret or permission.
- Data / migration: none — a business without the key reads `0` / `0`; the key is written on the owner's next settings save.
- Project checks: signals only and `inject()`; no `any`; logical CSS properties (none added); Hebrew through `translatePipe` + `dictionary.json`; no icon added; no new folder, so no `breadcrumbs.md` change.

## Out of Scope
- A delivery price per dish, or a separate delivery menu with its own prices.
- The share of orders sold on each platform, and a month figure of commissions paid (the monthly plan is not touched).
- Other platforms or any number of custom platforms (two fixed ones: Wolt and 10bis).
- A fixed fee per order, a driver fee or a promotion cost; the commission is one percent.
- Changing the over-target flag or the suggested price of plan 834 (they stay in-room figures).
- Remembering the "sold through" choice between visits.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 3. Source: program-plan.md A13 (delivery-platform commission), builds on audit-C.md C-09 / plan 834. Decisions: Human 2026-12-01 / 2026-12-03.
- Chosen without asking (behaviour): the commission is a percent of the price WITHOUT VAT, taken from the net price (the page's net-price column), not from the price with VAT.
- Chosen without asking (behaviour): two fixed platforms, Wolt and 10bis, one percent each; 0 means "not sold there" and hides the platform from the choice.
- Chosen without asking (behaviour): the "sold through" choice is a view only; it is not saved and does not change the dish, the menu price or plan 834's flag.
- Chosen without asking (behaviour): the platform price keeps the in-room profit in money (not in percent): net ÷ (1 − commission), plus VAT for a `murshe` dealer.
- Evidence: pnpm run build → 0; pnpm run test:server → 240 files / 3557 tests pass; pnpm run lint → 0 errors; pnpm run test:ci → 4520 SUCCESS (first run: 1 unrelated timeout in recipe-export.service.spec, passed alone and on the full rerun); gate scripts (override, icons, no-native-select, ledger, breadcrumbs, ci-scope, log-query, kit-manifest, kit-checks) → 0.
- `[ui]` 866-1: written, not run (e2e/ui/866-1.spec.ts).
- In scope: `saveWhy_` in the settings tab now uses `differs()`, so a commission-only (or month-target / dealer-type-only) change no longer says "nothing to save".
- behaviour: the "נמכר דרך" label is a plain `<label>` beside the select, with no new CSS class (the plan forbids scss changes) — reverse: add a class and style in a follow-up plan.
