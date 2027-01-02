# Plan 1053 — One white header bar with a clear back button on every page

Status: draft
Track: design
Depends-on: 1052
Caused-by: unknown
Snapshot: d6670460

## Problem Statement

The Human, 2027-01-01, after the cards of plan 1051:

- The page header looks bad on all pages, and so does the back button. Today the title floats on the background, and the back button comes in three forms.
- `/inventory/reorder`: the line "מכוסה: N" at the end has no styling and nobody understands it.

Of three drawn looks the Human chose A, the white bar, and called the drawn "no need to order" block perfect.

## Goals & Success Criteria

**Primary:** every page that uses the shared header opens with the same white bar, and the last block of the order page says what it is.

- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/page-header/page-header.component.spec.ts --include=src/app/shared/list-shell/list-shell.component.spec.ts --include=src/app/pages/inventory/components/reorder/reorder.component.spec.ts --include=src/app/pages/inventory/components/par-levels/par-levels.component.spec.ts --include=src/app/pages/inventory/components/waste/waste.component.spec.ts --include=src/app/pages/report/report.page.spec.ts --include=src/app/pages/venues/components/venue-detail/venue-detail.component.spec.ts` passes.
- [auto] `pnpm run build` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] the pages of the scope at 360, 390, 600, 768, 1024, 1440 and 1920 px · open the page · nothing scrolls sideways and no header parts overlap (`e2e/ui/1053-1.spec.ts`).
- [human] `/inventory/reorder`, `/inventory/list`, `/production-units/:id`, `/report` and `/venues/view/:id` · compare with the approved mockup · the same white bar; the back button is a tinted square with the name of the page it returns to above the title.
- [human] `/inventory/reorder` · look at the last block · a card says how many products need no order and why; a click opens the list.
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/page-header/**
src/app/shared/list-shell/**
src/app/pages/inventory/components/**
src/app/pages/report/**
src/app/pages/venues/components/**
src/app/pages/production-units/**
src/app/pages/clients/components/client-profile/**
src/app/pages/diagnosis/components/diagnosis-workspace/**
src/app/pages/menu-design/**
src/app/pages/receiving/**
src/app/pages/recipe-book/components/menu-import/**
src/app/pages/restaurant-menu/dish-sales/import/**
src/app/pages/suppliers/components/supplier-form/**
src/app/pages/equipment/components/equipment-form/**
public/assets/data/dictionary.json
e2e/ui/1053-1.spec.ts
e2e/ui/602-4.spec.ts
docs/app-guide/**
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
plans/mockups/1053/**
```

## Read Scope

Entire repo.

## Escalation Protocol

Writing outside the scope requires explicit consent: STOP, name the file and the change, offer `approved: <path>`.

## Architecture Impact

- INV-6: preserves — the overlap is only the letters "ai" in folder names such as venue-detail; no AI call is added or changed.

## Reuse Check

- none — the existing `app-page-header` is restyled and more pages use it — uses: .c-icon-btn, .c-btn-primary, .c-rows, .c-rows-card

## Adopt Check

- none — why: the project's own component

## Defaults

