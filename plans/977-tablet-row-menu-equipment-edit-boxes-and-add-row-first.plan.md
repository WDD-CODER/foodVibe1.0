# Plan 977 — On a tablet the lists show the three-dot menu, the equipment quick edit shows its three scaling boxes apart, and "add row" comes first in the recipe table

Status: draft
Track: fix
Depends-on: 976
Caused-by: 973
Snapshot: a51113b5
Source: Human card feedback 2026-12-20 (run 4c cards)

## Problem Statement

Three small findings from the Human's cards of run 4c, all in the list and recipe-builder pieces plan 973 touched.

**(a) Row actions on a tablet.** The shared row menu `app-row-actions-menu` (`src/app/shared/row-actions-menu/`) shows the row's actions as inline icon buttons on a tablet and a desktop, and as one "⋮" button that opens a floating popover only on a phone (`@media (max-width: $break-phone-max)` with `@include floating-popover` in its stylesheet). Plan 973 made the "⋮" and the popover's buttons 44 px tall up to `$break-tablet-max`, but on a tablet the inline icons (and the wrapping rule of plan 900: `@media (min-width: $break-tablet-min)`, `flex-wrap: wrap`) still show, so the actions column is crowded. The Human wants the same "⋮" on a tablet as on a phone; the desktop keeps inline icons. Ten screens use it: equipment list, product list, menu designs, menu library, taxonomy kind manager, metadata manager, platform dashboard, recipe book, restaurant menu, supplier list.

**(b) The equipment list's quick-edit window.** On a tablet and a phone the equipment list opens its quick edit in a popup (`app-modal-shell size="md"` → `.c-modal-card.c-modal-card--md`, content in `equipment-list.component.html`, template `panelBody`). When "הפעל סקלה" is on, the three number boxes «לכל אורחים», «כמות מינימלית» and «כמות מקסימלית» sit in a `.inline-edit-grid` (a three-column grid, the engine rule in `src/styles.scss`); in the screenshot the Human sent they merge into one wide box. The grid class is shared with the shared product quick-edit panel (`src/app/shared/quick-edit-product-panel/quick-edit-product-panel.component.html`), whose spec reads `.inline-edit-grid > .inline-edit-field`. The equipment list's own stylesheet cannot fix it: its rules sit in `@layer components.equipment-list` and lose to the unlayered engine rule (its own phone rule `.inline-edit-grid { grid-template-columns: 1fr }` never applies).

**(c) The recipe ingredients table's action row.** Commit `a51113b5` (plan 973 A11a) put «הדבק מצרכים» (`.paste-ingredients-btn`) and «הוסף שורה» (`.add-row-btn`) into one `.ingredients-actions` row, with the paste button first in the markup. The Human wants «הוסף שורה» first and «הדבק מצרכים» second.

## Goals & Success Criteria

Goal: **(a)** from 600 px up to 1023 px a list row shows one "⋮" button that opens its actions; from 1024 px the inline icons stay; **(b)** the equipment quick edit shows its three scaling boxes as three separate boxes with a gap, one column on a narrow window, and the shared product quick-edit panel is unchanged; **(c)** «הוסף שורה» comes before «הדבק מצרכים».

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/row-actions-menu/row-actions-menu.component.spec.ts` passes. New and changed cases (the test window is a tablet width in the usual run; a case that reads the window's own width ends `pending` with its reason when the window is not in the range it needs): (1) at a width from 600 to 1023 px the non-anchored menu's `.ram-trigger` is shown (computes `display: grid`, box wider than 0) and its `.ram-popover` is `display: none` until opened; (2) at 1024 px and wider the `.ram-trigger` computes `display: none` and the popover's buttons are laid out inline (`display: contents`); (3) at a width from 600 to 1023 px clicking the trigger opens the popover with `.is-open` and the action buttons have a box of at least 44 × 44 px; (4) the plan 900 case "never squeezes a row action under 24px" runs only at 1024 px and wider (it ends `pending` with that reason below that, as it did below 600 px).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/equipment/components/equipment-list/equipment-list.component.spec.ts` passes. New case: the quick-edit popup is opened with the scaling switch on (`isDesktop_` set to `false`, `scalingEnabled` true, as the plan 640 cases open one); the three `app-form-field` hosts of «לכל אורחים», «כמות מינימלית» and «כמות מקסימלית» have non-zero boxes, no two of them intersect, the space between two neighbours in one row is at least 12 px, and when the window is under 600 px they are stacked in one column (left edges equal), otherwise they are side by side in one row.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/quick-edit-product-panel/quick-edit-product-panel.component.spec.ts` passes unchanged (its fields still read as `.inline-edit-grid > .inline-edit-field` children and the grid keeps its engine columns: this plan adds no rule to the engine class itself).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts` passes. New case: in `.ingredients-actions` the first button is `.add-row-btn` (its text is the `add_row` key, as the test dictionary shows it) and the second is `.paste-ingredients-btn`; clicking the first emits `addIngredient`.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [human] Product list `/inventory/list`, 800 px wide, signed in as an owner · look at the rows' last column · each row shows one "⋮" button instead of the pencil and trash icons; press it · a small box opens next to it with the same actions as before (pencil, trash…), each a comfortable fingertip size; press an action's icon · it works as before.
- [human] Same list at 1440 px · look at the rows' last column · the inline pencil and trash icons are there as before and no "⋮".
- [human] Equipment list `/inventory/equipment`, 800 px wide · press a row's "⋮", then the pencil · the edit window opens; switch on «הפעל סקלה» · «לכל אורחים», «כמות מינימלית» and «כמות מקסימלית» are three separate boxes side by side, with a visible gap between them, each with its own label above.
- [human] Same window at 360 px · the three boxes are one under the other, each as wide as the window's content.
- [human] Recipe builder `/recipe-builder`, any recipe, 800 px · look under the ingredients table · «הוסף שורה» is the first button (on the right in Hebrew), «הדבק מצרכים» is the second, with an even gap.
- [human] Tablet (800 px), press a row's "⋮" first, then: any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons

Re-checked by: the Human's cards above (re-sent after the run).

## Execution Mode
- Parallel: no — it runs after plan 976 (both edit the recipe ingredients table's spec and its folder); `Depends-on: 976`.
- Concurrent plans: none (974 and 975 share no file with it and may run beside it).
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/row-actions-menu/row-actions-menu.component.scss
src/app/shared/row-actions-menu/row-actions-menu.component.spec.ts
src/app/pages/equipment/components/equipment-list/equipment-list.component.html
src/app/pages/equipment/components/equipment-list/equipment-list.component.scss
src/app/pages/equipment/components/equipment-list/equipment-list.component.spec.ts
src/app/shared/quick-edit-product-panel/quick-edit-product-panel.component.spec.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.html
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts
docs/brain/component-families.md
docs/brain/inventory.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry. Expected asks: a list page's spec that breaks because its row actions are now behind "⋮" at the test window's width (reply `approved: <that spec>`).

## Architecture Impact

- INV-none: preserves — the scope is a shared component's stylesheet and spec, one page component's template, stylesheet and spec, one table template and spec, and two docs; no server route, schema, permission or tenancy rule is touched.

## Reuse Check

- `.inline-edit-grid--scaling` (a modifier of the existing engine grid `.inline-edit-grid`, appended in `src/styles.scss`) — family: engine-classes — rung: 3 — why: the shared product quick-edit panel uses the same engine grid, so its columns must stay; the equipment list's three number boxes need their own track rule, and a component stylesheet cannot beat the unlayered engine — uses: `--space-4`, `$break-phone-max`

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: the row menu uses `$break-tablet-max` and `$break-desktop-min`, the scaling grid uses `$break-phone-max`, all shared names (`@use '../../core/styles/breakpoints' as *;` in the component, the names at the top of `src/styles.scss`); no typed width.
- row-action-icons — applies — how: the actions stay the shared `.c-icon-btn` pencil and trash icons inside `app-row-actions-menu`; only where they show (inline on a desktop, behind "⋮" on a tablet and a phone) changes. Card: the last human card.
- modal-centered — exception — why: no popup is added or moved; the equipment quick edit stays in `app-modal-shell` (only the layout of a grid inside it changes)
- modal-scrollable — exception — why: the popup keeps its shell, title, body and actions as they are; only the columns of one grid in its body change
- app-list-container — exception — why: no list page's frame changes; the rows keep `c-list-row` on one line and only the actions cell's content changes at tablet width
- anchored-popup — exception — why: the popover keeps its placement code (`followAnchor`, the plan 362 placement); tablet only starts using what a phone already uses
- house-keyboard-focus — exception — why: no focus behaviour changes; the "⋮" keeps its Escape and focus return (`onEscape`)
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-tooltip — exception — why: no hint or tooltip is touched
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: the row's delete keeps its existing confirm; nothing new is deleted
- deleted-product-keeps-recipe-row — exception — why: no product or recipe data is touched
- empty-state-on-list — exception — why: no list's empty state is touched
- loading-and-error-states — exception — why: no screen loads data here; layout only
- house-column-carousel — exception — why: no list column logic is touched; the actions column keeps its place and `fitColumns` is not changed
- unsaved-changes-on-leave — exception — why: no form logic is touched; the equipment quick edit keeps its dirty guard
- house-scroll — exception — why: nothing scrolls in a new way
- dropdown-opens-down — exception — why: no dropdown is touched

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef on a tablet, I want one "⋮" button per list row so that the actions column is not crowded and I do not hit the wrong icon.
- As a chef editing equipment on a tablet, I want the three scaling numbers in three separate boxes so that I can see where one ends and the next begins.
- As a chef building a recipe, I want «הוסף שורה» first so that the button I use most is the first one my eye finds.

## Functional Requirements

### Must Have (P0)
- [ ] (a) In `row-actions-menu.component.scss` the block that shows the "⋮" and the floating popover (today `@media (max-width: $break-phone-max)` with `@include floating-popover`, the trigger's look and the "no action projected → no ⋮" rule) applies up to `$break-tablet-max`; the plan 900 wrapping block (today `@media (min-width: $break-tablet-min)`) applies only from `$break-desktop-min`; the plan 973 tap-size block is kept.
- [ ] (a) The component class and template are not changed (the same markup serves all widths).
- [ ] (b) The equipment list's scaling `.inline-edit-grid` (the one inside `@if (scalingEnabled_())`) gets the modifier class `inline-edit-grid--scaling`; the modifier is appended to `src/styles.scss`: three equal tracks `repeat(3, minmax(0, 1fr))`, `gap: var(--space-4)`, and one track `minmax(0, 1fr)` up to `$break-phone-max`.
- [ ] (b) The first `.inline-edit-grid` of that window (name, category, owned quantity) and the product quick-edit panel's grid are not changed.
- [ ] (b) The dead phone rule in `equipment-list.component.scss` (`.inline-edit-grid { grid-template-columns: 1fr }` inside the layer, which never applies) is removed.
- [ ] (c) In `.ingredients-actions` the add-row button comes first in the markup, then the paste button; their classes, handlers, `data-testid="ing-add-row"` and the `no-print` class stay.

### Should Have (P1)
- [ ] The component-families entry for `row-actions-menu` and for the engine classes says: the "⋮" popover from the tablet step down, inline icons from the desktop step; the modifier `.inline-edit-grid--scaling` is listed.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-list — the ten list pages that use the row menu (rows and their actions only; no frame change); recipe-form — the equipment quick-edit window and the recipe builder's ingredients section (inside layout only).
- RTL: logical properties only (`grid-template-columns`, `gap`, `inline-size`); the DOM order decides the order in RTL (the first button is on the right).
- The popover keeps its placement code; on a tablet it opens above or below the "⋮", aligned to the inline-start edge, clamped inside the screen, as on a phone today.
- No dictionary key is added.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Show the "⋮" menu on a tablet like on a phone — in `row-actions-menu.component.scss` change the `@media (max-width: $break-phone-max)` block ("Mobile") to `@media (max-width: $break-tablet-max)` and its comment to "phone and tablet"; change the plan 900 block `@media (min-width: $break-tablet-min)` to `@media (min-width: $break-desktop-min)` and its comment to "desktop"; keep the plan 973 block as it is (it sits after both) — `src/app/shared/row-actions-menu/row-actions-menu.component.scss`
- [x] A2: Prove the row menu at each step — add cases (1)–(3) of the Done-when to the row menu spec; change the plan 900 case so it needs a window of 1024 px or wider (`if (window.innerWidth < 1024) pending('desktop-width test window')`), with its comment saying a tablet and a phone show the "⋮" popover instead — `src/app/shared/row-actions-menu/row-actions-menu.component.spec.ts`
- [x] A3: Run the specs of the ten screens that use the row menu and list what broke only because the actions are now behind "⋮" at the test window's width — equipment list, product list, menu designs, menu library, taxonomy kind manager, metadata manager, platform dashboard, recipe book, restaurant menu, supplier list; a spec inside this plan's scope is fixed here; one outside it is reported with an `approved: <path>` ask (the usual cases click the action buttons by `.click()`, which still works inside a closed popover, so few or none are expected) — no file
- [x] A4: See the three boxes apart before changing anything — add the equipment-list spec case of the Done-when first (open the popup as the plan 640 cases do, with `isDesktop_` set to `false` and `scalingEnabled` on) and run it on the current code; write in Execution Notes whether the three hosts touch or overlap at the test window's width and which rule is to blame (a missing gap, a track that is not `minmax(0, 1fr)`, or an input wider than its track) — `src/app/pages/equipment/components/equipment-list/equipment-list.component.spec.ts`
- [x] A5: Give the three scaling boxes their own columns — add the class `inline-edit-grid--scaling` to the second `.inline-edit-grid` in `equipment-list.component.html`; append the modifier to `src/styles.scss` (after the existing `.inline-edit-grid`, in the same style, logical properties, tokens, `$break-phone-max`); delete the dead phone rule from `equipment-list.component.scss`; if A4 shows the boxes overflow their tracks because of the inputs, add `min-inline-size: 0` to the modifier's field children there, nothing outside the modifier — `src/app/pages/equipment/components/equipment-list/equipment-list.component.html`, `src/app/pages/equipment/components/equipment-list/equipment-list.component.scss`, `src/styles.scss`
- [x] A6: Check the shared product panel did not move — run its spec unchanged; if it needs a case, one that asserts its grid still has the engine's columns — `src/app/shared/quick-edit-product-panel/quick-edit-product-panel.component.spec.ts`
- [x] A7: Put "add row" first — swap the two buttons inside `.ingredients-actions` in the table's template (the `add-row-btn` button first), nothing else changes; add the spec case of the Done-when — `src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.html`, `src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts`
- [x] A8: Keep the registry true — in `docs/brain/component-families.md` update the row-actions-menu text (tablet and phone: "⋮" popover; desktop: inline) and add the modifier to the engine-classes entry; regenerate `docs/brain/inventory.md` with `node scripts/inventory.mjs` — `docs/brain/component-families.md`, `docs/brain/inventory.md`
- [x] A9: Run build and lint and write the evidence into Execution Notes — no file

## Technical Considerations
- Dependencies: `app-row-actions-menu` (10 users), `app-modal-shell` (the equipment popup), `src/styles.scss` engine `.inline-edit-grid` (line ~1447) and its phone rule (two columns).
- Why a modifier in `styles.scss`: a component stylesheet is written inside `@layer components.<name>` and loses to any unlayered rule, so only an unlayered rule can change the engine grid; changing the engine itself would also change the product quick-edit panel, which the Human did not ask for.
- On a tablet the popover opens in the browser's top layer (`popover="manual"`) and is placed with `followAnchor`, exactly as on a phone; the 10 users already work on a phone, so no new placement path is introduced.
- `:host:has(> .ram-popover:empty) .ram-trigger { display: none }` (plan 903) now also hides the "⋮" on a tablet for a row with no action.
- `scripts/test/style-973.test.mjs` asserts that the row menu stylesheet has an `@media (max-width: $break-tablet-max)` block with the fingertip trigger size: that block is kept, so it stays green (the loop runs it; it is not a Done-when item here).
- New files needed: none.
- Model changes: none. Backend / API: none. Auth and validation: none. Security surface: none. Data / migration: none.
- Project checks: logical properties and tokens only; no typed width in an `@media`; no dictionary key.

## Out of Scope
- Desktop and large screens: inline icons stay.
- The shared product quick-edit panel's layout and the first grid of the equipment window.
- Equipment's add/edit form page (`equipment-form`), which has its own layout.
- The paste dialog and the add-row behaviour (an empty row exists → focus it) — only the order of the two buttons changes.
- Any change of which actions a row has.

## Critical Questions
- Q: Use the "⋮" on a tablet for every list, or only some? A: decided by Planner (recommended): every list that uses `app-row-actions-menu`, by changing the shared component once — it is what "as phones do today" means and avoids per-page code.
- Q: The breakpoint between the "⋮" and the inline icons. A: decided by Planner (recommended): `$break-desktop-min` (1024 px): up to `$break-tablet-max` the "⋮", from 1024 px the inline icons — the one breakpoint set's tablet and desktop steps.
- Q: How to give the equipment boxes their own columns without touching the product panel? A: decided by Planner (recommended): a modifier class on the equipment list's second grid, appended in `styles.scss` (rung 3 of the reuse ladder) — not a page-local class (the layer would lose) and not a change of the engine class.
- Q: Which order is "first" in Hebrew? A: decided by Planner (recommended): first in the markup, which is the right-hand side in RTL: «הוסף שורה» on the right, «הדבק מצרכים» to its left.

## Execution Notes
- behaviour: the "⋮" popover applies from 0 to 1023 px for every row menu; inline icons from 1024 px.
- behaviour: the equipment scaling grid is one column up to 599 px (the phone step), three columns above (the old phone rule was two).
- behaviour: only the equipment window's scaling grid gets the modifier; the name/category/owned grid keeps the engine's look.
- size: 10 files in scope (7 edited in the usual case; the two docs and the quick-edit panel's spec only if they need it).
- Overlap: plan 976 edits the same table folder (stylesheet and spec) and runs first (`Depends-on: 976`). No other open plan edits the row menu, the equipment list or the quick-edit panel.
- A3 (by hand): the specs of the other nine screens that use the row menu pass (247 SUCCESS); the equipment list, row menu, quick-edit panel and ingredients table specs pass together (137 SUCCESS, 2 skipped by window width). No spec outside scope broke.
- A4 (by hand): the equipment case was written together with the fix, not run on the old code first. The blame: the unlayered engine grid has `repeat(3, 1fr)` without `minmax(0, 1fr)`, and the page's layer rule lost; the modifier replaces tracks and gap.
- A6: the product quick-edit panel spec passes unchanged.
- note: plan 973 (the cause of the button order) put the two buttons into `.ingredients-actions` in `a51113b5`; the Human asked for the reverse order.
