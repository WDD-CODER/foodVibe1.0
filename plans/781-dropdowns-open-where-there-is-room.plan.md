# Plan 781 — Dropdown lists open straight down and the page makes room; small menus never cut off

Status: draft
Depends-on: none
Track: code
Snapshot: 3cbd51f57858f26dd1daac6e7a6e98b29a6b54b7

## Problem Statement
The app-wide audit of 2026-11-30 (wave 1, "shared fixes first", Human) found two kinds of floating box that end up
cut off by the screen.

**Dropdown lists.** The four shared pickers (`app-custom-select`, `app-custom-multi-select`, `app-search-combobox`,
the deprecated `app-chip-search-dropdown`) show their list through the building block `app-scrollable-dropdown`
(engine `.c-dropdown`, `src/styles.scss:843`: `position: absolute; top: calc(100% + 0.25rem); inset-inline: 0`). The
list already opens straight down under its field, as wide as the field — but when the field is near the bottom of
the screen or of a popup, the list runs off the bottom and nothing brings it into view. Two lists of the menu editor
open the same way (the design switcher's panel, `menu-design-switcher.component.scss:17`, and the event-type chip's
list, `menu-intelligence/_paper-ui.scss:251`).

The Human, 2026-11-30, on how a list must behave: "if the list is placed down in the page, it should scroll the page a
little bit down and allow the user to see the list. I don't want to see lists opening up to the right or to the
left." So a list never flips above its field and never moves sideways: the nearest scroll area (the page, or the
popup's scrolling body) scrolls down just enough that the whole list shows.

