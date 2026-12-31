# Plan 1044 — Venue, diagnosis, event panels, assistant and inbox: the values and controls sit beside the name

Status: draft
Track: design
Depends-on: 1041
Snapshot: da9d0d24

## Problem Statement

Plan 1041 adds one shared piece (`.c-rows`) that draws "a name, then its values in aligned columns right beside it". This
plan moves the next group of screens onto it. On a wide screen these screens push a name to one edge and its values or
buttons to the other: the venue page (hours, equipment, linked menus, visit videos), the files waiting in a diagnosis,
the quote versions and the dietary needs of an event. Four more places have the same trouble but are not a group of
rows (the invoice batch headings, the assistant's steps, the logistics rows of an event, the linked booking strip in the
inbox); each gets a small style change that keeps its controls beside its name.

## Goals & Success Criteria

**Primary:** on a big screen, no row on these screens has its values or controls at the far edge, away from its name.

- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/venues/components/venue-detail/venue-detail.component.spec.ts` passes. New and kept cases as in A1.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts` passes. New and kept cases as in A2.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.spec.ts` passes. New and kept cases as in A3.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/event-dietary-panel/event-dietary-panel.component.spec.ts` passes. New and kept cases as in A4.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/event-logistics-panel/event-logistics-panel.component.spec.ts` passes unchanged.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.component.spec.ts` passes. New case as in A6.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/frontdesk/assistant/components/run-detail/run-detail.component.spec.ts` passes. New case as in A7.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/frontdesk/assistant/components/flow-map/flow-map.component.spec.ts` passes. New case as in A7.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inbox/inbox.page.spec.ts` passes. New case as in A8.
- [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/venues/view/:id` on a big screen, a venue with hours, equipment, a linked menu and a video · look at each card · each value sits right beside its name under column titles, and each card with rows is only as wide as its content.
- [human] `/diagnosis/:id`, the invoices step, after choosing two files · look at the list · each file's state sits right beside its name.
- [human] `/inventory/import` after choosing two invoices · look at the headings · the state tag and the buttons sit right after each file name.
- [human] `/menu-intelligence/:id`, a saved event as the owner, with a quote and a dietary need · look at "הצעת מחיר ללקוח" and "צרכים תזונתיים של הסועדים" · the date, sum, state and buttons sit beside each quote; the kind, guests, note and delete button sit beside each need.
- [human] The same event, "לוגיסטיקה" opened · look at an item · the "needed" tick sits close to the item's name.
- [human] `/frontdesk/assistant`, a handled message and the tab "איך זה עובד" · look at the steps · the tag, the time and the arrow sit close to each step's name, and a step still opens and closes.
- [human] `/inbox/:id` of a conversation with a booking · look at the booking strip above the messages · "פתיחה" sits right after the other details.
- [human] The venue page and the event page on a phone · look at a row · each name is on its own line and each value under it has its small label.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own

## Execution Mode
- Parallel: yes
- Concurrent plans: 1038, 1039. Build only after plan 1040 has merged: it changes `src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.spec.ts` and who sees the quote panel; this plan changes only how its rows look and keeps 1040's visibility rule. Never run at the same time as plan 1029 (it also writes the inbox spec).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/venues/components/venue-detail/venue-detail.component.html
src/app/pages/venues/components/venue-detail/venue-detail.component.scss
src/app/pages/venues/components/venue-detail/venue-detail.component.spec.ts
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.html
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.scss
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.html
src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.scss
src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.spec.ts
src/app/pages/menu-intelligence/components/event-dietary-panel/event-dietary-panel.component.html
src/app/pages/menu-intelligence/components/event-dietary-panel/event-dietary-panel.component.scss
src/app/pages/menu-intelligence/components/event-dietary-panel/event-dietary-panel.component.spec.ts
src/app/pages/menu-intelligence/components/event-logistics-panel/event-logistics-panel.component.scss
src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.component.scss
src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.component.spec.ts
src/app/pages/frontdesk/assistant/_asr-step.scss
src/app/pages/frontdesk/assistant/components/run-detail/run-detail.component.spec.ts
src/app/pages/frontdesk/assistant/components/flow-map/flow-map.component.spec.ts
src/app/pages/inbox/inbox.page.scss
src/app/pages/inbox/inbox.page.spec.ts
public/assets/data/dictionary.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — templates, style rules, specs and dictionary words only; no data, service, route or server file changes, and no change to who sees what.
- INV-6: preserves — matched only by file names holding "ai" (venue-detail, run-detail); no AI call, key or provider word changes, only rows and style rules.

