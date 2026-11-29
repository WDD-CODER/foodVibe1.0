# Plan 769 — Menu intelligence wears the design: design switcher, subtitle and note

Status: draft
Depends-on: 764, 765
Track: code
Snapshot: d34a01068fe2f1b28efd33b753b8a3f69aa8762b

## Problem Statement
The chef builds menus in menu intelligence on a fixed "paper" sheet. After plans 764–768 a business can design
the look of its menus and export a designed PDF, but the editor still shows the old paper look, has no subtitle or
bottom note, and has no way to export the PDF. Dandan (2026-11-27, map M2): the editor keeps working exactly as
today — dish rows, pickers and money tools unchanged — and the saved design is painted onto the existing sheet as
its background and styling.

Program map: `docs/menu-design/menu-design-map.md` (decisions M1–M9, contracts frozen 2026-11-27).

Verified on `d34a0106` (2026-11-27):
- `src/app/pages/menu-intelligence/menu-intelligence.page.html:25-243` — the sheet is `.paper-outer > .paper[formGroup] > .paper-inner`
  with `.paper-ornament top/bottom`, the title input `.menu-title-input` (:80), `.info-menu-divider` (:144),
  `.section-divider` (:151), `.section-title-plain` (:174), `app-menu-dish-row` (:192). Toolbar `.pill-row` (:4-14).
- `menu-intelligence.page.ts:189-197` the form (`name, eventType, eventDate, servingType, guestCount, money, sections`);
  `loadEvent` (:844), `buildEventFromForm` (:929), `persist_` (:806); hero-FAB actions (:259-264).
- `_paper-ui.scss` reads `--paper-sheet`, `--paper-edge`, `--paper-gold`, `--paper-gold-line`, `--paper-brown`,
  `--paper-border`, `--font-serif` (tokens in `src/styles.scss:202-222`).
- `components/menu-dish-row/menu-dish-row.component.scss:91,188,196,205` dish names use `var(--font-serif)` and
  `var(--color-ink)` — so the dish font and colour can change by setting those two properties on the dish list,
  **without editing the dish row** (M2).

## Contracts used (verbatim from the map)

### C-MODULE
- New module key `menu_design` in `MODULE_KEYS` (`shared/schemas/modules-pure.ts`). **Not** in `DEFAULT_MODULES`:
  a business without it sees menu intelligence exactly as today (D2). Only the platform admin switches it on (existing path).
- `MODULE_OF_TYPE.menuDesigns = ['menu_design']`.
- Menus are `menuEvents`, gated by `events`. Every menu-design screen and button shows only when the business has
  **both** `menu_design` and `events` (`ModuleService.has`). The designer page itself needs only `menu_design`.

### C-SETTINGS — per-business menu settings
`businesses.menuDesign = { defaultDesignId?: string, hidePoweredBy: boolean }` (business schema, optional object).
- `defaultDesignId`: the owner sets it with one write, `PUT /api/v1/business/menu-design-default` (owner-only, the
  id must be a live design of the same business). No `isDefault` flag on designs, so setting a default never
  writes two documents (INV-3).
- A missing or deleted default → the first live design by `createdAt`; none → the `classic` base template.
- `hidePoweredBy` (D15): only the platform admin changes it (`server/routes/admin.js`, next to `modules`). Default
  `false` = the "Powered by FoodVibe" line is printed.

### C-MENU-FIELDS — additions to `menuEvents` (`shared/schemas/entities/menu-event.schema.ts`)
- `designId?: string` — the design this menu wears; missing = the business default.
- `subtitle?: string` (max 120), `bottomNote?: string` (max 300) — printed on the menu (D11). Not `notes`, which stays the internal log.
- `latestExport?: { fileId: string, at: number, designId: string }` — **server-owned** (stripped from client writes
  like `stage`); the previous file is deleted when a new export replaces it (D16).
- `MenuSection.unlinkedName?: string` (max 60) — a menu-only section title (M4). When set, `name` is `''`.
  Confirming turns it into a category through the existing "add new category" path and clears `unlinkedName`.

