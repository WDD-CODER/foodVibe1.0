# Plan 974 — On a tablet the top bar's user chip and scroll arrows take less room, so the main nav pills get more

Status: draft
Track: fix
Depends-on: none
Caused-by: 970
Snapshot: a51113b5
Source: Human card feedback 2026-12-20 (run 4c cards)

## Problem Statement

Plan 970 made the top bar finger-sized up to the tablet step. On a tablet (600–1023 px) that costs the main nav pills their room: the pills sit in the scroll rail (`app-scroll-rail`, class `nav-pills`) between the user chip and the brand, and the two ends of the bar never give way (`.auth-section` and `.brand-section` are `flex: 0 0 auto`, plan 970). Two things on the user's end are wide:

1. The two round scroll arrows of the rail. Plan 970 raised `--sr-arrow-size` from `1.75rem` (28 px) to `var(--tap)` (44 px) for every width up to `$break-tablet-max`, in `src/app/shared/scroll-rail/scroll-rail.component.scss`. Two 44 px arrows plus the rail's gaps take 32 px more than before.
2. The user chip (`.user-chip` in `src/app/core/components/header/header.component.html`): the round avatar, the username button (`.auth-username-btn`, min 44 px wide since plan 970), the business name (`.business-name`, up to 10 rem) or the business switcher, and the log-out icon button. On a tablet the username and the business name are long text the user does not need to read all the time.

The Human's words: "mainly I want it taking less space in this breakpoint so there will be more space for the main nav-bar". Decision of 2026-12-20, same card: "arrows: 28px on tablet".

## Goals & Success Criteria

Goal: on a tablet (600–1023 px) the top bar's two scroll arrows are 28 px again and the user chip shows only the round avatar and the log-out icon, so the main nav pills get the room; the username and business name show in a tooltip on the avatar, and a tap on the avatar opens the same information. Desktop (from 1024 px) and phone (the top bar is hidden there; the bottom tab bar is plan 656's) do not change.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/scroll-rail/scroll-rail.component.spec.ts` passes. One new case: with an overflowing row the rendered `.sr-arrow` is 28 px wide and 28 px tall (`getBoundingClientRect()` rounded: 28 × 28). The arrows exist only above a phone (`arrowsRendered` is `false` at ≤599 px), so the case holds at every width where an arrow is drawn.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/components/header/header.component.spec.ts` passes. New cases (the test window is a tablet width in the usual run; a case that reads computed CSS ends as `pending` with its reason when the window is not a tablet): (a) with `window.matchMedia` stubbed to a tablet (not desktop) the avatar in `.user-chip` carries a tooltip whose content shows the username and the business name, and is reachable by keyboard (`tabindex="0"`); (b) with `matchMedia` stubbed to a desktop the avatar carries no tooltip content and no `tabindex` (desktop unchanged); (c) at a tablet-width window `.auth-username-btn` and `.business-name` compute to `display: none` and the log-out icon button (`[data-testid]`-less `.c-icon-btn` with the `sign_out_everywhere` label) has a non-zero box; (d) the business switcher (`app-custom-select.business-switcher`) is still shown at a tablet-width window for a person who can switch. The existing case "the avatar button is the element at its point and a click signs out" is changed to the tablet reality (see A5).
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [human] Tablet, 800 px wide, signed in as an owner with a business name · look at the top bar · on the user's end you see only the round avatar and the small log-out icon (plus the support and bell icons as before); no username, no business name; the main nav pills have visibly more room than before (fewer pills hidden behind the round arrows).
- [human] Tablet width (800), start with the round avatar and then the support icon next to it: any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it. For the avatar the box shows your name and, under it, the business name; tap elsewhere and it goes away.
- [human] Same tablet · make the pills overflow (narrow the window to 650 px if needed) · the round arrows beside the pills are small (about 28 px, like the small ✕ buttons in a popup), not big circles; pressing one still moves the pills.
- [human] Desktop, 1440 px · look at the top bar · the user chip still shows the avatar, the username, the business name and the log-out icon exactly as before, and the arrows (if the pills overflow) are 28 px as before.

Re-checked by: the Human's cards above (re-sent after the run).

