# Plan 936 — The AI helpers finish the job: the right first step, the quantity kept, a sane product, and a way to ask for pictures

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-10 (findings F-024, F-027, F-052, F-053, F-019)

## Problem Statement

Four AI helpers hand the chef a worse result than the model could give, and one dead-ends.

- On a new empty menu the "AI תפריט" button opens the edit version ("ערוך תפריט עם AI") and the apply gives back the chef's own four words as
  unlinked lines. The create version (which picks the chef's dishes) appears only after the empty course is deleted by hand.
  ([F-024](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-024.md))
- The site-visit note "20 disposable plates" gives an extra item with the 20 in its note box; a custom item has no quantity, so the loading list reads 1.
  ([F-027](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-027.md))
- "יצירת תמונות ב-AI כבויה כרגע בכוונה. לפרטים פנו למנהל המערכת." is a dead end: the owner has no one to ask and no button.
  ([F-053](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-053.md), decision Q-N2)
- "מים מינרליים בקבוק 1.5 ליטר" becomes a product in liters, minimum stock 10 and shelf life 365 days that nobody asked for.
  ([F-019](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-019.md))
- F-052 (no customer menu file) is already planned as plans 768 (the PDF export route) and 776 (the PDF button in menu intelligence), both still draft; the server
  render service they use is in the repo (`server/services/menu-pdf.js`, plan 767). This plan adds no second export.
  ([F-052](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-052.md))

Code today:
- `openAiMenuModal` in `src/app/pages/menu-intelligence/menu-intelligence.page.ts` picks 'edit' when `this.sectionsArray.length > 0`; a new menu always opens with
  one empty course (name `''`, no dishes).
- `LOGISTICS_PROMPT` in `server/routes/ai/logistics.js` lets an "extra" item carry only label, section, status and text; `cleanLogisticsDraft` in
  `server/utils/logistics-extract.js` never keeps a quantity for an extra item; `logistics-note-draft.component.ts` gives every extra line `answerType: 'text'`;
  `buildLoadingRows` in `shared/schemas/logistics/loading-list.ts` already reads `quantity` and falls back to 1.
- `POST /generate-product` in `server/routes/ai.js` returns the model's JSON as it is after `validateProductDraft`; the prompt has no rule about counted
  packs, minimum stock or shelf life.
- `menu-design-ai-panel.component.ts` shows `menu_design_ai_image_off` and a retry button; `SupportService.send` (plan 840, `POST /api/v1/support/reports`,
  any signed-in role, 5 per user per hour, listed for the platform admin in the support dialog and mailed when `SUPPORT_EMAIL` is set) already reaches the platform admin.

## Goals & Success Criteria

Goal: a chef who asks the AI for a menu, a site-visit list, a product or a design picture gets the version that fits the screen, keeps the numbers the model returned, and is never left with "ask the administrator" and no way to do it.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/menu-form.util.spec.ts` passes: a menu whose only course has no name and no dish gives mode `create`; a menu with a named course (even with no dish) or any dish gives `edit`; a menu with no course gives `create`.
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/logistics-extract.test.js`) passes: a model answer with the extra item `צלחות חד פעמיות` (section `rentals`, status `needed`, quantity 20, text "20") gives one extra line with quantity 20 and no text; quantity 999999, -3 or "twenty" is dropped and the line stays; a model answer for `מגשי הגשה נוספים` with quantity 40 keeps 40 (the findings' F-027 / CT-D07-39 numbers).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/event-logistics-panel/logistics-note-draft/logistics-note-draft.component.spec.ts` passes: a draft with the extra line `מגשי הגשה נוספים` quantity 40 shows a quantity box holding 40; saving sends `quantity: 40` for it; a line with no quantity shows no box.
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/ai-product-draft.test.js`) passes: for the request `מים מינרליים בקבוק 1.5 ליטר` and a model answer in `liter` with minimum stock 10 and shelf life 365, the cleaned product is in `unit` with minimum stock 0 and shelf life 0; for `חלב 1 ליטר` (no counted pack) the unit stays `liter`; for `קמח, מלאי מינימום 6, תוקף 180 יום` the model's 6 and 180 stay; the product prompt carries the new category sentence.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/menu-designer/ai-panel/menu-design-ai-panel.component.spec.ts` passes: when the server answers `IMAGE_AI_OFF` the panel shows "בקשו מהמנהל להפעיל"; pressing it sends one support report (kind `idea`, the fixed message, the page) and shows "הבקשה נשלחה למנהל המערכת."; the button then stays off; a 429 shows the limit text; any other failure shows the failed text and the button works again; any other error shows no such button.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/menu-intelligence` (a new, empty menu) · press the round "פעולות מהירות" button, then "AI תפריט" · the window is titled "צור תפריט עם AI" and, after typing a request and pressing "צור תפריט", "החל" gives a menu whose lines come from the chef's own dishes where they match.
- [human] `/menu-design/new` as an owner whose pictures are off · "תיארו במילים", type a look, press "הצעת עיצובים" · the red line shows with a button "בקשו מהמנהל להפעיל"; press it and see "הבקשה נשלחה למנהל המערכת."; then, as the platform admin, open the support dialog and see one new idea from that business.
- [human] an event with the logistics panel · paste the note "צריך להביא 20 צלחות חד פעמיות", draft, keep only the plates line, save, open "רשימת העמסה" · the row reads "צלחות חד פעמיות" with quantity 20.

Proved later by (Phase 3, run by the loop, not the builder): the kept scripts pc-d07 (F-024, F-027; truth row PC-D07-19), ct-d05b (F-053; CT-D07-39 for F-027 on the caterer) and rs-d02 (F-019). New check row F-024: Menu intelligence > new empty menu > "פעולות מהירות" > "AI תפריט" → expected the window title reads "צור תפריט עם AI". New check row F-052: this plan does not build it; plans 768 and 776 do, and their rows prove it.

## Execution Mode
- Parallel: no — `menu-intelligence.page.ts` and `server/routes/ai.js` are also in open plans 770, 776, 916, 919, 921 and 925 (small, separate spots); run in plan-number order.
- Concurrent plans: none.
- Isolated DB: no
- No stored-data change (not a hold): the AI answers are cleaned before they are returned, nothing already saved is migrated; the support report is the existing `supportReports` collection and its existing route.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/menu-intelligence/menu-form.util.ts
src/app/pages/menu-intelligence/menu-form.util.spec.ts
src/app/pages/menu-intelligence/menu-intelligence.page.ts
shared/schemas/logistics/extract.schema.ts
server/utils/logistics-extract.js
server/routes/ai/logistics.js
server/test/logistics-extract.test.js
src/app/pages/menu-intelligence/components/event-logistics-panel/logistics-note-draft/logistics-note-draft.component.ts
src/app/pages/menu-intelligence/components/event-logistics-panel/logistics-note-draft/logistics-note-draft.component.spec.ts
server/utils/ai-product-draft.js
server/test/ai-product-draft.test.js
server/routes/ai.js
server/breadcrumbs.md
src/app/shared/menu-designer/ai-panel/menu-design-ai-panel.component.ts
src/app/shared/menu-designer/ai-panel/menu-design-ai-panel.component.html
src/app/shared/menu-designer/ai-panel/menu-design-ai-panel.component.spec.ts
docs/brain/inventory.md
docs/brain/component-families.md
server/test/ai-known-metadata.test.js
server/test/modules-registry.test.js
server/test/price-list-prompt.test.js
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-4: preserves — `shared/schemas/logistics/extract.schema.ts` gets one optional `quantity` on the model's extra item (the draft schema already has it); the server still validates the whole answer before it is returned.
- INV-6: preserves — every AI call still goes through the server routes; the browser sends the help request to the existing support route, not to a model.
- INV-1: preserves — the support report is written by the existing route with the caller's own person and business.
- INV-5: preserves — categories are only read; no term is written.

## Reuse Check

- `menuAiModeFor` in `src/app/pages/menu-intelligence/menu-form.util.ts` — family: helpers — rung: 1 — why: the page's mode choice moves into the menu-form helper file that already holds the course and dish rules (`pruneBlankMenuItems`, `blankMenuItemIndex`), so a spec can reach it.
- `server/utils/ai-product-draft.js` (`cleanProductDraft`) — family: helpers — rung: 3 — why: a pure post-check of the product model's answer, next to `logistics-extract.js` which does the same for the checklist; `ai.js` is already very large, so the rule does not go into it.
The "ask for it" button adds no new piece: it calls the existing `SupportService.send`, and the support dialog list shows the report.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- confirm-destructive-action — exception — why: this plan adds no delete or discard
- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: no screen or data request is added; the panel keeps its own error line and retry, and the new button only adds its sent and failed texts to that line
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — applies — how: the "ask" button after a send is `appDisabledWhy` with the text "הבקשה כבר נשלחה"; the quantity box of a line that is not kept keeps its existing reason.
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: none of the changed prompts involves a date or the time; the product and checklist prompts carry no "today" and the new rules add none
- activity-log-on-write — exception — why: the only write is the existing support report, which the support route already stores and logs
- show-source-file — exception — why: no upload or file is made into something new here

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef with a new empty menu, I want the AI button to create a menu from my request, so that I get dishes from my own book and not my own words back.
- As a caterer, I want "20 plates" in my site-visit note to be quantity 20 on the loading list, so that I load the van right.
- As an owner without AI pictures, I want a button that asks the platform admin, so that I am not stuck with "ask the administrator".
- As a restaurant owner, I want "a 1.5 liter bottle" to become a product counted in bottles, so that its price and my dishes are not 1.5 times wrong.

## Functional Requirements

### Must Have (P0)
- [ ] The menu AI button opens the create window when the menu has no course with a name or a dish; otherwise the edit window (as today).
- [ ] An extra item of the site-visit draft can carry a quantity: the model may return it, the server keeps it only when it is a number above 0 and at most 100000, drops a text that is only that number, the draft shows a quantity box for it and the saved answer carries it.
- [ ] The product AI answer is cleaned by code: a request that names a counted pack (בקבוק, פחית, שקית, קופסה, חבילה, צנצנת, מארז, יחידה) and an answer in a measured unit gives `unit`; minimum stock and shelf life are 0 unless the request names them.
- [ ] When the designer's AI answers `IMAGE_AI_OFF`, the panel offers "בקשו מהמנהל להפעיל": it sends one support report of kind `idea` with a fixed Hebrew message, says it was sent, and does not send twice.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## Model option (plan-checks "Model option")

Each step below uses a model for understanding; the plan keeps the model and adds a code check on its answer. Costs are per use on Dandan's key; this plan adds no extra model call (each step is one call that already exists and counts 1 of the business's monthly allowance).

| Step | Option A — code only | Option B — the model (kept), with a code check (recommended) |
| --- | --- | --- |
| Which menu window opens | Quality: exact, the same every time. Cost: none. Speed: instant. When wrong: never, it is a rule on the form. | Not a model job (no understanding needed). Code wins: the choice must be identical every time. |
| The quantity of an extra checklist item | Quality: a script reading "20" next to a word needs many cases (Hebrew number words, "עוד 40 מגשים", "שעה 06:00"); misses or invents. Cost: none. Speed: instant. When wrong: a wrong number on the van list. | Quality: the model already reads the note and found the items; adding "quantity" costs no extra call (about the same tokens, well under ₪0.01 a note; the extract call is 1.5 to 2.8 seconds as measured). Code check: a number above 0 and at most 100000, never a text-only copy; a number the model leaves out stays a 1 as today. When wrong: the chef sees the box in the draft and fixes it before saving. |
| Unit, minimum stock and shelf life of an AI product | Quality: a pack word list is short and clear (בקבוק, פחית, שקית...) and exact for money. Cost: none. | Quality: the model names the product well but guessed unit `liter` and invented 10 and 365. Cost: the existing call. Code check keeps the model's name, category and allergens, and corrects unit and the two numbers by the rules above. When wrong: the chef sees the product form and changes it. |

Recommended: the mix in the right column. Nothing was run against the model by the Planner. For Dandan to paste into the model's app to see the quantity change before the build, send this as the notes: "צריך להביא 20 צלחות חד פעמיות ו-40 מגשי הגשה נוספים, החניה לא פנויה, מגיעים שעה לפני" with the new line added to the prompt: `- "quantity": only when the notes give a number for this thing. Copy it, never calculate it; keep the number out of "text".` and read that "extra" returns quantity 20 and 40.

## UI/UX Notes
- Page recipe: none — no page frame changes; one button joins the existing error line of the designer's AI panel, one mode choice changes behind an existing button, one quantity box shows on a draft line that already exists.
- New keys in `public/assets/data/dictionary.json` (append):
  - `menu_design_ai_ask`: "בקשו מהמנהל להפעיל"
  - `menu_design_ai_ask_message`: "בקשה להפעיל יצירת תמונות ב-AI בעיצוב תפריטים עבור העסק שלי."
  - `menu_design_ai_ask_sent`: "הבקשה נשלחה למנהל המערכת."
  - `menu_design_ai_ask_again`: "הבקשה כבר נשלחה"
  - `menu_design_ai_ask_limit`: "נשלחו כבר כמה בקשות לאחרונה. נסו שוב מאוחר יותר."
  - `menu_design_ai_ask_failed`: "שליחת הבקשה נכשלה. נסו שוב."
- The old key `menu_design_ai_image_off` stays as it is.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Open the create version of the menu AI when the menu is still empty — `menuAiModeFor(sections)` returns 'create' when no course has a name or a dish; `openAiMenuModal` uses it; spec with an empty course, a named empty course and a course with a dish — `src/app/pages/menu-intelligence/menu-form.util.ts`, `src/app/pages/menu-intelligence/menu-form.util.spec.ts`, `src/app/pages/menu-intelligence/menu-intelligence.page.ts`
- [x] A2: Let the model return a quantity for an extra checklist item and keep it only when it is a real number — add `quantity` to the model's extra schema, the prompt line and the server clean-up (range 0 to 100000 exclusive of 0, a text equal to the number dropped); tests with the 20 plates and 40 trays numbers — `shared/schemas/logistics/extract.schema.ts`, `server/routes/ai/logistics.js`, `server/utils/logistics-extract.js`, `server/test/logistics-extract.test.js`
- [x] A3: Show and save the quantity of an extra line in the draft so the loading list reads 20 — an extra line with a quantity gets answer type 'quantity' (box shown, saved on the answer); spec — `src/app/pages/menu-intelligence/components/event-logistics-panel/logistics-note-draft/logistics-note-draft.component.ts`, `src/app/pages/menu-intelligence/components/event-logistics-panel/logistics-note-draft/logistics-note-draft.component.spec.ts`
- [x] A4: Correct the unit, minimum stock and shelf life of an AI product by code — `cleanProductDraft(product, rawText)` (counted pack word and measured unit gives 'unit'; the two numbers 0 unless the request names them), called by `POST /generate-product`; one prompt sentence for a category that does not fit; tests with the water bottle, the milk and the flour — `server/utils/ai-product-draft.js`, `server/test/ai-product-draft.test.js`, `server/routes/ai.js`
- [x] A5: Give the owner an "ask for it" button when AI pictures are off — shown only for `IMAGE_AI_OFF`, sends the fixed message through the support service once, shows sent, limit and failed texts, six dictionary keys; spec — `src/app/shared/menu-designer/ai-panel/menu-design-ai-panel.component.ts`, `src/app/shared/menu-designer/ai-panel/menu-design-ai-panel.component.html`, `src/app/shared/menu-designer/ai-panel/menu-design-ai-panel.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A6: Record the new util — one line each in the folder map, the inventory and the `helpers` family — `server/breadcrumbs.md`, `docs/brain/inventory.md`, `docs/brain/component-families.md`

## Technical Considerations
- Dependencies: `SupportService` (`@services/support.service`), `menuDesignAiErrorKey` (the panel knows the failure from the error key `menu_design_ai_image_off`), `cleanLogisticsDraft`, `CANONICAL_UNITS` in `server/routes/ai.js`.
- New files needed: `server/utils/ai-product-draft.js` and `server/test/ai-product-draft.test.js`.
- Model changes: none stored; the model's extra item gains an optional `quantity`.
- Backend / API: no new route; `/generate-product` and `/logistics/extract` answer as before with cleaner values.
- Auth and validation: unchanged; the support route keeps its limit of 5 per user per hour.
- Security surface: the fixed report message holds no secret; the server adds person and business itself.
- Data / migration: none (see Execution Mode).
- Project checks: reuse (helpers family, docs lines), breadcrumbs for `server/`, dictionary keys named, log-query item, Model option shown.

## Out of Scope
- F-052: the customer menu file is plans 768 and 776 (draft). Not duplicated here.
- F-024's second weak point (the model returns the request's words as dishes when none of the chef's dishes match) and the two usage lines of the AI window; plan 770 owns the matching rule (a link only at 95% or more).
- A new category the product AI invents when none of the business's categories fits ("no drinks category" in the finding): the prompt sentence asks for a fitting new name, but the junk starter categories (`fffff`) and a drinks category are catalog data.
- Turning pictures on by the platform admin (exists since plan 808); this plan only adds the owner's request.
- The quality of the AI's design pictures (F-053's tilted card): a model prompt matter.

