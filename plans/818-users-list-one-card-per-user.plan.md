# Plan 818 — The users list shows one card per user, laid out in a grid that follows the screen width

Status: draft
Depends-on: 801
Snapshot: c841a6dc

## Problem Statement

Dandan, 2026-12-03, on Dashboard → מטא-דאטה → "ניהול משתמשים" (`user-management.component`, inside
`.c-glass-panel.mm-card`): "Instead of having each user a card with the details of it — the name, the business, the
title, the AI and everything — each line is built from 3 different containers and they're not a card. It's very
crooked. Can you make each a card of itself, and arrange it using grid or flex so it adjusts to the screen width?"

Today each user is a `.c-list-row` with three `.c-list-body-cell`s on the list grid
`--list-cols: minmax(10rem, 1fr) auto auto` (plan 813): the info cell, a chips cell, and an actions cell that holds
the AI allowance (number box, used count, save), the AI pictures chip (plan 808) and the delete button. The actions
cell is wide and of a different width on every row, so the rows look uneven, and on a narrow screen the three cells
squeeze each other.

## Goals & Success Criteria

**Primary:** every user is one card holding all of that user's details and controls; the cards sit in a grid that
shows as many columns as fit (one column on a phone), each card the same width in its row.

- [auto] `pnpm run test:ci` → exit 0, including the user-management spec updated to the card markup: one
  `[data-testid="user-card"]` per user; inside it the name, the shown email (none for a `@staff.foodvibe.invalid`
  address, plan 813), the business name, the role chip, the platform-admin crown, the AI allowance box and save
  (`ai-allowance-input`, `ai-allowance-save`), the pictures chip (`image-ai-toggle`), plan 801's reset-link button
  and the delete button — every existing `data-testid` kept, every existing behaviour case still passing.
- [auto] `pnpm run build` and `pnpm run lint` → exit 0.
- [auto] `pnpm run lint` → exit 0 (its style rules cover `user-management.component.scss`: logical properties only,
  design tokens only, no `.c-*` class defined in the component).
- [human] Users list on a desktop window: each user is one card; the cards line up in even columns (2–4 depending on
  the width); inside a card the name and role are on top, the email and business under them, the AI controls
  together, and the delete button at the card's end. Narrow the window to phone width: one card per row, nothing
  cut off or overlapping, no sideways scroll.
- [human] On a card the save button is not there; change the AI allowance number and it appears; save and it goes
  away; change the number and type the old one back and it goes away.
- [human] On a card: hovering it or moving through its controls with Tab keeps everything visible (the plan 813
  bug does not come back); saving an AI allowance, switching AI pictures and the delete confirmation still work.
