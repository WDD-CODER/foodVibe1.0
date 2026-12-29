# Plan 955 — A broken AI edit is refused on the server, so it can never clear a chef's recipe, menu or product

Status: draft
Track: fix
Depends-on: 1020
Caused-by: unknown
Snapshot: 488df06e6e7334184cd9022a3653d82beeab2e50

## Problem Statement

When the AI creates a recipe, menu or product, the server checks the model's answer. When the AI edits one, it barely does:

- `POST /patch-recipe`, `/patch-menu` and `/patch-product` in `server/routes/ai.js` only check that `changes` is an object, then return it.
- `POST /parse-text` (pasted recipe text) returns any JSON the model sent.
- `applyPatch` in `src/app/pages/recipe-builder/services/recipe-ai-flow.service.ts` clears the ingredient rows (`ingredientsArray.clear()`) before it reads the new ones. If `ingredients` is empty or is not a list, the chef is left with a cleared ingredient table. Steps and equipment are applied the same way.

Found by reading the code on `origin/main` (d6b367ef) and still there on 2026-12-27, also on the branch of plan 1019 (`origin/feat/1019-ai-provider-neutral-layer`), which changes how the model is called and not how these four answers are checked. Not reproduced in the app, and how often the model answers this way is not known.

## Goals & Success Criteria

**Primary:** a malformed AI edit is answered with an error, and the form stays exactly as it was.

- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/ai-patch-check.test.js`) → exit 0. With a faked provider answer (`fetch` stubbed, as the other AI tests do after plan 1019):
  - `/patch-recipe` answers 502 for `ingredients` as text, `ingredients: []`, an ingredient with no name, an amount sent as text, and `steps: []`;
  - `/patch-menu` answers 502 for `sections: []`, a section whose `items` is not a list, an unknown `servingType` and `guestCount: 0`;
  - `/patch-product` answers 502 for `yieldFactor: 7`, an unknown `baseUnit` and `categories` as text;
  - `/parse-text` answers 502 for `ingredients` as text, and still answers 200 for `serving_portions: null`, an ingredient with `amount_net: null`, and empty lists;
  - a valid answer comes back unchanged on all four routes, including `dishId`, `matches` and `predictedTakeRate` on a menu item;
  - a recipe ingredient with `amount: null` is accepted, and an unknown top-level key is removed while the rest is returned.
- [auto] `pnpm run test:server` (must include and pass `server/test/ai-menu.test.js`, `server/test/ai-menu-patch.test.js` and `server/test/ai-known-metadata.test.js`) → exit 0.
- [auto] `pnpm --dir server run lint` → exit 0.
- [auto] `pnpm run build` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `/recipe-builder/:id` of a recipe with ingredients, with `/api/v1/ai/patch-recipe` answered by the spec with 502 and `{ "error": "Gemini returned an invalid recipe edit" }` · open the AI edit window, type an instruction and send it · the window shows "Gemini החזיר תגובה לא תקינה. נסה שוב." (key `ai_recipe_invalid_response`), and after closing it the ingredient rows are the same as before — `e2e/ui/955-1.spec.ts`, screenshot `screens/955-1.png`.
- [human] a recipe with ingredients · open the AI edit window, ask for a real change such as "הכפל את הכמויות", then apply it · the amounts change and no ingredient disappears.

## Execution Mode
- Parallel: no — `server/routes/ai.js` is also in open plans 770, 956, 1019, 1020 and 1026.
- Concurrent plans: none. Order: after 1019 and 1020, which rewrite the model calls in the same file; before 956.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/ai-patch.schema.ts
server/routes/ai.js
server/test/ai-patch-check.test.js
server/test/ai-menu.test.js
server/test/ai-menu-patch.test.js
server/test/ai-known-metadata.test.js
e2e/ui/955-1.spec.ts
screens/955-*.png
server/breadcrumbs.md
docs/brain/inventory.md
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

- INV-4: preserves — the new answer shapes are Zod schemas in `shared/schemas`; nothing stored changes.
- INV-6: preserves — every AI call, to any provider, still goes through the server route; only its answer is checked.

## Reuse Check

- `shared/schemas/ai-patch.schema.ts` (four answer shapes) — family: helpers — rung: 3 — why: same pattern as `ai-product-match.schema.ts`, whose response schema already checks a model answer.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- ai-knows-now — exception — why: no prompt is changed; the menu routes already send today's date
- loading-and-error-states — exception — why: no screen changes; the AI windows already show an error for a 502
- unsaved-changes-on-leave — exception — why: no form is added or changed
- empty-state-on-list — exception — why: no screen list is added
- app-list-container — exception — why: no screen list is added
- one-breakpoint-set — exception — why: no styles change
- row-action-icons — exception — why: no rows or buttons are added
- unit-dropdown-add — exception — why: no dropdown is added; only the model's unit text is checked

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol and print one line per commit: `ok` or `conflict: <what>`. All `ok` → continue.
STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want a bad AI edit to be refused, so that I never lose the ingredients I typed.

## Functional Requirements

### Must Have (P0)
- [ ] The three edit routes and `/parse-text` check the model's answer and return 502 when a known field has a wrong shape. Nothing is partly applied.
- [ ] An edit that would empty `ingredients`, `steps` or `sections` is refused.
- [ ] Unknown top-level keys are removed from an edit.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen changes.
- No new dictionary keys; each window uses its existing error text.

## Atomic Sub-tasks

- [ ] A1: Describe what a valid AI edit looks like so a broken one can be recognised — `recipePatchSchema`, `menuPatchSchema`, `productPatchSchema`, `parsedTextSchema`. Edits: every field optional, unknown top-level keys stripped, names non-empty, `ingredients` / `steps` / `sections` non-empty when present. Ingredient `amount` and equipment `quantity`: a finite number of 0 or more, null or absent; ingredient `unit`: text (the app already falls back for an unknown unit). `yield_amount` above 0, `yieldFactor` 0 to 1, `minStockLevel` and `expiryDaysDefault` 0 or more, `baseUnit` one of the 10 canonical units, `servingType` one of the 4 keys, `guestCount` above 0 or null, `eventDate` text or null. Menu items keep their extra keys (`dishId`, `matches`, `predictedTakeRate`). `categories`, `allergens` and `equipment` may be empty. `parsedTextSchema`: `data` is an object or null, its lists may be empty, null or absent, and other fields may be null — shared/schemas/ai-patch.schema.ts
- [ ] A2: Refuse a broken AI edit on the server before it reaches the chef's form — `safeParse` in the four routes after the existing JSON checks (since plan 1019 the text is `call.answer.text`); on failure log `ai.<route>.validation_failed` with `call.model` and the issue paths only (never values) and answer 502 with an `error` text that starts with "Gemini returned" (the recipe window reads it) and, on `/patch-menu`, the existing `code: 'invalid_patch'`; return the parsed value; keep `stripDishNumbers` on menu edits — server/routes/ai.js
- [ ] A3: Prove that broken answers are refused and good ones pass unchanged — the cases of the first Done-when item; correct an old fixture only when its model answer has a shape the prompt never allows — server/test/ai-patch-check.test.js, server/test/ai-menu.test.js, server/test/ai-menu-patch.test.js, server/test/ai-known-metadata.test.js
- [ ] A4: Show in the app that a refused edit leaves the ingredient list alone — one short test with the route answered by the spec — e2e/ui/955-1.spec.ts
- [ ] A5: Record the new shapes in the folder map and the registry — one line each — server/breadcrumbs.md, docs/brain/inventory.md, docs/brain/component-families.md

## Technical Considerations
- Dependencies: `callAi` (plan 1019), `extractJsonPayload`, `CANONICAL_UNITS`, `stripDishNumbers`; schemas reach the server through `server/generated/schemas` (`pnpm run build:schemas`).
- New files needed: `shared/schemas/ai-patch.schema.ts`, `server/test/ai-patch-check.test.js`, `e2e/ui/955-1.spec.ts`.
- Model changes: none stored.
- Backend / API: no new route; four routes can now answer 502 for an answer they used to pass on.
- Auth and validation: who may call the routes is unchanged; the model's answer is now checked.
- Security surface: smaller than before; logs carry field paths, never values.
- Data / migration: none.
- Project checks: model option — code does this check because the rule is short and must be identical every time; no extra model call.

## Out of Scope
- The 48 test requests for the text AI features (a possible later plan).
- Any prompt change, and refusing off-topic requests.
- An automatic retry after a refused edit; the chef sends it again.
- Changing `applyPatch` in the app.

## Critical Questions
- Q: May an AI edit empty the whole ingredient, step or section list? A: no, refuse it; the chef can delete rows by hand (Human, 2026-12-17).
- Q: Include the 48 test requests? A: no, fix only (Human, 2026-12-17).

## Execution Notes
- Planner 2026-12-27: brought up to date on the Human's word ("execute the rewrite"). The problem and the fix are unchanged. New: waits for 1019 and 1020, the answer is read from the neutral `call.answer.text`, INV-6 is worded for any provider.
- decision: the error texts keep starting with "Gemini returned": the recipe window recognises that start (`ai_recipe_invalid_response`), and plan 1019 keeps the texts the browser sees — reverse: change both sides in one plan.
- Step 0: a merged 1019, 1020 or 1026 in `server/routes/ai.js` is expected and is `ok` as long as the four handlers still return `parsed.value` or `parsed.value.changes`.
