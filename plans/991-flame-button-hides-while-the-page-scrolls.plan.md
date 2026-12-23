# Plan 991 — The round flame button steps out of the way while the page scrolls and comes back when it stops

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 5546796c
Source: Style QA on main 2026-12-23, FINAL/styleqa-main-2026-12-23-all.md (V6-e6ebdcd9, V6-17e459b2, S2-feef0e66, S2-93983ed8)

## Problem Statement

The floating round flame button (`app-hero-fab`, `src/app/core/components/hero-fab/`, the "quick actions" menu) is `position: fixed` in the corner of every page (`.hero-fab-container`, `inset-block-end` / `inset-inline-end`; on a phone it sits above the 56 px bottom bar, `z-index: 210`). A page scrolls under it, so a row's content is covered while the row passes the corner. Style QA saw it twice:

- **V6-e6ebdcd9** (new, `menu-library`, 360 px, screenshot `.claude/styleqa/screens/menu-library-default-360-1.png`): "the round flame button sits on the left edge over the 'ארוחת צוות עסקית' row and hides that row's three-dot menu, while the rows above show theirs". In RTL the inline-end edge is the left edge, where the list rows keep their three-dot menu.
- **V6-17e459b2** (gone this run, `requests`, 375 px): "the round flame button covers part of the 13/11 date on the second request card". Same cause, a different page; it came and went with where the sweep's screenshot stopped.

Decision by the Human (2026-12-23): the button hides while the page scrolls and comes back when scrolling stops. A user who wants a covered row control scrolls it away from the corner; the button is out of the way while they do, and it never needs a per-page offset. (The end of every phone page already keeps a clear lane: `.app-content { padding-block-end: calc(var(--bottom-bar-h) + var(--fab-lane)) }` in `src/app/appRoot/`, so the last row is never behind it.)

Caveat for the checker: Style QA photographs a page at rest, and at rest the button is shown. V6-e6ebdcd9 can therefore be read again on a rest screenshot where the button is over a row; the Human's decision accepts that (the button is not in the way of a user who scrolls). The card below checks the behaviour, not the screenshot.

Measured but nothing to change:
- `app-header` and `app-hero-fab` G5 "tap target under 24×24" and T2 "font size is not a font-size token" findings (about 100 ids on 27 pages) are all **gone** in this run: plan 821 made a closed menu action `visibility: hidden` (no 17×18 target) and plan 970 moved the top bar's sizes onto `--fs-*` and the 44 px floor. The only open top-bar findings, P1-3ad6b5fc (70×31) and P1-e0eda2aa (36×36) on `/welcome` at 600 px, are the checker judging a tablet as a phone and belong to plan 993. The header is not changed here (plan 970's work stays as it is).
- The two static findings on the button's own stylesheet are real and cheap, so this plan fixes them: **S2-feef0e66** (`.fab-main`, line 27) and **S2-93983ed8** (`.fab-main:hover`, line 40) — `box-shadow` has the colour literal `rgba(0, 0, 0, 0.18)` / `0.22`; there are shadow tokens (`--shadow-card`, `--shadow-hover` in `src/styles.scss`).

## The exact scroll behaviour (what the Worker builds)

