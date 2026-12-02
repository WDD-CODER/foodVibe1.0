# Plan 776 — A PDF button in menu intelligence: export the designed menu and reopen the latest one

Status: draft
Depends-on: 768, 769
Track: code
Snapshot: bd31b712f89d24e9a92d90bd08fb3da559788213

## Problem Statement
Split from plan 769 (Dandan, 2026-11-29, «769 now without pdf»): the menu editor wears the design (769), but the chef
still needs one button that turns the menu into the designed PDF for the customer. The PDF engine is plan 768,
which waits on the Render memory measurement of plan 767 (A8). This plan adds only the editor's button and link.

Program map: `docs/menu-design/menu-design-map.md`.

## Contracts used
- C-ENGINE: `exportMenuPdf({ businessId, eventId, actor }) → { fileId, url }` (plan 768), reached in the browser
  through plan 768's `MenuPdfService`.
- C-MENU-FIELDS: `latestExport?: { fileId, at, designId }` — server-owned (plan 764).

## Goals & Success Criteria
**Primary:** a chef with the module presses one button and gets the designed PDF of the menu.

- [auto] `pnpm run test:ci` passes, including new cases in `src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts`: module `menu_design` off → no `[data-testid="menu-export-pdf"]`; on → present; a dirty form is saved before the export call; a failed export shows `menu_pdf_failed` and re-enables the button; a `latestExport` with another `designId` reads the stale text.
- [auto] `pnpm run build` passes; `pnpm run lint` exits 0; `pnpm run lint:icons` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `e2e/ui/776-1.spec.ts` (export route stubbed): a QA business with `menu_design` and `events` on · open a saved menu · press `[data-testid="menu-export-pdf"]` → the toolbar shows `[data-testid="menu-latest-export"]`. Screenshot saved.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page — here: with the server stopped, pressing PDF shows «לא הצלחנו להכין PDF, נסו שוב» and the button comes back.
- [human] on Render: press PDF on a real menu · the PDF opens and shows the same design, the subtitle and the note, and no prices.

## Execution Mode
- Parallel: no
- Isolated DB: no

## Read-Write Scope

```scope
src/app/pages/menu-intelligence/menu-intelligence.page.ts
src/app/pages/menu-intelligence/menu-intelligence.page.html
src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts
src/app/pages/menu-intelligence/_toolbar.scss
src/app/pages/breadcrumbs.md
public/assets/data/dictionary.json
src/app/app.config.ts
e2e/ui/776-1.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file
outside the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done
in-scope; offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — browser-only button calling plan 768's existing route; the server owns `latestExport`.

## Reuse Check

- Export and latest export — family: http — rung: 1 — why: plan 768's `MenuPdfService` as it is.
- Export pill — family: chip — rung: 1 — why: one more `.pill` in the existing `.pill-row`.
- Saving / feedback — family: feedback — rung: 1 — why: `saveAndWait`, `UserMsgService`, `app-loader` as the page uses them.

## Adopt Check
- none — why: no new package.

## Defaults

- loading-and-error-states — applies — how: the pill is disabled with a small `app-loader` while exporting; a failure shows a toast and re-enables it.
- unsaved-changes-on-leave — applies — how: unchanged; an export saves the menu first through the existing `saveAndWait`.
- confirm-destructive-action — exception — why: a new export replaces only the previous PDF file of the same menu (D16); nothing the chef made is lost.
- app-list-container — exception — why: no list page.
- empty-state-on-list — exception — why: no list page.
- row-action-icons — exception — why: no list rows.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check by symbol that `MenuPdfService` (768) and
the switcher pill row of plan 769 exist on main; a different name → use it and note it; a missing piece → STOP.

## User Stories
- As a chef, I want one button that makes the PDF so that I can send the menu to my customer straight away.

## Functional Requirements

### Must Have (P0)
- [ ] Gate: shows only when `ModuleService.has('menu_design') && ModuleService.has('events')`.
- [ ] Export PDF: a toolbar pill `[data-testid="menu-export-pdf"]` (file-down icon). A new or changed menu is saved first (existing `saveAndWait`); then `MenuPdfService.export(eventId)`; while it runs the pill is disabled with a small `app-loader`; done → the PDF opens in a new tab and a success toast shows; failed → an error toast (`menu_pdf_failed`), the button comes back.
- [ ] Latest export: when the menu has `latestExport`, a small link `[data-testid="menu-latest-export"]` ("PDF אחרון · <date>") opens it (`MenuPdfService` signed URL). When `latestExport.designId` differs from the current design or the menu changed after `latestExport.at`, the link reads "PDF ישן — ייצא מחדש" (the export is not re-run by itself).

### Should Have (P1)
- [ ] A hero-FAB action "PDF" (`module: 'menu_design'`) beside the existing print action, running the same export.

## UI/UX Notes
- Page recipe: not triggered — one more pill in the existing toolbar; no page or frame change.
- New `dictionary.json` keys: `menu_export_pdf` ("PDF"), `menu_export_pdf_busy` ("מכין PDF…"), `menu_pdf_ready` ("ה־PDF מוכן"), `menu_pdf_failed` ("לא הצלחנו להכין PDF, נסו שוב"), `menu_latest_export` ("PDF אחרון"), `menu_latest_export_stale` ("PDF ישן — ייצא מחדש").
- Icons: `file-down` registered in `src/app/app.config.ts` if not already.

## Atomic Sub-tasks

- [ ] A1: Give the chef one button that saves the menu and makes its PDF, plus a link to the latest one — export pill, latest-export link with the stale wording, optional hero-FAB action — src/app/pages/menu-intelligence/menu-intelligence.page.ts, src/app/pages/menu-intelligence/menu-intelligence.page.html, src/app/pages/menu-intelligence/_toolbar.scss
- [ ] A2: Add the Hebrew texts and the icon the button uses — dictionary keys, file-down icon — public/assets/data/dictionary.json, src/app/app.config.ts
- [ ] A3: Prove the button in page specs and one short browser check — spec cases from Done-when, e2e 776-1 — src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts, e2e/ui/776-1.spec.ts

## Technical Considerations
- Dependencies: plan 768 (`MenuPdfService`, export route; waits on the Render measurement of plan 767 A8), plan 769 (the designed sheet and the toolbar pill).
- Backend / API: none new.
- Security surface: none — the route and its checks are plan 768's.
- Data / migration: none.

## Out of Scope
- The PDF engine and the export route (plans 767, 768).

## Critical Questions
- none

## Execution Notes
- behaviour: an export of a menu with unsaved changes saves it first, so the PDF always matches what the chef sees.
- behaviour: a stale latest export is only labelled, never re-made by itself.