### C-TEMPLATE (the part this plan uses)
Location (map extension E1): `shared/schemas/menu-design/`, imported in the browser as `@schemas/menu-design/*`.
- `menu-template.ts`:
  - `designCssVars(design): Record<string, string>` — `--md-page`, `--md-text`, `--md-title`, `--md-section`,
    `--md-accent`, `--md-border`, `--md-font-title`, `--md-font-section`, `--md-font-dish`, `--md-title-size`,
    `--md-section-size`, `--md-dish-size`, `--md-gap`, `--md-frame-width`, `--md-bg` (color, texture or image layer).
- The designer preview shows `renderMenuDocument(design, SAMPLE_MENU_DOC)` in a sandboxed `<iframe srcdoc>`
  (no `allow-scripts`). Menu intelligence does **not** use the iframe: it puts `designCssVars` on its existing
  `.paper` sheet (M2), so the editor wears the same fonts, colors, background, frame and logo.

### Split (Dandan, 2026-11-29)
The PDF export button and the latest-export link moved to plan 776 (waits on plan 768 and its Render measurement).
This plan builds on today's `--paper-*` properties without waiting for plan 717; 717 adapts to it when it runs.
Since plans 774 and 775: fonts are Google family names (load them with `menuFontsHref` / the catalog helpers of
`src/app/core/utils/menu-fonts-link.util.ts` and `shared/schemas/menu-design/menu-font-catalog.ts`, whatever names
are on main), and new designs mostly have `background.kind: 'image'`, `frame.style: 'none'`, `divider: 'none'` —
the picture background is the main case to get right.

## Goals & Success Criteria
**Primary:** a chef with the module opens a menu and sees it in the business's default design, types dishes on it
as today, switches to a second design and adds a subtitle and a bottom note; a chef without the module sees
exactly today's editor.

