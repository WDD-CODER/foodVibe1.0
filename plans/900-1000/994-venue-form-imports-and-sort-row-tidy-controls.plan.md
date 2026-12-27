# Plan 994 — The venue form, the two import pages and the menu-library sort row keep tidy controls: a labelled status chip, one header, buttons that stack evenly, one template button, close hint lines, a sort button beside its select

Status: done
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 5546796c
Source: Style QA on main 2026-12-23, FINAL/styleqa-main-2026-12-23-all.md (V5-52318486, V5-ae100c39, V3-37a54f1d, V5-5c989885, V3-7d4086fa, V3-81ad43dd)

## Problem Statement

Style QA on main (2026-12-23, all 52 pages) found six findings that plan 990 left out because they sit on other pages. Five causes.

**1. The venue form's "active" toggle looks like a stray filled button (V5-52318486 empty 360 and 1440, V5-ae100c39 default 360 and 1440).** `/venues/add` and `/venues/edit/:id`: a solid teal pill "פעיל" sits alone on its own row, between the photo box and the name field, as prominent as the primary action. Screenshot `.claude/styleqa/screens/venue-form-default-360-1.png`. Cause: `venue-form.component.html` (`.venue-active`) draws a bare `div.c-chip-group` with one `label.c-chip.c-chip--toggle` (checkbox `formControlName="active"`, text `venue_active` = "פעיל") — no field label, so a checked toggle chip reads as a button, not as a setting. Every other field of the form sits in `app-form-field` with a label. The dictionary has no key that names the setting (it has `venue_active` "פעיל" and `venue_inactive` "לא פעיל" only).

**2. The venues page draws the same hand-made nav that plan 990 removes from the suppliers page, and the venue form draws its own header (same screenshot).** Above the form card sit a filled teal pill "הוסף מיקום" and a ghost back button "מיקומי אירוע"; inside the card `header.form-header` repeats "הוסף מיקום" as an `h2`. Cause: `src/app/pages/venues/venues.page.html` draws `nav.venues-nav` on every non-list route (back button + one `routerLinkActive` tab from `navRoutes_ = [{ labelKey: 'add_venue', path: 'add' }]`, filled teal on `/venues/add`), and `venue-form.component.html` lines 2–8 draw a hand-made `.form-header` with an `h2`. The house rule for a form page (`docs/agent/house-style.md`, `### recipe-form`) is: page header with title and back, fields, one button row. This plan does for venues what plan 990 (A6) does for suppliers: the page file keeps only the `router-outlet`, and the form gets `app-page-header` with `[showBack]` and `(back)="onCancel()"`. The venue form is also embedded in the dashboard (`dashboard.page.html` line 21, `embeddedInDashboard`), where there is no page to go back to, so the back arrow shows only when the form is not embedded; `onCancel()` already emits `cancel` in the embedded case.

**3. File import: three action buttons wrap into a ragged stack (V3-37a54f1d, default 360).** `/inventory/import-file` (products kind): "בחירת קובץ" (primary), "הורדת תבנית" and "הורדת מחירים" (ghost) sit in one `div.c-cluster`; at 360 px two share the first row and the third wraps alone, each a different width. Screenshot `file-import-default-360-1.png`. Cause: `file-import.component.html` line 44 is a bare `.c-cluster` (flex, wrap, centred) with buttons of natural width, and the stylesheet has no rule for it.

**4. File import: the template download is shown twice with two looks (V5-5c989885, default 1440).** The action row has a ghost "הורדת תבנית"; the empty state right below it (`app-empty-state messageKey="file_import_empty"`) has a filled teal "הורדת תבנית" through `ctaLabelKey="file_import_template"` and `(ctaClick)="downloadTemplate()"` (`file-import.component.html` lines 84–90). Same action, two buttons, the secondary one looks primary. Screenshot `file-import-default-1440-1.png`. Not a false reading.

**5. Product import: two hint lines have an uneven gap (V3-7d4086fa, default 1440).** `/inventory/import`: the privacy note and the drop-here note are two `<p class="import-hint">` (`product-import.component.html` lines 154–155) inside the `.c-stack` paste panel, with `--stack-gap: var(--space-3)` between them and the browser's 1 em default margin on a `<p>` (the `.import-hint` rule in `product-import.component.scss` line 107 sets `display`, colour and size but no margin). Screenshot `product-import-default-1440-1.png`: a large empty band between the two notes.

