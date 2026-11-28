# Plan 775 — A lean menu designer: the AI makes the picture, the chef only fine-tunes

Status: draft
Depends-on: 774
Track: code
Snapshot: 5ae2038aff9e692a8ac6c59c75d6656e5f44cc94

## Problem Statement
Dandan, 2026-11-28, after testing plans 765/766/773 on his phone: the designer is overcrowded (fonts, colors,
background kinds, frame, inset, divider, logo, layout sizes, texts, a base-template popup) and the AI's schema-only
designs are generic. Chefs will almost always start from the AI picture and only correct a little. So:
- the AI box is the main thing: upload my menu (plan 773) or describe what I want in words;
- "describe in words" now asks Gemini's image model for a picture too (2 to pick from), not a filled form;
- the link reference goes (nobody pastes links; it also removes the link-screenshot SSRF surface);
- the old "three generic designs" and the base-template popup go;
- everything else folds into one closed "fine-tune" section with only: the three fonts, three colors (text, title,
  sections), the veil over the picture, the logo, the business name and the contact line.
Frame, divider, inset, density and sizes stay in the stored design (the template still reads them) but have no
controls; new designs use `frame.style: 'none'`, `divider: 'none'`, normal density and medium sizes.

## Goals & Success Criteria
**Primary:** a chef reaches a good-looking design in one AI step and at most a few taps.

- [auto] `pnpm run test:server` exits 0, including `server/test/menu-design-from-words.test.js` (image model stubbed):
  words → `200` with exactly 2 pictures and a draft each (`background.kind: 'image'`); the request sent to the model
  carries the fixed system prompt below plus the chef's words; an answer with fewer than 2 pictures returns what came
  (1) or `502 NO_IMAGE` (0); words over 300 chars → `400`; module off → `403`; usage recorded as `menu_design_background`.
- [auto] `pnpm run test:server`: `POST /api/v1/ai/menu-design/variants` with a `url` reference → `400` (or the route is
  gone), and no code path calls `screenshotUrl` for a design reference.
- [auto] `pnpm run test:ci` exits 0, including the designer spec: only the AI box, the preview and a closed
  «כוונון» section render by default; opening it shows exactly the fonts (3), colors (3), veil, logo, business name and
  contact line controls; no frame, divider, inset, layout or base-template control exists.
- [auto] `npm run build` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `e2e/ui/775-1.spec.ts` (AI routes stubbed): `/menu-design/new` shows «מהתפריט שלי» and «תיארו במילים», no
  «קישור»; describe «כפרי, חם, עץ» → two picture choices; picking one shows it as the preview background.
  Screenshot `screens/775-1.png`.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page — here: with the server stopped, «תיארו במילים» shows «לא הצלחנו ליצור עיצובים» with «נסו שוב» and the current design stays.
- [human] On the phone: the designer fits without long scrolling; describe a look in a few words and pick one of the
  two pictures; open «כוונון», change a font and a color; save. It feels simple.

## Execution Mode
- Parallel: no
- Isolated DB: no

## Read-Write Scope

