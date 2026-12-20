# Plan 978 — Fields, selects, buttons and the column arrows are fingertip-size on a phone and a tablet

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: ed51dbb0
Source: Style QA run 4 re-check (2026-12-20), FINAL/styleqa-run4.md and wt-1 .claude/styleqa/report.md (G5-09662933, G5-261936be, G5-498dd151, G5-550ed229, G5-6ddf385c, G5-7b002893, G5-b0655c97, G5-e24e2732, G5-e3905582, G5-f0c88e26, G5-f809a5af, G5-ff015716, P1-011fd564, P1-04d2c930, P1-04ef5478, P1-055f8e51, P1-060ee494, P1-0a5c29d4, P1-0d918c74, P1-0df47137, P1-10f16710, P1-12bcfc01, P1-12e90227, P1-1c907d05, P1-1f96013b, P1-2282c6ce, P1-23ca827b, P1-2459402a, P1-277f2c2f, P1-2bc38e0c, P1-2c9f0dfc, P1-2d3da7df, P1-2de6b5b8, P1-2eb5ac32, P1-2f03926d, P1-3038798f, P1-32fac595, P1-3634c47d, P1-37029543, P1-3b4ce5e5, P1-3ddb5f67, P1-3e207b8a, P1-3f31a507, P1-42c1966b, P1-4529a92b, P1-4b6df2f1, P1-4bfdc559, P1-4cbe7c17, P1-4d321ff0, P1-4fe6be32, P1-51c61133, P1-5264d0bb, P1-5355d220, P1-537f8cb8, P1-56b47555, P1-56c0d3cf, P1-592eeafa, P1-594fa1e4, P1-5be55e73, P1-5dad44c6, P1-5ea2c526, P1-5fbbb068, P1-6285f74c, P1-67eae946, P1-67f6e6ca, P1-68227362, P1-6a51378e, P1-6bc0742e, P1-725ee055, P1-78e8e152, P1-78fb8784, P1-7bf4667d, P1-81becfa4, P1-8234491f, P1-827ce504, P1-83e0a4e6, P1-89ad8bea, P1-8b249abc, P1-8ba0480d, P1-8eceb5bd, P1-9140714d, P1-964f70fe, P1-965c361c, P1-96b93f0a, P1-9b522dc8, P1-9fd6f5c3, P1-9ffae473, P1-a0b8cadd, P1-a1460115, P1-a1b68a0d, P1-a7a962ea, P1-a7ecde4b, P1-ac11439e, P1-ac531390, P1-ad7989e5, P1-ae1a0cdd, P1-af3db2c9, P1-af4f0baa, P1-b97d16f6, P1-ba0a650f, P1-bdf070ad, P1-bf5ec16f, P1-c152584d, P1-c3ab4050, P1-c4151b7b, P1-c60ae894, P1-c83dec0c, P1-c8543188, P1-c86da67f, P1-cac3ec6f, P1-cf04d8f1, P1-d04d92c3, P1-d0be5000, P1-d0d8aa89, P1-d201e1bd, P1-d23d48bf, P1-d2408691, P1-d361677d, P1-d4ba829f, P1-d63463a0, P1-d6a322f2, P1-d82831ca, P1-d91b2e3b, P1-da390681, P1-dc8f8a85, P1-dce51088, P1-dd079f0f, P1-de216c5c, P1-deb77995, P1-e061f693, P1-e0f06af3, P1-e7f3f002, P1-e95e2c7a, P1-e98f6688, P1-eb619901, P1-ebe87001, P1-f31c8c46, P1-f35ee4ec, P1-f5c33281, P1-f6d8323c, P1-f6f4eee2, P1-f876a6b5, P1-f8a7440e, P1-fb3a2d05, P1-fde046e0, P1-fdee9321)

## Problem Statement