- **Which scrolling counts.** Any vertical scroll of the page or of any scroll area on it. One listener on `window`, event type `scroll`, `{ capture: true, passive: true }` (scroll events do not bubble, so capture on `window` is the one place that sees the document's own scroll and every `.c-scroll-area`, list body and modal body). An event counts when its target is the `Document` (page scroll), or an element whose `scrollTop` differs from the value this component last saw for that element (kept in a `WeakMap<Element, number>`, default 0). So a sideways-only scroll (a `app-scroll-rail` tab row, a swipe on a rail) never hides the button, and a scroll that did not move does not either. Scroll events whose target is inside `.hero-fab-container` itself (its own menu list) are ignored.
- **How it hides.** `hidden_ = signal(false)` becomes `true` on the first counted scroll event; the container gets the class `is-hidden`: `opacity: 0`, `transform: translateY(0.75rem) scale(0.8)`, `pointer-events: none` (taps and mouse pass through to the page under it). It is **not** `display: none` or `visibility: hidden`, so the button stays in the tab order and screen readers still reach it.
- **How long until it returns.** 400 ms after the **last** counted scroll event (a debounce: each counted event restarts one `setTimeout`; when it fires `hidden_` becomes `false`). A page that keeps scrolling (a fling) keeps the button hidden until 400 ms after it stops. One timer, cleared on destroy.
- **Animation.** `opacity` and `transform` transition 0.2 s (`var(--ease-smooth)`). With `prefers-reduced-motion: reduce` the transition is `none`: the button still hides and returns, with no fade or slide.
- **Never hidden while it is open.** If its menu is open (`isExpanded_()` is true) a scroll does not hide it, and opening the menu (a tap on the button) shows it at once. (The open menu stays open when the page scrolls, as today.)
- **Never hidden while it has keyboard focus.** If anything inside the container matches `:focus-visible`, a scroll does not hide it. CSS safety net so there is no flash: `.hero-fab-container:has(:focus-visible)` forces `opacity: 1; transform: none; pointer-events: auto` even when `is-hidden` is set. A `focusin` on the container clears the timer and sets `hidden_` to `false` at once: a keyboard user who tabs to the hidden button sees it appear under the focus ring. A mouse or touch tap that leaves plain `:focus` on the button does not count (otherwise a button tapped once would never hide again on a phone).
- **Route change** (`NavigationEnd`, which the component already listens to): `hidden_` becomes `false` and the timer is cleared, so a new page never starts with a hidden button.
- Pages where the button is not drawn (`/welcome`, and the phone entity forms with `hide-on-phone`) are unchanged: no listener work is needed there, the component still adds its one listener but nothing is drawn.
- No new dictionary key; the button keeps its `aria-label` (`quick_actions` → "פעולות מהירות").

## Goals & Success Criteria

Goal: while a page (or a list, or a dialog's body) scrolls vertically, the round flame button is hidden and does not take taps; 400 ms after the last scroll it is back; it stays while its menu is open or while it has keyboard focus; the two shadow literals are replaced by tokens.
Source findings: see Source ([styleqa-main-2026-12-23-all.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\styleqa-main-2026-12-23-all.md)).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/components/hero-fab/hero-fab.component.spec.ts` passes. New cases (use `fakeAsync`, `flush()` before each case ends so no timer is left): (1) dispatching `scroll` on `document` adds the class `is-hidden` to `.hero-fab-container`, and the container's computed `pointer-events` is `none`; (2) 399 ms after the last scroll it is still hidden, 400 ms after it the class is gone; a second scroll at 300 ms restarts the 400 ms (still hidden at 600 ms, back at 700 ms); (3) a `scroll` dispatched on a `div` whose `scrollTop` did not change (sideways scroll) does not hide it, and one after setting `scrollTop = 40` on a scrollable `div` does; (4) a `scroll` dispatched on an element inside `.hero-fab-container` does not hide it; (5) with the menu open (`toggle()`), a scroll does not hide it; (6) a button that is hidden shows at once on `focusin`, and with the `.fab-main` focused after a `keydown` Tab (so `:focus-visible` matches) a scroll does not hide it; (7) a `NavigationEnd` while hidden shows it; (8) `.fab-main` stays focusable while hidden (`tabIndex` is not `-1`, the element is not `display: none` or `visibility: hidden`); (9) the computed `box-shadow` of `.fab-main` at rest is the resolved `--shadow-glow` value followed by the resolved `--shadow-card` value (read both tokens with `getComputedStyle(document.documentElement).getPropertyValue(...)`, normalise by setting them on a probe element's `box-shadow` and reading it back), so the stylesheet carries no colour literal of its own.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Menu library (`/menu-library`), phone width 360 px, signed in with several event menus · slowly drag the list up and down with your finger or mouse wheel · the round flame button fades out while the list moves and fades back about half a second after you let go; stop with a row's three-dot menu (⋮) at the left edge and the button over it, scroll a little · the button is gone while you scroll and you can press the ⋮ of that row.
- [human] Requests (`/requests`), phone width 375 px · scroll down the cards · the flame button hides while the page moves and returns after you stop; the date on each card is readable while you scroll.
- [human] Any list page, phone width 360 px · press the flame button once · the menu opens (a pill reading "בונה מתכונים" appears above the button, plus any page action) and scrolling the page does not hide the button; press it again to close, scroll · it hides again.
- [human] Any page, computer, keyboard only · scroll with the arrow keys, then press Tab until the focus ring lands on the round flame button · the button is visible with its focus ring; press Space or Enter · its menu opens.
- [human] Any page, with the system setting "reduce motion" on · scroll · the button disappears and returns with no fade or slide.

Re-checked by (Phase 3, run by the loop, not the builder): the loop's Style QA static layer for S2-feef0e66 and S2-93983ed8 (`node scripts/styleqa/run.mjs --layers=static`), and the visual review of menu-library and requests for V6-e6ebdcd9 and V6-17e459b2 (see the caveat above: a rest screenshot can still show the button over a row; the Human's decision stands).

## Execution Mode
- Parallel: yes — shares no file with 992 or 993. Plan 970 (merged) did the top bar and its tap areas; this plan does not touch `app-header`.
- Concurrent plans: 992, 993.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/components/hero-fab/hero-fab.component.ts
src/app/core/components/hero-fab/hero-fab.component.html
src/app/core/components/hero-fab/hero-fab.component.scss
src/app/core/components/hero-fab/hero-fab.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is one shell component (its class, template, stylesheet and spec); no server route, schema, permission, tenancy rule or AI call is touched.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the behaviour lives inside `app-hero-fab` (no other component hides on scroll; `grep -ri "isScrolling\|hideOnScroll\|scrollIdle" src` finds nothing, so there is no family to join). It reuses the component's existing `isExpanded_` signal and `NavigationEnd` subscription. uses: `--ease-smooth`, `--shadow-glow`, `--shadow-card`, `--shadow-hover`, `$break-phone-max`.

- new: `.is-hidden` — a component-local state class on `.hero-fab-container` (not a `.c-*` engine; no shared hidden-while-scrolling class exists).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: the component's media queries keep using `$break-phone-max` from `../../styles/breakpoints`; the new rules are not width-dependent and type no width.
- hints-in-tooltips — exception — why: no hint is added or changed
- dropdown-opens-down — exception — why: no dropdown is changed; the quick-actions menu opens upward as today
- unsaved-changes-on-leave — exception — why: no form is added or changed
- empty-state-on-list — exception — why: no list or empty state is touched
- unit-dropdown-add — exception — why: no unit dropdown is touched
- app-list-container — exception — why: no list page is touched
- row-action-icons — exception — why: no list row action is touched
- house-keyboard-focus — applies — how: the hidden button stays in the tab order and shows at once on focus; a button with keyboard focus never hides (Done-when cases 6 and 8 and the keyboard card)
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-tooltip — exception — why: no hint or tooltip is touched
- house-scroll — exception — why: the plan only listens to scroll events; no scroll area is added or changed
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: no screen loads data differently

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef on a phone, I want the round flame button to get out of the way while I scroll a list so that I can reach a row's menu or read a card's date.
- As a keyboard user, I want the button to stay reachable and to appear when I tab to it.

## Functional Requirements

### Must Have (P0)
- [ ] `hero-fab.component.ts`: `protected readonly hidden_ = signal(false)`; a private `lastTop_ = new WeakMap<Element, number>()` and `timer_: ReturnType<typeof setTimeout> | null`; a constant `RETURN_DELAY_MS = 400`; in the constructor (browser only — `inject(DOCUMENT).defaultView`, no `window` global) one `scroll` listener with `{ capture: true, passive: true }` and a `focusin` handler bound in the template; `destroyRef.onDestroy` removes the listener and clears the timer. The handler applies the rules of "The exact scroll behaviour" above; the existing `setRoute` (called on every `NavigationEnd`) also calls `this.show_()` (sets `hidden_` false, clears the timer).
- [ ] `hero-fab.component.html`: `[class.is-hidden]="hidden_()"` and `(focusin)="onFocusIn()"` on `.hero-fab-container`; nothing else changes (no `aria-hidden`, no `inert`).
- [ ] `hero-fab.component.scss`: `.hero-fab-container` gets `transition: opacity 0.2s var(--ease-smooth), transform 0.2s var(--ease-smooth)`; `.hero-fab-container.is-hidden { opacity: 0; transform: translateY(0.75rem) scale(0.8); pointer-events: none }`; `.hero-fab-container:has(:focus-visible) { opacity: 1; transform: none; pointer-events: auto }` (after the rule above, same specificity or higher); `@media (prefers-reduced-motion: reduce) { .hero-fab-container { transition: none } }`; `.fab-main` `box-shadow` becomes `var(--shadow-glow), var(--shadow-card)` and the hover `box-shadow` `var(--shadow-glow), var(--shadow-hover)` (S2-feef0e66, S2-93983ed8). Check that `transform` on the container does not move the fixed container's own containing block for the open menu (`.fab-actions` is inside it; a transform makes the container a containing block for fixed descendants, and it has none).
- [ ] `hero-fab.component.spec.ts`: the nine cases of the first Done-when line, added to the existing spec (keep its cases; its `create(url)` helper and providers are reused).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — the flame button is the app shell's floating button (`<app-hero-fab />` in `src/app/appRoot/`), it belongs to no page recipe; only its behaviour changes.
- Behaviour: scroll — see "The exact scroll behaviour" above.
- RTL: no physical properties are added; `translateY` is vertical.
- No dictionary key is added.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Read before touching — `hero-fab.component.ts/.html/.scss`, the `/** */` doc of `HeroFabService`, and how `<app-hero-fab />` is mounted in `src/app/appRoot/*.html`; confirm in the browser or by reading that the page scrolls on the document (the `.app-content` block does not scroll itself except `[aria-busy='true']`, which is `overflow: clip`) and that list bodies are `.c-scroll-area` blocks, so the one capture listener covers both — no file
- [x] A2: Add the hide-while-scrolling state — `hidden_`, `lastTop_`, `timer_`, `RETURN_DELAY_MS`, the capture listener (target is `Document`, or an `Element` outside `.hero-fab-container` whose `scrollTop` changed), the debounce, the "not while `isExpanded_()` or `:focus-visible` inside the container" guards, `onFocusIn()`, `show_()` also from `setRoute`, and the clean-up in `onDestroy` — `src/app/core/components/hero-fab/hero-fab.component.ts`
- [x] A3: Bind it in the template — `[class.is-hidden]="hidden_()"` and `(focusin)="onFocusIn()"` on the container `div` — `src/app/core/components/hero-fab/hero-fab.component.html`
- [x] A4: Style it — the transition, `.is-hidden`, the `:has(:focus-visible)` override, the reduced-motion block, and the two shadow tokens — `src/app/core/components/hero-fab/hero-fab.component.scss`
- [x] A5: Cover it with specs — the nine cases of the Done-when line — `src/app/core/components/hero-fab/hero-fab.component.spec.ts`
- [x] A6: Run the static layer and read the result — `node scripts/styleqa/run.mjs --layers=static --pages=dashboard`; write in Execution Notes whether S2-feef0e66 and S2-93983ed8 are gone — no file

## Technical Considerations
- Dependencies: `app-hero-fab` is on every page except `/welcome`; page-specific actions come from `HeroFabService` (`setPageActions`), which is not changed. Pages that scroll inside their own block (`.c-scroll-area`, list bodies, the menu builder's pane) are covered by the capture listener.
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Performance: the listener is passive and does O(1) work per event (a `WeakMap` lookup and a timer restart); the signal is set only when its value changes (`if (!this.hidden_()) this.hidden_.set(true)`), so scrolling causes no change detection after the first event.
- Project checks: log-query Done-when item present; signals only (`signal()`, trailing underscore for private state); `inject()` for DI; logical properties and tokens only; single quotes, no semicolons, no `any` in `.ts`.

## Out of Scope
- The top bar `app-header` and its tap areas, fonts and pills (plan 970, merged; the G5/T2 findings are gone), and the two `/welcome` 600 px P1 readings (plan 993).
- Moving the button, resizing it, or giving pages an offset around it.
- The quick-actions menu items, their order or labels.
- The sideways scroll rails (`app-scroll-rail`, plan 992).

## Critical Questions
- Q: Which scroll container hides the button? A: decided by the Human/Planner: any vertical scroll — the page, a list body or a dialog body — through one capture listener on `window`; a sideways rail scroll does not count.
- Q: How long until it comes back? A: decided by Planner (recommended): 400 ms after the last scroll event.
- Q: Does a tap on the button (plain focus) keep it from hiding? A: decided by Planner (recommended): no — only an open menu or keyboard focus (`:focus-visible`) does; otherwise a once-tapped button on a phone would never hide again.

## Execution Notes
- behaviour: the button hides on any counted vertical scroll and returns 400 ms after the last one.
- behaviour: a hidden button is invisible and ignores pointer taps but stays in the tab order, and shows at once when focused.
- behaviour: a rest screenshot can still show the button over a row (V6-e6ebdcd9); accepted by the Human's decision of 2026-12-23.
- size: 4 files.
- Plan 979 (closed) had accepted the same V6 readings as "by design" (the fixed lane `--fab-lane` above the tab bar) and left "hide it while scrolling" to the Human; the Human chose it on 2026-12-23, so this plan changes that, and the lane stays as it is.
- Overlap: no open plan touches `app-hero-fab`; plan 821 (merged) made closed actions `visibility: hidden` and plan 970 (merged) did the top bar; neither is undone.
- cause note: Caused-by unknown — found by Style QA, not by a card; the button has covered content since it was fixed to the corner.
- A1: read — `app.component.scss` gives `.app-content` `overflow: clip` only when `aria-busy`; the page scrolls on the document, so the one capture listener covers it and `.c-scroll-area` bodies.
- evidence: `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/components/hero-fab/hero-fab.component.spec.ts` → exit 0, 21 of 21 SUCCESS.
- A6: `node scripts/styleqa/run.mjs --layers=static --pages=dashboard` → exit 0; 252 stylesheets read; no `hero-fab` entry in the report, so S2-feef0e66 and S2-93983ed8 are gone.
- [ui]: the plan has no [ui] item; the five [human] cards are not run.
