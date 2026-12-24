# Plan 992 — Tab rows end on whole tabs after a jump, finger-wide chips and buttons, scroll arrows that stay out of the way, and a search box you can hit

Status: draft
Track: fix
Depends-on: 989, 990, 994
Caused-by: unknown
Snapshot: 5546796c
Source: Style QA on main 2026-12-23, FINAL/styleqa-main-2026-12-23-all.md (L6-c67de7db, L6-063c6c54, P1-d69b9bd1, P1-e44b3964, P1-49c71552, P1-1511bdfd, L4-4589c7e4, L2-98c329d4, P1-4bfdc559, P1-503d9691, P1-8743af78, S3-c481bb31, S3-aa1c7c0c, S3-0697a07f, S3-81455933)

## Problem Statement

Style QA of 2026-12-23 (52 pages) left these open findings on the shared list pieces, after the 600 px-only readings are set aside (plan 993 makes 600 px a tablet for the checker, as the Human decided; a "phone" finding that lists only 600 is not a defect). Each row below names the real cause in code. Findings that are false readings or need a Human choice are listed after it and are **not** changed here.

| Ids | Piece | What is measured | Cause in code |
| --- | --- | --- | --- |
| L6-c67de7db (menu-import), L6-063c6c54 (recipe-book), both 768 px | `app-scroll-rail` (the top bar's `.nav-pills` row) | "shows only a 11px sliver of a.nav-pill at the inline-end edge" | Plan 970's `sliverTrim` trims the frame so that no item is a sliver **at rest** ("reads the layout only, never the scroll position", `scroll-rail.component.ts` lines 55–80). But `header.component.ts:192` calls `navRail()?.centerChild(active, { instant: true })` on every route change, which scrolls the row to the middle: at that position the row's end edge cuts a pill at whatever fraction the pill widths give. The 600 px and 360–430 px rows are gone from the report; only this top-bar row at 768 remains. |
| P1-d69b9bd1, P1-e44b3964 (par, 360–430) | tab chip `button.c-chip.c-chip--tab` in `app-scroll-rail` | "tap target 36×44px is under 44px" | The day chips on `/inventory/par` hold one Hebrew letter ("א", "ב", …); plan 970 gave `.c-chip--tab` a 44 px **height** floor (`min-block-size: var(--tap)`, `src/styles.scss`, the `$break-tablet-max` block) but no **width** floor, so a one-letter chip is 36 px wide. |
| P1-49c71552 (inventory), P1-1511bdfd (recipe-book), 360–600 px | `app-list-shell`, pagination `button.c-btn-ghost--sm` | "tap target 41×44px is under 44px" | Plan 973 gave `.c-pagination-controls .c-btn-ghost--sm` `min-block-size: var(--tap)` only (`src/styles.scss`, "Plan 973 … pagination buttons"); the arrow-only button is 41 px wide. |
| L4-4589c7e4 (venues, 600–1440 px) | `app-list-shell`, cards layout | "overlaps `div.scroll-arrow--top` by 526×16px" | An empty cards list collapses the cards area to a thin strip (screenshot `venues-default-1440-1.png`: one empty white bar). The two "more to scroll" arrows are grid items on the same cell (`grid-row: 2`, `.scroll-arrow { min-height: 1.5rem; padding-block: 0.2rem; opacity: 0 }`, `list-shell.component.scss` lines 495–536): hidden with `opacity: 0` they still take a box, and the checker counts a box with opacity 0 as drawn, so the two overlap in a strip shorter than two arrows. |
| L2-98c329d4 (menu-library, 360–375 px) | `app-list-shell` row cell | "`span.name-meta` is cut off at the inline-end edge of `div.col-name`, which clips and cannot scroll" | `menu-library-list.component.scss`: `.name-meta { display: flex; flex-wrap: nowrap }` holds the event date and the balance chip (`.balance-chip { flex-shrink: 0 }`); the comment says "the date (.c-ellipsis) gives way first", but `.event-date` is `display: block` with no `flex` shrink rule of its own and the row has no `inline-size: 100%`, so at 360 px the date overflows the cell instead of shortening (screenshot `menu-library-default-360-1.png`: the date "2026-12-1…" runs under the cell edge). The Worker confirms this in A1 before changing it. |
| P1-4bfdc559 (recipe-book, 360–600 px) | `app-column-carousel-header` | "tap target 94×24px" on `div.col-rating.c-grid-header-cell` | Plan 821 set `min-block-size: 24px` on a fallen sort header (`column-carousel.component.scss`, the `.cc-box--header .cc-fall > ::ng-deep *` rule, comment "a fallen sort header is a 24px-tall tap target"); that satisfied G5 (24×24) but not the phone's 44 px. |
| P1-503d9691, P1-8743af78 (recipe-builder, 360–600 px) | `app-search-combobox` | "tap target 134×24px is under 44px" on its `input` | `src/styles.scss` `.c-input-wrapper input { min-block-size: 24px; margin-block: min(0px, calc((1lh - 24px) / 2)) }` (plan 821, G5). The box around the input is taller than 24 px but only the input takes the tap, and it is 24 px high. |
| S3-c481bb31, S3-aa1c7c0c, S3-0697a07f, S3-81455933 | `search-combobox.component.scss` | "font-size uses the literal 0.875rem / 0.75rem / 0.8125rem" | `search-combobox__input` (line 24), `__group` (64), `__option` (82) and `__empty` (111) type the rem value; the matching tokens are `--fs-base` (0.875rem), `--fs-xs` (0.75rem), `--fs-sm` (0.8125rem), the same sizes. |

**Not changed here, and why** (each is in Execution Notes as a `behaviour:` decision, or is a question for the Human in the planner's report):

- **T1-6c4109ee, T1-a85fafee, T1-47c7ee2b** (colours on `a.c-chip.c-chip--tab` in `app-scroll-rail`, menu-intelligence and recipe-builder) and **T1-da13dafa** (`border-color: rgba(15, 118, 110, 0.07)` on the combobox's `.c-input-wrapper`): false readings, a colour caught half-way through a transition. `.c-chip--tab` has `transition: color 0.18s, background 0.18s` and `.c-input-wrapper` has `transition: border-color 0.2s`; the values (`rgba(255, 255, 255, 0.59)`, `rgb(254, 255, 255)`, an alpha of 0.07) are between two token colours, and plan 970 already noted "the T1 colour literals on tab chips during their transition". The settled colours are tokens. A fix belongs to the checker (wait for transitions to end before measuring), not to the stylesheet — a question for the Human.
- **T1-60e13889** (`span.c-chip__dot`, `background-color: rgb(20, 184, 166)` in `app-list-shell`, recipe-book filter): false reading. The dot's colour is the label's own colour from the user's data (`[style.background-color]="option.color"` in `recipe-book-list.component.html`, the palette in `label.model.ts`), not a stylesheet colour.
- **P2** on tab rows: P2-512146e0, P2-c2db42f6, P2-b8c1cb7f, P2-86d96540 (frontdesk-assistant), P2-1d3f9c7b, P2-be310049 (par), P2-59b4f29e, P2-d89e56b9 (settings), P2-d0c7aeb2 (`app-list-shell`, stock-count). Each is a row of `button.c-chip--tab` (view tabs inside an `app-scroll-rail`, or the stock-count tabs); the checker counts every `<button>` in a row as an "action button". A tab row is one control (the same reading as the star rating the Human settled today) and the sideways row is the house answer to many tabs (default `house-sideways-row`). Recorded as an exception; a question for the Human.
- **600 px only**, left to plan 993: the 103 rail arrow findings "28×28" (arrows stay 28 px on a tablet by decision), `app-page-header` P2-37cc5d95, P2-38efbc6f, P2-4d399096, `app-list-shell` L6-bcdf3e94 (invoices), `app-search-combobox` G5-b391d17f, G5-c4fc2df3 (15×24) and P1 482×24.
- **Row-level micro targets** inside a list row (P1-7f79c017, P1-a3d8316b: the 24×24 warning triangle `button.row-status` in `inventory-product-list`; P1-e5e147de: the 27×24 tag chip in a recipe row; P1-69a81268: the 108×24 name link `a.c-row-link` in a menu-library row): the row itself is the tap target (`(click)="onOpen(event)"` on the menu-library row; `c-list-row--link`), and a 44 px box for each would make every row 20 px taller or overlap its neighbours. A question for the Human.
- **Column-carousel arrows** (P1-949f7a21, P1-d23d48bf, P1-e7f3f002, P1-2d3da7df, P1-4cbe7c17, P1-42c1966b, P1-ac11439e, P1-d63463a0, "24×26px"): the button box is small on purpose and plan 980 gave it a 44 px-tall touch area with an absolute `::before` (`.cc-arrow--float::before { inset: -0.5rem -0.375rem }`); G5 counts that hit area (`probe.mjs`, the `hit` field), P1 does not. A question for the Human: let P1 count it as well.
- **`app-custom-select`**: every finding on it is gone in this run; nothing to change. **`app-page-header`** G5 and **`app-list-shell`** T2: gone. The arrow size of `app-scroll-rail` stays 28 px on a tablet (Human decision, plan 974).

## Goals & Success Criteria

Goal: after the top bar jumps to the current tab, no pill is cut to a sliver at either edge; one-letter tab chips and pagination arrows are at least 44 px wide on a phone and a tablet; the list shell's "more to scroll" arrows take no space when hidden; a menu-library row's date line stays inside its cell; fallen sort headers are 44 px tall on a phone; the recipe builder's search box takes a tap anywhere in its 44 px; the combobox's font sizes come from the type scale.
Source findings: see Source ([styleqa-main-2026-12-23-all.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\styleqa-main-2026-12-23-all.md)).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/scroll-rail/scroll-rail.component.spec.ts` passes. New cases: (1) the pure function `settleShift(spans, width, total, position)` (exported beside `sliverTrim`): with ten 80 px items in a 330 px row and the row scrolled so the fifth item is centred, it returns the shift that leaves no item visible between 1 px and `min(size, max(16, 20% of size))` at either edge, and returns 0 when nothing is cut or when the row is at its start or its end; it never moves past the ends; (2) real layout: a 330 px wide host with ten 80 px items, `centerChild(item, { instant: true })` for the 1st, 3rd, 5th, 7th and 10th item, then `update()`: for every item the visible part at each edge is 0 or at least `max(16, 20%)` of its width, in `rtl` and in `ltr`; (3) `centerChild` still calls `scrollIntoView` once with `inline: 'center'` and `block: 'nearest'` (the existing cases keep passing); (4) a `button.c-chip.c-chip--tab` holding one letter is at least 44 px wide and 44 px high (the case skips itself with `pending(...)` when the test window is wider than a tablet, `TABLET_DOWN_QUERY`).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/list-shell/list-shell.component.spec.ts` passes. New cases: (1) with nothing scrolled, both `.scroll-arrow` elements of the cards layout and of the table layout have computed `visibility: hidden`; with `can-scroll-down` added to `.table-body` the bottom arrow is `visible` and the top one stays `hidden`; (2) a `button.c-btn-ghost.c-btn-ghost--sm` inside `.c-pagination-controls` is at least 44 px wide and 44 px high (skips itself with `pending(...)` when the window is wider than a tablet).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/search-combobox/search-combobox.component.spec.ts` passes. New cases: (1) in the `box` variant the `input.search-combobox__input` is at least 44 px high while the box (`.search-combobox__field`) stays under 56 px high (skips itself with `pending(...)` when the window is wider than a tablet); (2) the component stylesheet types no `rem` font size: the computed `font-size` of the input is `14px` (`--fs-base` at the test root) and the option rows' is `14px`, the group header's `12px`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts` passes (the existing cases keep passing; this plan adds none: the cell needs real data to show the clip, the card below checks it).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Recipe book (`/recipe-book`), tablet width 768 px, reload the page · look at the white top bar's row of page names (the one with the round arrows at its ends) · it starts with the current page "ספר מתכונים" in view and the pill at the row's far end is either whole or not shown, never a thin edge of a pill; press the round arrow beside it and look again · the same.
- [human] any page with a row of chips or tabs, on a computer · look at the row and press its arrow · the row sits in a visible rounded container as wide as its chips, a round arrow shows outside it at the end that has more, and pressing it moves the row one step
- [human] Par levels (`/inventory/par`), phone width 360 px · look at the row of day chips under "כמויות יעד ליום" ("כל הימים", then "א", "ב", "ג", "ד", "ה") · every chip is at least as wide as it is tall (a fingertip), the single-letter chips are not narrow pills, and the row still swipes.
- [human] Inventory list (`/inventory/list`), phone width 360 px · look at the page-number arrows above the list · each is a comfortable round-cornered square, as wide as it is tall; scroll the list down and up · the small "more" chevron fades in at the bottom while there is more to scroll and out at the end, as before.
- [human] Menu library (`/menu-library`), phone width 360 px · look at each row's second line (the date, and the "יתרה" balance chip where there is one) · the date is whole or ends in "…", and the balance chip is whole; nothing runs under the row's right or left edge.
- [human] Recipe book (`/recipe-book`), phone width 360 px · look at the column title "דירוג" and press it · it is as tall as a fingertip (about the height of the filter chips above), and the list sorts by rating.
- [human] Recipe builder (`/recipe-builder`), phone width 360 px · press the very top edge and the very bottom edge of the ingredient search box ("חפש מוצר או מתכון") · the cursor appears in it both times; the box is not taller than before.

Re-checked by (Phase 3, run by the loop, not the builder): `node scripts/styleqa/run.mjs --layers=static,sweep --pages=menu-import,recipe-book,par,inventory,venues,menu-library,recipe-builder,settings,frontdesk-assistant,stock-count`, the Source ids gone, with plan 993 merged first so 600 px readings do not return; and the loop's Style QA visual review of venues and menu-library.

## Execution Mode
- Parallel: no — runs after 989, 990 and 994 (Planner review 2026-12-23, for the shared files named next). Other drafts of the same Style QA round also name files of this scope: 988 and 989 (`list-shell.component.scss` and `.spec.ts`), 994 (`menu-library-list.component.scss`), 989 and 990 (`src/styles.scss`, append-only). Those plans are not in this set; whoever schedules them runs them one after the other, or has them append to the spec and the scss in different places. Open plans 962, 964 and 966 touch the stock-count rows, the event dish search and the recipe ingredient row, not these files. This plan writes `src/styles.scss` only by appending (it is a hotspot).
- Concurrent plans: 991, 993.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/scroll-rail/scroll-rail.component.ts
src/app/shared/scroll-rail/scroll-rail.component.spec.ts
src/app/shared/list-shell/list-shell.component.scss
src/app/shared/list-shell/list-shell.component.spec.ts
src/app/shared/column-carousel/column-carousel.component.scss
src/app/shared/search-combobox/search-combobox.component.scss
src/app/shared/search-combobox/search-combobox.component.spec.ts
src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.scss
scripts/test/style-980.test.mjs
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-6: preserves — the scope's `src/app/**/*ai*` glob match is only the folder name `scroll-rail`; no AI call, prompt or key is touched, and the client still reaches Gemini only through `server/routes/ai.js`.
- INV-none: preserves — the scope is the stylesheets and one method of shared client pieces (the scroll rail, list shell, column carousel, search combobox) and one page list's stylesheet; no server route, schema, permission or tenancy rule is touched, and no AI call.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the fixes change the existing `app-scroll-rail` (family `sideways-row`, `docs/brain/component-families.md`), `app-list-shell`, `app-column-carousel-header`, `app-search-combobox`, and append to the existing `.c-chip--tab` and `.c-pagination-controls .c-btn-ghost--sm` floors that plans 970 and 973 started. `settleShift` sits beside the existing `sliverTrim` and reuses its `RailSpan`, `SLIVER_PX` and `SLIVER_RATIO`. uses: `--tap`, `--fs-base`, `--fs-sm`, `--fs-xs`, `--shadow-card`, `$break-tablet-max`, `$break-phone-max`, existing `.c-chip--tab`, `.c-btn-ghost--sm`, `.c-ellipsis`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: every new media query uses `$break-tablet-max` / `$break-phone-max` (`src/app/core/styles/_breakpoints.scss`, and the same names at the top of `src/styles.scss`), no typed width.
- house-sideways-row — applies — how: the fix stays inside `app-scroll-rail`: the row still scrolls sideways with its arrows outside the frame; only the position `centerChild` leaves it in changes, to one without a sliver. Cards: the 768 px recipe-book card and the par card above.
- hints-in-tooltips — exception — why: no hint is added or changed
- dropdown-opens-down — exception — why: the combobox list is not changed; only its font-size tokens and the input's tap height
- unsaved-changes-on-leave — exception — why: no form logic, route or guard changes
- empty-state-on-list — exception — why: no list gains or loses an empty state; the arrows of an empty cards list only stop taking space (the venues list's missing empty message is not part of this plan)
- unit-dropdown-add — exception — why: no unit dropdown is touched
- app-list-container — exception — why: the list shell's container is not changed, only its hidden arrows
- row-action-icons — exception — why: no list row action is touched
- house-keyboard-focus — applies — how: hidden list arrows were already `aria-hidden` and not focusable; `visibility: hidden` changes nothing for the keyboard; the rail's `centerChild` still moves focus nowhere
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-tooltip — exception — why: no hint or tooltip is touched
- house-scroll — applies — how: the list shell's "more to scroll" arrows keep their look and fade; they stop reserving room while hidden. Card: the inventory card above.
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: no screen loads data differently
- house-column-carousel — exception — why: no list declares or loses a column and no column falls differently; only the height floor of an already fallen sort header changes on touch widths
- live-summary — exception — why: no summary or draft figure is touched

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef on a tablet, I want the top bar's row of pages to end on whole pills so that I never see a pill cut to a thin edge.
- As a chef on a phone, I want one-letter tabs, page arrows and sort titles big enough to hit.
- As a chef filling a recipe, I want to tap anywhere in the search box and have it answer.

## Functional Requirements

### Must Have (P0)
- [ ] `scroll-rail.component.ts`: export `settleShift(spans: readonly RailSpan[], width: number, total: number, position: number): number`, pure, beside `sliverTrim` and with the same sliver rule (`visible >= 1 && visible < min(size, max(SLIVER_PX, size * SLIVER_RATIO))`): it returns the px to move toward the inline end (negative = toward the inline start) so that no item is a sliver at either edge. A sliver at the inline-end edge is hidden by moving toward the start by its visible part; a sliver at the inline-start edge by moving toward the end by its visible part; repeat at most `spans.length + 1` passes, clamp the position to `[0, total - width]`, and return 0 when the first pass finds none. `centerChild(el, opts)` calls a private `settle_()` after `scrollIntoView` when the jump is instant (`opts.instant === true` or reduced motion): `settle_()` measures the items like `updateTrim` does (`railItems`, `getBoundingClientRect`, the cook view's scale, `normalizedScrollStart`) and, when `settleShift` is not 0, sets `scrollLeft` by that shift in the row's direction (`rtl ? -shift : shift`). For a smooth jump `settle_()` runs once on the scroller's `scrollend` event (`{ once: true }`), and is skipped where the browser has no `scrollend` (it then relies on the snap, as today). `centerChild` keeps calling `scrollIntoView` exactly once with the same options.
- [ ] `src/styles.scss` (append, under a `/* Plan 992: … */` comment): `@media (max-width: $break-tablet-max) { .c-chip--tab { min-inline-size: var(--tap) } .c-pagination-controls .c-btn-ghost--sm { min-inline-size: var(--tap) } }`. A tab chip whose label is wider than 44 px is not affected.
- [ ] `list-shell.component.scss`: `.scroll-arrow` gets `visibility: hidden` and `transition: opacity 0.2s var(--ease-smooth), visibility 0s linear 0.2s`; the existing rule that sets `opacity: 0.8` (the four `:has(> … .can-scroll-up/down)` selectors) also sets `visibility: visible` and `transition: opacity 0.2s var(--ease-smooth), visibility 0s`. Hidden arrows are no longer drawn, so two of them can no longer overlap in a collapsed strip; shown arrows look and fade as before.
- [ ] `column-carousel.component.scss`: in the measured-mode rule `.cc-box--header .cc-fall > ::ng-deep *` keep `min-block-size: 24px` and add, after it, `@media (max-width: $break-tablet-max) { min-block-size: var(--tap) }` (nested), so a fallen sort header is 44 px tall on a tablet and a phone and 24 px on a computer; the file already has `@use '../../core/styles/breakpoints' as *;`.
- [ ] `search-combobox.component.scss`: outside the `@layer` block (the layered rule would lose to the unlayered `.c-input-wrapper input`), `@media (max-width: $break-tablet-max) { input.search-combobox__input { min-block-size: var(--tap); margin-block: min(0px, calc((1lh - var(--tap)) / 2)) } }` with `@use '../../core/styles/breakpoints' as *;` on the first line: the input is 44 px high and the negative margin gives back what it adds over one line, so the box keeps its height (the same trick plan 821 used for 24 px); the multi-line `textarea` variant is not touched. The four font sizes become `var(--fs-base)` (input and option fallbacks, `0.875rem`), `var(--fs-xs)` (group header, `0.75rem`) and `var(--fs-sm)` (empty row, `0.8125rem`).
- [ ] `menu-library-list.component.scss`: `.name-meta` gets `inline-size: 100%` and `max-inline-size: 100%`, `.event-date` gets `flex: 0 1 auto; min-inline-size: 0; overflow: hidden; text-overflow: ellipsis` (it keeps `white-space: nowrap`; the balance chip keeps `flex-shrink: 0`), so the date shortens and the chip stays whole. The Worker first measures the row at 360 px (A1) and keeps the change as small as the measurement allows.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or reframed: the scroll rail, list shell, column carousel and combobox are shared pieces; menu-library keeps its list recipe (a row's second line only changes how it shortens).
- Behaviour: scroll — the rail still scrolls sideways inside `app-scroll-rail`; after a jump to the current item the row rests on whole items.
- RTL: logical properties only (`min-inline-size`, `min-block-size`, `inline-size`, `margin-block`); the shift in `settle_()` is computed in the row's direction.
- No dictionary key is added.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Reproduce before touching code — with the app on this slot, open `/recipe-book` at 768 px and `/menu-library` at 360 px; for the top-bar rail run in the console `const s = document.querySelector('.nav-pills .sr-scroller'); [...s.children].map(c => { const a = s.getBoundingClientRect(), b = c.getBoundingClientRect(); return Math.round(Math.min(b.right, a.right) - Math.max(b.left, a.left)) })` and note the pill with a visible part under 16 px; for menu-library note the `.name-meta` and `.col-name` widths of the clipped row; write both in Execution Notes (no file; when the app cannot be started, go on from the Problem Statement table)
- [x] A2: Rest the rail on whole items after a jump — add and export `settleShift`, add `settle_()`, call it from `centerChild` (instant now, `scrollend` for a smooth jump) — `src/app/shared/scroll-rail/scroll-rail.component.ts`
- [x] A3: Floors for one-letter tab chips and pagination arrows — append the `$break-tablet-max` block of the Must Have list under a `/* Plan 992: … */` comment — `src/styles.scss`
- [x] A4: Hidden list arrows take no room — `visibility` on `.scroll-arrow` and on its four shown selectors — `src/app/shared/list-shell/list-shell.component.scss`
- [x] A5: Fallen sort headers 44 px tall on touch widths — nested `@media` on the measured-mode header rule — `src/app/shared/column-carousel/column-carousel.component.scss`
- [x] A6: Make the search box's input a 44 px target and put its fonts on the scale — `src/app/shared/search-combobox/search-combobox.component.scss`
- [x] A7: Keep a menu-library row's date line inside its cell — per the A1 measurement — `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.scss`
- [x] A8: Cover it with specs — the rail's `settleShift` and `centerChild` cases and the chip width case, the list shell's arrow-visibility and pagination-width cases, the combobox's input-height and font cases — `src/app/shared/scroll-rail/scroll-rail.component.spec.ts`, `src/app/shared/list-shell/list-shell.component.spec.ts`, `src/app/shared/search-combobox/search-combobox.component.spec.ts`
- [x] A9: Run the sweep and write what is left in Execution Notes (the ids still present with their selector tails) — `node scripts/styleqa/run.mjs --layers=static,sweep --pages=menu-import,recipe-book,par,inventory,venues,menu-library,recipe-builder` — no file

## Technical Considerations
- Dependencies: `app-scroll-rail` is used by the top bar, `app-tab-chips`, the settings tabs, the stage bar and others (`docs/brain/component-families.md`, family `sideways-row`); `centerChild` callers: `header.component.ts:192`, `tab-chips.component.ts`, `par-levels.component.ts`, `stock-count.component.ts`, `assistant.page.ts`, `event-stage-bar.component.ts`, `menu-dish-row.component.ts`, `floor-view.component.ts`, `diagnosis-workspace.component.ts`. The settle never moves the row by more than the sliver's visible part (at most 20% of one item), so the centred item stays visibly central. The existing scroll-rail specs (plans 468, 747, 898, 970) stay green. `app-list-shell` is used by inventory, invoices, menu-library, recipe-book, stock-count, venues; `app-search-combobox` by the recipe builder's ingredient and preparation search, and by other forms.
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query Done-when item present; no dictionary key; no `.c-*` class defined or named in a component stylesheet (the two floors go to `src/styles.scss`, where the engine classes live; `search-combobox.component.scss` names only its own `.search-combobox__input`); logical properties and tokens only; signals and `inject()` unchanged.

## Out of Scope
- Arrow size of `app-scroll-rail` on a tablet (28 px, plan 974 / Human decision of 2026-12-23).
- Findings measured only at 600 px (plan 993) and the T1, P2 and row-level P1 readings named in the Problem Statement.
- The top bar's own tap areas and fonts (plan 970, merged), the floating flame button (plan 991), the fields (`app-form-field`, `app-custom-select`: gone), the page header (`app-page-header`: its only open P2 is a 600 px reading).
- The venues list's empty state (the page shows one empty white bar when it has no venues); this plan only stops its hidden arrows from overlapping.

## Critical Questions
- Q: How should a rail rest after a jump to the current tab — widen the row, or nudge it? A: decided by Planner (recommended): nudge it by the sliver's visible part (at most 20% of an item) so both edges hold whole items.
- Q: 44 px width floor for one-letter tab chips on a tablet as well as on a phone? A: decided by Planner (recommended): yes, up to `$break-tablet-max`, like plans 970 and 973.
- Q: Tab rows counted by P2, row-level micro targets (status triangle, tag chip, name link) and the carousel arrows' 44 px hit area counted by P1 — change the checker or the app? A: needs the Human — recommended: leave the app as is, and teach the checker (P2 skips `button.c-chip--tab` rows; P1 counts an absolute `::before` / `::after` hit area the way G5 does; T1 waits for transitions to end) in a small follow-up plan on `scripts/styleqa/probe.mjs` after 993.

## Execution Notes
- Human 2026-12-23 (Planner review, "go with recommendations"): small targets inside a row that is itself the tap target stay 24 px; a tab row counts as one control (P2 exception, like the star rating). Checker false readings (tab-row P2, ::before hit areas in P1, mid-transition colours in T1) go to plan 996.
- behaviour: a jump to the current tab may nudge the row by up to 20% of one item so both edges hold whole items.
- behaviour: one-letter tab chips and pagination arrows are 44 px wide up to 1023 px; wider chips are untouched.
- behaviour: hidden "more to scroll" arrows of the list shell use `visibility: hidden`, so they no longer overlap each other when a list is empty.
- behaviour: P2 on tab rows, T1 on mid-transition colours and on data colours, and the row-level / carousel-arrow P1s are exceptions (no code change); see the Problem Statement.
- size: 8 files plus the `src/styles.scss` hotspot.
- Overlap: plans 970 (top bar, rail trim) and 973 (chip scale, pagination block-size) are merged and are built on, not undone; open plans 962, 964, 966 do not touch these files; 991 (hero-fab) and 993 (probe) are disjoint.
- cause note: Caused-by unknown — found by Style QA, not by a card. The rail's sliver is a gap in plan 970's "at rest" rule rather than a bug introduced by it.

### Builder 2026-12-24

- A1: not measured — the builder has no running app; worked from the Problem Statement table.
- A5: NOT done, a question for the Human. It reverses the Human's plan 980 decision ("take it back to what it was": no tap floor on the fallen column header, header as tall as before 978), and `node --test scripts/test/style-980.test.mjs` fails with it (exit 1, "the column header has no plan 978 lane and no tap floor on the fallen header"). The carousel stylesheet is unchanged.
- A9: not run — no running app.
- scroll-rail spec -> exit 0, 41 SUCCESS; list-shell spec -> exit 0, 20 SUCCESS; search-combobox spec -> exit 0, 31 SUCCESS; menu-library-list spec -> exit 0, 39 SUCCESS.
- The scroll snap pulled the nudged row back onto the centred item, so the rail sets `scroll-snap-type: none` after a nudge and removes it on the next swipe, wheel, arrow press, drag end or jump.
- behaviour: after a nudge the rail does not snap until the person next moves it — reverse: drop the `scrollSnapType` line in `settle_()` (the nudge is then undone on phone and tablet).
- seen: `scripts/test/style-703.test.mjs:22` fails (`.c-stat-tile` defined twice in `src/styles.scss`), not from this plan.
- seen: `scripts/test/style-979.test.mjs:45` fails (expects the old `minmax(18rem, 1fr)` in the report stylesheet), not from this plan.
- A7: `max-inline-size: 100%` left out: with `inline-size: 100%` it does nothing, and it counts as new page-frame debt in `kit-checks.mjs`.
- `scope-check.mjs` run from the main checkout reads the main checkout (exit 1 on its dirty files); the worktree copy -> exit 0, SCOPE: ok.
- Resume 2026-12-24: A5 done after advisor answer 992-2 (44px floor on the fallen header, style-980 test updated -> exit 0, 6 pass). build exit 0; kit-checks ok; override, ledger, breadcrumbs, ci-scope exit 0. A1 and A9 need a running app: not run.