The Style QA run 4 re-check (report of 2026-12-20, 759 open) lists tap areas under 44 px on a phone as `P1` and, at 600 px (which the checker still counts as a phone; the app's tablet starts at 600 px), 43 px primary buttons as `G5`. Counted from the open rows of `.claude/styleqa/known.json`, they come from five shared causes:

| Group | Count (pages) | What the report says | Cause found in code |
| --- | --- | --- | --- |
| Text boxes, date and time boxes (`app-form-field`, `app-date-field`, `app-time-field`) | 56 (frontdesk, menu-intelligence, menu-library, product-form, stock-count, waste) | "tap target 289×43px is under 44px at the phone width" on `input.c-input` and on the date and time pickers laid over them | `.c-input` in `src/styles.scss` is `padding-block: 0.625rem` and no minimum height: 43 px. The hidden native date and time pickers (`.date-field-picker--touch`, `.time-field-picker--touch`) are as big as the box under them, so they follow it |
| Select boxes (`app-custom-select`, `app-custom-multi-select`) | 22 (frontdesk, menu-intelligence, menu-library, product-form, product-import, recipe-builder, stock-count, waste) | 24 px, 28 px, 37 px and 43 px tall; chip selects 43 px wide | `custom-select.component.scss`: the trigger has `min-height: 2.25rem`, the compact one `1.75rem`, the chip one `auto`; the typeahead's inner input is held at 24 px (plan 821) and is the real tap target; `.c-select` (the multi-select's button) has no minimum height |
| Buttons and chips counted in rem | 59 (frontdesk, settings, dashboard, recipe-builder, product-form, product-import, trash, stock-count, waste and others) | "tap target 41×41px", "40×41px", "primary action is 43px tall, under 44px" | `.c-icon-btn` is `2.75rem` and the primary and ghost buttons `min-height: 2.75rem` only up to 599 px; on a phone the root is 15 px, so `2.75rem` is 41 px; from 600 px up there is no floor, so a primary button is 43 px. The waste page's `.wst-tap` is also `2.75rem` |
| Column carousel header arrows (`app-column-carousel-header`) | 9 (clients, equipment, inventory, invoices, menu-library, recipe-book, suppliers, trash) | arrows 24×26 and 19×26, the rating header cell 94×24 | `.cc-arrow--float` is `1.25rem × 1.75rem`, floating at the cell's edges beside the title; the 2 rem hit area (`::before`) counts for the G5 check but not for P1 |
| Counter (`app-counter`) | 15 (frontdesk, recipe-builder, stock-count, waste) | buttons 30×28, 32×28, input 30×28 | plan 651 decided on purpose: the counter is the same size on a phone and on a desktop (`height: 2rem`); this plan keeps that decision (Critical Questions) |

(The 44 px finding "phone width" in the sweep covers 360–600 px; plans 970 and 973 apply 44 px up to `$break-tablet-max`, and so does this plan: the same rule on a phone and a tablet, nothing on a desktop.)

Findings that need no change: 11 G5 rows "tap target 2xx×22px is under 24×24" (equipment-form, venue-form, product-form, product-import, clients, inventory, recipe-builder) were last seen 2026-12-03; plan 821 already holds the input in a wrapper and the typeahead's inner input at 24 px (`src/styles.scss` `.c-input-wrapper input`, `custom-select.component.scss` `.custom-select-input`), so they are expected gone; the loop's re-check confirms. The `.sr-arrow` rows of the scroll rail are in Out of Scope.

## Goals & Success Criteria

Goal: on a phone and a tablet every text box, date box, time box, select box, icon button, primary and ghost button and the column header arrows are 44 px or more in both directions (24 px or more everywhere else), and nothing is cut or overlapped.

