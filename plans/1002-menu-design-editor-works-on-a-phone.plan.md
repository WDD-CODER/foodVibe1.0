# Plan 1002 — The menu design editor works on a phone: the sample menu fills the width

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: ecd14120df977acf740b1e6abfb05a2ade9849f0
Source: the Human's card reply on run style-fixes-1, 2026-12-23 (card ㊸, menu design editor `/menu-design/new`: "something in phone breakpoint got really really ugly and broken!", with a screenshot)

## Problem Statement

On the menu design editor (`/menu-design/new` and `/menu-design/:id`, plan 765) at phone width, the Human's screenshot (about 375 px) shows:
- The title "עיצוב חדש" with its back button and the card "שם העיצוב": fine.
- Below them, the sample menu (`app-menu-preview` inside `.menu-designer__preview`, `src/app/shared/menu-designer/`) fills only **the left half** of its white card, about 175 × 245 px. The right half is empty white.
- The menu page inside it is **cut off** ("תפרי" instead of "תפריט", and the dish names cut at the start) and shows its **own scroll bars**, both across and down.
- Below that is a large empty white area.

How the preview works: `menu-preview.component.ts` scales a fixed A4 `iframe` (`A4_WIDTH_PX` × `A4_HEIGHT_PX`) by `host width / A4_WIDTH_PX`, measured once after the first render and then by a `ResizeObserver`. The wrapper `.menu-preview` is `direction: ltr`, `overflow: hidden`, with its height set to `pageHeight * scale()`. The iframe is `position: absolute`, `transform-origin: 0 0`. On top of that, `.menu-designer__preview` in `menu-designer.component.scss` has `max-block-size: 60vh; overflow-x: auto` and the class `c-scroll-area` (`overflow-y: auto`).

Things to check, in this order (the builder finds the real cause and writes it in Execution Notes):
1. Whether the menu document inside the iframe (`renderMenuDocument`) is wider than `A4_WIDTH_PX` at this size, so the iframe scrolls inside itself. That would explain the inner scroll bars and the cut text. RTL content that overflows does so to the left.
2. Whether the scale is measured while the host is still narrower than its final width (the preview sits inside an `@switch` default branch, and `afterNextRender` can run before the layout settles), and is not measured again. That would explain the half width.
3. Whether the area's `60vh` cap with its own scrolling, around a box that already sets its own height, gives a second scroll frame.

What it must look like at every phone and tablet width: the sample menu shows as **one whole A4 page scaled to the full width of its card**, with no scroll bars of its own and no empty half beside or below it. The controls ("עיצוב בעזרת AI", the font and colour settings) follow directly under it. On a computer (≥ 1024 px) the side-by-side layout stays as it is.

## Goals & Success Criteria

Goal: at 360–1023 px the sample menu fills its card's width as a whole page, without its own scroll bars or empty areas; at ≥ 1024 px nothing changes.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/menu-preview/menu-preview.component.spec.ts --include=src/app/shared/menu-designer/menu-designer.component.spec.ts` passes, with these new cases: (1) a preview whose host starts 160 px wide and then becomes 328 px wide ends with `scale()` ≈ `328 / A4_WIDTH_PX` and the wrapper's height ≈ `A4_HEIGHT_PX * scale()`; (2) the iframe's rendered width (`getBoundingClientRect().width`) equals its host's width within 1 px at 328 px; (3) at a test-host width under `$break-desktop-min`, `.menu-designer__preview` has no `max-block-size` cap and no `overflow` scroll of its own (computed `overflow-x` and `overflow-y` are `visible` or `hidden`, never `auto` or `scroll`), so the whole page shows.
- [auto] If check 1 of the Problem Statement is the cause, the menu document's root has a fixed width equal to `A4_WIDTH_PX` with no horizontal overflow, covered by a test of the renderer's output (a `width` rule on its page element, read from the HTML string).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Menu design editor (`/menu-design/new`), 375 px (SETUP: the business has the "עיצוב תפריט" module on) · open the page · the sample menu is one whole page across the full width of its card, the title "תפריט" and the dish names are whole, there are no small scroll bars inside it, and the AI and font settings follow right under it with no big empty white area.
- [human] Same page at 768 px · the same: one whole page across the card's width.
- [human] Same page at 1440 px · the settings on one side and the sample menu on the other, as before.
- [human] Same page at 375 px · change the font or a colour in the settings · the sample menu updates and stays the full width.