- [auto] `pnpm run test:ci` passes, including the new `src/app/pages/menu-intelligence/menu-design-sheet.util.spec.ts` (a menu with `designId` of a live design → that design; no `designId` → the business default; a deleted `designId` → the default; no designs → `baseDesign('classic')`; `sheetStyle(design)` returns every `--md-*` key of `designCssVars` plus the `--paper-*`/`--font-serif`/`--color-ink` mappings) and new cases in `src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts` (module `menu_design` off → no `.paper--designed` class, no `[data-testid="menu-design-switcher"]`, no subtitle input; on → all present; `subtitle` and `bottomNote` load from the event and are in `buildEventFromForm()`; switching the design sets `designId` and marks the form dirty).
- [auto] `pnpm run test:server` exits 0, including `server/test/business-menu-design.test.js`: `PUT /api/v1/business/menu-design-default` with `menu_design` off → `403`.
- [auto] `pnpm run build` passes; `pnpm run lint` exits 0; `pnpm run lint:icons` exits 0; `pnpm run lint:reuse` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `e2e/ui/769-1.spec.ts`: a QA business with `menu_design` and `events` on and two saved designs · open a saved menu at `/menu-intelligence/<id>` · the sheet has the class `paper--designed` and `[data-testid="menu-design-switcher"]` shows the default design's name; pick the second design → the switcher shows its name. Screenshot saved.
- [ui] `e2e/ui/769-2.spec.ts`: same business · type a subtitle and a bottom note, save, reopen the menu · both texts are back on the sheet. Screenshot saved.
- [ui] `e2e/ui/769-3.spec.ts`: the same business with `menu_design` switched off · open the same menu · no `paper--designed`, no switcher, no subtitle field. Screenshot saved.
- [human] a menu on a laptop with the module on: the sheet wears the design — its background picture, colours, fonts, logo, business name and contact line — while the dish rows, the dish picker and the ₪ / cost tools look and work as before.
- [human] the same menu with the module off (or a business that never had it): the editor looks exactly as it did before this plan.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (here: a menu whose designs cannot load keeps today's paper look and shows the error toast)

## Execution Mode
- Parallel: no — runs alone (`md-editor`).
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/routes/business.js
server/test/business-menu-design.test.js
src/app/pages/menu-intelligence/menu-intelligence.page.ts
src/app/pages/menu-intelligence/menu-intelligence.page.html
src/app/pages/menu-intelligence/menu-intelligence.page.scss
src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts
src/app/pages/menu-intelligence/_paper-ui.scss
src/app/pages/menu-intelligence/_toolbar.scss
src/app/pages/menu-intelligence/menu-design-sheet.util.ts
src/app/pages/menu-intelligence/menu-design-sheet.util.spec.ts
src/app/pages/menu-intelligence/components/menu-design-switcher/**
src/app/pages/breadcrumbs.md
public/assets/data/dictionary.json
src/app/app.config.ts
e2e/ui/769-1.spec.ts
e2e/ui/769-2.spec.ts
e2e/ui/769-3.spec.ts
docs/workflow-kit/manifest.json
docs/brain/component-families.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — browser-only change inside the menu editor; the new menu fields, the design records, the module and the export route are added and checked by plans 764 and 768 (INV-1, INV-4, INV-6 lines live there). The editor saves through the existing generic `menuEvents` write, which the server validates (INV-4) and which keeps `latestExport` server-owned.

## Reuse Check

- Design switcher (`app-menu-design-switcher`) — family: chip — rung: 2 — why: a toolbar `.pill` (the paper skin's own pill, kept on purpose by the chip family) that opens the existing `app-search-combobox` (`variant="plain"`, `listPosition="inline"`) with the business's designs — the same pattern as the event-type chip on the same sheet (`menu-intelligence.page.html:31-62`).
- Design lookup on the sheet (`menu-design-sheet.util.ts`: `sheetDesign`, `sheetStyle`) — family: helpers — rung: 3 — why: a pure helper beside the page that calls 764's `designCssVars`/`baseDesign` and C-SETTINGS' fallback rule; it only maps the `--md-*` values onto the sheet's existing `--paper-*`, `--font-serif` and `--color-ink` properties.
- Designs and default — family: entity-data-service — rung: 1 — why: plan 765's `MenuDesignDataService` (designs list, the business default) as it is.
- Module check — family: module-gate — rung: 1 — why: `ModuleService.has('menu_design') && has('events')`; the hero-FAB action uses its `module` field.
- Subtitle and bottom note fields — family: form-field — rung: 2 — why: borderless inputs in the paper skin, the same as the existing `.menu-title-input` (not boxed `app-form-field`: the sheet is the printed menu).
- Saving / feedback — family: feedback — rung: 1 — why: `useSavingState`, `UserMsgService`, `app-loader` as the page uses them today.
- The switcher component (`menu-design-switcher`: `.design-switcher__pill`, `.design-switcher__name`, `.design-switcher__panel`, `.design-switcher__search`) — family: chip — rung: 2 — why: the files and classes of the switcher row above; the pill and search skins are shared selectors in the page styles.
- Printed text boxes (`.menu-subtitle-input`, `.menu-bottom-note`) — family: form-field — rung: 2 — why: the classes of the subtitle and bottom note row above.
- Designed sheet classes (`.paper--designed`, `.paper--frame-none`, `.paper--frame-double`, `.paper--frame-rounded`, `.paper--frame-ornament`, `.paper--divider-none`, `.paper--divider-line`, `.paper--divider-dots`, `.sheet-logo`, `.sheet-logo--s`, `.sheet-logo--m`, `.sheet-logo--l`, `.sheet-business`, `.sheet-contact`) — family: menu-template — rung: 2 — why: the editor's skin of the shared template's `--md-*` values, on the paper sheet instead of the preview frame (M2).

## Adopt Check
- none — why: no new package; the design values and template helpers come from plans 764, 765 and 774.

## Defaults

- unsaved-changes-on-leave — applies — how: the subtitle, bottom note and design choice are controls of the page's existing `form_`, so the existing `useUnsavedChanges` + `pendingChangesGuard` ask before leaving.
- loading-and-error-states — applies — how: the designs load with the page (plan 765's service); a failed design load leaves the sheet in today's paper look and shows a toast.
- house-keyboard-focus — applies — how: the switcher is a button that opens the shared search box; Escape closes it and focus returns to the switcher.
- one-breakpoint-set — applies — how: any phone rule for the logo / switcher uses the shared `$break-*` names only.
- row-action-icons — exception — why: no list rows are added or changed; the dish rows keep their own controls (M2).
- empty-state-on-list — exception — why: no list page is added; the design list inside the switcher always has at least the base design.
- app-list-container — exception — why: no list page is added; the editor is a paper sheet, not a list screen.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Also check, by symbol, that the pieces this plan takes from earlier plans exist on `main` with these names:
`designCssVars`, `baseDesign` (764), `MenuDesignDataService` and the designer route (765),
the `MenuEvent` fields `designId`, `subtitle`, `bottomNote` (764). A different name → use it and note it
in Execution Notes; a missing piece → STOP and escalate.

## User Stories
- As a chef, I want the menu I am building to already look like my business's menu design so that I see what my customer will get while I type the dishes.
- As a chef, I want to switch a menu to another of my designs (a wedding design, a business-lunch design) in one tap so that each offer gets the right look.
- As a chef, I want to add a subtitle and a short note at the bottom of the menu so that the offer reads like a finished menu.

## Functional Requirements

### Must Have (P0)
- [ ] Gate: everything below shows only when `ModuleService.has('menu_design') && ModuleService.has('events')`. Without it the page renders exactly as today (no class, no element, no request for designs).
- [ ] The sheet's design: `sheetDesign` calls 764's shared `resolveMenuDesign` (map E9, never its own copy of the rule) → the menu's design when it is a live design of the business; otherwise the business default; otherwise the first live design by `createdAt`; otherwise `baseDesign('classic')` (C-SETTINGS rule).
- [ ] The sheet wears it: `.paper` gets the class `paper--designed` and the style object `sheetStyle(design)` = `designCssVars(design)` plus mappings onto the properties the paper skin already reads: `--paper-sheet: var(--md-page)`, `--paper-edge` / `--paper-border`: `var(--md-border)`, `--paper-gold` / `--paper-gold-line`: `var(--md-accent)`, `--paper-brown: var(--md-section)`, and on the dish list `--font-serif: var(--md-font-dish)`, `--color-ink: var(--md-text)`. The title uses `--md-font-title` / `--md-title`, section titles `--md-font-section` / `--md-section`. Background = `--md-bg`; frame width and style from the design (`paper--frame-<style>` class: none, line, double, rounded, ornament); the `✦` dividers follow `design.divider` (none hides them, line / dots / ornament).
- [ ] Logo and fixed texts on the sheet: when `design.logo.placement === 'top'` and a URL is set, the logo sits above the tag line at the design's size (s/m/l); `fixedTexts.businessName` under it; `fixedTexts.contactLine` at the bottom of the sheet above the bottom ornament. Printed with the sheet.
- [ ] Fonts: the design's three Google fonts are loaded the way plan 765 loads them for the designer preview (one `<link>` per family, added once); until they load the sheet shows the fallback font, never blank text.
- [ ] Design switcher: a toolbar pill (`[data-testid="menu-design-switcher"]`, palette icon + the current design's name) opens the shared search box with the business's designs; picking one sets the form's `designId` (dirty form, saved with the menu). The list ends with "edit designs" that saves first when needed (existing `saveAndWait`) and opens plan 765's designer for the current design.
- [ ] Subtitle and bottom note: a borderless `subtitle` input under the title (max 120) and a borderless `bottomNote` textarea at the end of the sections (max 300), both in `form_`, loaded in `loadEvent`, written in `buildEventFromForm` only when not empty. The internal `notes` log is untouched.
- [ ] Only businesses with `menu_design` may set a default design: `requireModule('menu_design')` on `PUT /menu-design-default` (left ungated by plan 764, run md-0 note).

### Should Have (P1)
- [ ] none (the PDF button and hero-FAB action are plan 776).

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: not triggered — no page or route is added and the editor's frame (toolbar, sheet, panels, scroll) stays as today; the switcher is one more pill in the existing `.pill-row`.
- Behaviour: house-keyboard-focus (switcher popup), no drag, no new scroll area, no animation.
- RTL: the sheet stays `dir="rtl"`; the subtitle / note inputs get `dir="auto"` so an English line reads left to right (D17). Logical properties only.
- New `dictionary.json` keys: `menu_design_switcher_label` ("עיצוב התפריט"), `menu_design_edit_designs` ("עריכת עיצובים"), `menu_subtitle_placeholder` ("כותרת משנה"), `menu_bottom_note_placeholder` ("הערה בתחתית התפריט").
- Icons: `palette` registered in `src/app/app.config.ts` if not already.
- Print (`window.print()`): the designed sheet prints with its background and logo; controls keep `.no-print`.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Work out which design a menu wears and turn it into the sheet's style values — sheetDesign (thin call to the shared resolveMenuDesign from 764, map E9) and sheetStyle (designCssVars + --paper-*/--font-serif/--color-ink mappings), with specs — src/app/pages/menu-intelligence/menu-design-sheet.util.ts, src/app/pages/menu-intelligence/menu-design-sheet.util.spec.ts
- [x] A2: Paint the chosen design onto the existing paper sheet without touching the dish rows — paper--designed and paper--frame-* classes, divider styles, logo / business name / contact line elements, font links, all behind the module check — src/app/pages/menu-intelligence/menu-intelligence.page.ts, src/app/pages/menu-intelligence/menu-intelligence.page.html, src/app/pages/menu-intelligence/_paper-ui.scss, src/app/pages/menu-intelligence/menu-intelligence.page.scss
- [x] A3: Let the chef switch a menu to another design and jump to the designer from the toolbar — app-menu-design-switcher pill + shared search box, designId in form_, "edit designs" link — src/app/pages/menu-intelligence/components/menu-design-switcher/, src/app/pages/menu-intelligence/menu-intelligence.page.ts, src/app/pages/menu-intelligence/menu-intelligence.page.html, src/app/pages/menu-intelligence/_toolbar.scss
- [x] A4: Add a subtitle and a bottom note to the menu sheet and save them with the menu — form_ controls, loadEvent, buildEventFromForm — src/app/pages/menu-intelligence/menu-intelligence.page.ts, src/app/pages/menu-intelligence/menu-intelligence.page.html, src/app/pages/menu-intelligence/_paper-ui.scss
- [x] A6: Add the Hebrew texts and icons the new controls use — dictionary keys from UI/UX Notes, palette icon — public/assets/data/dictionary.json, src/app/app.config.ts
- [x] A7: Prove the module gate and the new fields in page specs and three short browser checks — page spec cases from Done-when; the three browser checks switch modules through the admin platform route the way plan 620's browser check does — src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts, e2e/ui/769-1.spec.ts, e2e/ui/769-2.spec.ts, e2e/ui/769-3.spec.ts
- [x] A8: Update the pages folder map for the new switcher component and sheet helper — src/app/pages/breadcrumbs.md
- [x] A9: Only businesses with the menu design module may set a default design, like every other menu-design route — add requireModule('menu_design') to PUT /menu-design-default (left ungated by plan 764, run md-0 note) and a module-off 403 test — server/routes/business.js, server/test/business-menu-design.test.js

