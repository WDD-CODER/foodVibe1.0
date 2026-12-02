# Plan 807 — Lists in popups grow the popup and scroll with arrows, and the quick edit averages marked suppliers

Status: draft
Depends-on: 804
Snapshot: 1948edda

## Problem Statement

Dandan, 2026-12-02, validating plan 804 on wt-1 (`orch/cleanup-w1` @ 171cca6a):

1. **Card ④ — differing prices.** 804 shows an empty price box with «מחירים שונים» when several marked suppliers have
   different prices. Wanted instead: the box shows **the average of the marked suppliers' prices**, labelled «ממוצע»
   (7 and 5 → 6). If the user types a different number, saving **asks first** («לשמור את המחיר לכל הספקים המסומנים?»
   style) and on yes writes it to every marked supplier (the ③ behaviour). One marked supplier: no question.
2. **Card ⑤ — supplier field.** Not a growing input. The supplier search becomes a field exactly like the category
   field (`quick-edit-product-panel.component.html`, `.inline-edit-field` with a label): label «ספק», same box, sits
   beside «קטגוריה» in the same row, same width as the other fields. Its open list is as wide as the field; a supplier
   name longer than the field **wraps onto a second line** inside the list (never cut, never widens the list). Today
   the input spans ~80% of the panel.
3. **Screenshot — a list overflows the popup.** On a phone the quick-edit popup (`app-modal-shell`) opened the
   supplier list, which hung below the popup's edge with its own browser scroll bar — "a modal inside a modal". Wanted:
   the popup **grows** to hold the open list; the list never hangs outside the popup and never gets its own scroll
   bar. When the grown popup is taller than the screen, **the popup scrolls with the app's arrows** (the shared
   `app-scroll-area`: an arrow and a tinted edge wherever there is more above/below) — never the browser scroll bar.