## Execution Mode
- Parallel: yes — shares no file with plans 975, 976, 977.
- Concurrent plans: 975, 976, 977.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/scroll-rail/scroll-rail.component.scss
src/app/shared/scroll-rail/scroll-rail.component.spec.ts
src/app/core/components/header/header.component.html
src/app/core/components/header/header.component.scss
src/app/core/components/header/header.component.ts
src/app/core/components/header/header.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-6: preserves — no AI call is added or changed; the path `src/app/shared/scroll-rail/` only matches the invariant's `*ai*` glob by the letters in "rail".
- INV-none: preserves — otherwise the scope is the header component (template, stylesheet, class, spec); no server route, schema, permission or tenancy rule is touched.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. The avatar's box is the existing `[appTooltip]` (`TooltipDirective`, family `tooltip` in `docs/brain/component-families.md`), which already works by hover and keyboard focus and, on a touch tablet, by tap (`TOOLTIP_TAP_QUERY`); the tablet test is the existing `useIsDesktop()` (`src/app/core/utils/desktop-detection.util.ts`, `DESKTOP_QUERY` from `@utils/breakpoints`). uses: `--tap`, `--space-*`, `$break-tablet-min`, `$break-tablet-max`, `$break-phone-max`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: the header's tablet rules use `$break-tablet-min` / `$break-tablet-max` and the arrow rule uses `$break-phone-max`, all from `src/app/core/styles/_breakpoints.scss` (already `@use`d in both files); the class uses `useIsDesktop()` (`DESKTOP_QUERY`), no typed width.
- house-tooltip — applies — how: the avatar's information is shown with the shared `[appTooltip]` (a template with two lines), placed by `placeInViewport` inside the screen; never a browser `title`. Card: the second human card (tap the avatar).
- hints-in-tooltips — exception — why: no dialog is touched, so its dialog card does not fit; the avatar's hint uses the shared `[appTooltip]` with an `aria-label` (never the browser title) and the second human card checks it
- tooltip-tap-dismiss — exception — why: no new tap behaviour is written; the avatar uses the shared directive, which already opens by tap on a touch tablet and closes on the next press or scroll (a mouse on a narrow desktop window gets hover and keyboard focus only, the house rule)
- house-sideways-row — exception — why: no sideways row is added or changed except the rail's arrow size (28 px on a tablet); the third human card looks at the arrows
- empty-state-on-list — exception — why: no list is touched; the word "list" in this plan is the top bar's pill row
- app-list-container — exception — why: no list page is touched
- dropdown-opens-down — exception — why: the business switcher's dropdown is not changed (it only stays visible on a tablet)
- anchored-popup — exception — why: the avatar's box is the shared tooltip box (the same `placeInViewport` placement the default covers), not a new floating piece
- confirm-destructive-action — exception — why: the log-out icon keeps its existing confirm (`sign_out_everywhere_confirm`); no new destructive action is added
- deleted-product-keeps-recipe-row — exception — why: no product or recipe data is touched
- loading-and-error-states — exception — why: no screen loads data here; the top bar only changes what it shows at one width
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-keyboard-focus — exception — why: no popup or focus handling is added; the avatar gets `tabindex="0"` and the shared tooltip directive handles focus, blur and Escape (the second human card reaches it with Tab)
- house-scroll — exception — why: nothing scrolls in a new way; the rail keeps its sideways scroll and arrows
- unit-dropdown-add — exception — why: no unit dropdown is touched
- row-action-icons — exception — why: no list row is touched

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef on a tablet, I want the top bar's user area to be small so that the main menu has room to show more of its entries.
- As a chef on a tablet, I want to still find out who I am signed in as and which business is active so that I do not work in the wrong business.

## Functional Requirements