- unsaved-changes-on-leave — applies — how: every back button keeps its present action, so the leave guard still asks
- empty-state-on-list — exception — why: no empty state changes
- loading-and-error-states — exception — why: no data request is added or changed
- app-list-container — applies — how: the lists keep app-list-shell, which draws app-page-header
- one-breakpoint-set — applies — how: the shared breakpoint names
- disabled-explains-why — applies — how: header buttons keep appDisabledWhy
- house-column-carousel — exception — why: no list column changes
- row-action-icons — exception — why: no row gets or changes an action
- tooltip-tap-dismiss — exception — why: no tooltip is added

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`.

## User Stories
- As a chef, I want every page to open with the same bar so that I know where I am and how to go back.

## Functional Requirements

### Must Have (P0)
- [ ] Every action, link, test id, tour mark and disabled reason of the headers stays, and each back button keeps its present target and its question about unsaved changes.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-list — the header is the `app-page-header` that recipe names; no frame changes beside the header.
- Hebrew RTL; logical properties only.

## Mockups
- header — page: every page with the shared header — change — file: plans/mockups/1053/header.html — covers: src/app/shared/page-header/**, src/app/shared/list-shell/**, src/app/pages/inventory/components/**, src/app/pages/report/**, src/app/pages/venues/components/**, src/app/pages/production-units/**, src/app/pages/clients/components/client-profile/**, src/app/pages/diagnosis/components/diagnosis-workspace/**, src/app/pages/menu-design/**, src/app/pages/receiving/**, src/app/pages/recipe-book/components/menu-import/**, src/app/pages/restaurant-menu/dish-sales/import/**, src/app/pages/suppliers/components/supplier-form/**, src/app/pages/equipment/components/equipment-form/** — does: the back button goes where it goes today; every button and link does what it does today; the title and the small name above it are not clickable; on a venue page today's two top lines become this one bar
- no-order — page: supplier orders, the last block — change — file: plans/mockups/1053/no-order.html — covers: src/app/pages/inventory/components/reorder/** — does: a click on the card's line opens and closes the list, as today; rows are not clickable

Mockups-approved: Human 2027-01-01 — bbbe072e42b6b35f

## Atomic Sub-tasks

- [x] D1: Draw the header as one white bar with a tinted square back button and the name of the page it returns to — page-header and list-shell files
- [x] D2: Give every back button the name of the page it returns to, not only "back" — the pages in scope that set a back link
- [x] D3: Move the pages that draw their own header onto the shared bar: target levels, waste, the business report and the venue page — their files in scope
- [x] D4: Turn the unclear "covered" line into a card that says which products need no order and why — reorder files, dictionary.json, docs/app-guide/reorder.md
- [x] D5: Prove the headers at seven widths — e2e 1053-1
- [x] D6: The search grows into all the room between the title and the actions (the Human, 2027-01-01) — page-header, e2e 1053-1

## Technical Considerations
- New files needed: one e2e spec.
- Model, backend, auth, security, data: none.

## Out of Scope
- The recipe page, the cook view, the dashboard and the inbox conversation: they keep their own header.

## Critical Questions
- none

## Execution Notes
- The Human chose look A of three on 2027-01-01 ("header A") and asked to see it at the breakpoints before the build.
- Written in the slot wt-1: the mockup files cannot be written in the main folder, and the branch grows from the run `rows-shared`.
- behaviour: in the add and edit forms (product, supplier, equipment, venue) the header has no white box of its own, because the form is already a white card. Reverse: remove `[flat]="true"`.
- behaviour: the waste page shows its title again; plan 998 had hidden it. Reverse: a visually hidden heading.
- behaviour: a venue's saved photo sits in the bar at 4rem (it was 6rem); a venue without one shows no placeholder icon. Reverse: `.detail-photo`.
- behaviour: the report's print button keeps its word beside the icon, as plan 980's check asks; the drawing had the icon only.
- behaviour: when a person came from another page, the back button names that page; an address with no known name shows none.
- behaviour: with three or more actions the search takes its own line at 1024 px too, or it has no room.
- behaviour: a list keeps at least 30rem of height, so in a short window (a phone on its side) the page scrolls and the rows keep their room. Reverse: `min-block-size` in list-shell.
- behaviour: the empty text of the order page says "יש מספיק מהכול" in place of "הכול מכוסה", since "מכוסה" was not understood.
- The Human answered the seven cards with "done" on 2027-01-01 and asked for D6 in the same message.
- behaviour: under 1024 px, and where a page has many actions (menu library; stock count at 1024), the search keeps its own full-width line. Reverse: the `own-line` rules in page-header.
- behaviour: on paper every page title prints at the `--fs-lg` size (the report had its own 14pt rule). Reverse: the print block in page-header.
- review: checkers kept 1 major (the venue form named the list, not the venue it returns to) and 3 minor, all fixed; 2 minor left: a constant inline style in the reorder list, a wide mock address in e2e 1053-1. The major is proved by e2e 1053-1.
- seen: e2e 602-2 (page width), 603-2 (a gap measured inside the header), 765-1 (module switch) and 900-1 (networkidle with live updates on) fail; none of them reads what this plan changed.
- seen: e2e 602-4 compares the title's edge with the tab below it; in the bar the title is inset, so the check now reads the bar's edge. The file was outside the scope; the Human replied `approved: e2e/ui/602-4.spec.ts` on 2027-01-01.