```scope
src/app/shared/menu-designer/**
src/app/shared/menu-preview/**
src/app/pages/menu-design/**
src/app/core/services/menu-design-ai.service.ts
src/app/core/services/menu-design-ai.service.spec.ts
src/app/core/utils/menu-design-form.util.ts
src/app/core/utils/menu-design-form.util.spec.ts
server/routes/ai/menu-design.js
server/utils/menu-design-ai.js
server/test/menu-design-from-words.test.js
server/test/ai-menu-design.test.js
server/test/menu-design-from-image.test.js
shared/schemas/ai-menu-design.schema.ts
shared/schemas/menu-design/menu-base-templates.ts
public/assets/data/dictionary.json
e2e/ui/775-1.spec.ts
e2e/ui/766-1.spec.ts
e2e/ui/766-2.spec.ts
e2e/ui/765-2.spec.ts
docs/menu-design/menu-design-map.md
docs/brain/component-families.md
docs/brain/inventory.md
src/app/shared/breadcrumbs.md
src/app/pages/breadcrumbs.md
docs/workflow-kit/manifest.json
server/test/menu-design-ai-clean.test.js
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file
outside the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done
in-scope; offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-6: preserves — the image model is called only from `server/routes/ai/menu-design.js` through `callGemini`.
- INV-4: preserves — request and answer shapes stay in `shared/schemas/ai-menu-design.schema.ts`; the stored design shape is unchanged.
- INV-1: preserves — same module gate and caller's own business on every route.

## Reuse Check

- `POST /api/v1/ai/menu-design/from-words` — family: http — rung: 2 — why: a fourth route beside `/from-image` with the same gate, picture handling and usage key.
- describe-to-picture prompt — family: helpers — rung: 3 — why: next to the plan 773 cleaning prompt in `server/utils/menu-design-ai.js`.
- «כוונון» fold — family: scroll-area — rung: 1 — why: the existing collapsible section pattern of the designer; no new piece.

## Adopt Check
- picture from a description — verdict: skip — why: a model call through the existing Gemini client (plan 773).

## Defaults

- empty-state-on-list — exception — why: no list in this plan.
- loading-and-error-states — applies — how: the AI panel keeps its existing loading state and error piece (plan 766 menu-design-ai-error) for the new from-words request.
- app-list-container — exception — why: the list page is untouched except that «עיצוב חדש» opens the editor directly.
- one-breakpoint-set — applies — how: the shorter layout uses only the existing breakpoint mixins of the designer SCSS.
- anchored-popup — exception — why: the base-template popup is removed; no new popup.
- row-action-icons — exception — why: list rows are untouched.
- unsaved-changes-on-leave — applies — how: the existing pending-changes guard of the designer edit page (plan 765) stays as is.
- confirm-destructive-action — exception — why: picking a picture replaces the current look; the panel's one-step undo (plan 766) brings it back; nothing is deleted.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`.

## User Stories
- As a chef, I want to describe my menu's look in a few words or upload my menu and get a ready design, so that I don't fiddle with dozens of controls.

## Functional Requirements

### Must Have (P0)
- [ ] Server `POST /from-words`: body `{ words: string (1–300) }`. Two image-model calls (or one call asking for 2
  pictures, whichever the model supports), each with this fixed English system prompt plus the chef's words:
  "Design an empty restaurant menu page: A4 portrait, front-on, flat, no perspective. Style: <words>. It must contain
  NO text, letters, numbers, logos or placeholder lines anywhere. Decorations, illustrations, photos, frames and
  textures stay near the edges and corners; keep a calm, plain area in the middle covering about two thirds of the
  page, where dish names will be printed later, light enough for dark text (or dark enough for light text) to read
  clearly. Output: the image only." Then the colors-and-fonts text call of plan 773 on each picture. Answer
  `{ choices: [{ image, draft }] }` (max 2). Same limits, errors and usage key as `/from-image`.
- [ ] Remove the `url` reference: from the schema, the panel and the route; delete the screenshot path for design
  references. Remove the `text` → schema-variants flow and the base-template picker popup; `/variants` is removed or
  answers `410 GONE` (builder picks the simpler, tests match). `/refine` (words → adjust colors/fonts) stays.
- [ ] Designer layout: top = preview; under it the AI box with two choices «מהתפריט שלי» (plan 773) and «תיארו
  במילים» (this plan) plus «העלאת רקע מוכן» (upload a picture used as is, the existing background upload); then a
  closed «כוונון» section: 3 font pickers (plan 774), 3 colors (text, title, section), veil slider, logo upload +
  size, business name, contact line. Every other existing control is removed from the screen.
- [ ] New designs start from one internal default (the current `classic`), with `frame.style: 'none'`,
  `divider: 'none'`; the list page's «עיצוב חדש» opens the editor directly (no popup).

### Should Have (P1)
- [ ] After a picture is picked, the refine box (plan 766) sits under it for small word changes.

## UI/UX Notes
- Dictionary: `menu_design_ai_from_words` «תיארו במילים», `menu_design_ai_words_placeholder` «למשל: כפרי, חם, עץ»,
  `menu_design_ai_making_pictures` «יוצרים שתי הצעות…», `menu_design_upload_ready_background` «העלאת רקע מוכן»,
  `menu_design_fine_tune` «כוונון». Remove the keys only the removed controls used.
- Page recipe: recipe-form — the designer edit page (plan 765), now shorter; no new page.

## Atomic Sub-tasks