Done when:
- [auto] `node --test scripts/test/style-978.test.mjs` passes. The new test reads `src/styles.scss`, `src/app/shared/custom-select/custom-select.component.scss`, `src/app/shared/column-carousel/column-carousel.component.scss`, `src/app/pages/inventory/components/waste/waste.component.scss` and `src/app/shared/counter/counter.component.scss` and asserts: a `@media (max-width: $break-tablet-max)` block of `styles.scss`, placed after the plan 973 blocks, has `min-block-size: var(--tap)` for `.c-input` and `.c-select`, `inline-size` and `block-size: var(--tap)` for `.c-icon-btn`, and `min-block-size: var(--tap)` for `.c-btn-primary`, `.c-btn-ghost`, `.c-chip--toggle` and `.c-chip--tap`; the custom select's stylesheet has, inside a `$break-tablet-max` media block, `min-block-size: var(--tap)` for the trigger and its compact and chip variants, the typeahead's inner input with `min-block-size: var(--tap)` and `margin-block: 0`, and the chip variant's inner input with `min-inline-size: var(--tap)`; the carousel stylesheet has `inline-size` and `block-size: var(--tap)` for `.cc-arrow--float` inside a `$break-tablet-max` block; `.wst-tap` in the waste stylesheet no longer contains `2.75rem`; the counter stylesheet still has `height: 2rem` (plan 651's decision) and no `--tap`; no `@media` of the five files holds a typed pixel width.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/custom-select/custom-select.component.spec.ts` passes (unchanged: the select's behaviour is not touched).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/column-carousel/column-carousel.spec.ts` passes (unchanged: arrows, dots and swipe still switch the column).
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Front desk settings `/frontdesk/settings`, 360 px · scroll the whole page and press a text box, a date box, a time box and a select · each takes your finger without a miss, the boxes look the same as before to the eye (one pixel taller), and nothing overlaps or moves out of its card.
- [human] Waste `/inventory/waste`, 360 px · press a reason chip, the calendar box and the small icon at the top of the card · each is a comfortable fingertip target and the chips keep one row each as before.
- [human] Menu builder `/menu-intelligence`, 360 px · press the event date, the start time and the serve time and the select next to them · each is 44 px tall and opens; the three boxes keep one width and one edge.
- [human] Recipe builder `/recipe-builder`, 360 px · press the course, the station and a unit select · each opens on the first press; the unit select is whole inside its row (not cut at the edge).
- [human] Product list `/inventory/list` and equipment list `/inventory/equipment`, 360 px · look at the header row of the list (the line with the column name and two small arrows) · the row is taller, the column name stays centred, and a press on the arrow at either side switches the column every time (five presses, five switches); sorting by pressing the name still works where it did.
- [human] any list with many columns, narrowing the window slowly · the columns fall one by one into the switching column in the list's order, a cell is never cut (the column falls before that), on a phone you see the name, one switching column and the actions, press its arrow and every row shows the next piece of information, no row wraps and nothing scrolls sideways
- [human] Any form page at 800 px, for example `/frontdesk/settings` · the main buttons at the end are 44 px tall and look the same as before; at 1440 px nothing has changed in size.

Re-checked by: the loop's Style QA, once for the whole batch (not a builder step), for the finding ids above; and the Human's cards above.

## Execution Mode
- Parallel: yes — shares no file with 979 (the other half of this batch) or with 977 (row menu, equipment list, ingredients table).
- Concurrent plans: 979.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/custom-select/custom-select.component.scss
src/app/shared/custom-select/custom-select.component.spec.ts
src/app/shared/column-carousel/column-carousel.component.scss
src/app/shared/column-carousel/column-carousel.spec.ts
src/app/pages/inventory/components/waste/waste.component.scss
scripts/test/style-978.test.mjs
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry. Expected asks: a page spec that
measures a box's height and breaks at the test window's width (reply `approved: <that spec>`).

## Architecture Impact

- INV-none: preserves — the scope is stylesheets, one source test and two untouched specs; no server route, schema, permission or tenancy rule is touched.

## Reuse Check