## Technical Considerations
- M2 guard: `components/menu-dish-row/**` and `components/pricing-meter/**` are deliberately outside the Read-Write Scope, so the runner's scope check refuses any change to them.
- Dependencies: plan 764 (`designCssVars`, `baseDesign`, `MenuEvent` fields), plan 765 (`MenuDesignDataService`, designer route, font loading), plans 774/775 (font catalog, lean designs) — all merged. Plan 717 is not waited for: this plan maps onto today's `--paper-*` properties and 717 adapts later.
- Render: nothing here runs on the server beyond the existing menu save, so it behaves the same locally and on Render.
- New files needed: `menu-design-sheet.util.ts` (+ spec), `components/menu-design-switcher/` (ts, html, scss, spec), e2e specs.
- Model changes: none here (the `MenuEvent` fields come from 764).
- Backend / API: none new — saves through the existing generic `menuEvents` PUT/POST; the module gate on `PUT /menu-design-default` (A9).
- Auth and validation: none new — the server already validates the menu write (INV-4) and strips `latestExport`.
- Security surface: none — the logo and background URLs are only `https://res.cloudinary.com/` (C-DESIGN validation); they are bound as CSS `url()` values from `designCssVars`, never as HTML.
- Data / migration: none — a menu without `designId` simply wears the default.
- Project checks: log-query item present; `[ui]` specs under `e2e/ui/769-*.spec.ts` with `signInQa`; Hebrew through `translatePipe`; logical CSS only; breadcrumbs listed; `dictionary.json` append-only.

