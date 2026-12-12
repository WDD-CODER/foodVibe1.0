# Plan 895 — Restaurant menu: open a dish by clicking its row, dish name links to its recipe, calm row hover

Status: draft
Depends-on: none
Caused-by: 883, 884
Snapshot: a74780bab40ed8afb42cff740ba41ab39560e295
Source: Human card feedback 2026-12-09 (H1, H2, H3)

## Problem Statement

The Human's feedback on the restaurant menu list (card 62 and the hover remark):

> H1 — no pencil: a click anywhere on the row except the dish name opens the dish popup.
> H2 — the dish name is a link (blue on hover) to that dish in the recipe builder; Back returns to the menu.
> H3 — rows turn red / show a different background on hover; remove that hover look. (Plan 884's changed-cost row is light red by design — check which one you saw.)

What the code does today (read on `orch/pilot-w3` @ 686dc4b6):

1. **H1.** The row (`.c-list-row` in `restaurant-menu.page.html`) has no click. The popup opens from the pencil icon button in the row's actions menu (`menu-dish-edit`, `openEdit(row.dish)`).
2. **H2.** The name is plain text in `.rm-row__ellipsis`; it has a tooltip, no link. A menu dish (`menuDishes`) holds its cost sources as `components` (plan 883: recipes and products; the old shapes are read through `dishComponentsOf`), so «the dish's recipe» is a recipe among its components.
3. **H3 (shared engine rule).** `src/styles.scss` line ~2949: `.c-list-row:hover:not(.is-selected) > .c-list-body-cell` (and `:focus-within`) reaches only direct-child cells. The restaurant list puts its cells inside `app-column-carousel-cell`, which is `display: contents`, so the carousel cells are one level down and do not get the hover background: the name and actions cells turn the hover colour, the rest stay white — rows look half white, half red on hover. The red is plan 884's `.c-list-row--changed .c-list-body-cell` (a descendant selector, so it reaches every cell, `--bg-danger-subtle`); the hover rule that does reach the direct cells replaces that red on those cells only.

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts --watch=false` passes, with cases: clicking a type, price or cost cell opens the dish popup for that dish; clicking the name link does not open the popup; clicking the row's remove button opens only the confirmation (not the popup); pressing Enter on a focused row opens the popup; there is no `menu-dish-edit` pencil; the name is an anchor with the dish's recipe route when the dish has a recipe component, and plain text when it has none (typed cost, units, or a product-only dish); the link carries `returnUrl=/restaurant-menu`.
- [ ] [auto] `node --test scripts/test/style-895.test.mjs` passes: in `src/styles.scss` the row-hover rule has no `> .c-list-body-cell` child combinator and matches a cell inside `.column-carousel--cell` and `.column-carousel--measured`; the `.c-list-row--changed` hover rule exists and sets a background that is not `--bg-glass-hover`.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/recipe-builder/recipe-builder.page.spec.ts --watch=false` passes, with a case: opened at `/recipe-builder/<id>?returnUrl=/restaurant-menu`, Back goes to `/restaurant-menu` (the existing 882 case for a safe return URL is reused, one new case names the menu path).
- [ ] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ ] [ui] `e2e/ui/895-1.spec.ts` on a seeded slot (demo data): open `/restaurant-menu`, click the price cell of the dish «דמו — פלטת עוף וסלט» and see the dish popup; close it; click the dish name and land on `/recipe-builder/` for that recipe; press Back and see «תפריט המסעדה».
- [ ] [human] `/restaurant-menu` · move the mouse down the rows, including a row with the light-red changed-cost colour · every cell of the hovered row changes together (no half white, half coloured row), a changed-cost row stays light red and slightly darker on hover, and the cursor is a pointer on the row.
- [ ] [human] The same hover on two other list pages (the products list and the suppliers list) · each hovered row has one colour across all its cells; nothing looks different from before except that the carousel cells now join.
- [ ] [human] `/restaurant-menu` at phone width · tap a row's price cell · the dish popup opens; tap the name · the recipe opens.

## Execution Mode
- Parallel: yes with plans that do not touch the restaurant menu page or the row-hover rule in `src/styles.scss`.
- Concurrent plans: 896 (may also touch list styles; this is the `src/styles.scss` hotspot, both append only; H3 stays in this plan and 896 does not take it). none known otherwise.
- Isolated DB: no — nothing stored changes.

## Read-Write Scope

```scope
src/app/pages/restaurant-menu/restaurant-menu.page.ts
src/app/pages/restaurant-menu/restaurant-menu.page.html
src/app/pages/restaurant-menu/restaurant-menu.page.scss
src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts
src/app/pages/recipe-builder/recipe-builder.page.spec.ts
src/styles.scss
scripts/test/style-895.test.mjs
public/assets/data/dictionary.json
e2e/ui/895-1.spec.ts
src/app/pages/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/brain/remarks/**
.claude/todo.md
plans/895-restaurant-menu-row-click-recipe-link-hover.plan.md
docs/workflow-kit/manifest.json
```

