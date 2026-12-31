# Plan 1045 — Dashboard cards share lines, phone values are boxed, and the client page follows the detail-page rule

Status: draft
Track: design
Depends-on: 1041
Snapshot: c57a6555

## Problem Statement

Three things the Human showed on 2026-12-31, on top of plans 1041 to 1044:

- The dashboard stacks every card one under another. An almost empty "השבוע בקבלה" card takes the whole width while the price rises card under it takes part of the width, so the page looks broken.
- On a phone the values of a row are hard to tell apart. Every label with its value needs its own shaded box, not only the previous price.
- The client page (`/clients/:id`) does not look like the rest of the app: the header says "כרטיס לקוח" while the name sits in a mostly empty card below; the panels have no headings; the edit button and the tags box stretch across the page; the history is a flat strip outside any panel; the stored source word "manual" shows in English; dates come in two formats; and the phone-only details toggle shows on a computer too.

The Human saw pictures of all three changes and replied `designs ok` on 2026-12-31.

## Goals & Success Criteria

**Primary:** dashboard cards share a line when they fit and a card with no partner takes the full width; on a phone every value of a row is boxed; the client page follows recipe-detail.

- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts --include=src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.spec.ts --include=src/app/pages/dashboard/components/diagnosis-card/diagnosis-card.component.spec.ts --include=src/app/pages/clients/components/client-profile/client-profile.component.spec.ts` passes. New and kept cases: the price rises and diagnoses sections have the class `c-rows-card--fill`; no element has `c-rows__value--boxed`; the client name is inside the page header's `h1` and keeps `data-testid="client-name"`; the history is `ul.c-rows` inside a `.c-glass-panel` with the heading; a `manual` source shows the Hebrew text.
- [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [human] `/dashboard` on a big screen · "השבוע בקבלה" sits on one line beside the price rises card at the same height; a card with nothing beside it is as wide as the others together.
- [human] `/dashboard` with the window narrower than 600px · every label with its value sits in its own shaded box; the product name has no box.
- [human] `/clients/<id>` on a big screen · the client's name is the page title, contact buttons sit in one slim line with merge and "לא ליצור קשר" at the far end, and details sit beside history, each a panel with a heading.
- [human] `/clients/<id>` on a phone · the panels stack in one column and the details panel still opens and closes.

- [human] `/clients/<id>` of a client with no history · open the page · a message in the history panel says there is nothing yet.

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

The one exception to append-only in this plan: inside the plan 1041 block of `src/styles.scss` (added on this same run branch and not yet on main) the worker may edit the phone rules of `.c-rows__value` and `.c-rows__value--boxed`.

```scope
src/styles.scss
public/assets/data/dictionary.json
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.scss
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts
src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.html
src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.scss
src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.spec.ts
src/app/pages/dashboard/components/diagnosis-card/diagnosis-card.component.html
src/app/pages/dashboard/components/diagnosis-card/diagnosis-card.component.scss
src/app/pages/dashboard/components/diagnosis-card/diagnosis-card.component.spec.ts
src/app/pages/dashboard/components/frontdesk-week-card/frontdesk-week-card.component.scss
src/app/pages/dashboard/components/setup-checklist-card/setup-checklist-card.component.scss
src/app/pages/dashboard/components/front-desk-checklist-card/front-desk-checklist-card.component.scss
src/app/pages/dashboard/components/_checklist-card.scss
src/app/pages/clients/components/client-profile/client-profile.component.html
src/app/pages/clients/components/client-profile/client-profile.component.scss
src/app/pages/clients/components/client-profile/client-profile.component.ts
src/app/pages/clients/components/client-profile/client-profile.component.spec.ts
docs/app-guide/client-profile.md
docs/app-guide/dashboard.md
docs/brain/component-families.md
docs/brain/inventory.md
e2e/ui/551-2.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Writing outside the scope requires explicit consent: STOP, name the file and the change, offer `approved: <path>`.

## Architecture Impact

- INV-none: preserves — templates, style rules and dictionary keys only; no data, service, route or server change.

## Reuse Check

- `.c-rows-card--fill` (modifier of the plan 1041 rows card) — family: engine-classes — rung: 3 — why: a rows card that shares a line must take the height and width of its place instead of shrinking to its content — uses: .c-rows-card
- `.dash-small`, `.dash-wide`, `.dash-half` (dashboard page only: the width a card asks for in a shared line) — family: list-page — rung: 2 — why: they only place existing cards on one page — uses: .c-glass-panel
- `.profile-chips`, `.profile-contact`, `.profile-contact__end`, `.profile-panels`, `.profile-timeline`, `.profile-details__tags` (client page only: where the existing pieces sit) — family: list-page — rung: 2 — why: page layout around the shared header, panels and rows — uses: .c-glass-panel, .c-cluster, .c-rows-card
- `.profile-act` (client page only: icon beside the words on a small button, with the phone touch height) — family: engine-classes — rung: 2 — why: the small ghost button sets no icon gap or touch height — uses: .c-btn-ghost--sm