- [human] the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed (default confirm-destructive-action: a user card's trash button)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (default house-tooltip: the pictures chip and the delete button on a user card)
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons (default row-action-icons: on each user card the delete is the trash icon button)

## Execution Mode
- Parallel: no — runs after 801 (it adds a button to the same rows).
- Concurrent plans: 801 (same component, Depends-on), 786 (hints in `user-management/**`: additive; if both are open,
  786 rebases on this markup), 747/758/759/762 (broad house-style globs, not on this component's lines).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`,
and the append-only hotspots (`src/styles.scss`, `public/assets/data/dictionary.json` — add to them, never rewrite or
remove an existing entry without escalating).

```scope
src/app/pages/metadata-manager/components/user-management/user-management.component.html
src/app/pages/metadata-manager/components/user-management/user-management.component.scss
src/app/pages/metadata-manager/components/user-management/user-management.component.ts
src/app/pages/metadata-manager/components/user-management/user-management.component.spec.ts
src/app/pages/metadata-manager/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts
```

## Atomic Sub-tasks

- [x] A1: Markup — replace the `<ul class="c-list c-list--plain mm-users-list">` and its `.c-list-row`s by
  `<ul class="mm-users-grid" role="list">` with one `<li class="c-glass-card mm-user-card" data-testid="user-card"
  role="listitem">` per user, in this order:
  1. **who** (one block): the name (bold) with the platform-admin crown; the business name; the person's place in
     the team as a chip — owner or team member (`businessRole`, existing `business_role_*` keys); the shown email
     (`shownEmail(user)`, plan 813) when there is one;
  2. **AI** (one block, a small heading from the existing key `admin_ai_allowance`): the monthly allowance number box
     with the used text beside it ("used X of Y"), and the AI pictures chip with its tooltip wrapper (plan 808). The
     allowance save button **shows only while the typed number differs from the saved one** (`@if` on a dirty
     check — Dandan, 2026-12-03: "the save button should show only if there is a change"); after a save, or when the
     number is typed back to the saved value, it is gone. The invalid-number error shows under the box as today;
  3. **actions** at the card's end: plan 801's reset-link button (if present) and the delete button
     (`.c-icon-btn danger`, trash icon, `appDisabledWhy` as today).
  The three old cells (`user-info`, `user-chips`, `c-col-actions`) are gone: everything of one user sits inside its
  one card. Keep every `data-testid` (but `ai-allowance-save` exists only while dirty), `aria-*`, tooltip and
  disabled-why. No new translation key unless a label is missing (then add it through `dictionary.json`).
- [x] A2: Layout in `user-management.component.scss` only: `.mm-users-grid` is a CSS grid,
  `grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr))`, gap from the spacing tokens, no list
  markers or padding; `.mm-user-card` is a flex column with padding and gap from tokens, `min-inline-size: 0`, long
  names and emails wrap (`overflow-wrap: anywhere`); the AI row is `display: flex; flex-wrap: wrap; align-items:
  center`; the footer pushes to the end (`margin-block-start: auto`, `justify-content: flex-end`). Logical properties
  only. Drop the old `--list-cols`. Turn off the card's hover lift for this page only if it moves the controls under
  the pointer (a `transform: none` on `.mm-user-card:hover`), so clicking the chip does not chase the card.
- [x] A3: Spec — update the selectors in the component's spec from rows/cells to the card; add the cases
  "renders one user-card per user with the name, business and controls inside it", "the allowance save button is
  absent until the number changes, and gone again after a save or when typed back" (file
  `src/app/pages/metadata-manager/components/user-management/user-management.component.spec.ts`).
- [x] A4: Record the card layout in `src/app/pages/metadata-manager/breadcrumbs.md` (one line) and, if the reuse
  check asks, under the cards family in `docs/brain/component-families.md`.

## Architecture Impact

- INV-3: preserves — layout of one admin page; no write path, no cross-document change; the server still owns every change.

## Reuse Check

- `.mm-users-grid` / `.mm-user-card` (page-local grid of `.c-glass-card` cards) — family: none — rung: 4 — why: the existing engine card `.c-glass-card` is used as is; the grid is page-local with one user, so no new `.c-*` class; its page-local parts `.mm-user-who`, `.mm-user-line`, `.mm-user-ai`, `.mm-user-ai-row`, `.mm-user-actions` are the card's three blocks and their rows; `.c-chip`, `.c-icon-btn`, `appNumberBox`, `appTooltip`, `appDisabledWhy` stay as today.

- `.mm-user-who` (the card's name / business / email block) — family: mm-user-card — rung: 4 — why: a page-local part of the one user card.
- `.mm-user-line` (name, crown and role chip in one wrapping row) — family: mm-user-card — rung: 4 — why: page-local row inside the who block.
- `.mm-user-ai` (the AI allowance block) — family: mm-user-card — rung: 4 — why: page-local part of the one user card.
- `.mm-user-ai-row` (number box, used text, save in one wrapping row) — family: mm-user-card — rung: 4 — why: page-local row inside the AI block.
- `.mm-user-actions` (reset-link and delete at the card's end) — family: mm-user-card — rung: 4 — why: page-local footer of the one user card.

## Defaults

- house-tooltip — applies — how: the existing `appTooltip` / `appDisabledWhy` stay on every control.
- row-action-icons — applies — how: delete stays the shared `.c-icon-btn` trash icon.
- confirm-destructive-action — applies — how: delete keeps the existing confirm.
- empty-state-on-list — applies — how: the shared empty-state piece (`app-empty-state`, kept as today).
- loading-and-error-states — applies — how: the shared loading and error pieces (`app-loader`, kept as today).
- hints-in-tooltips — applies — how: the shared tooltip [appTooltip] on the controls, aria-label on icon buttons, as today; never the browser title.
- app-list-container — exception — why: the Human asked for a grid of cards here (2026-12-03), not list rows; the users list sits inside the metadata page's panel, not a list page.
- one-breakpoint-set — applies — how: no @media needed — the grid's auto-fill columns follow the width; any @media uses $break-phone-max / $break-tablet-max.
- anchored-popup — applies — how: the tooltips keep placeInViewport through the shared tooltip directive; no new popup.
- disabled-explains-why — applies — how: appDisabledWhy stays on save, the pictures chip and delete, as today.
- tooltip-tap-dismiss — applies — how: the shared tooltip directive [appTooltip] and appDisabledWhy, unchanged.
- house-scroll — exception — why: the grid grows with the page and adds no scrolling box of its own.

## Out of Scope

- What the admin can change about a user (new fields or actions), the users API, sorting or search.
- Other admin lists in the metadata page.

## Technical Considerations

- Backend / API impact: none. Auth / validation: none. Data / migration: none. Security surface: none.
- 801 lands first and adds its reset-link button to the same rows; this plan moves it into the card footer.

## Execution Notes

- Run it in run `pilot-w2` after 801: `node scripts/run-supervisor.mjs --run pilot-w2 --plans 818 --approve-asks`.
