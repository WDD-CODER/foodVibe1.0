# Plan 777 — The menu sheet keeps its design: the plain look always on offer, each menu keeps its design, the picture never stretches

Status: draft
Depends-on: 769
Track: code
Snapshot: 3d39475dec57303957391d9cbadbc9a9a5da36dd

## Problem Statement
Dandan, 2026-11-29, testing plan 769 on the phone:
1. Once a business saved a design, the built-in plain look (the paper look from before any picture) left the design
   switcher: `menu-design-switcher.component.ts` lists `menu_design_base_name` only when `designs()` is empty. It must
   always be on offer, and may be the business default.
2. Menus that never picked a design follow the business default (`resolveMenuDesign`), so changing the default silently
   restyles old menus. "Set as default" must mean "for menus from now on"; every saved design stays for reuse.
3. The background is `url() center / cover` on the whole `.paper--designed` sheet (`menu-template.ts`
   `pageBackground`, `_paper-ui.scss:779`), so adding dishes makes the sheet taller and the picture zooms and crops.
   He wants **one long sheet in the app** (split into pages only in the PDF and print) with the picture never stretched.
4. The bottom note (and contact line) sit right after the last dish; they must sit at the bottom edge of the sheet.

## Decisions (Dandan, 2026-11-29)
- `go` on: the plain look always listed and settable as default; each menu keeps the design it was saved with.
- "In the app it shows the menu on one page; only when printing to PDF we need to split."
- Picture on a long sheet — Planner's pick, within that answer: **a nine-slice picture**. The sheet is at least one A4
  page tall (width × 1.414). The picture's top band (the top ~22% of the picture) stays at the top at its natural size,
  the bottom band (~22%) stays at the bottom at its natural size, and the calm middle (the AI prompt of plans 773/775
  keeps the middle two thirds plain) is the only part that grows, vertically only. Side decorations in the middle band
  repeat (`round`) instead of stretching. A short menu therefore shows exactly the full picture; a long one shows the
  same header and footer with a longer calm middle. Never `cover` on the long sheet, never a horizontal stretch.
- PDF and print are split into A4 pages with the whole picture on every page — plan 768's template; recorded there, not built here.

## Goals & Success Criteria
**Primary:** whatever the chef adds, the menu keeps the look they chose, and the plain look is always one tap away.

