# Plan 778 — AI menu pictures come back clean, upright and edge to edge

Status: draft
Depends-on: 775
Track: code
Snapshot: 95dcd22fcf274060d5d20670cd120fa39ac3b798

## Problem Statement
Dandan, 2026-11-30, testing plans 773/775/777 on the phone (he asked to ship 777 and come back to this later):
1. «מהתפריט שלי» does not remove all the text from his menu picture — words are left on the background.
2. «תיארו במילים» sometimes returns a landscape picture, not an upright A4 page.
3. The pictures sometimes show the menu as an object on a background (a page lying on a table, a mock-up with a
   scene around it) instead of the page itself filling the whole picture.

Today the image call sends only `generationConfig: { responseModalities: ['IMAGE'] }`
(`server/utils/menu-design-ai.js:187`): no aspect ratio, no check of the answer.

## Model option (plan-checks rule)
- Script only: crop / rotate / detect text with code — cannot remove text or a table scene well; no.
- Model + code checks (recommended): ask the image model for a 3:4 portrait picture through its own aspect-ratio
  setting and a stricter prompt; then code checks the answer (portrait by pixel size) and one cheap text-model call
  checks "is there any readable text, and is this a full-bleed page or a page on a background?"; a failed check
  retries the image call once, then returns the best try with a short note. Cost: one extra free-tier text call per
  picture; a retry adds one picture (~$0.034) only when the first is wrong.
- Before building: try the new prompt on Dandan's menu picture and 3 word prompts on the real key (needs billing),
  and record the results here.

## Goals & Success Criteria
**Primary:** every AI picture is an upright, edge-to-edge empty menu page with no text.

- [auto] `pnpm run test:server` exits 0, including `server/test/menu-design-from-image.test.js` and `server/test/menu-design-from-words.test.js` (image model and check stubbed): the image request carries the portrait aspect-ratio setting and the stricter prompt; a landscape answer → one retry; a check that reports text or a background scene → one retry; two bad answers → the better one is returned with `warning: 'picture_not_clean'`; usage records each picture call.
- [auto] `npm run build` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page — here: with the server stopped, «תיארו במילים» shows «לא הצלחנו ליצור עיצובים» with «נסו שוב».
- [human] On the phone: «מהתפריט שלי» with your menu picture gives a background with no words left; «תיארו במילים» with 3 different descriptions gives upright pictures that fill the whole frame, with no table or scene around the page.

## Execution Mode
- Parallel: no
- Isolated DB: no

## Read-Write Scope

```scope
server/utils/menu-design-ai.js
server/routes/ai/menu-design.js
server/test/menu-design-from-image.test.js
server/test/menu-design-from-words.test.js
server/test/menu-design-ai-clean.test.js
shared/schemas/ai-menu-design.schema.ts
src/app/shared/menu-designer/**
public/assets/data/dictionary.json
docs/menu-design/menu-design-map.md
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file
outside the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done
in-scope; offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-6: preserves — the image and check calls stay in `server/routes/ai/menu-design.js` through `callGemini`.
- INV-4: preserves — the answer shape gains one optional `warning` field in `shared/schemas/ai-menu-design.schema.ts`.

## Reuse Check

- picture check (`checkMenuPicture`) — family: helpers — rung: 3 — why: beside the cleaning prompt in `server/utils/menu-design-ai.js`; one text-model call through the existing client.

## Adopt Check
- none — why: the existing Gemini client and its aspect-ratio setting.

## Defaults

- loading-and-error-states — applies — how: the AI panel's existing loading state and error piece; a `warning` shows as a short note under the picture.
- empty-state-on-list — exception — why: no list.
- app-list-container — exception — why: no list page.
- row-action-icons — exception — why: no rows.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`.

## User Stories
- As a chef, I want the AI picture to be a clean, upright menu page so that my dishes print on it without fixing anything.

## Functional Requirements

### Must Have (P0)
- [ ] Image requests ask for a 3:4 portrait picture through the model's aspect-ratio setting (`imageConfig.aspectRatio` or the name the API uses).
- [ ] Both prompts (from-image cleaning, from-words) add: the picture IS the page, edge to edge; no table, hands, shadow, frame of a scene, mock-up or perspective; portrait; for cleaning: remove every letter, number and logo, including small print and prices, and fill where they were with the surrounding texture.
- [ ] Code check: width < height, else retry once. Text-model check of the picture (readable text? page on a background?), retry once on a fail; two fails → the better try with `warning: 'picture_not_clean'`.
- [ ] The panel shows `menu_design_ai_picture_warning` («ייתכן שנשאר טקסט בתמונה — נסו שוב או העלו רקע מוכן») under a picture with that warning.

## UI/UX Notes
- Page recipe: none — no page change; one note in the existing AI panel.
- Dictionary: `menu_design_ai_picture_warning`.

## Atomic Sub-tasks

- [ ] A1: Try the stricter prompt and the portrait setting on Dandan's menu picture and three descriptions on the real key, and record what came back — trial note in Execution Notes — server/utils/menu-design-ai.js
- [ ] A2: Ask the image model for an upright page that fills the whole picture and has no text left — aspect-ratio setting, prompts, tests — server/utils/menu-design-ai.js, server/test/menu-design-from-image.test.js, server/test/menu-design-from-words.test.js
- [ ] A3: Check each picture and try once more when it is sideways, has text or shows a scene — portrait check, text-model check, one retry, warning — server/routes/ai/menu-design.js, shared/schemas/ai-menu-design.schema.ts, server/test/menu-design-ai-clean.test.js
- [ ] A4: Tell the chef when a picture may still be imperfect — panel note, Hebrew text — src/app/shared/menu-designer/**, public/assets/data/dictionary.json

## Technical Considerations
- Dependencies: plans 773, 775 (from-image, from-words).
- Cost: one free-tier text call per picture; a retry adds ~$0.034 only on a bad first picture. Needs billing on the key (as 773/775).
- Security surface: none new.
- Data / migration: none.

## Out of Scope
- Placing dishes into boxes of the picture.

## Critical Questions
- none

## Execution Notes
- Planner 2026-11-30: saved from Dandan's phone test; parked by him until he comes back to the AI pictures.