## Out of Scope
- Any change to `menu-dish-row`, the dish picker, the ₪ / cost fields, the pricing meter, the stage bar, notes, logistics (M2).
- Drag-to-reorder (M9).
- Designing (plans 765, 766, 775), the PDF engine (plans 767, 768) and the PDF button in the editor (plan 776).
- Unlinked sections from text menus (plan 770).

## Critical Questions
- Q: If plan 717 is not merged when 768 merges, wait for it or build on today's classes? A: build on today's classes, without the PDF button (moved to plan 776) — Dandan, 2026-11-29 («769 now without pdf»).

## Execution Notes
- behaviour: the subtitle and bottom note show only when the module is on; a menu that has them keeps them stored when the module is switched off (hidden, not deleted).
- Planner 2026-11-29: split per Dandan — A5 (export button, latest-export link) and the PDF Done-when moved to plan 776; Depends-on drops 717 and 768.
- Step 0 (drift): `50c2807e` ok · `3cb5212d` ok · `d8a0e9df` ok — `designCssVars`, `baseDesign`, `resolveMenuDesign`, `MenuDesignDataService`, the designer route and `designId` / `subtitle` / `bottomNote` are on the branch under these names.
- `palette` was already registered in `src/app/app.config.ts`; `docs/workflow-kit/manifest.json` needed no change.
- behaviour: `--font-serif` and `--color-ink` are set on the dish lists only (`sheetStyleParts` splits them off `sheetStyle`) — reverse: bind `sheetStyle` whole on `.paper`.
- behaviour: the top and bottom sheet ornaments follow `design.divider` like the other dividers — reverse: drop the `.paper-ornament` rules under the divider classes.
- behaviour: on a designed sheet the guest / date line, the two add buttons take the design's text / accent colour, and the event-type list stays white — reverse: drop those rules in `_paper-ui.scss`.
- behaviour: a business with no design sees the pill and one list row named «עיצוב בסיסי» (new key `menu_design_base_name`); "edit designs" then opens the designs list — reverse: change `openDesigner` / the key.
- behaviour: a cleared subtitle or note is sent as `''` on update (the server merges, so omitting it kept the old text) — reverse: drop `storedTexts_`.
- behaviour: with the module on, Enter / Tab from the title goes to the subtitle, then the event type — reverse: drop the splice in `moveFocus`.
- behaviour: a new menu saved by "edit designs" gets its id in the address first, so "back" returns to it — reverse: drop the `replaceState` line.
- behaviour: the designed sheet keeps the editor's own text sizes, alignment and frame distance; the design's `--md-*-size`, `layout.align` and `frame.inset` are not applied — reverse: read them in the `.paper--designed` rules.
- Evidence: `pnpm run test:server` → 0, 159 files and 2160 tests passed (on `169871c6` plus notes; includes the module-off 403 case).
- Evidence (code commit `169871c6`): `pnpm run build` → 0; `pnpm run lint` → 0 errors, 69 warnings, none in these files; `pnpm run test:ci` → 0, TOTAL 2943 SUCCESS; script checks (manifest, scope, override, icons, native-select, ledger, breadcrumbs, lint:reuse, log-query) → 0.
- Resume (answer 769-1, `approved: docs/brain/component-families.md`): added the plan 769 line under `### helpers`; it settles the `kit-checks` finding `reuse-registry-missing-piece` of the stopped attempt.
- Evidence (resume, on `d7bda10a`): prepare → ok; `pnpm run build` → 0; `pnpm run lint` → 0 errors, 69 warnings; `pnpm run test:ci` → 0, TOTAL 2943 SUCCESS; `pnpm run test:server` → 0, 159 files / 2160 tests passed; kit manifest-check, scope-check, `kit-checks` (6 checks), override, icons, native-select, ledger, breadcrumbs, ci-scope (skipped by its own branch rule), `lint:reuse` → 0; log-query → 0 (`SKIP: no database configured`).
- `[ui]` specs `e2e/ui/769-1..3.spec.ts`: written, not run.
- Fix round 1 (`undone-1`): the `[auto]` `pnpm run test:ci` item is done — its util cases are in `menu-design-sheet.util.spec.ts`, its page cases (module off / on, subtitle and note loaded and written, design switch) in `menu-intelligence.page.spec.ts`; no code changed. The finding came from a "not done" line about the 769-2 browser spec that named a field the `[auto]` item also quotes.
- Evidence (fix round 1, on `fc26e6eb`): prepare → ok; `pnpm run build` → 0; `pnpm run lint` → 0 errors, 69 warnings; `pnpm run test:ci` → 0, TOTAL 2943 SUCCESS; `pnpm run test:server` → 0, 159 files / 2160 tests passed.