4. **New rule (Dandan: "I don't want this default scroll bar anywhere").** Everything that scrolls up/down uses the
   app's arrow scroll. Becomes product default `house-scroll`; `dropdown-opens-down` is extended for popups and list
   width (Dandan's `run it` 2026-12-02 on both, in chat).

## Goals & Success Criteria

Goal: a popup never shows a browser scroll bar and never lets a list hang outside it; the quick edit shows the average
of marked suppliers and asks before writing one price to several; the supplier field matches the category field.

Done when:
- [auto] `pnpm run build`, `pnpm run lint` and `pnpm run test:ci` pass, with new spec cases: marked prices 7 and 5 →
  the box shows 6 and the «ממוצע» label; saving an unchanged average writes nothing new and asks nothing; typing 9 with
  two marked → a confirm opens, yes writes 9 to both, no leaves both unchanged; one marked → no confirm; the modal
  shell's body renders inside `app-scroll-area`; a dropdown list inside the shell has no `overflow: auto|scroll` of
  its own when the shell can grow.
- [auto] `node scripts/product-defaults.mjs list` prints `house-scroll` as `on`, and the `dropdown-opens-down` rule
  names the popup-grows and list-width parts.
- [ui] `e2e/ui/807-1.spec.ts`: phone width 390×700, recipe builder → open an ingredient's quick-edit popup → open
  «ספק» → every option is inside the popup's box (option bottom ≤ popup bottom) and the popup has no element with a
  visible native scroll bar (computed `overflow-y` auto/scroll with `scrollHeight > clientHeight` only on the
  `app-scroll-area` host); the scroll arrow shows.
- [ui] `e2e/ui/807-2.spec.ts`: quick edit with two suppliers priced 7 and 5, both marked → the price box shows 6 and
  «ממוצע».
- [human] Quick edit (popup and inline): «ספק» looks like «קטגוריה», beside it, same width; a long supplier name wraps
  in the list; mark 7 and 5 → 6 «ממוצע»; type 9, save → asked; yes → both 9.
- [human] Any popup with a list near its bottom, on a phone: the popup grows, no list hangs outside, scrolling shows
  the arrows and tinted edge, no browser scroll bar.
- [human] any form with a dropdown on a field near the bottom of the screen · open the dropdown · the page scrolls down a little and the whole list shows right under the field, as wide as the field; nothing opens above the field or to its side
- [human] the quick edit with two marked suppliers · type a new price, save, then cancel the question · a confirmation appears and no supplier's price is changed

## Execution Mode
- Parallel: no — runs into `orch/cleanup-w1` after 804.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/modal-shell/**
src/app/shared/scroll-area/**
src/app/shared/scrollable-dropdown/**
src/app/shared/chip-search-dropdown/**
src/app/shared/custom-select/**
src/app/shared/quick-edit-product-panel/**
src/app/shared/quick-edit-product-modal/**
src/app/shared/confirm-modal/**
src/app/core/services/confirm-modal.service.ts
src/app/core/services/confirm-modal.service.spec.ts
src/app/core/utils/viewport-placement.util.ts
src/app/core/utils/viewport-placement.util.spec.ts
src/app/core/directives/**
public/assets/data/dictionary.json
_shared/product-defaults.md
_shared/debt-baseline.json
e2e/ui/807-1.spec.ts
e2e/ui/807-2.spec.ts
docs/workflow-kit/manifest.json
docs/brain/inventory.md
docs/brain/component-families.md
docs/agent/house-style.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — prices still save through the existing product save path; the average is display only until the user types a price.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. Arrow scroll: `app-scroll-area` (family `scroll-area`,
  rung 1) inside the existing `app-modal-shell` (family `modal-shell`, rung 1). Confirm: the existing confirm modal
  service (family `feedback`, rung 1). The supplier field: the existing `.inline-edit-field` + label used by the
  category field, with the existing `app-chip-search-dropdown` (family `pickers`, rung 1).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- dropdown-opens-down — applies — how: inside a popup the popup grows to hold the list; list width = field width, long names wrap (this plan extends the default)
- confirm-destructive-action — exception — why: nothing is deleted; overwriting several suppliers' prices still asks first through the confirm modal (P0)
- unsaved-changes-on-leave — applies — how: marked chips and a typed price stay in the panel's `hasChanges()`
- house-keyboard-focus — exception — why: keyboard handling unchanged
- house-tooltip — exception — why: no hint added; «ממוצע» is a visible label
- hints-in-tooltips — exception — why: no explanation added
- empty-state-on-list — exception — why: no list page changes
- loading-and-error-states — exception — why: no load path changes
- app-list-container — exception — why: no list page changes
- one-breakpoint-set — exception — why: no `@media` rule is added
- anchored-popup — exception — why: no small floating box is added
- row-action-icons — exception — why: no row action changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want to see the average price of the suppliers I marked and be asked before one price overwrites several.
- As a chef on a phone, I want a list in a popup to stay inside the popup and scroll the app's way.

## Functional Requirements

### Must Have (P0)
- [ ] Quick edit, several marked chips: the price box shows the simple average of the marked suppliers' prices (rounded
  to 2 decimals) with a small muted «ממוצע» label; equal prices show that price, no label; replaces 804's «מחירים שונים».
- [ ] Saving with 2+ marked and a typed price different from the shown average opens the confirm modal (new dictionary
  text: write this price to all marked suppliers); yes writes it to every marked supplier, no returns to the panel with
  nothing saved. Saving with the average untouched writes no price. One marked: no confirm.
- [ ] Supplier field: an `.inline-edit-field` with label «ספק» holding `app-chip-search-dropdown`, in the same row and
  width as «קטגוריה», looking the same as the category field's box; remove 804's content-width sizing.
- [ ] Dropdown lists (shared `app-scrollable-dropdown` / chip-search): list width = field width; option text wraps
  (no ellipsis, no horizontal growth).
- [ ] `app-modal-shell`: its body scrolls through `app-scroll-area` (arrows + tinted edge, no native scroll bar); an
  open list inside it pushes the body taller (in-flow or measured) instead of hanging outside; the shell grows up to
  the screen height, then the scroll area scrolls and `revealBelow` (`viewport-placement.util.ts`) scrolls it so the
  whole list shows.
- [ ] Defaults, via `node scripts/product-defaults.mjs`:
  - `add --id house-scroll --rule "Nothing in the app shows the browser scroll bar: every block that scrolls up or down uses the app's arrow scroll (an arrow and a tinted edge wherever there is more)" --trigger custom --words "\bscroll(?:s|ing|able)?\b|\boverflow\b|\bpopup\b|\bmodal\b" --how "family scroll-area — app-scroll-area (src/app/shared/scroll-area/), used by app-modal-shell" --check "<files/trigger/evidence rule for overflow auto|scroll in src/app/**/*.scss without app-scroll-area>"`
    (or `--card` when a file rule cannot prove it); existing gaps go to debt, not fixed here.
  - Extend the `dropdown-opens-down` entry text in `_shared/product-defaults.md`: inside a popup the popup grows to
    hold the open list (the list never hangs outside it and has no scroll bar of its own); the list is as wide as its
    field and a long option wraps onto a second line. Update its card line to match.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- «ממוצע» = small muted label beside the price box (dictionary `price_average` if plan 805 has not added it yet;
  805 reuses it).
- Confirm text Hebrew, short; buttons from the confirm modal's defaults.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Make popups grow to hold an open list and scroll with the app's arrows instead of a scroll bar — modal shell body in app-scroll-area, list in-flow, list width = field and wrapping; 807-1 — src/app/shared/modal-shell/**, src/app/shared/scroll-area/**, src/app/shared/scrollable-dropdown/**, src/app/shared/chip-search-dropdown/**, src/app/core/utils/viewport-placement.util.ts, e2e/ui/807-1.spec.ts
- [x] A2: Show the average of marked suppliers and ask before one price overwrites several — average + label, confirm on save; spec; 807-2 — src/app/shared/quick-edit-product-panel/**, src/app/core/services/confirm-modal.service.ts, public/assets/data/dictionary.json, e2e/ui/807-2.spec.ts
- [x] A3: Make the supplier field look and sit like the category field — label, same row and width — src/app/shared/quick-edit-product-panel/**
- [x] A4: Record the no-scroll-bar rule as a default and extend the dropdown default for popups — product-defaults.mjs add; entry text — _shared/product-defaults.md, _shared/debt-baseline.json, docs/brain/component-families.md

## Technical Considerations
- A1: the 804/781 list is positioned inside the shell; make the shell body (not the list) the scroller. A 24-supplier
  list (787-1 data) on 390×700 must still reach Save by scrolling the shell. Keep 787-1 and 781-1 green.
- Other screens that make their own `overflow: auto` (about 10, family `scroll-area` known copies) are out of scope;
  they go to debt and a later plan after the restaurant merge.
- New files needed: `e2e/ui/807-1.spec.ts`, `e2e/ui/807-2.spec.ts`.
- Model changes: none. Backend / API: none.

## Out of Scope
- Converting page-level scroll areas outside popups (later plan, after `chore/restaurant-merge` lands).
- The average label outside the quick edit and the event-planning choice (plan 805).

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-02 reply to the 804 cards (④, ⑤, screenshot of the phone quick-edit popup), then `run it`
  for the fix plan + extending `dropdown-opens-down` + new default `house-scroll` ("I don't want this default scroll
  bar anywhere … use the app's custom arrow scroll behavior").
- review (Architect + PM, Planner 2026-12-02): one shell-level fix covers every popup; average moves here from 805 (805
  keeps the label elsewhere and event planning); defaults written by the script on the run branch. open: none.
- build (round 2, fresh builder from base 0666056f; round 1 stopped only because its fix task had no findings):
  - Step 0: drift lists 1c1041c3 (804), 8f4586c4/78924c91 (787), 60d3f913 (785), 824237c9 (783), 72a84792/a9b785e4 (782) — all ok: each is already in the base this plan was written on; `revealBelow`, `app-modal-shell`, `.inline-edit-field`, `app-chip-search-dropdown` all present.
  - A1: `app-modal-shell` projects into `app-scroll-area` (`.modal-shell-body`); rules appended to `src/styles.scss` (hotspot, add only; beside the engines so the reuse check sees existing engine classes, not copies) make the card (`.c-modal-card:has(> .modal-shell-body)`) a column capped at `100dvh - 2rem - --kb-inset` with `overflow: visible`, and lays `.c-dropdown` in the body flow (`position: relative`, list `max-height: none`, `overflow: visible`). A card class that sets a `gap` (the three AI popups) gets `.modal-shell-body--column` so its sections keep their gap. `app-scroll-area` arrows now use `[img]` icon data, so no spec or popup needs an icon provider for them. Chip search: list moved out of the bordered box into a plain wrapper (click-outside moved there; the positioned `:host` holds the list) so it is exactly field-wide; 804's `inputWidthCh_` removed (input `flex: 1 1 4rem`); its dead phone rule (`max-block-size: 40dvh; overflow-y: auto` on a zero-height host) removed. `app-scrollable-dropdown` `:host`: `white-space: normal; overflow-wrap: anywhere` (inherited by the options). Quick-edit modal card: its own `overflow`/`max-block-size` removed (the shell owns them).
  - A2: `average_` / `isAverageShown_` / `averageBase_` / `sharedTypedIds_` in the panel; «ממוצע» = a `<small>` (hook class `qep__average`) beside the price label (dictionary `price_average`; 804's `prices_differ` removed — its only user was this box). Save with one typed price on 2+ suppliers → `ConfirmModalService.open('confirm_price_all_marked', { variant: 'warning' })`; no → nothing saved. Typing the average back restores each supplier's own price.
  - A3: the search is now an `.inline-edit-field` «ספק» in `.inline-edit-grid` after «קטגוריה» (new chip-search input `inputId` for the label); the chip-search's own `.csd-box` rule now has the custom-select trigger's look (border-default, radius-md, bg-glass, 2.25rem, `--fs-base`, hover border-strong, no focus ring — the category box has none while typing), so the product form's chip fields match their selects too.
  - A4: `node scripts/product-defaults.mjs add --id house-scroll … --check "files: src/app/**/*.scss; trigger: overflow(?:-y|-block)?\s*:\s*(?:auto|scroll)\b; evidence: (?!x)x" --status on` → `DEFAULTS: on house-scroll`, `DEBT: added default.house-scroll at 22`. `dropdown-opens-down` rule, how and card extended by hand; `node scripts/inventory.mjs` → exit 0; families `modal-shell` and `scroll-area` and house-style rule `scroll` updated.
  - Tests: focused `ng test --include` (modal-shell, chip-search, quick-edit panel + modal, scrollable-dropdown, scroll-area) → exit 0, `TOTAL: 82 SUCCESS`; `pnpm run test:ci` → exit 0, `TOTAL: 3473 SUCCESS`; `pnpm run build` → exit 0; `pnpm run lint` → exit 0 (0 errors). `[ui]` specs `e2e/ui/807-1.spec.ts`, `e2e/ui/807-2.spec.ts` written, not run (`playwright test --list` → 2 tests).