**Small menus.** The row menu (`app-row-actions-menu`, every list page's ⋮) does its own placement maths
(`placeNextTo`, `row-actions-menu.component.ts:116`) instead of the shared `placeInViewport`, does not re-place when the
page scrolls, and when Escape closes it the keyboard focus is lost instead of going back to the ⋮ (`close()`, `:78`).
The cook view's export menu (`cook-view.page.scss:488`) is hand-placed under its button with fixed CSS. These are
small popovers: the `anchored-popup` default (on since 2026-11-22) applies to them — beside their button, above or
below on the side with room, never cut off — and `house-keyboard-focus` (on since 2026-11-30) asks Escape to return
the focus to what opened it.

## Goals & Success Criteria
**Primary:** every dropdown list opens straight down under its field, the same width as the field, and the page or
popup scrolls just enough to show all of it; the row menu and the cook view's export menu are placed by the shared
`placeInViewport` and never cut off; Escape on the row menu puts the focus back on the ⋮.

- [auto] `pnpm run build` exits 0.
- [auto] `pnpm run test:ci` ends with `0 FAILED`; it includes the new tests of A1 (edge alignment), A2 (a list near
  the bottom scrolls its container just enough; a container already at its end caps the list's height instead),
  A3 (the dropdown calls it on open and keeps its `top: 100%` place) and A4 (Escape returns the focus to the ⋮; the
  menu re-places on scroll).
- [auto] `node scripts/reuse-lint.mjs --check-registry` exits 0.
- [auto] `node scripts/kit-checks.mjs` exits 0 (no debt kind rises).
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] 781-1: `/inventory/add` at a 390 × 560 window, the page scrolled so the base-unit field sits within 60 px of the
  window's bottom; open the base-unit dropdown — the spec asserts the list's top is below the field's bottom, its left
  and right edges equal the field's (± 1 px), its bottom is ≤ 560, and the page's scroll position grew; it saves a
  screenshot.
- [human] any form with a dropdown on a field near the bottom of the screen · open the dropdown · the page scrolls down a little and the whole list shows right under the field, as wide as the field; nothing opens above the field or to its side
- [human] The same, concretely: the base unit on the product form, and a unit on the last ingredient row of the
  recipe builder.
- [human] The same inside a popup: on the recipe builder, open the missing-prices box (the cost chip) and open its
  "link a product" picker · the box scrolls down a little and the whole list shows under the field.
- [human] any page with a small floating box · open it on a row near the top and on a row near the bottom of the screen · it is as wide as its text, sits right above or below the row, and is never cut off
- [human] The same, concretely: the product list's ⋮ on the first and on the last row, and the cook view's export
  menu with its button near the bottom on a phone width — each opens fully on screen.
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it
- [human] The same, concretely: Tab to a product row's ⋮, press Enter, press Escape — the ring is back on the ⋮.

## Execution Mode
- Parallel: yes — wave 1 runs with plans 779, 780 and 782.
- Concurrent plans: 779, 780, 782 (wave 1). No shared files with them (they touch the data services, the modal
  frame and the return helper).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/viewport-placement.util.ts
src/app/core/utils/viewport-placement.util.spec.ts
src/app/shared/scrollable-dropdown/**
src/app/shared/scrollable-dropdown/scrollable-dropdown.component.spec.ts
src/app/shared/row-actions-menu/**
src/app/pages/menu-intelligence/components/menu-design-switcher/**
src/app/pages/menu-intelligence/menu-intelligence.page.ts
src/app/pages/menu-intelligence/menu-intelligence.page.html
src/app/pages/cook-view/cook-view.page.html
src/app/pages/cook-view/cook-view.page.ts
src/app/pages/cook-view/cook-view.page.scss
e2e/ui/781-*.spec.ts
docs/brain/component-families.md
docs/brain/inventory.md
src/app/shared/breadcrumbs.md
src/app/core/breadcrumbs.md
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — browser-only placement of floating boxes; no data, ownership, tenancy, schema, taxonomy or AI
  path is touched.

## Reuse Check

- revealBelow in src/app/core/utils/viewport-placement.util.ts — family: helpers — rung: 3 — why: extends the placement util with the one "scroll the nearest scroll area until the list shows" step that every dropdown list and the two menu-editor lists share
- followAnchor in src/app/core/utils/viewport-placement.util.ts — family: helpers — rung: 3 — why: one measure-place-follow loop on placeInViewport for the row menu and the cook-view menu instead of each repeating supplier-picker's code
- align option on placeInViewport — family: helpers — rung: 3 — why: the row menu and the cook-view menu line up with an edge of their button; the default stays centre, so every current caller is unchanged

## Adopt Check
- none — why: no rung-4 piece and no package.json change; the placement util already exists.

## Defaults

- anchored-popup — applies — how: placeInViewport in src/app/core/utils/viewport-placement.util.ts, through the new followAnchor, for the row menu and the cook-view export menu (small popovers); dropdown lists follow the Human's 2026-11-30 list rule instead (see UI/UX Notes)
- dropdown-opens-down — applies — how: revealBelow in src/app/core/utils/viewport-placement.util.ts, called by app-scrollable-dropdown (src/app/shared/scrollable-dropdown/) when its list opens
- house-keyboard-focus — applies — how: app-row-actions-menu closes on Escape and returns the focus to its ⋮ or anchor; the four pickers keep their own Escape handling (custom-select already refocuses its field)
- one-breakpoint-set — applies — how: the shared breakpoint names at the top of src/styles.scss ($break-phone-max, $break-tablet-max), used in every @media; this plan adds no new @media width
- house-column-carousel — exception — why: no list's columns change; only the row menu's placement moves
- row-action-icons — exception — why: the row menu's buttons and icons are not changed, only where the menu opens
- app-list-container — exception — why: no list page's frame or rows change, only where floating boxes open
- empty-state-on-list — exception — why: no list's contents or empty state change
- unsaved-changes-on-leave — exception — why: no form's fields, saving or leaving change; only where pickers' lists show
- confirm-destructive-action — exception — why: the row menu's delete still goes through its host's existing confirm; nothing deletes here
- loading-and-error-states — exception — why: no screen's data loading changes (plan 779 owns that)
- unit-dropdown-add — exception — why: the unit dropdowns' options, including the add-unit row, are untouched; only how their list is brought into view changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want a dropdown on the last line of a form to show its whole list under the field, with the page
  scrolling a little for it, so that I can see and pick every option where I expect it.
- As a chef, I want the ⋮ menu of a row near the screen's edge to stay fully on screen so that I can reach edit and
  delete.
- As a chef using the keyboard, I want Escape to put me back on the ⋮ I opened so that I don't lose my place.

## Functional Requirements

### Must Have (P0)
- [ ] A dropdown list (the four shared pickers, the design switcher's panel, the event-type chip's list) always opens
      straight down under its field, with the field's width and alignment; it never flips above and never moves
      sideways.
- [ ] When the list does not fit below, the nearest scroll area (a scrolling popup body, else the page) scrolls down
      by just the missing amount plus the 8 px margin, so the whole list shows.
- [ ] When no scroll area can make enough room (it is already at its end, or nothing scrolls), the list's height is
      capped to the room left (never below 80 px) and the list scrolls inside itself.
- [ ] Inline lists (`listPosition="inline"` on search-combobox) get the same scroll-into-view; they stay in the page
      flow as today.
- [ ] The row menu is placed by `placeInViewport` (above its row when there is room, else below — today's order),
      lined up with the ⋮'s inline-start edge, re-placed on scroll and resize.
- [ ] Escape on an open row menu closes it and puts the focus back on the ⋮ (or on the host's anchor).
- [ ] The cook view's export menu opens through `followAnchor` (below its button when there is room, else above,
      lined up with the button's inline-end edge, never cut off).

### Should Have (P1)
- [ ] Clicks, keyboard selection (arrows, Enter) and click-outside close of the four pickers behave exactly as today.
- [ ] Opening a list whose whole box already shows scrolls nothing.

## UI/UX Notes
- Page recipe: none — no page frame changes; only floating boxes move.
- **Two rules, on purpose.** Dropdown lists follow the Human's list rule of 2026-11-30 (straight down, the page makes
  room). The `anchored-popup` default ("above or below, on the side with room") still applies to small popovers and
  menus: the row menu, the cook-view export menu, tooltips, the supplier picker, the nutrition and cost boxes.
- Hebrew RTL: `align: 'start'` means the anchor's right edge in RTL; the util reads the anchor's computed `direction`.
  Menu coordinates are viewport pixels set as `top`/`left` on a fixed top-layer box (the pattern supplier-picker and
  the row menu already use); every other CSS change uses logical properties.
- The scroll is smooth when the user has not asked for reduced motion (`prefers-reduced-motion`), instant otherwise.
- No new dictionary keys.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Line a box up with an edge of its button — add `align?: 'center' | 'start' | 'end'` and `dir?: 'ltr' | 'rtl'`
  to `PlacementInput`; `'start'` puts the panel's inline-start edge on the anchor's inline-start edge (right edge in
  RTL), `'end'` the other edge, then the existing clamp applies; default `'center'` keeps every current caller
  identical. Tests for start and end in both directions and for the clamp — `src/app/core/utils/viewport-placement.util.ts`,
  `src/app/core/utils/viewport-placement.util.spec.ts`.
- [x] A2: Scroll until the list shows — add `revealBelow(panel: HTMLElement, list?: HTMLElement): void` to the same
  file. It measures the panel's bottom; finds the nearest ancestor whose computed `overflow-y` is `auto` or `scroll`
  and whose `scrollHeight > clientHeight`, else `document.scrollingElement`; takes that area's visible bottom (its
  box's bottom, never past the window's height); when the panel's bottom + `PLACEMENT_MARGIN_PX` is lower, it scrolls
  the area by the missing amount, at most what the area can still scroll; when that is not enough, it sets
  `max-block-size` on `list` (default: the panel) to the room left, never below `PLACEMENT_MIN_HEIGHT_PX`. Smooth
  scroll unless `prefers-reduced-motion: reduce`. Also add `followAnchor(anchor, panel, opts: { prefer?; align? }):
  () => void`: measures, calls `placeInViewport`, writes `top`, `left` and `max-block-size` on the panel, re-places on
  `scroll` (capture) and `resize`, and returns a function that removes the listeners. Tests: a list 100 px below a
  scrolling container's visible bottom scrolls it 108 px; a container at its end caps the list; a list that shows
  scrolls nothing — `src/app/core/utils/viewport-placement.util.ts`, `src/app/core/utils/viewport-placement.util.spec.ts`.
- [x] A3: Every dropdown list uses it — `app-scrollable-dropdown`: after its first render, call
  `revealBelow(<the .c-dropdown element>, <the .c-dropdown__list element>)`; keep the engine's `top: 100%`,
  `inset-inline: 0` place untouched (no popover, no flip, no side shift); when `revealBelow` caps the list, the cap
  wins over the `maxHeight` input only when it is smaller. New spec `src/app/shared/scrollable-dropdown/scrollable-dropdown.component.spec.ts`: inside a
  short scrolling container with the field at its bottom, opening scrolls the container and the list's left and right
  edges equal the field's; inline mode (search-combobox `listPosition="inline"`) also scrolls into view — `src/app/shared/scrollable-dropdown/**`.
- [x] A4: The menu editor's two lists use it — on open, call `revealBelow` for the design switcher's
  `.design-switcher__panel` (`src/app/pages/menu-intelligence/components/menu-design-switcher/**`) and for the
  event-type chip's `.event-type-dropdown` (a `#eventTypePanel` ref in `menu-intelligence.page.html`, a `viewChild`
  and `afterNextRender` in `menu-intelligence.page.ts`); their CSS place (`position: absolute` under the button) stays.
- [x] A5: The row menu uses the shared placement and gives the focus back — `row-actions-menu.component.ts`: replace
  `placeNextTo`'s maths with `placeInViewport({ …, prefer: 'above', align: 'start', dir })` keeping `minHeight`;
  re-place on scroll and resize while open (through `followAnchor`, stopped in `close()`); `onEscape()` closes and
  then focuses the anchor (saved before `close()` clears `anchor_`) when it is focusable; a close by an action click
  or a click outside does not move the focus. Update the existing spec's placement assertions; add one for Escape →
  focus on the ⋮ and one for re-place on scroll — `src/app/shared/row-actions-menu/**`.
- [x] A6: The cook view's export menu opens with room — `.cv-menu` gets `popover="manual"`, is placed by
  `followAnchor(trigger, menu, { prefer: 'below', align: 'end' })` on open and stopped on close; remove its
  `position: absolute` and `inset-*` lines, keep its look and its `.cv-menu-scrim` — `cook-view.page.html`,
  `cook-view.page.ts`, `cook-view.page.scss`.
- [x] A7: The [ui] check and the registry — write `e2e/ui/781-1.spec.ts` (the 781-1 card above, signs in with
  `signInQa`); add `revealBelow`, `followAnchor` and the `align` option to the helpers family, and a "lists open
  straight down; `app-scrollable-dropdown` reveals itself with `revealBelow`" line to the search-combobox family in
  `docs/brain/component-families.md`; regenerate `docs/brain/inventory.md` if the registry script does; run
  `node scripts/reuse-lint.mjs --check-registry` — `e2e/ui/781-1.spec.ts`, `docs/brain/component-families.md`,
  `docs/brain/inventory.md`.

## Technical Considerations
- Dependencies: the four pickers (`custom-select`, `custom-multi-select`, `search-combobox`, `chip-search-dropdown`)
  are not edited — they get the change through `app-scrollable-dropdown`. Their click-outside and keyboard handling
  are untouched.
- A list stays an absolute child of its field, so inside a scrolling popup body it is part of that body's scroll
  area: scrolling the body reveals it. The `::ng-deep … position: static` overrides in `search-combobox` (inline mode)
  and `partial-cost-badge` keep working and are not touched.
- A parent with `overflow: hidden` that does not scroll (not `auto`/`scroll`) still clips a list; the audit found no
  such picker today. If the [human] checks find one, it is a follow-up, not a reason to flip the list.
- Existing callers of `placeInViewport` (tooltip, supplier-picker, nutrition-badge, partial-cost-badge,
  stock-count) keep the default `align: 'center'` — no change for them.
- New files needed: `src/app/shared/scrollable-dropdown/scrollable-dropdown.component.spec.ts`, `e2e/ui/781-1.spec.ts`.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query Done-when included; Reuse Check filled; no hotspot edit; RTL / logical properties noted;
  no new translation keys; `[ui]` card is `e2e/ui/781-1.spec.ts` with `signInQa`.

## Out of Scope
- The header's phone profile menu (`header.component.scss:511`) and the notification bell's panel
  (`notification-bell.component.scss:67`): both also need Escape, outside-click and focus-return work in
  `core/components`; they go to the keyboard-focus wave with the other hand-made popups.
- The recipe header's "not convertible" notice (`recipe-header.component.html:229`): it is a hint and becomes the
  shared tooltip (`[appTooltip]` with a template) in the tooltip wave.
- Any change to how the four pickers filter, select, add an option or handle the keyboard.
- Replacing the deprecated `chip-search-dropdown` (ADR 0025).
- Writing the `dropdown-opens-down` entry into `_shared/product-defaults.md` (its own PR).

## Critical Questions
- Q: Make the list rule a product default `dropdown-opens-down`? A: yes — turned on by the Human 2026-11-30 (the
  contract entry lands in its own PR).
- Q: Run order against drafts 716, 717, 770, 776 that share files? A: wave 1 (779–783) first; those rebase after
  (Human 2026-11-30).

## Execution Notes
- order: wave 1 (779–783) runs before plans 716, 717, 770 and 776, which share cook-view and menu-intelligence files
  and rebase after (Human 2026-11-30).
- review: the Human approved wave 1 with all recommendations (2026-11-30); dropdown-opens-down turned on.
- decision: behaviour: when no scroll area can make room for a list (a fixed popup already at its end, or nothing
  scrolls), the list's height is capped to the room left (at least 80 px) and it scrolls inside itself — the Human
  asked for scrolling the page; this is the fallback when scrolling cannot help. Reverse: let the list run off.
- decision: behaviour: the scroll is smooth unless the user asked for reduced motion. Reverse: always instant.
- decision: behaviour: on a phone the page's visible bottom is the top of the fixed bottom tab bar (`--bottom-bar-h`),
  so a revealed list is not left under the bar. Reverse: drop `bottomBarHeight()` in `viewport-placement.util.ts`.
- decision: behaviour: a list that is the last thing in its scroll area ends flush with the area's bottom and is not
  capped over the missing 8 px margin. Reverse: cap whenever any of the margin is missing.
- decision: behaviour: a list is brought into view once, when it opens (two frames after its first render, so a popup
  that re-places itself has settled); rows that arrive later (a server search) do not scroll again. Reverse: observe
  the list's size and call `revealBelow` again.
- decision: behaviour: the row menu now keeps `placeInViewport`'s 8 px gap from its row (it was 4 px). Reverse: add a
  gap option to `placeInViewport`.
- evidence: `pnpm run build` → exit 0.
- evidence: `pnpm run lint` → exit 0 (0 errors, 71 warnings).
- evidence: `pnpm run test:ci` → exit 0, `TOTAL: 3351 SUCCESS` (new: align in both directions and the clamp;
  `revealBelow` 108 px / end cap / nothing; the dropdown's edges, scroll and inline mode; the row menu's Escape focus
  and re-place on scroll; the cook view's export menu inside the window).
- evidence: `node scripts/reuse-lint.mjs --check-registry` → exit 0, `REUSE: registry ok`; `node scripts/inventory.mjs`
  changed nothing.
- evidence: `node scripts/kit-checks.mjs` → exit 0; with `--base origin/orch/cleanup-w1 --plan <this plan>` →
  `KIT_CHECKS: ok (6 checks)`; `node scripts/scope-check.mjs --diff=origin/orch/cleanup-w1` → `SCOPE: ok`.
- evidence: `node scripts/log-query.mjs --since=plan-start --level=error` → exit 0, `SKIP: no database configured`.
- ui: `e2e/ui/781-1.spec.ts` written, not run (no running app or QA login in the builder's folder).
- drift: `scope-check --drift` named `cf4d63d6` (inventory refresh) — ok, no symbol this plan names changed.
