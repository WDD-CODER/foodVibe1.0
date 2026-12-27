# Plan 773 — Menu design from my own menu picture: the AI strips the text and keeps the look as the background

Status: done
Depends-on: 766
Track: code
Snapshot: c4ffbf0aa21a398968d7cbe19a22700f3a9de74c

## Problem Statement
Dandan, 2026-11-28, after testing plan 766: the AI's three designs are generic. That is by design (D8/D9: the AI only
fills colors, fonts, frames and built-in textures), so it can never carry the photos, frames and character of a real
designed menu. In the Gemini app he got what he wants: upload a picture of an existing styled menu, ask the image
model to remove all the text, and get back a clean template of that menu. Our app must do the same: the cleaned
picture becomes the design's background, the AI also reads the colors and fonts, and every menu is then written on
top of it by our own template (real Hebrew, editable, sharp in the PDF). Gemini runs once per design, never per menu.

Decided by Dandan 2026-11-28 (map M10, reverses brief D9 "AI-generated backgrounds deferred"):
- In: background (the picture without its text), colors, fonts.
- Out of v1: straightening a tilted photo (most uploads are a straight menu file), and placing sections into the
  picture's own boxes or containers (a later step). Our text flows in the template's one content area on top of the
  background; the existing background veil control can fade a busy picture.

## Goals & Success Criteria
**Primary:** a chef uploads a picture of a styled menu in the designer and, in one step, gets a design whose
background is that menu with no text, with matching colors and fonts, and the sample menu written on it.

- [auto] `pnpm run test:server` exits 0, including `server/test/menu-design-from-image.test.js` with the image model
  stubbed: a valid picture → `200` with a PNG/JPEG image and a design draft that passes `menuDesignDraftSchema` with
  `background.kind === 'image'`; a model answer without an image → `502 NO_IMAGE` and nothing stored; a picture over the
  size limit or of another type → `400`; module `menu_design` off → `403 MODULE_OFF`; the call is recorded in `aiUsage`
  under the feature `menu_design_background`.
- [auto] `pnpm run test:ci` exits 0, including the panel spec: the new «מהתפריט שלי» choice uploads the returned image
  through the existing public Cloudinary path and sets `background = { kind: 'image', imageUrl, imageFit: 'cover', veil: 0 }`.
- [auto] `npm run build` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `e2e/ui/773-1.spec.ts` (AI route stubbed with a fixture PNG): in `/menu-design/new?base=classic` choose «מהתפריט
  שלי», upload a picture; the preview frame's `.md-bg` has a `background-image` of the uploaded result and the sample
  title «תפריט ערב» is shown. Screenshot `screens/773-1.png`.
- [human] Trial before the build (A1): the cleaning step run through our server on Dandan's reference picture
  (`C:\Users\danwe\.claude\uploads\e4c1ce6a-1c99-486c-bd5e-a4065eca7785\be08236f-image.jpg`) and on two more straight menu
  pictures of his choice gives a clean background: photos, frames and logo shapes kept, no letters or numbers left,
  nothing new drawn. The builder runs the trial script in A1 (the real model, when the key is configured in its folder) and writes the output paths into Execution Notes; Dandan judges them with the rest of the cards.
- [human] In the app with the real model: Dandan uploads a menu picture of his own; the design shows that menu's look
  without its text, the colors and fonts feel like the original, and the sample dishes sit on it readably (with the
  veil if needed).

## Execution Mode
- Parallel: no
- Isolated DB: no

## Read-Write Scope