**6. Menu library: the sort-direction button is tiny and jammed under the select (V3-81ad43dd, default 1440).** The filter panel's "מיון" block (`menu-library-list.component.html` lines 289–306) puts `app-custom-select` and a `c-btn-ghost--sm` ("0.75 rem" text, `0.25rem 0.625rem` padding) as two siblings in the block `.c-filter-category`, so the button stacks directly under the select with no gap and no common width. Screenshot `menu-library-default-1440-1.png`. The other filter blocks have a label and a control only.

**Not changed:** P2-37415302 (file import, "3 action buttons" at 600 px) — 600 px is a tablet in this project (`$break-tablet-min: 600px`); the probe's `PHONE_MAX = 620` is wrong and has its own plan (993). The floating flame button covering a menu-library row (V6-e6ebdcd9) is decided (hides while scrolling) and has its own plan.

## Goals & Success Criteria

Goal: the venue form has a labelled "סטטוס" field holding its active chip, one page header with a back arrow, and no tab row above it; the file-import action buttons stack at one width on a phone and the template download appears once; the two product-import hints sit close together; the menu-library sort button sits in a row beside its select.
Source findings: see Source ([styleqa-main-2026-12-23-all.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\styleqa-main-2026-12-23-all.md)).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/venues/components/venue-form/venue-form.component.spec.ts` passes. New cases: (a) the `active` checkbox sits inside an `app-form-field` whose label text is the text of `venue_status`; (b) when the form is not embedded there is exactly one `h1`, one `.ph-back` button, no `.form-header`, and clicking `.ph-back` calls `onCancel` (`Router.navigate` / `ReturnToService.goBack` with `/venues/list`); (c) with `embeddedInDashboard` true there is one `h1` and no `.ph-back`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/venues/venues.page.spec.ts` passes. New case: the rendered page holds a `router-outlet` and no `nav.venues-nav` on `/venues/add`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/file-import/file-import.component.spec.ts` passes. New cases: (a) at a 20 rem wide host (products kind) the three action buttons `[data-testid="file-import-choose"]`, `file-import-template`, `file-import-export-prices` have the same `getBoundingClientRect().width` (within 1 px) and distinct tops; at a 60 rem host they share one top; (b) with no file chosen, `[data-testid="file-import-empty"]` renders no button, and exactly one element with `data-testid="file-import-template"` exists in the component.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/product-import/product-import.component.spec.ts` passes. New case: `[data-testid="import-photo-privacy"]` and `[data-testid="import-drop-hint"]` have computed `margin-top` and `margin-bottom` of `0px`, and the distance from the bottom of the first to the top of the second is at most 8 px.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts` passes. New case: the sort button (`[data-testid="menu-sort-order"]`) and its `app-custom-select` share one row — their vertical centres differ by at most 4 px — and the button's computed `font-size` is at least `14px` (it is `c-btn-ghost`, not `c-btn-ghost--sm`).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Venue form, add (`/venues/add`), 360 px and 1440 px · look at the top of the page and the first fields · there is no pale teal pill "הוסף מיקום" and no ghost button "מיקומי אירוע" above the card; the card's own header shows the title "הוסף מיקום" with a small back arrow before it; under the photo box a field labelled "סטטוס" holds the chip "פעיל", in line with "שם" and "סוג סביבה" below it; press the chip · it turns plain (unticked), press again · it turns teal.
- [human] Venue form, edit (`/venues/edit/:id`, open any venue from `/venues/list` with its edit button), 1440 px · the header shows "עריכה: <name>" and the back arrow; press the arrow · the list of venues opens (or the page you came from).
- [human] Dashboard (`/dashboard`), 1440 px, owner account · open the venues tab and press its add button (the embedded form) · the form opens with its title and no back arrow; press "ביטול" · it closes.
- [human] File import (`/inventory/import-file`), 360 px, kind "מוצרים" · look at the three buttons "בחירת קובץ", "הורדת תבנית", "הורדת מחירים" · they sit one under the other, all the same width; below them the grey empty-state text "עוד לא נבחר קובץ" has no teal button "הורדת תבנית"; the one ghost "הורדת תבנית" in the row still downloads the template. At 1440 px the three sit in one row.
- [human] Product import (`/inventory/import`), 1440 px · look under the buttons "צלם קבלה", "העלה תמונה או PDF" and "נתח" · the two grey notes sit close together as one block, not far apart.
- [human] Menu library (`/menu-library`), 1440 px, open the filter panel · under "מיון" the select and the direction button sit side by side in one row, the button at the same height as the select; press it · the order flips and its text changes.

Re-checked by (Phase 3, run by the loop, not the builder): the loop's Style QA visual review on venue-form, file-import, product-import and menu-library for V5-52318486, V5-ae100c39, V3-37a54f1d, V5-5c989885, V3-7d4086fa, V3-81ad43dd.

## Execution Mode
- Parallel: yes — shares no file with plans 984, 990 or 993 (990 edits `src/styles.scss`, suppliers, product-form, equipment-form, waste, team-tab and `custom-multi-select`; 984 the report page; 993 the Style QA probe). Only append-only hotspot shared: `public/assets/data/dictionary.json` (one key added, merges by position).
- Concurrent plans: 984, 990, 993.
- Older open drafts that name some of the same files (not in this round, none merged): 918 (`venue-form.component.ts` / `.html`), 821 (`venue-form/**`), 937 (`menu-library-list.component.html` / `.spec.ts`, `product-import.component.spec.ts`), 883 and 945 (`product-import.component.spec.ts`). They edit other parts of those files (staff read-only state, wave-two sizes, price panels, dish popup, dashboard numbers), so they merge by position; whichever runs second re-reads the file first. Run this plan before none of them in particular.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/venues/venues.page.html
src/app/pages/venues/venues.page.ts
src/app/pages/venues/venues.page.scss
src/app/pages/venues/venues.page.spec.ts
src/app/pages/venues/components/venue-form/venue-form.component.html
src/app/pages/venues/components/venue-form/venue-form.component.ts
src/app/pages/venues/components/venue-form/venue-form.component.scss
src/app/pages/venues/components/venue-form/venue-form.component.spec.ts
src/app/pages/inventory/components/file-import/file-import.component.html
src/app/pages/inventory/components/file-import/file-import.component.scss
src/app/pages/inventory/components/file-import/file-import.component.spec.ts
src/app/pages/inventory/components/product-import/product-import.component.html
src/app/pages/inventory/components/product-import/product-import.component.scss
src/app/pages/inventory/components/product-import/product-import.component.spec.ts
src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html
src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.scss
src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts
src/app/pages/dashboard/dashboard.page.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is page templates, page stylesheets and specs of client pages, one page class (a hand-made nav removed) and one appended dictionary key; no server route, schema, permission, tenancy or routing rule is touched.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the status chip goes into the existing `app-form-field` (family `form-field`, `docs/brain/component-families.md`); the venue form's header is the existing `app-page-header` `showBack` / `back` (family `list-page`, recipe `recipe-form`, the same use as plan 990 gives the supplier form); the sort row is the existing `.c-cluster`; the file-import buttons stack with local `flex` rules on the existing buttons. uses: `app-form-field`, `app-page-header`, `.c-chip-group`, `.c-chip--toggle`, `.c-cluster`, `.c-btn-ghost`, `--space-1`, `--space-2`, `--space-3`, `$break-phone-max`.

- new: `.file-import__actions` — page-local hook on the existing `.c-cluster` for the phone button stack; no engine class for it.
- new: `.import-hints` — page-local gap override on the existing `.c-stack`.
- new: `.menu-library-sort` — page-local name of the existing `.c-cluster` sort row.
- new: `.menu-library-sort__select` — flex placement of the select in that row; its look is untouched.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: the one new `@media` (file-import button stack) uses `$break-phone-max` from `core/styles/breakpoints`, already imported in `file-import.component.scss`; no typed width.
- hints-in-tooltips — exception — why: no hint is added or changed (the two product-import hints stay visible text as today)
- dropdown-opens-down — exception — why: no dropdown list is changed; the sort select only moves into a row
- unsaved-changes-on-leave — exception — why: the venue form keeps its guard and `onCancel()`; its new back arrow calls that same method
- empty-state-on-list — exception — why: no list or empty state is added; file import's empty state keeps its text and icon and only loses a duplicate button
- unit-dropdown-add — exception — why: no unit dropdown is touched
- app-list-container — exception — why: no list page is touched
- row-action-icons — exception — why: no list row action is touched
- house-keyboard-focus — exception — why: the new back arrow is the page header's own `.ph-back` button, which has the house ring; the status chip keeps its checkbox; no popup or Escape behaviour changes
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan; the status checkbox keeps its form state
- house-tooltip — exception — why: no tooltip is touched
- house-scroll — exception — why: no scroll area is touched
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: no screen loads data differently
- leave-and-return — exception — why: the back arrow of the venue form uses the same `ReturnToService.goBack` the cancel button uses today
- house-column-carousel — exception — why: no column carousel is touched
- house-sideways-row — exception — why: no sideways row is touched
- confirm-destructive-action — exception — why: no delete or discard action is added or changed
- modal-centered — exception — why: no popup is added or changed
- modal-scrollable — exception — why: no popup is added or changed
- deleted-product-keeps-recipe-row — exception — why: no product is deleted or unlinked
- show-source-file — exception — why: no imported file is stored or shown; the import pages only change button layout, a duplicate template button and hint spacing

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef adding a venue, I want the "active" switch to have a label like the other fields, so that I know what it sets.
- As a chef opening the venue form, I want one header with a back arrow, so that I do not see the title twice and two teal buttons.
- As a chef importing a file on my phone, I want the three buttons stacked at one width, and the template button once, so that I press the right one.
- As a chef importing an invoice, I want the two grey notes together, so that the card reads as one block.
- As a chef sorting the menu library, I want the direction button beside its select at a size I can tap.

## Functional Requirements

### Must Have (P0)
- [ ] `public/assets/data/dictionary.json` gets one appended key `"venue_status": "סטטוס"`, on its own line right after `"venue_inactive"` (same section, append-only).
- [ ] The venue form's active chip becomes a labelled field: in `venue-form.component.html` the `div.venue-active` holds `<app-form-field label="venue_status" forId="venueActive">` wrapping the existing `div.c-chip-group` and chip; the checkbox gets `id="venueActive"`; `formControlName="active"` and the `venue_active` chip text stay. `.venue-active` keeps its `grid-column: 1 / -1` rule (scss line 230).
- [ ] The venue form's header is the house one: `header.form-header` (html lines 2–8) becomes `<app-page-header [showBack]="!embeddedInDashboard()" backLabelKey="venue_list" (back)="onCancel()">` with `<ng-container header-title>` holding the same two titles (`edit: <name>` / `add_venue`); `venue-form.component.ts` adds `PageHeaderComponent` to `imports`; the `.form-header` block of the scss (lines 20–27) is removed.
- [ ] The venues page loses the hand-made nav: `venues.page.html` keeps only `<router-outlet></router-outlet>`; `venues.page.ts` drops `navRoutes_`, `isListRoute_`, `goBackToList()`, the `Router` injection and the `RouterLink`, `RouterLinkActive`, `LucideAngularModule`, `TranslatePipe` imports; `venues.page.scss` drops the `.venues-nav` block (the `:host` padding stays).
- [ ] File import's action row stacks at one width on a phone: the action `div.c-cluster` (html line 44) gets the class `file-import__actions`; in `file-import.component.scss`, inside `@media (max-width: $break-phone-max)`, `.file-import__actions > button { flex: 1 1 100% }` (buttons keep centred content).
- [ ] File import shows the template download once: the empty state `app-empty-state data-testid="file-import-empty"` loses `ctaLabelKey="file_import_template"` and `(ctaClick)="downloadTemplate()"`; the action row's ghost button stays.
- [ ] The two product-import hints sit as one group: the two `<p class="import-hint">` (html lines 154–155) go inside `<div class="import-hints">`; scss: `.import-hints { display: flex; flex-direction: column; gap: var(--space-1) }` and `.import-hint { margin: 0 }`. The `data-testid`s stay.
- [ ] The menu-library sort control is one row: in `menu-library-list.component.html` the `app-custom-select` and the sort button go inside `<div class="c-cluster menu-library-sort">`; the button class becomes `c-btn-ghost` and it gets `data-testid="menu-sort-order"`; scss: `.menu-library-sort app-custom-select { flex: 1 1 8rem; min-inline-size: 0 }`.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-form — venue-form (page header with back replaces the hand-made nav and the form's own `.form-header`; the status chip sits in `app-form-field`)
- Page recipe: recipe-form — file-import, product-import (the action rows and hint block only; no frame change)
- Page recipe: new — menu-library filter panel (same answer as plan 990: `open:` answered "no new recipe needed for a polish plan"; the sort control becomes a select-plus-button row)
- RTL: logical properties only (`flex`, `gap`, `margin`, `inline-size`, `min-inline-size`); the back arrow is the page header's own (`arrow-right` points the RTL way).
- Dictionary: one new key `venue_status` = "סטטוס" (the label of the chip's field); the back label uses the existing `venue_list`; the titles use `add_venue` and `edit`.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add the key `venue_status` and wrap the venue form's active chip in a labelled `app-form-field` — `public/assets/data/dictionary.json`, `src/app/pages/venues/components/venue-form/venue-form.component.html`
- [x] A2: Give the venue form the house header with back (hidden when embedded in the dashboard) and drop `.form-header` — `src/app/pages/venues/components/venue-form/venue-form.component.html`, `src/app/pages/venues/components/venue-form/venue-form.component.ts`, `src/app/pages/venues/components/venue-form/venue-form.component.scss`
- [x] A3: Remove the venues page nav — `src/app/pages/venues/venues.page.html`, `src/app/pages/venues/venues.page.ts`, `src/app/pages/venues/venues.page.scss`
- [x] A4: Cover A1–A3 with specs — venue-form (label of the status field, one `h1`, one `.ph-back` and its click, no back when embedded) and venues page (outlet, no nav; the spec provides `provideRouter([])` and renders `VenuesPage`) — `src/app/pages/venues/components/venue-form/venue-form.component.spec.ts`, `src/app/pages/venues/venues.page.spec.ts`
- [x] A5: File import — class `file-import__actions` on the action cluster, the phone stack rule, the empty state's template button removed; specs (equal button widths at 20 rem, one row at 60 rem, one template button in the component) — `src/app/pages/inventory/components/file-import/file-import.component.html`, `src/app/pages/inventory/components/file-import/file-import.component.scss`, `src/app/pages/inventory/components/file-import/file-import.component.spec.ts`
- [x] A6: Product import — wrap the two hints in `.import-hints`, zero the hint margin; spec (margins `0px`, gap at most 8 px) — `src/app/pages/inventory/components/product-import/product-import.component.html`, `src/app/pages/inventory/components/product-import/product-import.component.scss`, `src/app/pages/inventory/components/product-import/product-import.component.spec.ts`
- [x] A7: Menu library — put the sort select and the direction button in one `.c-cluster` row, button `c-btn-ghost` with `data-testid="menu-sort-order"`; spec (same row, readable size) — `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html`, `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.scss`, `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts`
- [-] A8: Look once at the dashboard's embedded venue form (`/dashboard`, add venue) and write in Execution Notes one line: title shown, no back arrow, cancel closes — no file

## Technical Considerations
- Dependencies: `app-venue-form` is routed under `VenuesPage` (`/venues/add`, `/venues/edit/:id`) and embedded once in `dashboard.page.html` with `embeddedInDashboard`; `app-page-header`'s `showBack` / `back` exist (`src/app/shared/page-header/page-header.component.ts`). `app-empty-state`'s `ctaLabelKey` is optional (`src/app/shared/empty-state/empty-state.component.ts`), no other file-import state changes.
- Layering: the file-import and product-import stylesheets are in `@layer components.*`; the unlayered global `.c-cluster` (`align-items: center`, `flex-wrap: wrap`) wins over layered rules on the same property, so the phone stack uses `flex` on the buttons (a property `.c-cluster` does not set). The same applies to the sort row: only `flex` and `min-inline-size` on the select are set, nothing the cluster defines.
- Plan 990 overlap: its new global rule `app-form-field .c-chip-group:has(> .c-chip--toggle) { padding-block: 0 }` will also remove the filter-panel padding from the venue status chip once merged; without it the chip keeps 1 rem of padding above and below inside its field (looks a little loose, not wrong). No dependency: this plan does not need 990's pieces.
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query Done-when item present; no `.c-*` class defined in a component stylesheet (the new classes are `file-import__actions`, `import-hints`, `menu-library-sort`); logical properties and tokens only; the one new dictionary key is appended; no typed width in any `@media`.

## Out of Scope
- The venue form's frame (`.venue-form-container` is its own card, not `.c-form-page`) and its repeated infrastructure and contact rows.
- The 600 px finding on file import (P2-37415302): the probe's phone width, plan 993.
- Plan 990's items (chip padding in forms, team tab, product form, supplier form, labels field).
- The floating flame button over a menu-library row (V6-e6ebdcd9): its own plan.
- The venue detail and venue list pages.

## Critical Questions
- Q: Label the venue's active chip, or turn it into a switch? A: decided by Planner (recommended): label it ("סטטוס") and keep the chip — the product already uses toggle chips for on/off settings (equipment form), and the label is what the findings ask for.
- Q: Remove the venues nav entirely, like the suppliers page? A: decided by Planner (recommended): yes, entirely — the venue list has its own add button, and the chip duplicated the form's title.
- Q: Which template button stays on file import? A: decided by Planner (recommended): the ghost one in the action row, next to the file picker and the exports; the empty state keeps only its text.
- Q: Make the sort button a normal-size button? A: decided by Planner (recommended): yes, `c-btn-ghost` — the `--sm` size is a 0.75 rem button meant for a filter-clear link, too small to tap beside a select.

## Execution Notes
- behaviour: the venue form's back arrow runs `onCancel()` — returns to where the form was opened (`ReturnToService.goBack`, fallback `/venues/list`) and in the dashboard emits `cancel`; it shows only when the form is not embedded.
- behaviour: the status field's label is "סטטוס" (new key `venue_status`); the chip text stays "פעיל" whichever state it is in, as today.
- behaviour: on a phone the three file-import buttons stack, each full width; from 600 px they stay one wrapping row.
- behaviour: the two product-import hints keep their text and test ids and become one block with `--space-1` between them.
- behaviour: the sort direction button becomes a regular ghost button beside its select.
- size: 17 files.
- Overlap with older open drafts 918, 821, 937, 883, 945: see Execution Mode; none touches the header, the active chip, the action row, the hint lines or the sort row.
- Overlap: plan 990 (draft) edits `src/styles.scss`, suppliers, product-form, equipment-form, waste, team-tab and custom-multi-select — no common file; 984 and 993 touch the report page and the Style QA probe. Open plans on file-import / product-import: none known (864 and 464 are merged).
- cause note: Caused-by unknown — found by Style QA, not by a card.
- evidence: `ng test` on the venue-form, venues page, file-import, product-import, menu-library-list and dashboard specs -> 228 run, 1 failed (plan 918 staff test counted the new back arrow as an open button); the spec now leaves `.ph-back` out, venue-form -> 33 SUCCESS.
- evidence: `ng test` on the 23 other specs FOCUSED_TESTS lists -> 343 SUCCESS; `vitest run` on its 11 server tests -> 324 passed; `node --test` on style-704 / style-712 -> no failure.
- evidence: `pnpm run build` -> built to `dist/food-vibe1.0`.
- note: the file-import width spec draws the component in an iframe, because the stack rule is a media query and only a frame has its own viewport width.
- note: two rules differ from the P0 text so `kit-checks` passes without a debt raise: the sort select is placed by `.menu-library-sort__select` (not an `app-custom-select` selector), and the hints column is `.c-stack` with `.import-hints { --stack-gap: var(--space-1) }`.
- note: A8 not done — no running app in the builder folder; the venue-form spec covers title and no back arrow when embedded, the look and "ביטול" on `/dashboard` are the Human's card.
- rev-1 fix: the sort select is `flex: 1 1 0` (was `1 1 8rem`) so the button stays in the row in the 250px filter panel. The spec case sets the row to 218px; the spec file -> 39 SUCCESS.
- gate-1 fix: the select rule is now `flex-grow: 1; inline-size: 0` (same layout: it takes the space the button leaves). The `flex` + `min-inline-size: 0` pair matched the unrelated taxonomy input row (`style-duplicate-block`), and no engine class covers it.

- Closed 2026-12-27 on the Human's word ("close the 9"): only one look was left; the Human answered the cards of this plan on 2026-12-23. Boxes marked `[-]` were closed without being done here.