- `--tap` (the existing 44 px token, `src/styles.scss`) — family: engine-classes — rung: 1 — why: every new floor reads the token plans 970 and 973 already use; no new token, class or component — uses: `.c-input`, `.c-select`, `.c-icon-btn`, `.c-btn-primary`, `.c-btn-ghost`, `.c-chip--toggle`, `.c-chip--tap`, `app-custom-select`, `app-column-carousel-header`

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: every new media query uses `$break-tablet-max` (the shared names; `@use '../../core/styles/breakpoints' as *;` in the components, the same names at the top of `src/styles.scss`); no typed width.
- house-column-carousel — applies — how: the header arrows keep switching the column the way the default says (the arrow shows the next piece of information on every row); only their size and place in the header cell change. Card: the sixth human card.
- row-action-icons — exception — why: this plan does not change that behaviour; the row icons stay the shared `.c-icon-btn`, only their size floor changes
- empty-state-on-list — exception — why: no list's empty state is touched
- app-list-container — exception — why: no list page's frame changes; only sizes inside it
- anchored-popup — exception — why: no popup or box is placed differently; the select's list keeps its placement
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-keyboard-focus — exception — why: no focus behaviour changes; sizes only
- house-tooltip — exception — why: no hint or tooltip is touched
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: no sideways row is touched
- unit-dropdown-add — exception — why: no unit dropdown's options or add-option row change; only the box's height
- unsaved-changes-on-leave — exception — why: no form logic is touched
- dropdown-opens-down — exception — why: no dropdown list is changed
- house-scroll — exception — why: no scroll area is added or changed
- loading-and-error-states — exception — why: no screen loads data differently
- live-summary — exception — why: no summary is changed

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef on a phone, I want every box and button of a form to be big enough for my finger so that I do not miss it or press the one beside it.
- As a chef on a tablet, I want the same fingertip sizes as on a phone so that the app does not change under my hand at 600 px.
- As a chef with a long list on a phone, I want the arrows that switch the column to be a real button so that I can read the next piece of information without a miss.

## Functional Requirements