```scope
server/services/gemini-client.js
server/constants/ai-features.js
server/constants/ai-prices.js
server/routes/ai/menu-design.js
server/utils/menu-design-ai.js
server/scripts/menu-background-trial.js
server/test/menu-design-from-image.test.js
server/test/ai-menu-design.test.js
server/test/ai-usage.test.js
server/test/ai-cap.test.js
server/test/ai-diag-menu.test.js
server/test/ai-invoice-read.test.js
server/test/ai-logistics-extract.test.js
server/test/ai-match-product-names.test.js
server/test/ai-menu.test.js
server/test/ai-receipt-photo.test.js
server/test/ai-shots-saved.test.js
server/test/ai-shots-shared.test.js
server/test/ai-shots.test.js
server/test/ai-stock-extract.test.js
server/test/ai-voice-transcribe.test.js
server/test/gemini-client.test.js
server/test/generate-from-url.test.js
server/test/knowledge-import.test.js
server/test/menu-design-ai-clean.test.js
server/test/price-list-prompt.test.js
server/test/product-import-route.test.js
server/test/fixtures/menu-background/**
shared/schemas/ai-menu-design.schema.ts
src/app/core/services/menu-design-ai.service.ts
src/app/core/services/menu-design-ai.service.spec.ts
src/app/shared/menu-designer/**
public/assets/data/dictionary.json
e2e/ui/773-1.spec.ts
docs/menu-design/menu-design-map.md
docs/brain/component-families.md
docs/brain/inventory.md
server/breadcrumbs.md
src/app/shared/breadcrumbs.md
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file
outside the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done
in-scope; offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-6: preserves — the image model is called only from `server/routes/ai/menu-design.js` through `callGemini`; the browser never holds a key.
- INV-4: preserves — the request and answer shapes are Zod schemas in `shared/schemas/ai-menu-design.schema.ts`; the stored design still passes `menuDesignSchema` (background kind `image` already exists).
- INV-2: preserves — `gemini-client.js` reads no business data and runs no scoped query; the route stays scoped to the caller's business.
- INV-1: preserves — the route uses the existing `menu_design` module gate and the caller's own business; the picture is not stored by the server.

## Reuse Check

- image output from the model (`callGemini` returns the image part) — family: model-media — rung: 3 — why: extends the existing media path with an image answer instead of a second client.
- `POST /api/v1/ai/menu-design/from-image` in `server/routes/ai/menu-design.js` — family: http — rung: 2 — why: a third route beside `/variants` and `/refine`, same gate and usage ledger.
- cleaning prompt and design-from-picture cleaner in `server/utils/menu-design-ai.js` — family: helpers — rung: 3 — why: next to `menuDesignPrompt` / `cleanDesignVariant`.
- «מהתפריט שלי» choice in the AI panel — family: chip — rung: 2 — why: one more reference choice beside «תמונה», «קישור», «תיאור».
- upload of the cleaned picture — family: http — rung: 1 — why: the existing public Cloudinary upload in `cloudinary.service.ts`, as the background upload already does.

## Adopt Check
- image text removal — verdict: skip — why: a model call through the existing Gemini client; no package.

## Defaults

- empty-state-on-list — exception — why: no list in this plan; a choice inside the existing AI panel.
- confirm-destructive-action — exception — why: nothing is deleted; replacing the current look is undone by the panel's existing one-step undo (plan 766).

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`.

## User Stories
- As a chef, I want to upload a picture of my existing printed menu and get its look as my menu design, so that
  every new menu I send looks like my real one.

## Functional Requirements

### Must Have (P0)
- [ ] The image model: use Google's current Gemini model that edits an input image and answers with an image (check
  the model id and its price per image in Google's docs at build time; add both to `gemini-client.js` / `ai-prices.js`
  the way the other models are listed; write the id and price into Execution Notes). Request an image answer.
- [ ] The cleaning prompt (validated by Dandan in the Gemini app, 2026-11-28), sent in English with the picture:
  "Edit this image. Task: TEXT REMOVAL ONLY — produce a blank menu template. Remove every piece of text and every
  number: titles, section headings, dish names, descriptions, prices, price or size icons with their numbers, the
  logo wordmark and any footer line. Keep exactly as they are, same position, size and colors: the page, every photo
  and illustration, every frame, box outline and divider line, and the logo's shape without its letters. Where text
  was removed, fill with the plain surface underneath, seamless, with no smudges and no ghost letters. Do not add
  anything new. Do not redraw, restyle, crop or move anything. Same aspect ratio and framing as the input. Output: the
  image only."