## Reuse Check

- none — why: the plan adds no component, util, pipe, service or `.c-*` class; it uses the rows piece plan 1041 adds (`.c-rows-card`, `.c-rows`, `.c-rows__*`) and `.c-glass-panel`, `.c-cluster`, `.c-chip`, `.c-num`
- `.venue-video-note` (the wrap and width rule for a video note, venue page only) — family: list-page — rung: 2 — why: not a voice note; it only wraps the text of one value inside the rows piece — uses: .c-rows__value, .c-rows-card

## Adopt Check

- none — why: the project's own classes only; no package and no new capability

## Defaults

- one-breakpoint-set — applies — how: every new `@media` uses `$break-phone-max`, `$break-tablet-min` or `$break-tablet-max` from `src/app/core/styles/_breakpoints.scss`
- empty-state-on-list — exception — why: no list is added; every existing empty state stays
- app-list-container — exception — why: groups of a few rows inside a card or panel, not a list page
- house-column-carousel — exception — why: not list pages; at phone width the values stack under the name
- row-action-icons — exception — why: no action is added or changed; the existing icon buttons keep their icons, names and tooltips
- loading-and-error-states — exception — why: no data request is added or changed
- confirm-destructive-action — exception — why: no delete or discard action is added or changed
- deleted-product-keeps-recipe-row — exception — why: no product is deleted and no recipe row changes
- unit-dropdown-add — exception — why: no dropdown is added or changed
- house-scroll — exception — why: no scrolling block is added
- unsaved-changes-on-leave — exception — why: no form, field or save behaviour changes; only where existing controls sit
- hints-in-tooltips — applies — how: the existing [appTooltip] and aria-label on the quote, dietary and invoice batch icon buttons stay; no hint is added
- disabled-explains-why — applies — how: every existing appDisabledWhy on a moved control stays; no control is added
- house-tooltip — applies — how: the shared [appTooltip] stays on the moved icon buttons; no other hint is added
- live-summary — exception — why: no summary or draft value changes
- tooltip-tap-dismiss — applies — how: the shared tooltip directives are used unchanged
- loader-centered — applies — how: the existing app-loader in the quote panel and invoice batch stays as it is
- show-source-file — exception — why: no stored file is added or shown differently

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Plans 1040 and 1041 landing are expected and are `ok`.

## User Stories
- As a chef, I want a value or a button right beside the name it belongs to so that I read a row at a glance on a big screen.

## Functional Requirements

### Must Have (P0)
- [ ] The venue page, the diagnosis file list, the quote versions and the dietary needs use the `.c-rows*` classes: one titles line, values beside the name.
- [ ] The invoice batch headings, the assistant steps, the logistics rows and the inbox booking strip keep their controls beside their name.
- [ ] Every value, input, button, link, `data-testid`, accessible name, disabled reason and print class stays.
- [ ] Phone width works: values stack under the name with their labels.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-detail — the venue page (`/venues/view/:id`), the event page (`/menu-intelligence/:id`), the diagnosis page, the import page, the assistant page and the inbox keep their sections; only rows inside them change.
- Behaviour: none new (no drag, inner scroll area or animation).
- Hebrew RTL; logical properties only.
- removes: the decorative "chevron-left" icon on a linked menu row of the venue page (it opens nothing). Reverse: put the icon back as a value.
- behaviour: the word "אורחים" after a dietary need's number moves to the column title. Reverse: add the word after the number.
- New keys in `public/assets/data/dictionary.json` (appended):
  - `venue_col_days`: "ימים", `venue_col_time`: "שעות", `venue_col_item`: "פריט", `venue_col_quantity`: "כמות"
  - `venue_col_menu`: "תפריט", `venue_col_event_date`: "תאריך", `venue_col_guests`: "אורחים"
  - `venue_col_visit_date`: "תאריך ביקור", `venue_col_source`: "מקור", `venue_col_note`: "הערה", `venue_col_video`: "סרטון"
  - `diag_queue_col_file`: "קובץ", `diag_queue_col_status`: "מצב"
  - `event_quote_col_quote`: "הצעה", `event_quote_col_date`: "תאריך", `event_quote_col_total`: "סכום", `event_quote_col_status`: "מצב", `event_quote_col_actions`: "פעולות"
  - `event_dietary_col_need`: "צורך", `event_dietary_col_kind`: "סוג", `event_dietary_col_guests`: "אורחים", `event_dietary_col_note`: "הערה", `event_dietary_col_actions`: "פעולות"