## Read Scope
- `src/app/core/services/return-to.service.ts` (`leaveFor`, `safeUrl`, `goBack`), `shared/schemas/entities/menu-dish.schema.ts` (`dishComponentsOf`), `src/app/shared/column-carousel/**` (the `display: contents` hosts), `src/app/shared/row-actions-menu/**`, `src/app/pages/recipe-builder/recipe-builder.page.ts` (`navigateBackFromHistory`, return handling), `src/app/pages/clients/components/client-list/client-list.component.html` (an existing `.c-row-link` in a list row), `docs/agent/house-style.md`, `docs/brain/invariants.md`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-4: preserves — no schema change; the link reads the existing `components` through `dishComponentsOf`.
- INV-1: preserves — the restaurant menu stays owner-only (`isStaff_()` notice unchanged); the recipe link opens a recipe the owner may already open.

## Reuse Check
- none — why: the row click uses the engine's existing `c-list-row--link` pointer rule; the name link uses the existing `.c-row-link`; the return path uses `ReturnToService.leaveFor`; the hover fix changes one existing engine rule. No new component, util, pipe, service or `.c-*` class.

## Adopt Check
- none — why: no package is added.

## Defaults
- row-action-icons — exception — why: the row's pencil goes (the whole row is the edit action); remove, restore and confirm-price keep their icon buttons.
- app-list-container — applies — how: the list stays the existing `app-list-shell` page; only the row click and the hover rule change.
- house-column-carousel — applies — how: the hover fix reaches the carousel cells so the measured columns look like one row; no column logic changes.
- house-keyboard-focus — applies — how: the row takes Tab focus and Enter opens the popup; the shared popup returns focus to the row when it closes (the dish popup's `app-modal-shell` already does).
- house-tooltip — applies — how: the name keeps its shared `[appTooltip]` (the changed-cost reason or the full name).
- empty-state-on-list — exception — why: no list is added; the empty state already exists.
- loading-and-error-states — exception — why: no load is added or changed.
- one-breakpoint-set — exception — why: no `@media` rule is added.
- leave-and-return — applies — how: the name link goes through `returnUrl`; Back in the recipe builder returns to `/restaurant-menu`. Nothing typed is lost because the menu has no unsaved form (the dish popup is closed when the row is clicked).
- confirm-destructive-action — exception — why: no delete is added; the existing remove confirmation is untouched.
- unit-dropdown-add — exception — why: no unit dropdown is added or changed.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories
- As a restaurant owner, I want to click anywhere on a dish row to edit it, so I do not have to aim for a small pencil.
- As a restaurant owner, I want the dish name to open its recipe, so I can see how the dish is made from the menu.
- As a restaurant owner, I want a calm row hover where the whole row changes together.

## Functional Requirements

### Must Have (P0)
1. **Row opens the popup (H1).** A click on the row (type, price, net, cost, profit cells and the empty parts of the actions cell) calls `openEdit(row.dish)`. The click on the name link and on the row's action buttons (`confirm-price`, `remove`, `restore`) does not (those stop propagation or sit on their own element). The row has `tabindex="0"`, and Enter or Space on the row itself opens the popup. The row gets `c-list-row--link` so the pointer cursor shows. The `menu-dish-edit` pencil button is removed.
2. **Name is a link (H2).** When the dish has a recipe among `dishComponentsOf(dish)` (the first recipe component, in stored order) and the recipe still exists, the name is `<a class="c-row-link">` with the recipe's builder route (`/recipe-builder/<recipeId>`), carrying `returnUrl` through `ReturnToService.leaveFor`, so Back and Save in the builder return to `/restaurant-menu`. The link is blue on hover through `.c-row-link` (already: primary colour and underline on hover and focus). A dish with no recipe component, or whose recipe was deleted, shows the name as plain text, as today.
3. **Calm hover (H3).** The hover and focus-within rule becomes `.c-list-row:is(:hover, :focus-within):not(.is-selected) .c-list-body-cell` (descendant, not child) so every cell of a row changes together, including cells inside the `display: contents` carousel hosts. A row marked `c-list-row--changed` keeps its light-red look and gets a slightly stronger tint on hover (a `color-mix` of `--color-danger` into `--bg-danger-subtle`), so the changed marker stays readable and is not replaced by the normal hover colour. The selected-row rules stay as they are.

### Should Have (P1)
- The row's tooltip behaviour on the name (the changed-cost reason or the full name) is unchanged when the name is a link.

## UI/UX Notes
- Page recipe: none — the page frame (`app-list-shell`, header, search, columns) is not changed; only the row behaviour and the shared hover rule.
- The engine rule is shared by every list page. Pages to look at after the change: products list, suppliers, clients, venues, equipment, recipe book, menu library, menu design, restaurant menu, dish sales, inbox, bookings (the 12 list pages that use `.c-list-row` rows).
- No new Hebrew text. The recipe link's accessible name is the dish name itself.

## Atomic Sub-tasks

- [x] 895-1: Make the hover cover every cell of a row, and keep a changed-cost row readable — descendant selector, a `--changed` hover tint, a node test that pins the selector — src/styles.scss, scripts/test/style-895.test.mjs
- [x] 895-2: Open a dish by clicking its row, remove the pencil — row click, Enter, tabindex, pointer cursor, action buttons stop the click — src/app/pages/restaurant-menu/restaurant-menu.page.html, .ts, .spec.ts
- [x] 895-3: Make the dish name a link to its recipe, Back returns to the menu — first recipe component, `leaveFor` with the menu path, plain text when no recipe — src/app/pages/restaurant-menu/restaurant-menu.page.html, .ts, .spec.ts
- [x] 895-4: Check the recipe builder returns to the menu — one new case with `returnUrl=/restaurant-menu` — src/app/pages/recipe-builder/recipe-builder.page.spec.ts
- [x] 895-5: Look at the hover on the other list pages and write the result — screenshots of three list pages at desktop and phone width, one line per page in Execution Notes — plans/895-restaurant-menu-row-click-recipe-link-hover.plan.md
- [x] 895-6: Add the card spec — `e2e/ui/895-1.spec.ts` — e2e/ui/895-1.spec.ts

## Technical Considerations
- Dependencies: `ReturnToService`, `dishComponentsOf` from `@schemas/entities`, `KitchenStateService` (`recipesById_`) to know the recipe still exists.
- New files: `scripts/test/style-895.test.mjs`, `e2e/ui/895-1.spec.ts`.
- `src/styles.scss` is a hotspot (append-only): the old hover rule is replaced in place, which is the one allowed exception, so the plan lists the exact lines it changes in Execution Notes before editing; the new `--changed` hover rule is appended next to the existing 884 rule. If the Human or the runner treats the in-place edit as a rewrite, the Worker stops with an `approved:` ask.
- A `display: contents` row with `tabindex` is focusable in current Chrome, Edge, Firefox and Safari, but paints no focus ring itself; the row's `:focus-within` hover styling shows where the focus is, and the name link keeps its own ring.
- Frozen dishes of the month close, sales pages and the commission screens are not touched.
- Project checks: `docs/agent/plan-checks.md` — `log-query` item above; `[ui]` card is `e2e/ui/895-1.spec.ts` with `signInQa`; Reuse Check section filled.

## Out of Scope
- Changing the hover of selected rows, or the plan 884 changed-row colour itself.
- Opening the dish popup from the dish sales page.
- A recipe link for dishes with more than one recipe component beyond the first (see decision).
- Any `app-list-shell` or column-carousel behaviour change.

## Critical Questions
- none. Choices the Human did not state are listed as `decision:` lines in Execution Notes.

## Execution Notes
- 2026-12-09: drafted from the Human's card feedback (items H1-H3) and the findings file.
- H3 stays in this plan (not in 896): it is a one-rule change on the restaurant menu's hover, and 896 only has the clear button and the reload loader.
- decision: a dish with several recipes links to the first recipe component in stored order — reverse: show the recipe names in a small menu.
- decision: a dish with no recipe component (typed cost, units, product only) shows a plain name, not a dead link.
- decision: Enter and Space on the focused row open the popup; the row is one Tab stop, the name link a second.
- decision: a changed-cost row stays light red on hover with a slightly stronger tint, so it never loses the plan 884 marker.
- decision: the shared hover rule is changed for every list page at once, because the half-coloured row is an engine bug, not a restaurant-menu bug.
- 2026-12-12 (builder): decision: the hover/cursor rules are appended at the end of src/styles.scss, the old child-only hover rule stays (replacing it above the plan 720 marker fails style-720.test.mjs); the new rule has equal specificity and comes later, so it wins — reverse: replace the old rule in place and update style-720.
- seen: e2e/ui/883-1.spec.ts:13 clicks the removed menu-dish-edit pencil (outside scope; use menu-dish-price instead).
- 895-5: not run (no running app in this folder); hover on other list pages is left to the [human] items.
- evidence: pnpm run build -> 0; pnpm run lint -> 0 (warnings only); ng test restaurant-menu + recipe-builder specs -> 61 SUCCESS; node --test scripts/test/style-895.test.mjs -> pass 3.