- [auto] `pnpm run test:server` exits 0, including `server/test/business-menu-design.test.js`: `PUT /api/v1/business/menu-design-default` with `{ designId: 'base' }` → `200` and stored; a missing live design → `404` as before; module off → `403`; and `server/test/menu-design-schema.test.js` (or the resolve spec on the server side): `resolveMenuDesign({ designId: 'base' }, designs, business)` → `baseDesign('classic')`; business default `'base'` with live designs → `baseDesign('classic')`.
- [auto] `pnpm run test:ci` exits 0, including: `src/app/pages/menu-intelligence/components/menu-design-switcher/menu-design-switcher.component.spec.ts` — with 2 stored designs the list is the plain look first, then the 2 designs, then «עריכת עיצובים»; picking the plain look emits `'base'`. `src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts` — `buildEventFromForm()` always writes `designId` (the design the sheet wears, `'base'` for the plain look), so a saved menu no longer follows a later default change; a menu loaded without `designId` shows the current default until saved. `src/app/pages/menu-intelligence/menu-design-sheet.util.spec.ts` — an image design gives the sheet a `border-image` style (source = the picture, fill, top/bottom slice, `round` sides) and no `cover` background; a texture or colour design is unchanged. `src/app/pages/menu-design/menu-design-list.page.spec.ts` — the plain look row is shown first, can be made the default, has no delete.
- [auto] `pnpm run build` passes; `pnpm run lint` exits 0; `pnpm run lint:reuse` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `e2e/ui/777-1.spec.ts`: a QA business with `menu_design` and `events` on, one image design as default · open a menu with 2 dishes, screenshot; add 25 dishes, screenshot · the sheet's computed `border-image-source` is the picture in both, the sheet is taller in the second, and `[data-testid="menu-bottom-note"]` touches the sheet's bottom edge (bottom gap ≤ the sheet's bottom padding) in both. Screenshots `screens/777-1a.png`, `screens/777-1b.png`.
- [human] On the phone: a menu with a picture design and a few dishes shows the whole picture; add many dishes — the top and bottom decorations keep their size, only the calm middle gets longer, nothing zooms or crops.
- [human] The bottom note and the contact line sit at the bottom edge of the sheet with few dishes and with many.
- [human] In the palette button the plain look «עיצוב בסיסי» is always first; on the designs list you can make it (or any design) the default; a menu saved earlier keeps its look after you change the default.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page — here: with the server stopped, making a design the default shows the existing error toast and the old default stays marked.

## Execution Mode
- Parallel: no
- Isolated DB: no

## Read-Write Scope

```scope
shared/schemas/menu-design/menu-resolve.ts
shared/schemas/menu-design/menu-template.ts
shared/schemas/entities/business.schema.ts
shared/schemas/entities/menu-event.schema.ts
server/routes/business.js
server/test/business-menu-design.test.js
server/test/menu-design-schema.test.js
server/test/menu-design-template.test.js
src/app/pages/menu-intelligence/menu-intelligence.page.ts
src/app/pages/menu-intelligence/menu-intelligence.page.html
src/app/pages/menu-intelligence/menu-intelligence.page.scss
src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts
src/app/pages/menu-intelligence/_paper-ui.scss
src/app/pages/menu-intelligence/menu-design-sheet.util.ts
src/app/pages/menu-intelligence/menu-design-sheet.util.spec.ts
src/app/pages/menu-intelligence/components/menu-design-switcher/**
src/app/pages/menu-design/menu-design-list.page.ts
src/app/pages/menu-design/menu-design-list.page.html
src/app/pages/menu-design/menu-design-list.page.scss
src/app/pages/menu-design/menu-design-list.page.spec.ts
src/app/core/services/menu-design-data.service.ts
src/app/core/services/menu-design-data.service.spec.ts
src/app/core/services/business.service.ts
src/app/core/services/business.service.spec.ts
public/assets/data/dictionary.json
e2e/ui/777-1.spec.ts
docs/menu-design/menu-design-map.md
docs/workflow-kit/manifest.json
docs/brain/component-families.md
src/app/pages/breadcrumbs.md
src/app/core/services/logistics-item-registry.service.spec.ts
src/app/core/services/logistics-visible-items.parity.spec.ts
src/app/core/services/module.service.spec.ts
src/app/core/services/plan-snapshot.service.spec.ts
src/app/core/services/trash.service.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file
outside the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done
in-scope; offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-4: preserves — `'base'` is a documented value of the existing `designId` / `defaultDesignId` strings in `shared/schemas`; the server still validates every write.
- INV-1: preserves — the default route keeps its module gate and the caller's own business; `'base'` needs no design lookup.

## Reuse Check

- plain look as a fixed id `'base'` in `resolveMenuDesign` — family: helpers — rung: 1 — why: one more branch in the existing shared rule; the editor and the PDF keep one rule.
- nine-slice sheet background (`sheetBackground` in `menu-design-sheet.util.ts`) — family: helpers — rung: 3 — why: next to `sheetStyle`; CSS `border-image` on the existing sheet, no new piece.
- plain-look row on the designs list — family: list-page — rung: 1 — why: one more row of the existing list, without delete.
- `.design-card--plain` and `.design-card__hint` — family: list-page — rung: 2 — why: the row's own layout of its name and hint, on the existing design card.
- `.paper-outer--picture`, `.paper--picture` and `.sheet-footer` — family: menu-template — rung: 2 — why: page-local classes of the editor's designed sheet: the size container, the picture sheet and its bottom block.

## Adopt Check
- none — why: CSS `border-image` and the existing shared helpers; no package.

## Defaults

- loading-and-error-states — applies — how: the list page's existing saving state and error toast cover making the plain look the default.
- row-action-icons — applies — how: the plain-look row shows only the existing default action (and copy when the row already offers it); no delete or rename.
- confirm-destructive-action — exception — why: nothing is deleted; changing the default affects only menus saved afterwards.
- empty-state-on-list — exception — why: the designs list is never empty now — the plain look is always its first row.
- app-list-container — applies — how: the row sits in the existing list container of plan 765.
- unsaved-changes-on-leave — applies — how: the menu editor's existing guard; `designId` is a control of `form_`.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`.

## User Stories
- As a chef, I want my plain menu look always available so that I can go back to it or use it for some menus.
- As a chef, I want a menu to keep the look it had when I saved it so that changing my default never changes menus I already sent.
- As a chef, I want my background picture to stay beautiful however many dishes I add so that a long menu still looks designed.

## Functional Requirements

### Must Have (P0)
- [ ] `'base'` = the built-in plain look (`baseDesign('classic')`): `resolveMenuDesign` returns it for `menu.designId === 'base'` and for a business default of `'base'` (before the "oldest live design" fallback). `PUT /menu-design-default` accepts `'base'` without a design lookup.
- [ ] Switcher: the plain look «עיצוב בסיסי» is always the first option, then the stored designs, then «עריכת עיצובים»; the pill names the plain look when the sheet wears it.
- [ ] Designs list: a fixed first row «עיצוב בסיסי» with a small preview, the default mark when it is the default, and the default action; no delete, no rename.
- [ ] Each menu keeps its design: `buildEventFromForm` always writes `designId` = the id of the design the sheet wears (`'base'` for the plain look). A menu loaded without `designId` wears the current default until its next save (no data migration).
- [ ] Nine-slice picture: for `background.kind === 'image'`, the designed sheet draws the picture with `border-image` (`source` = the picture, `slice` ≈ 22% top and bottom, ≈ 8% sides, `fill`, `repeat: stretch round` or the closest that keeps the top and bottom bands at natural size and repeats the sides), `border-image-width` set in lengths derived from the sheet width (container units or a measured width), the veil as a layer over it, and `min-height` = one A4 page at the sheet's width. Texture and colour backgrounds are unchanged. The sheet's text padding keeps text out of the top and bottom bands.
- [ ] Bottom of the sheet: the sheet is a column; the bottom note and then the contact line sit at its bottom edge (`margin-block-start: auto`), above the bottom padding, with few or many dishes.

### Should Have (P1)
- [ ] The designer preview (plan 775) uses the same nine-slice drawing for image designs when the sample menu is taller than one page — only if `menu-template.ts` already draws the preview from shared CSS; otherwise leave it to plan 768.

## UI/UX Notes
- Page recipe: not triggered — no new page; one row on the existing designs list and a style change on the existing sheet.
- Dictionary: reuse `menu_design_base_name` («עיצוב בסיסי»); add `menu_design_base_hint` («המראה הרגיל, תמיד זמין») for the list row.
- RTL and logical properties only.

## Atomic Sub-tasks

- [x] A1: Make the plain look a fixed choice the rule and the server know — 'base' in resolveMenuDesign, the default route, tests — shared/schemas/menu-design/menu-resolve.ts, server/routes/business.js, server/test/business-menu-design.test.js, server/test/menu-design-schema.test.js
- [x] A2: Always offer the plain look in the palette button and on the designs list, and let it be the default — switcher options, list row, specs — src/app/pages/menu-intelligence/components/menu-design-switcher/**, src/app/pages/menu-design/menu-design-list.page.ts, src/app/pages/menu-design/menu-design-list.page.html
- [x] A3: Let every saved menu keep the design it wears so a new default only reaches new menus — designId always written, spec — src/app/pages/menu-intelligence/menu-intelligence.page.ts, src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts
- [x] A4: Keep the picture's top and bottom at their size on a long menu and grow only the calm middle — nine-slice background, A4 minimum height, spec — src/app/pages/menu-intelligence/menu-design-sheet.util.ts, src/app/pages/menu-intelligence/_paper-ui.scss, src/app/pages/menu-intelligence/menu-design-sheet.util.spec.ts
- [x] A5: Pin the bottom note and contact line to the bottom edge of the sheet — column layout, spec — src/app/pages/menu-intelligence/menu-intelligence.page.html, src/app/pages/menu-intelligence/_paper-ui.scss
- [x] A6: Prove it in the running app and record the decisions — e2e 777-1, dictionary key, map — e2e/ui/777-1.spec.ts, public/assets/data/dictionary.json, docs/menu-design/menu-design-map.md

## Technical Considerations
- Dependencies: plan 769 (the designed sheet, switcher, subtitle and note).
- Backend / API: `PUT /menu-design-default` accepts `'base'`.
- Data / migration: none — old menus pin their design on their next save.
- Security surface: the picture URL stays the validated Cloudinary URL from `safeImageUrl`, bound only as a CSS `url()`.
- PDF (plan 768): A4 pages, the whole picture on every page, the bottom note at the bottom of the last page — noted in plan 768, not built here.

## Out of Scope
- The PDF and print page split (plan 768); placing dishes into boxes of the picture.

## Critical Questions
- Q: Show the menu as one long sheet or as pages in the app? A: one long sheet in the app; pages only in the PDF — Dandan, 2026-11-29.

## Execution Notes
- behaviour: a menu saved before this plan (no `designId`) keeps following the default until it is saved once; then it keeps that design.
- behaviour: an image background with `imageFit: 'tile'` keeps its repeating tile (it never stretches), no nine-slice — reverse: drop the tile guard in `sheetPicture`.
- behaviour: the sheet measures the picture's own shape in the browser for the band heights, and assumes A4 until then or when it cannot load — reverse: drop `measurePicture_`.
- behaviour: the plain-look row has the default action only, no copy — reverse: add a duplicate button that saves `baseDesign('classic')` as a new design.
- behaviour: a search filters the plain look by its name like any row (switcher and list), and the list count includes it — reverse: show it whatever the query.
- behaviour: with no stored design the list shows the plain row (marked default) in place of the empty message and its button; the header's new-design button stays — reverse: restore the `menu_designs_empty` empty state (the dictionary key is kept, unused).
- behaviour: the sheet's bottom ornament now sits above the bottom note and contact line, so those touch the bottom edge — reverse: move `.paper-ornament.bottom` after `.sheet-footer`.
- P1 (designer preview) left to plan 768: the preview is drawn by `menu-template.ts`'s own document CSS, not by CSS shared with the editor's sheet, and that CSS is also the PDF's.
- seen: e2e/ui/765-4.spec.ts:68 restores the old default only when it is a stored design's id, so a QA business whose default is `'base'` does not get it back.
- `## Reuse Check` gained two rows naming the new page classes (kit-checks `reuse-undeclared`).
- The `resolveMenuDesign` server tests are in `server/test/menu-design-template.test.js`, beside the existing ones.
- e2e/ui/777-1.spec.ts: written, not run (`playwright test --list` → 1 test).
- Evidence: `pnpm run build` → exit 0; `pnpm run lint` → exit 0 (0 errors, 69 warnings); `pnpm run test:ci` → exit 0, TOTAL: 2963 SUCCESS.
- Evidence: `pnpm run test:server` → exit 0, Test Files 159 passed, Tests 2164 passed.
- Evidence: kit-checks → `KIT_CHECKS: ok (6 checks)`; scope-check → `SCOPE: ok`; kit-manifest-check → ok, 0 unclassified.
- Evidence: `log-query --since=plan-start --level=error` → `SKIP: no database configured` (no entries).