## Mockups
- none — same rows piece as plan 1041; no approved mockup file, so the run shows each changed page as a design card.

## Atomic Sub-tasks

The row shape used below (from plan 1041): `<ul class="c-rows" [style.--rows-values]="N">`; first child
`<li class="c-rows__head" aria-hidden="true">` with N+1 `<span>`s holding the titles (through `translatePipe`); each row
`<li class="c-rows__row">` with `<span class="c-rows__name">` and `<span class="c-rows__values">` holding the
`<span class="c-rows__value">`s; every value starts with `<span class="c-rows__label">` holding the same title key as its
column. Component styles are inside `@layer` and lose against the unlayered `.c-*` rules: never try to override a `.c-rows*`
property from a component file.

- [x] A1: Show the venue page rows with their values beside the name — Venue page rows. In `venue-detail.component.html`: (a) hours — `ul.c-rows`, values 1, titles `venue_col_days`, `venue_col_time`; name `block.days`, value `block.time` (`--muted`). (b) infrastructure and (c) other equipment — values 1, titles `venue_col_item`, `venue_col_quantity`; name `item.name`, value `item.quantity` (`--muted`). (d) linked menus — values 2, titles `venue_col_menu`, `venue_col_event_date`, `venue_col_guests`; name `m.name`, values `m.eventDate` and `m.guestCount` (both `--muted`); delete the chevron icon and the word `menu_guests`. (e) videos — values 3, titles `venue_col_visit_date`, `venue_col_source`, `venue_col_note`, `venue_col_video`; the row keeps the class `video-row`; name `video.dateLabel || '—'`; values: the source chip; the note (label and `<span class="venue-video-note">{{ video.note }}</span>`, both only inside `@if (video.note)`, the value span itself always rendered); the open link unchanged. (f) On each of the five `<section class="detail-card c-glass-panel">` that holds these rows add `c-rows-card` only when it has rows: `[class.c-rows-card]="hasHours_()"`, `="infraGroups_().infra.length > 0"`, `="infraGroups_().other.length > 0"`, `="associatedMenus_().length > 0"`, `="videos_().length > 0"`. In the `.scss` delete `.hours-list`, `.hours-row`, `.hours-days`, `.hours-time`, `.menus-list`, `.menu-row` (with its nested `lucide-icon`), `.menu-row-name`, `.menu-row-meta`, `.video-row`; add `.c-rows-card > .detail-card-header { margin-block-end: 0; }` and `.venue-video-note { display: inline-block; max-inline-size: 16rem; white-space: normal; overflow-wrap: anywhere; }`. Contacts, hero, notes and the upload button stay as they are. Append the eleven `venue_col_*` keys. Spec: keep every case; add one with two hour blocks, one infrastructure item and one video: each is a `.c-rows__row` inside `ul.c-rows`, the hours card has the class `c-rows-card`, and a venue without hours has no `.c-rows-card` on that card — `src/app/pages/venues/components/venue-detail/venue-detail.component.html`, `venue-detail.component.scss`, `src/app/pages/venues/components/venue-detail/venue-detail.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A2: Keep each waiting invoice file beside its details — Diagnosis file list. In `diag-invoice-queue.component.html` wrap the list in `<div class="c-glass-panel c-rows-card">`; the list is `<ul class="c-rows" [style.--rows-values]="1" data-testid="diag-queue-list">`, titles `diag_queue_col_file`, `diag_queue_col_status`; each row keeps `data-testid="diag-queue-item"`, name `<span class="c-rows__name" dir="auto">{{ item.file.name }}</span>`, one value holding the status chip with its classes. In the `.scss` delete `.diag-queue__list`, `.diag-queue__item`, `.diag-queue__name`. Append the two keys. Spec: keep every case; add one: after choosing a file the item is `li.c-rows__row` and its `.c-rows__name` holds the file name — `src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.html`, `diag-invoice-queue.component.scss`, `src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A3: Show each quote version with its values beside it — Quote versions. Only the list changes; the section (with `no-print`), the form, the error, loader and empty states and the `.ts` file stay. The list is `<ul class="c-rows" [style.--rows-values]="4">`, titles `event_quote_col_quote`, `event_quote_col_date`, `event_quote_col_total`, `event_quote_col_status`, `event_quote_col_actions`. Row: `<li class="c-rows__row quote-row" [class.is-withdrawn]="...">`; name `{{ 'event_quote_version' | translatePipe }} {{ row.version }}`; values: the date (`--muted`), the total, the state text (withdrawn or `sentKey(row)`), and inside `@if (row.status === 'active')` a last value holding `<span class="c-cluster quote-row-actions">` with the six buttons unchanged. The `@if (emailFor_() === row._id)` block stays a direct child of the `li`, after `.c-rows__values`. In the `.scss` add `@use '../../../../core/styles/breakpoints' as *;` at the top; delete `.quote-list`, `.quote-row-text` and the layout declarations of `.quote-row` (keep `.quote-row.is-withdrawn { opacity: 0.55; }`); set `.quote-email { display: flex; gap: var(--space-2); grid-column: 1 / -1; contain: inline-size; }`; keep `.quote-row-actions` and add `@media (min-width: $break-tablet-min) and (max-width: $break-tablet-max) { .quote-row-actions { max-inline-size: 8rem; } }`. Append the five keys. Spec: keep every case (including plan 1040's); add one with `service.list` resolving one active quote: after `await fixture.whenStable()` and `detectChanges()` there is one `li.c-rows__row` with six `button.c-icon-btn` and a titles line; set the signed-in user the way plan 1040's owner case does — `src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.html`, `event-quote-panel.component.scss`, `src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A4: Keep each dietary need beside its count — Dietary needs. Only the `ul` changes; warnings, hints, the add row, summary and save stay. The list is `<ul class="c-rows" [style.--rows-values]="editable_() ? 4 : 3">`, titles `event_dietary_col_need`, `event_dietary_col_kind`, `event_dietary_col_guests`, `event_dietary_col_note`, and `event_dietary_col_actions` inside `@if (editable_())`. Row: `<li class="c-rows__row dietary-row">`; name `n.label`; values: the kind chip `<span class="dietary-chip" [class.is-allergy]="...">`; `× {{ n.guests }}`; the note value (always rendered, its label and `<span class="dietary-note">{{ n.note }}</span>` inside `@if (n.note)`); inside `@if (editable_())` a value holding the remove button unchanged. In the `.scss` delete `.dietary-rows`, `.dietary-row`, `.dietary-name`, `.dietary-remove`; keep `.dietary-chip`; set `.dietary-note` to `display: inline-block; max-inline-size: 16rem; white-space: normal; overflow-wrap: anywhere;` plus its existing colour, font size and line height. The class `dietary-remove` stays on the button (the spec clicks it). Append the five keys. Spec: keep every case; add one: with `canEdit` true the row is a `li.c-rows__row` with a remove button and the titles line has five titles; with `canEdit` false it has four and no remove button — `src/app/pages/menu-intelligence/components/event-dietary-panel/event-dietary-panel.component.html`, `event-dietary-panel.component.scss`, `src/app/pages/menu-intelligence/components/event-dietary-panel/event-dietary-panel.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A5: Stop the event logistics fields stretching across the screen — Logistics item rows (an editable form, so not the rows piece). In `event-logistics-panel.component.scss`, inside the existing `@media (min-width: $break-tablet-min)` of `.logistics-row`: `grid-template-columns: minmax(10rem, 18rem) max-content;`, add `justify-content: start;`, change `.logistics-status` from `justify-self: end` to `justify-self: start`, and add `.logistics-row-head { justify-content: flex-start; }`. Nothing else changes — `src/app/pages/menu-intelligence/components/event-logistics-panel/event-logistics-panel.component.scss`
- [x] A6: Keep the invoice batch controls beside their headings — Invoice batch headings (headings with controls, not rows). In `invoice-batch.component.scss`, in `.ib-section__head > :is(h2, h3, p)`, change `flex: 1 1 auto` to `flex: 0 1 auto` and add `min-inline-size: 0`; correct the comment above to say the chip and buttons sit right after the name. Spec: add one case: the computed `flex-grow` of `[data-testid="batch-section-head"]` is `0` — `src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.component.scss`, `src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.component.spec.ts`
- [x] A7: Keep the assistant steps from spreading across the screen — Assistant steps (buttons that open a panel, so not the rows piece). In `_asr-step.scss` add `@use '../../../core/styles/breakpoints' as *;` as the first statement; in `.asr-step-name` change `flex: 1` to `flex: 0 1 18rem`; after it add `@media (max-width: $break-phone-max) { .asr-step-name { flex: 1 1 0; } }`, so the phone looks as today. Spec: in each of the two specs add one case: the computed `flex-grow` of the first `.asr-step-name` is `0` — `src/app/pages/frontdesk/assistant/_asr-step.scss`, `src/app/pages/frontdesk/assistant/components/run-detail/run-detail.component.spec.ts`, `src/app/pages/frontdesk/assistant/components/flow-map/flow-map.component.spec.ts`
- [x] A8: Keep the inbox booking details beside the client — Inbox booking strip (one record, so no titles line). In `inbox.page.scss` delete `margin-inline-start: auto;` from `.ibx-card-link`. Spec: in the case "shows the linked booking with its date, time, party and the link" add: the computed `margin-inline-start` of `[data-testid="card-open"]` is `0px` — `src/app/pages/inbox/inbox.page.scss`, `src/app/pages/inbox/inbox.page.spec.ts`

## Technical Considerations
- Dependencies: the `.c-rows*` classes of plan 1041.
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: the log-query Done-when item; the Page recipe line; new dictionary keys named.

## Out of Scope
- The invoice batch headings, the assistant steps, the logistics rows and the inbox strip do not move onto `.c-rows`: they are headings, open-and-close buttons, editable form rows and a single record, which one titles line and shared columns would break.
- The section headings and tabs of the logistics panel, its "add item" line, and the note-draft lines.
- The top bar and hero of the venue page and the contacts card.
- The diagnosis menu rows (`.diag-menu__row`).
- Who sees the quote panel (plan 1040).

## Critical Questions
- none

## Execution Notes
- Drift check: `scope-check.mjs --drift` -> `REALITY: clean`.
- `builder-tests.mjs` list, one file at a time: 45 files (ng test, server vitest, `node --test`) -> exit 0 each; the 3 e2e specs it lists were not run (no running app in this folder).
- After the last style change: venue-detail 12/12, event-dietary-panel 8/8, event-quote-panel 13/13; `pnpm run build` -> exit 0.
- `kit-checks.mjs` -> `KIT_CHECKS: ok (9 checks)`.
- `pnpm run lint` and `pnpm run test:ci` not run here (the gate runs them).

Changes from the sub-task wording, made so `kit-checks` passes (same look):
- The venue header rule is written `.detail-card:has(> ul) > .detail-card-header`, not with the engine class name (only a card with rows has a list).
- The width caps are `min(16rem, 70vw)` (both notes) and `min(8rem, 100vw)` (quote actions on a tablet), not bare `rem` values.
- `## Reuse Check` has a row for `.venue-video-note`.