- [x] A1: Turn a short description into two empty menu pictures to choose from — from-words route, fixed system prompt, colors and fonts per picture, tests — server/routes/ai/menu-design.js, server/utils/menu-design-ai.js, shared/schemas/ai-menu-design.schema.ts, server/test/menu-design-from-words.test.js
- [x] A2: Remove the link option and the old generic designs so nothing sends a page address to the browser any more — schema, route, panel, tests — server/routes/ai/menu-design.js, shared/schemas/ai-menu-design.schema.ts, src/app/shared/menu-designer/ai-panel/**, server/test/ai-menu-design.test.js
- [x] A3: Make the designer short: preview, the AI box, and one closed fine-tune section — designer layout, removed controls, form util, spec — src/app/shared/menu-designer/**, src/app/core/utils/menu-design-form.util.ts
- [x] A4: Open a new design straight in the editor without the starting-template popup — list page and edit page — src/app/pages/menu-design/**, shared/schemas/menu-design/menu-base-templates.ts
- [x] A5: Prove the short designer in the running app and update the maps — e2e 775-1, old e2e specs adjusted, Hebrew texts, map and folder maps — e2e/ui/775-1.spec.ts, public/assets/data/dictionary.json, docs/menu-design/menu-design-map.md

## Technical Considerations
- Dependencies: plans 766, 773 (image model, from-image), 774 (font pickers).
- Backend / API: new `POST /api/v1/ai/menu-design/from-words`; `/variants` url and text references removed.
- Auth and validation: existing gate; Zod body.
- Security surface: smaller — no URL reference, no page screenshots for designs.
- Cost: about 2 × $0.034 per description (Google, `gemini-3.1-flash-lite-image`, plan 773 notes) plus 2 free-tier text calls. Picture models have no free tier: needs billing on the key.
- Data / migration: none.

## Out of Scope
- Placing sections into boxes of the picture; straightening photos; uploading font files.

## Critical Questions
- Q: How many pictures does a description return? A: 2 — Dandan took the recommendation, 2026-11-28.

## Execution Notes

Builder, 2026-11-28, branch `feat/775-lean-menu-designer`. Reality check: `scope-check --drift` → `REALITY: clean`.

- A1: `POST /from-words` asks the picture model twice side by side (one picture per call), then reads colors and fonts
  of each picture. `/variants` is removed (the simpler of the two), so it answers 404.
- A2–A4: link, picture and text references, the variants popup, the base-look popup and every control the plan does not
  list are gone. `newDesign()` in `menu-base-templates.ts` is what a new design and every AI picture start from.
- A5: `e2e/ui/775-1.spec.ts` written, `765-2` and `766-2` adjusted, `766-1` deleted (its flow is gone). Not run here
  (no running app, no QA login).

Evidence:

- `pnpm run build` → exit 0 (the budget and template warnings are older than this plan).
- `pnpm run test:ci` → `TOTAL: 2916 SUCCESS`.
- `pnpm run test:server` → 159 files, 2159 tests passed, `menu-design-from-words.test.js` among them (15 tests).
- `pnpm run lint` → 0 errors, 69 older warnings.
- kit-checks, scope-check, manifest, override, icons, native-select, breadcrumbs, inventory → ok.

Decisions:

- behaviour: the veil slider is always in the fine-tune section and is disabled while the background is not a picture — reverse: show it only for a picture background.
- behaviour: the change-in-words box shows once the background is a picture, or while there is an AI change to undo — reverse: drop `showsRefine` in `menu-designer.component.ts`.
- behaviour: the two pictures show inside the AI box; only the picked one is uploaded, and both leave the screen after the pick (a failed upload keeps them) — reverse: keep `choices_` after a pick.
- behaviour: a ready background is set to fill the page (not tiled) and leaves frame, divider and veil as they were — reverse: drop `imageFit: 'cover'` in `uploadImage`.
- behaviour: uploading a logo also sets it to show at the top, as there is no placement control any more — reverse: keep the stored placement in `uploadImage`.
- behaviour: the designs list intro no longer names a frame — reverse: restore the word in `menu_designs_intro`.
- seen: `e2e/ui/765-3.spec.ts:30` fills the business name without opening «כוונון»; it now needs a click on `menu-design-fine-tune` first (outside the scope).
- seen: `src/app/core/services/breadcrumbs.md:72` still says the AI service makes "variants and refine" (outside the scope).
- seen: `server/services/menu-pdf.js:141` `screenshotUrl` and `server/routes/ai.js:1897` (the `isSafeUrl` export) have no caller in the app any more (outside the scope).