### Must Have (P0)
- [ ] On a tablet (`$break-tablet-min` to `$break-tablet-max`): `.auth-username-btn` and `.business-name` are `display: none`; the avatar and the log-out icon button stay; the chip's inner gap does not leave an empty hole (`.user-meta` is hidden too unless it holds the business switcher).
- [ ] The business switcher (`app-custom-select.business-switcher`) stays visible on a tablet for a person who can switch: it is a control, not information (see Critical Questions).
- [ ] On a tablet the avatar (`.avatar-wrapper` inside the top bar's `.user-chip`, not the one in the bottom bar) shows a tooltip with two lines: the username (`user_().displayName || user_().name`) and the business name (`business_().name`, when there is one). It is keyboard reachable and the tap/hover behaviour is the shared directive's. On desktop it carries no tooltip.
- [ ] `--sr-arrow-size` is `1.75rem` on every width; the 44 px value (`var(--tap)`) applies only in a `@media (max-width: $break-phone-max)` block.
- [ ] Desktop and phone are unchanged.

### Should Have (P1)
- [ ] The avatar's accessible name on a tablet holds the same text as the tooltip (the username, then the business name), so a screen reader hears who is signed in.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — the top bar is a global frame piece with no page recipe of its own; no page is added or reframed (the recipes in `docs/agent/house-style.md` describe pages).
- RTL: logical properties only (`display`, `gap`, `inline-size`, `margin-inline`); nothing physical is added.
- The user chip shrinks to avatar + icon: padding stays as it is; the chip is still a rounded pill.
- No dictionary key is added: the tooltip shows the user's own name and the business name, and the accessible name is built from the same two values.
- A tap on a touch tablet opens the tooltip (shared directive). With a mouse on a 600–1023 px desktop window a click does not pin it (house rule `tooltip-tap-dismiss`); hover and keyboard focus show it.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Give the rail's scroll arrows back their 28 px size on a tablet — in `scroll-rail.component.scss` change the media block that sets `--sr-arrow-size: var(--tap)` from `@media (max-width: $break-tablet-max)` to `@media (max-width: $break-phone-max)` and update its comment ("plan 970: finger-sized arrows on a phone; on a tablet the arrows are 28px by the Human's decision of 2026-12-20, a deliberate exception to the 44px rule: the top bar needs the room") — `src/app/shared/scroll-rail/scroll-rail.component.scss`
- [x] A2: Prove the arrows are 28 px — add one case to the scroll rail spec that overflows the row (the existing helper of the "marks an overflowing host…" case) and reads both `.sr-arrow` boxes: 28 × 28 — `src/app/shared/scroll-rail/scroll-rail.component.spec.ts`
- [x] A3: Know in the header class when the page is below desktop — add `protected readonly isDesktop_ = useIsDesktop()` (import from `src/app/core/utils/desktop-detection.util`, call it in the field initialiser, as `equipment-list.component.ts` does) and `protected readonly userTipLabel_ = computed(() => …)`: the username, then the business name when `business_()` has one, joined with a comma (for the accessible name) — `src/app/core/components/header/header.component.ts`
- [x] A4: Show the avatar's information in a tooltip on a tablet — in the top bar's `.user-chip` only (not the bottom bar's avatar), add `<ng-template #userTip>` with two lines (the username in a `<strong>`, the business name under it when there is one), bind `[appTooltip]="isDesktop_() ? null : userTip"` on `.avatar-wrapper`, plus `[attr.tabindex]="isDesktop_() ? null : 0"` and `[attr.aria-label]="isDesktop_() ? null : userTipLabel_()"` — `src/app/core/components/header/header.component.html`
- [x] A5: Hide the long text and keep the controls on a tablet — in `header.component.scss` add, inside a block `@media (min-width: $break-tablet-min) and (max-width: $break-tablet-max)` placed after the base rules of `.auth-username-btn`, `.business-name` and `.user-meta`: `.auth-username-btn, .business-name { display: none }` and `.user-meta:not(:has(.business-switcher)) { display: none }`; leave the plan 970 touch-size rules (they still hold for the switcher, the icons and the pills) — `src/app/core/components/header/header.component.scss`
- [x] A6: Prove it in the header spec — add the cases (a)–(d) of the Done-when; change the case "the avatar button is the element at its point and a click signs out" so that at a tablet-width window (where the username button is hidden by A5) it hit-tests the log-out icon button (`.user-chip .c-icon-btn` with the `sign_out_everywhere` label) and asserts its click opens the confirm (`ConfirmModalService.open` called), while at a phone width it keeps its profile-menu path; the desktop-width path keeps the username button and `logout` — `src/app/core/components/header/header.component.spec.ts`
- [x] A7: Run the checks and write the evidence — build, lint, the two specs; note in Execution Notes the exact lines — no file

## Technical Considerations
- Dependencies: `TooltipDirective` (`src/app/shared/tooltip/tooltip.directive.ts`, already imported by the header), `useIsDesktop()` (`src/app/core/utils/desktop-detection.util.ts`), `ScrollRailComponent`.
- The log-out icon button is the existing `sign_out_everywhere` button (`signOutEverywhere()`, with its confirm); the username button calls `logout()` (this device only). On a tablet only the first stays reachable (see Critical Questions).
- Why a class signal and not only CSS: the tooltip must not exist on desktop (the text is on screen there), and a `[appTooltip]` with content shows on hover at every width; `useIsDesktop()` reads `matchMedia` before the first paint, as the lists do (plan 305).
- The header spec's window is a tablet width in the usual run (the existing sign-out case already branches on `PHONE_QUERY`); cases that read computed CSS end `pending` with the reason when the window is not a tablet, and the two matchMedia-stubbed cases do not depend on the window.
- New files needed: none.
- Model changes: none. Backend / API: none. Auth and validation: none. Security surface: none. Data / migration: none.
- Project checks: logical properties, tokens and the breakpoint names only; no dictionary key; single quotes and no semicolons in `.ts`; `inject()` and signals only.

## Out of Scope
- The phone (≤599 px): the top bar is hidden and the bottom tab bar's profile menu (name, businesses, log out) is unchanged.
- Desktop and large screens (≥1024 px): unchanged.
- The nav pills' own size and padding (plan 970's tap areas stay), the brand mark, the support icon and the bell.
- Any other scroll rail's arrow size: the change is the rail component's own variable, so every rail on a tablet gets the 28 px arrows (the tab chips, the settings tabs, the stage bar); this is what "arrows: 28px on tablet" says.
- A one-device "log out" on a tablet (see Critical Questions).

## Critical Questions
- Q: On a tablet the username button (`.auth-username-btn`) is the plain log-out of this device; hiding it leaves only the log-out icon, which is "sign out of all devices" (with a confirm). Keep a plain log-out reachable on a tablet? A: decided by Planner (recommended): no new control — the Human asked for "only the round avatar and the log-out icon"; the log-out icon signs this device out too (and the others), after its confirm, so a tablet user can still leave. The plain one-device log-out remains on desktop and in the phone's profile menu. Listed as a behaviour so the Human can overrule it.
- Q: The business switcher (`app-custom-select.business-switcher`, shown to a person who can switch business) — hidden with the business name? A: decided by Planner (recommended): no, it stays visible on a tablet. It is a control: hiding it would remove the only way to switch business on a tablet (the phone has its profile menu). It only appears for a person with more than one business, so most tablets still get the small chip.
- Q: Tap on the avatar with a mouse in a narrow desktop window? A: decided by Planner (recommended): the shared tooltip rule — hover and keyboard focus; a tap opens it on a touch device. The house rule says a click never pins a tooltip above a phone.
- Q: Scroll arrows on a tablet are under the 44 px rule (plan 970). A: decided by the Human on 2026-12-20: "arrows: 28px on tablet". Recorded in Execution Notes as a deliberate exception.

## Execution Notes
- behaviour: on a tablet the username button and the business name are hidden with CSS only (the elements stay in the page for tests and screen readers); the avatar gets the tooltip and the accessible name from the class.
- behaviour: the business switcher stays on a tablet (a control, not information).
- behaviour: no one-device log-out on a tablet; the log-out icon (sign out of all devices, with confirm) is the one sign-out there.
- behaviour: every scroll rail's arrows are 28 px on a tablet (the variable is the rail's own).
- decision of the Human, 2026-12-20: "arrows: 28px on tablet". Scroll arrows on a tablet are a deliberate exception to the 44 px tap rule of plan 970 (the Style QA tap-size finding for `.sr-arrow` on tablet widths is expected to come back and is accepted; the loop's re-check should list it as known, not as a defect).
- size: 6 files.
- Overlap: no plan that runs beside this one edits `header.component.*` or `scroll-rail.component.*`. Plan files still in `plans/` that list these folders (747, 758, 759, 762, 792, 821, 919, 943, 948, 970) are old drafts or already merged on the run branch (970 is the cause). Plan 977 does not touch them.
- evidence (by hand): scroll-rail + header specs TOTAL: 77 SUCCESS (no pending); pnpm run build exit 0; pnpm run lint exit 0 (0 errors, 83 warnings, none from this diff).