- [ ] A second, text-only answer in the same request or a second call (builder's choice, cheapest that works): the
  menu's colors (page, text, title, section, accent, border as hex) and a font character for title, section and dish
  (serif / sans / display / hand, weight) → mapped to the nearest `MENU_FONTS` entry by kind; parsed with the existing
  cleaner, invalid → the base template's values.
- [ ] Route `POST /api/v1/ai/menu-design/from-image`: body = the picture (same limits as plan 766's image reference:
  jpeg/png/webp, ≤ 1,800,000 base64 chars); answer = `{ image: { mimeType, base64 }, draft }`. The server does not store
  the picture or the result. Feature key `menu_design_background` (added to `ai-features.js`). No image in the model's
  answer → `502 NO_IMAGE`.
- [ ] Browser: a fourth choice «מהתפריט שלי» in the AI panel. Upload → loading state → the cleaned picture is uploaded
  through the existing public Cloudinary upload → the design becomes the draft with `background = { kind: 'image',
  imageUrl, imageFit: 'cover', veil: 0 }`, `frame.style: 'none'`, `divider: 'none'`; the chef can then adjust anything
  by hand as today (veil, colors, fonts). A note says the picture's text is removed and its look kept; it is not stored.
- [ ] The map gets M10 (this decision) and the trial result.

### Should Have (P1)
- [ ] The trial script `server/scripts/menu-background-trial.js <picture>`: runs the same server code and writes the
  cleaned picture and the draft JSON to the OS temp folder, printing their paths (for A1 and later prompt tuning).

## UI/UX Notes
- Dictionary keys: `menu_design_ai_from_my_menu` «מהתפריט שלי», `menu_design_ai_from_my_menu_hint` «מעלים תמונה של
  התפריט המעוצב שלכם — נסיר ממנה את הטקסט ונשמור את העיצוב כרקע», `menu_design_ai_cleaning` «מנקה את הטקסט מהתמונה…»,
  `menu_design_ai_no_image` «לא הצלחנו לנקות את התמונה. נסו תמונה אחרת».
- Page recipe: none — no new page; a choice inside the existing AI panel of the designer (plan 766).

## Atomic Sub-tasks

- [-] A1: Try the text removal through our own server on Dandan's menu picture before building the screen — image model in the Gemini client, cleaning prompt, trial script; Dandan replies trial ok — server/services/gemini-client.js, server/constants/ai-prices.js, server/utils/menu-design-ai.js, server/scripts/menu-background-trial.js
- [x] A2: Read the colors and fonts of the uploaded menu and map them to our font list — the text answer and its cleaner — server/utils/menu-design-ai.js, shared/schemas/ai-menu-design.schema.ts
- [x] A3: Add the server route that turns a menu picture into a clean background and a design — POST from-image, feature key, limits, tests with the model stubbed — server/routes/ai/menu-design.js, server/constants/ai-features.js, server/test/menu-design-from-image.test.js
- [x] A4: Let the chef pick their own menu picture in the AI panel and get the design with its background — choice, upload, loading and error states, Hebrew texts, spec — src/app/shared/menu-designer/**, src/app/core/services/menu-design-ai.service.ts, public/assets/data/dictionary.json
- [x] A5: Prove it in the running app and record the decision — e2e with the route stubbed, map M10 and trial notes, folder maps — e2e/ui/773-1.spec.ts, docs/menu-design/menu-design-map.md, server/breadcrumbs.md, src/app/shared/breadcrumbs.md

## Technical Considerations
- Dependencies: plan 766 (AI panel, `/variants`, image reference path, cleaners), plan 764 (design schema, template), plan 765 (designer, Cloudinary background upload).
- Backend / API: new `POST /api/v1/ai/menu-design/from-image`.
- Auth and validation: the existing gate of the menu-design AI routes (token, module `menu_design`, AI cap); body checked by the Zod schema.
- Security surface: a user picture goes to Google (as plan 766's image reference already does); nothing is stored by the server; the browser uploads only the cleaned result.
- Cost: one image-model call (plus one small text call) per design created this way; the price per image goes into `ai-prices.js` and the usage ledger.
- Data / migration: none — `background.kind: 'image'` already exists.

## Out of Scope
- Straightening a tilted or photographed menu.
- Placing sections into the picture's own boxes or containers (a later plan).
- A new picture per menu; WhatsApp.

## Critical Questions
- Q: Which pieces of the look does v1 take from the picture? A: background (picture without text), colors, fonts; no straightening, no boxes — Dandan 2026-11-28.

## Execution Notes

- Step 0: drift was only the plan's own save commit `36549d7e` (plan, todo, map M10); nothing to adjust.
- Model (Google docs read 2026-11-28: `/gemini-api/docs/pricing`, `/deprecations`, `/models/gemini-3.1-flash-lite-image`):
  `gemini-3.1-flash-lite-image`, $0.25 per 1M input tokens, $30 per 1M picture output tokens = **$0.0336 per 1K
  picture** (1,120 tokens). Current, no shutdown date, the cheapest model that edits a picture. In `gemini-client.js`
  as `IMAGE_OUTPUT_MODELS`, outside the free-tier text chain; price in `ai-prices.js`.
- **No picture model has a free tier** (pricing page: "Free Tier: Not available"). A key without billing cannot use
  this choice; turning billing on is the Human's decision and nothing here does it.
- Colors and fonts: a second call to the text chain (free tier), only after a picture came back.
- **A1 trial not run:** this folder has no `server/.env`, so no real model was called and there are no output paths.
  A1 stays unticked until Dandan's "trial ok". Command, from a folder whose `server/.env` has a billed key:
  `node server/scripts/menu-background-trial.js "C:\Users\danwe\.claude\uploads\e4c1ce6a-1c99-486c-bd5e-a4065eca7785\be08236f-image.jpg"`.
  Dry run with a faked model on that file -> exit 0, prints `picture:` and `design:` paths; with an empty key -> exit 1
  `Nothing sent`.
- Evidence (`[auto]`):
  - `pnpm run test:server` -> exit 0, 158 files / 2141 tests passed (includes `menu-design-from-image.test.js`).
  - `pnpm run test:ci` -> exit 0, `TOTAL: 2911 SUCCESS` (includes the panel and service specs).
  - `pnpm run build` -> exit 0 (the initial-bundle budget warning is a warning).
  - `pnpm run lint` -> exit 0, 0 errors.
- Kit checks first failed with `reuse-registry-missing-piece` (two rung-3 rows); fixed with a line for each under
  `model-media` and `helpers` -> `KIT_CHECKS: ok (6 checks)`.
- `[ui]` `e2e/ui/773-1.spec.ts`: written, not run.

- Closed 2026-12-27 on the Human's word ("close the 9"): built and tested by the Human on the phone; the faults found became plan 778. Boxes marked `[-]` were closed without being done here.