## Critical Questions
- Q: Who does the "ask for it" button tell, and how? A: decided by Planner (recommended): the platform admin, through the existing support report (kind `idea`, shown in the support dialog and mailed when `SUPPORT_EMAIL` is set); it carries the person and business the server adds itself. No new route or collection.
- Q: Should the product AI be told to treat "bottle" as a unit, or should code decide? A: decided by Planner (recommended): code decides for the unit and the two numbers (money and stock must be the same every time); the model keeps name, category and allergens.
- Q: Does a menu with a named but empty course get the create or the edit window? A: decided by Planner (recommended): edit — a named course is something the chef did on purpose.

## Execution Notes
- behaviour: an extra checklist item with a quantity shows a quantity box; an extra item without one shows none and counts 1 on the loading list as before.
- behaviour: the model's text that is only the number is dropped so the note is not "20" next to a box holding 20.
- behaviour: the product's minimum stock and shelf life become 0 unless the request names them (words: מינימום, מלאי, תוקף, ימים, חיי מדף, שבוע, חודש, שנה).
- behaviour: a pack word with a measured-unit answer gives `unit`; this also turns "חבילת קמח 1 ק"ג" into one counted pack.
- behaviour: a menu whose only course is unnamed and empty is "empty" for the AI mode; applying the create answer replaces that course.
- behaviour: the "ask" button can be pressed once per opening of the panel; a second press after a reload is allowed and is limited by the support route (5 per hour).
- behaviour: F-052 is left to plans 768 and 776 instead of a third export.
- size: about 15 changed files in five small pieces (one cause: the AI helpers); no split because no spare number was given.
- open plans sharing files: 770, 776, 916, 919, 921 and 925 touch `menu-intelligence.page.ts`; 770 and 754 touch `server/routes/ai.js`; 772, 773 and 778 touch the designer's AI panel; 770 also edits `menu-form.util.ts`; 773 and 754 list `server/test/ai-logistics-extract.test.js` (not in this scope).

Build evidence (orch-builder):
- A6: `docs/brain/inventory.md` is generated (`node scripts/inventory.mjs`, run -> written, no change); the line lives in `component-families.md` (helpers) and `server/breadcrumbs.md`.
- `ng test` with every spec `builder-tests.mjs` lists -> exit 0, TOTAL: 952 SUCCESS.
- `vitest run` with every server test it lists -> exit 0, 44 files, 952 tests passed; `node --test` with the listed script tests -> exit 0, pass 32, fail 0.
- `pnpm run build` -> exit 0; kit manifest, scope (`SCOPE: ok`), kit checks (`KIT_CHECKS: ok`), override, ledger, breadcrumbs, lint:icons, lint:no-native-select, log query -> exit 0; ci-scope-check -> skipped (exit 0).
- behaviour: the pack words are the listed ones and their construct forms (חבילת, קופסת); plurals ("בקבוקים") are not matched. Reverse: add them to `COUNTED_PACK` in `server/utils/ai-product-draft.js`.
- behaviour: the ask button stays pressable while it sends and ignores a second press (`aria-busy`). Reverse: bind a disabled state.
- behaviour: the new category sentence is in the shared product prompt, so the product-from-picture route sends it too. Reverse: append it in `/generate-product` only.