## Execution Mode
- Parallel: yes. No open plan's scope holds these files (plan 996 touches the menu design edit page's Style QA map entry, not these styles).
- Concurrent plans: any.
- Isolated DB: no.
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts`: add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/menu-preview/menu-preview.component.ts
src/app/shared/menu-preview/menu-preview.component.html
src/app/shared/menu-preview/menu-preview.component.scss
src/app/shared/menu-preview/menu-preview.component.spec.ts
src/app/shared/menu-designer/menu-designer.component.html
src/app/shared/menu-designer/menu-designer.component.scss
src/app/shared/menu-designer/menu-designer.component.spec.ts
src/app/pages/menu-design/menu-design-edit.page.scss
src/app/pages/menu-design/menu-design-edit.page.spec.ts
shared/schemas/menu-design/menu-template.ts
server/test/menu-design-template.test.js
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.
## Architecture Impact

- INV-4: preserves — the plan may add a page-width rule to the menu renderer in `shared/schemas/menu-design/menu-template.ts`; no schema, validation or stored shape changes.
- INV-none: preserves. A shared preview component and the designer's layout. The renderer may get a width rule; it builds the same document for the server's picture, so check the server's menu picture tests still pass. No route, data or permission change.

## Reuse Check

- none — no new piece; the existing preview and designer are fixed. uses: `.c-glass-panel`, `.c-scroll-area`, `--space-4`, `--shadow-card`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: only the named breakpoint variables are used
- hints-in-tooltips — exception — why: not touched
- dropdown-opens-down — exception — why: not touched
- unsaved-changes-on-leave — exception — why: the editor's leave guard is not touched
- empty-state-on-list — exception — why: not touched
- unit-dropdown-add — exception — why: not touched
- app-list-container — exception — why: not touched
- row-action-icons — exception — why: not touched
- house-keyboard-focus — exception — why: no control changes
- disabled-explains-why — exception — why: no control is disabled
- house-tooltip — exception — why: not touched
- house-scroll — applies — how: below the desktop width the preview stops being a scroll area of its own; the page scrolls instead
- tooltip-tap-dismiss — exception — why: not touched
- loading-and-error-states — exception — why: the editor's load and error states are not touched
- loader-centered — exception — why: not touched

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef designing a menu on my phone, I want to see the whole sample page while I change fonts and colours, so that I know what the printed menu will look like.

## Functional Requirements

### Must Have (P0)
- [ ] Find the cause among the three checks of the Problem Statement (or another), and write it in Execution Notes with the measured numbers (host width, scale, iframe document width).
- [ ] The preview's scale always follows the host's final width (measure again once the layout settles, and keep the `ResizeObserver`).
- [ ] Below `$break-desktop-min`, `.menu-designer__preview` is not a scroll area of its own: no `60vh` cap and no `overflow` scroll. The whole scaled page shows and the page scrolls. At ≥ 1024 px the sticky preview with its cap stays.
- [ ] The A4 page inside the iframe never overflows sideways (fix in the renderer only if check 1 is the cause).
- [ ] Specs: the cases of the Done-when lines.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-form — menu design editor (`/menu-design/new`, `/menu-design/:id`)
- Behaviour: scroll — the preview stops scrolling on its own below the desktop width; the page scrolls.
- No dictionary key is added.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Find out why the sample menu fills half its card and scrolls inside itself on a phone — read and measure, write the cause in Execution Notes — no file
- [x] A2: Make the sample menu scale to its card's final width every time — src/app/shared/menu-preview/*
- [x] A3: Let the whole sample page show on phones and tablets instead of a small scrolling box — src/app/shared/menu-designer/menu-designer.component.scss
- [x] A4: Keep the menu page inside the preview from overflowing sideways, if that was part of the cause — shared/schemas/menu-design/menu-template.ts, server/test/menu-design-template.test.js
- [x] A5: Cover the scale, the full width and the no-inner-scroll rule with specs — menu-preview and menu-designer specs

## Technical Considerations
- The renderer is shared with the server's menu picture (plan 773). Any change to the document's page width must keep the server's picture tests green (`pnpm run test:server` runs in the final gate).
- Project checks: log-query Done-when item present; signals only; `inject()`; logical properties; single quotes, no semicolons, no `any`.

## Out of Scope
- The computer layout of the editor.
- The menu design list page.

## Critical Questions
- Q: On a phone, should the preview be the whole page (taller, the page scrolls) or a fixed-height window? A: decided by Planner (recommended): the whole page, scaled to the card's width. At 375 px an A4 page is about 470 px tall, so the settings start right under it.

## Execution Notes
- behaviour: below 1024 px the sample menu is a whole page scaled to the card width, and the page scrolls; at 1024 px and up nothing changes.
- size: 5–8 files.
- cause note: Caused-by unknown — the Human found it on card ㊸ (plan 985 asked for one look at this page). It is not known whether a plan of this run caused it; the builder notes whether `origin/main` shows the same.

### Builder notes (plan 1002)
- cause, check 1 (document wider than A4): no. Chrome 159 headless, 375px (plain and phone emulation), bases classic and modern, sample menu: host width 328, scale 0.4131, iframe document 794 x 1123 (scrollWidth 794, scrollHeight 1123, .md-page 793.7), frame drawn 328 x 463.9. A4: renderer not changed, so its conditional Done-when line does not apply.
- cause, check 2 (scale measured too early): not reproduced; the ResizeObserver follows a 160 -> 328 change. A next-frame measure was added as the plan's P0 asks.
- cause, check 3 (second scroll frame): yes. `.menu-designer__preview` had `max-block-size: 60vh` plus its own scroll; now neither below 1024px.
- NOT reproduced: the half-width drawing with scroll bars inside the frame (card 43). No check above explains it; the Human's phone card decides. Unproven guess: the browser's device emulation drawing a sandboxed frame at the wrong pixel ratio.
- origin/main: `git diff origin/main HEAD` over menu-preview, menu-designer, menu-design schemas and pages was empty before this plan, so main has the same code.
- evidence: ng test (menu-preview + menu-designer specs) -> 23 SUCCESS; pnpm run build -> exit 0; kit-checks -> ok (9); scope-check -> SCOPE: ok; log-query -> no error entries (no database configured).
- `[ui]` items: none in this plan.