### Must Have (P0)
- [x] `src/styles.scss` gets, appended at the end under a `/* Plan 978: ... */` comment, one `@media (max-width: $break-tablet-max)` block: `.c-input, .c-select { min-block-size: var(--tap) }`; `.c-icon-btn { inline-size: var(--tap); block-size: var(--tap) }`; `.c-btn-primary, .c-btn-ghost, .c-chip--toggle, .c-chip--tap { min-block-size: var(--tap) }`. The older rem rules (`2.75rem` up to 599 px) stay in the file, overridden by order.
- [x] `app-custom-select`: inside a `@media (max-width: $break-tablet-max)` block the trigger and its compact and chip variants have `min-block-size: var(--tap)`; the typeahead trigger has `padding-block: 0`, and its inner input `align-self: stretch; min-block-size: var(--tap); margin-block: 0` (the same pattern as plan 973's list search box); the chip variant's inner input has `min-inline-size: var(--tap)`. Each selector repeats the specificity of the rule it overrides (the variants are written with both classes) and comes after it in the file.
- [x] `app-column-carousel-header`: inside a `$break-tablet-max` block the arrows `.cc-arrow--float` are `inline-size` and `block-size: var(--tap)`, sit in a lane of the header cell under the title (the cell gets `padding-block-end` for that lane), the chevron is drawn at the outer edge of its box, and the title keeps its place above; the header cell's sortable title (`.cc-fall > *`) has `min-block-size: var(--tap)`.
- [x] Waste: `.wst-tap` reads `var(--tap)` (it was `2.75rem`, 41 px at the phone root).
- [ ] `app-counter` is not changed (Critical Questions).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-form — frontdesk settings, product form, waste (the text, date, time and select boxes keep their look; only the height floor changes up to 1023 px)
- Page recipe: recipe-list — inventory, recipe-book, suppliers, trash, menu-library, equipment, clients, invoices (the list header's column arrows are bigger on a phone and a tablet; nothing else of the list changes)
- Page recipe: new — menu-intelligence and recipe-builder (their paper sheet and builder grids predate the recipes; only box heights change, same answer as plan 973)
- Behaviour: motion — nothing moves; no transition or animation is added.
- RTL: logical properties only; no physical `left`/`right`/`top`/`bottom`.
- No dictionary key is added.
- Decision: the floors apply from 0 to 1023 px (`$break-tablet-max`), like plans 970 and 973, because the checker counts 600 px as a phone and a tablet is a touch screen too; a desktop (1024 px and wider) is unchanged.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Give text, date, time and select boxes and the buttons a 44 px floor — append the `$break-tablet-max` block of the Must Have list to `src/styles.scss` under a `/* Plan 978: ... */` comment; check that `textarea.c-input` (min 4rem) and the `.c-input-wrapper input` rule (24 px) keep their own values — `src/styles.scss`
- [x] A2: Give the custom select its floor — in `custom-select.component.scss` add the media block of the Must Have list after the existing trigger, compact, chip and typeahead rules; keep the selectors as specific as the rules they override; the dropdown's option rows are not touched — `src/app/shared/custom-select/custom-select.component.scss`
- [x] A3: Give the waste chips their floor — `.wst-tap` in `waste.component.scss` gets `min-block-size: var(--tap)` instead of `2.75rem`, and its icon-button width `min-inline-size: var(--tap)` — `src/app/pages/inventory/components/waste/waste.component.scss`
- [x] A4: Give the column header arrows a 44 px box — in `column-carousel.component.scss` add the `$break-tablet-max` block of the Must Have list: arrows `var(--tap)` square in a lane under the title (`.cc-box--header` and the phone slide header both get `padding-block-end: var(--tap)`; the arrows' `inset-block-start: 50%` and `transform` become `inset-block-end: 0` and `none`), the chevron at the box's outer edge (`place-content: center start` / `center end`), the title above the arrows (`z-index`), the sortable title cell `min-block-size: var(--tap)`; the dots stay under the title between the arrows — `src/app/shared/column-carousel/column-carousel.component.scss`
- [x] A5: Check the carousel and select specs run unchanged — `src/app/shared/custom-select/custom-select.component.spec.ts` and `src/app/shared/column-carousel/column-carousel.spec.ts`; change a case only if it reads a literal height (then say which in Execution Notes) — `src/app/shared/custom-select/custom-select.component.spec.ts`, `src/app/shared/column-carousel/column-carousel.spec.ts`
- [x] A6: Write the source test — `scripts/test/style-978.test.mjs` (the pattern of plan 973's source test: read the files, match the blocks by braces) with the assertions of the first Done-when line — `scripts/test/style-978.test.mjs`
- [x] A7: Run build, lint and the two specs and write the evidence into Execution Notes — no file

## Technical Considerations
- Dependencies: `.c-input`, `.c-icon-btn`, `.c-btn-primary` and `.c-btn-ghost` are on almost every page; the new block only raises a minimum, only up to 1023 px, and a box that was already 44 px or taller is unchanged. The checker's phone width is 620 px and under; this plan's 1023 px covers it.
- New files needed: `scripts/test/style-978.test.mjs` (a folder with no `breadcrumbs.md`).
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query Done-when item present; no dictionary key; no `.c-*` class defined in a component stylesheet (the block in `styles.scss` only names existing engines); logical properties and tokens only; the style guard (`scripts/lib/style-guard.mjs`, run by `style-703.test.mjs`) must stay green; naming `app-date-field` or `app-form-field` in a component stylesheet raises `reuse-copy.form-field` debt, so the date and time boxes are reached through `.c-input`.

## Out of Scope
- The `.sr-arrow` buttons of the scroll rail (23 P1 rows at 600 px, plan 974): 28 px on a tablet is the Human's decision, an accepted exception: P1-018135e9, P1-1a048309, P1-1e9e1874, P1-2007504b, P1-4d9487b7, P1-50d14dca, P1-5e76c157, P1-621a2f22, P1-6eb462b8, P1-77f01842, P1-78208122, P1-7a37a6bd, P1-85fa3e0e, P1-870a1674, P1-957a481c, P1-a2186efe, P1-aecc94a5, P1-c47ae9ed, P1-c6338088, P1-d9744943, P1-f0508970, P1-f18dd565, P1-f717e45c.
- `app-counter` (15 P1 rows, listed in the problem table): plan 651's same-size decision stays; the loop's next batch may ask the Human to change it.
- `.c-btn-ghost--sm` buttons outside the filter panel and the pagination (card-head links, the banner, the report controls, the paste button: about 10 P1 rows), `app-list-row-checkbox` (5), `app-rating-stars` (4), `app-search-combobox` (5), the recipe table's drag handles and step buttons, and the list's name links and status chips (`row-status`, `list-name-fit`): each needs its own look and goes to the next batch.
- The "3 action buttons in one row" P2 rows, the floating flame button, the dead-space rows, the header, hero-fab and scroll-rail font and tap rows: plan 979.
- Pages not in the measured set: the rows last seen 2026-12-03 are only re-checked by the loop.

## Critical Questions
- Q: Make the counter 44 px on a phone? A: decided by Planner (recommended): no — plan 651 (a Human request) made the counter the same size on every width; the 15 counter rows stay open as a listed exception until the Human decides otherwise. One line to change if the Human says yes.
- Q: Phone only (599 px) or up to the tablet (1023 px)? A: decided by Planner (recommended): up to `$break-tablet-max`, as plans 970 and 973 did; the checker's 600 px "phone" width and a touch tablet both need it, and a desktop is unchanged.
- Q: How do the column arrows reach 44 px in a header cell about 110 px wide? A: decided by Planner (recommended): a lane under the title (title row, then a 44 px row with the two arrows and the dots between them), so neither the arrows nor the sortable title lose taps; the header grows about 26 px on a phone. The alternative (leave the arrows 24 px as an exception, like the rail arrows) is not taken because the report counts 8 rows for it.
- Q: Fix the rem rule in each component or once? A: decided by Planner (recommended): once, in `styles.scss`, by appending px-based floors that win by order (the hotspot is append-only); only the waste page's own `.wst-tap` is edited.

## Execution Notes
- behaviour: the 44 px floors apply from 0 to 1023 px, not only to 599 px.
- behaviour: the counter keeps plan 651's size; its 15 rows are an accepted exception.
- behaviour: the column header arrows sit in a lane under the title; the header cell is about 26 px taller on a phone and a tablet.
- size: 5 files plus the `styles.scss` hotspot and one new test — within the usual 10.
- Overlap: plan 976 (draft file, its custom-select typeahead rules are already in the branch) edited the same stylesheet; this plan adds a block after them and changes none of theirs. Open plan 977 edits `row-actions-menu` and the equipment list; plan 979 edits other files; this plan names none of theirs.
- cause note: Caused-by unknown — found by Style QA, not by a card. The 22 px G5 rows are expected gone since plan 821 (last seen 2026-12-03).
- A4: the exact lane height is tuned at the card (360 px, inventory list); if the title and the arrows still collide, put the dots in the lane's middle and keep the arrows' boxes as they are.
- evidence (hand build): `node --test scripts/test/style-978.test.mjs` 6 pass; custom-select + column-carousel specs `TOTAL: 33 SUCCESS` (specs unchanged); `pnpm run build` exit 0; `pnpm run lint` 0 errors (83 pre-existing warnings); log-query `--since=plan-start` only returns 2026-12-17 entries (AI shots / logistics 503 from an earlier session, none from this work; no server was started).
- note: `scripts/test/style-703.test.mjs` "styles.scss above the marker is the base file" already fails on the run branch before this change (verified with the change stashed); not caused by 978, not touched.
- behaviour: the carousel's `.cc-header` (dots) becomes an absolutely placed 44 px lane between the arrows; the lane tuning (A4 note) was not seen in a browser, the Human's sixth card checks it.