## Adopt Check

- none — why: the project's own classes and components

## Defaults

- one-breakpoint-set — applies — how: `$break-phone-max` from the shared breakpoint names
- empty-state-on-list — applies — how: the client history keeps `app-empty-state` inside its panel
- loading-and-error-states — exception — why: no data request is added or changed
- confirm-destructive-action — exception — why: no delete, merge or block behaviour changes, only where the buttons sit
- app-list-container — exception — why: rows inside a panel, not a list page
- house-column-carousel — exception — why: not a list page; values stack under the name on a phone
- row-action-icons — exception — why: no row action is added
- deleted-product-keeps-recipe-row — exception — why: no product is touched
- unit-dropdown-add — exception — why: no unit dropdown
- house-scroll — exception — why: no scrolling block is added
- unsaved-changes-on-leave — exception — why: no form or field changes; the edit dialog is unchanged
- hints-in-tooltips — exception — why: no hint is added
- anchored-popup — exception — why: no popup is added
- house-tooltip — exception — why: existing tooltips stay
- live-summary — exception — why: no summary changes
- tooltip-tap-dismiss — exception — why: the tooltip directive is not changed
- dropdown-opens-down — exception — why: the tags dropdown keeps its behaviour

- disabled-explains-why — exception — why: no disabled state is added or changed; the existing busy and blocked buttons keep theirs

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`.

## User Stories
- As an owner, I want the dashboard cards to fill the page in tidy lines so that the page does not look broken.
- As a phone user, I want each value boxed with its label so that I do not mix values up.

## Functional Requirements

### Must Have (P0)
- [ ] Dashboard cards wrap into lines of equal height; the last card of a line grows to the full width; hidden cards take no space.
- [ ] Below 600px every rows value with its label is boxed; an empty value shows no box.
- [ ] The client page: name as title, one contact line, details and history as titled panels beside each other, every action and test id kept.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-detail — `/clients/:id`.
- Page recipe: recipe-board — `/dashboard`.
- Hebrew RTL; logical properties only.
- New keys: `client_col_name` "שם", `client_col_kind` "סוג", `client_col_stage` "שלב", `client_col_event_date` "מועד האירוע", `client_col_recorded` "נרשם", `client_source_manual` "הוזן ידנית".

## Mockups
- none — the Human replied `designs ok` in chat on 2026-12-31 to pictures of these three changes; there is no approved mockup file, so the run shows each changed page as a design card.

## Atomic Sub-tasks

- [x] A1: Box every value of a row on a phone — in the plan 1041 block of `src/styles.scss`, inside its `@media (max-width: $break-phone-max)`, move the declarations of `.c-rows__value--boxed` onto `.c-rows__value` (`padding: var(--space-1) var(--space-2); background: var(--bg-muted); border-radius: var(--radius-sm);`), make the values gap `var(--space-2)`, add `.c-rows__value:empty { display: none; }`, and delete the `--boxed` rule. Remove the `c-rows__value--boxed` class from `price-rises-card.component.html` and its spec. In `docs/brain/component-families.md` change the `--boxed` words on the rows piece line to "on a phone every value is shaded". A value's box must not cut its text: where a value holds an input or a button the control still fits — `src/styles.scss`, `price-rises-card.component.html`, `docs/brain/component-families.md`
- [x] A2: Let a rows card fill its place — append in `src/styles.scss` `.c-rows-card--fill { align-self: stretch; justify-self: stretch; align-content: start; inline-size: auto; }` and add the class to the `<section>` of the price rises card and the diagnoses card; run `node scripts/inventory.mjs` — `src/styles.scss`, `price-rises-card.component.html`, `diagnosis-card.component.html`, `docs/brain/inventory.md`
- [x] A3: Make dashboard cards share lines and stretch the lonely one — in `dashboard-overview.component.scss` change `.dashboard-main` to `display: flex; flex-direction: row; flex-wrap: wrap; align-items: stretch; gap: var(--space-6);` with `.dashboard-main > * { flex: 1 1 100%; }` and these classes set on the card elements in the template: `dash-small` (`flex: 1 1 18rem`) on `app-frontdesk-week-card` and `app-diagnosis-card`; `dash-wide` (`flex: 2 1 36rem`) on `app-price-rises-card`; `dash-half` (`flex: 1 1 24rem`) on `app-setup-checklist-card` and `app-front-desk-checklist-card`. Keep the `:empty` rule, the card order, every `data-tour` and `data-testid`, and the phone gap. Do not set `min-inline-size: 0` on these items, so a card wraps rather than being squeezed; no sideways scroll at 390, 768, 1024 and 1440. In each of those five cards' own scss the `:host` becomes `display: grid` (in `_checklist-card.scss` if the checklists share it) so the panel fills the height; in the week card the sentence is centred in the space left (`flex: 1; display: grid; place-content: center`). Add a spec case that the classes are on the elements — the dashboard files in scope
- [x] A4: Rebuild the client page on the detail-page rule — in `client-profile.component.html`: (a) drop `titleKey`, keep `backLink="/clients"` and project `<span header-title data-testid="client-name">{{ client.name }}</span>`, followed by the kind, tag and do-not-contact chips in a second `header-title` span; (b) replace `.profile-head` with a slim `<section class="profile-contact c-glass-panel">`: the phone (`dir="ltr"`), call and WhatsApp as `c-btn-ghost--sm`, then at the far end (`margin-inline-start: auto`) merge and do-not-contact (or clear) as `c-btn-ghost--sm`, keeping `data-tour="client-actions"` on the section, every `data-testid`, `data-tour="client-merge"`, the disabled states and the do-not-contact note; (c) a `div.profile-panels` (`display: flex; flex-wrap: wrap; align-items: stretch; gap: var(--space-4)`) holding the details panel (`flex: 1 1 18rem`, owner only) and the history panel (`flex: 2 1 30rem`); (d) details: `section.profile-details.c-glass-panel` with `header.c-card-head`, `h2.c-card-head__title` `client_details`, the edit button as `c-btn-ghost--sm c-card-head__end` (keeps `data-testid="client-edit"`), and a phone-only toggle button (hidden on a computer by a selector `.profile-details .profile-details__toggle` that beats the button class) that opens and closes the body as today; the tags multi-select is at most 16rem wide; a source equal to `manual` shows `client_source_manual`, any other source shows as stored; (e) history: `section.profile-timeline.c-glass-panel.c-rows-card.c-rows-card--fill`, head `h2.c-card-head__title` `client_timeline`, the empty state inside the panel, and `ul.c-rows` with `[style.--rows-values]="4"`, a `li.c-rows__head aria-hidden="true"` with the five `client_col_*` titles, and rows `li.c-rows__row [attr.data-kind]`. Each row: name (`c-rows__name`) is the kind label for a request or booking, the event link for an event, the note text for a note; the values in order are the type label (`client_timeline_*`), the status or stage chip (empty for a note), when (wanted date; booking date, time and party size; event date; for a note the writer and event link), and the recorded date (`--muted`). Every non-empty value starts with `span.c-rows__label` with its column key; an empty value is an empty element. All dates use `d.M.yy`. `--rows-name-max` may stay default. Delete the style rules that are no longer used. Update the spec, `e2e/ui/551-2.spec.ts` if a selector it uses changed, and `docs/app-guide/client-profile.md` and `docs/app-guide/dashboard.md` to match; append the keys — client profile files, `public/assets/data/dictionary.json`, the two guide pages

## Technical Considerations
- `app-page-header` already accepts projected `[header-title]` content.
- New files needed: none.
- Model, backend, auth, security, data: none.

## Out of Scope
- Other pages that do not follow recipe-detail.
- The event date stored format.

## Critical Questions
- none

## Execution Notes

- `pnpm run build` → exit 0 (the usual CommonJS warnings).
- `ng test` with the dashboard, checklist, week card and client profile specs → `TOTAL: 101 SUCCESS`.
- `node --test scripts/test/{style,debt,design,breakpoints}*` (focused list) → one failure, `style-720` "above the plan 720 marker": the marker is at `src/styles.scss:3387` and every change here is below line 4300, so it is not from this plan.
- `vitest run` on assistant-flow-dictionary, fixed-text, menu-design-template, fact-pick, business-slice → 95 passed.
- `node scripts/app-guide.mjs --check` → `GUIDE: ok`; `node scripts/inventory.mjs` → written.
- behaviour: [design] the chips sit on their own line under the name inside the title, so the do-not-contact mark is never cut — reverse: drop `c-cluster` from the chips span.
- behaviour: [design] the phone-only details toggle is an arrow button in the panel's title line (the title is already the words) — reverse: put the `client_details` text back in the button.
- behaviour: a date that is not stored as `YYYY-MM-DD` shows as stored — reverse: drop `shortDate()`.
- `e2e/ui/551-2.spec.ts` unchanged: `client-name` still holds only the name.
