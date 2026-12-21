# Plan 933 — Search and matching offer the client's own items before the starter catalog

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-12 (findings F-047, F-010, F-040, F-087)

## Problem Statement

Every business starts with a copy of the starter catalog (about 1,450 products and many dishes and preparations, each marked with `_masterId`).
Search lists and name matching take the first item in catalog order, so the client's own item loses to a starter item.

- On the event page the "add dish" box shows at most 12 rows in catalog order. The chef's own "מוס שוקולד" sits 8th of 12 beside about 17 starter rows
  with the same words, so a dish with a common name can fall off the list. ([F-047](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-047.md))
- The import and the invoice scan link a printed name to a starter product: "חזה עוף טרי" went to the starter product (average ₪38.58, from other
  businesses) and not to the chef's own "חזה עוף"; "פילה סלמון" went to a starter product by an AI guess and showed its unit (grams) and the
  wording "עדכון המחיר של חצי חינם". ([F-010](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-010.md), [F-087](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-087.md))
- A spoken stock count understood all amounts but matched 1 of 8 (restaurant), 0 of 5 (caterer) and 0 of 4 (private chef) products, and for "בשר טחון"
  the own "בשר בקר טחון" was not among the five candidates. ([F-040](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-040.md))

Code today: `src/app/core/utils/product-name-match.util.ts` `matchProductName` takes the first product whose name is equal (`products.find`) and does
not know which product is the client's own; `src/app/core/services/product-name-matcher.service.ts` turns an AI pick into a link whatever the product is and
orders the AI's candidate list in catalog order; `server/utils/stock-extract.js` `byRank` breaks ties by "counted before" and "has a minimum" only;
`src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.ts` passes the recipe list to `app-search-combobox` in catalog order
(`[maxResults]="12"` in its html).

An own item is one with no `_masterId` (a product or recipe the business made itself). A starter copy the chef edited keeps its `_masterId`.

## Goals & Success Criteria

Goal: in every search and matching list the business's own items come first, an own item with the same name wins, and a guess by the AI never lands
a price or a count on a starter item.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/own-first.util.spec.ts --include=src/app/core/utils/product-name-match.util.spec.ts --include=src/app/core/services/product-name-matcher.service.spec.ts --include=src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.spec.ts` passes. It reproduces the findings:
  17 starter recipes starting with "מוס שוקולד" plus the own recipe "מוס שוקולד": the first row of the dish search is the own one, not the 8th (F-047);
  the starter "חזה עוף טרי" and the own "חזה עוף" with the printed name "חזה עוף טרי" link the own product (F-087);
  the own "חזה עוף" and a starter "חזה עוף" with the printed name "חזה עוף" link the own one (F-010 repeat note RS-D12);
  a name that only the starter catalog has ("עגבניה" when the business has no tomatoes) still links the starter product on an exact name;
  an AI pick of the starter "פילה סלמון טרי" for the printed "פילה סלמון" is not a link: the row stays unlinked and the starter product is its first option (F-010);
  an AI pick of an own product stays a link; the AI's candidate list holds the own products first.
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/ai-stock-extract.test.js`) passes. It reproduces F-040:
  the spoken "בצל" with the own "בצל" and the starters "בצל", "בצל אדום", "בצל יבש" is `matched` to the own product; the spoken "חזה עוף" with the own
  "חזה עוף" and five starter chicken products is `matched` to the own product; the spoken "בשר טחון" with the own "בשר בקר טחון" and the starters
  "בשר טחון 15% שומן", "בשר טחון 20% שומן", "בשר טחון טרי ייבוא", "בשר טחון אנגוס פרימיום" is a `choose` whose first candidate is the own product;
  a spoken name that only starter products fit is answered as before.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/menu-intelligence` (a new event) · "+ הוסף קורס", "+ הוסף מנה", type `מוס שוקולד` · the first row is your own dish and not a starter dessert.
- [human] `/inventory/count` · "ספירה בקול או בטקסט" · paste `ספרתי: בצל קילו אחד, שמן זית שני ליטר, תפוחי אדמה חמישה קילו ושק אורז אחד` and press the button · every line that has an own product with that name is already matched to it, and nothing under "לא זוהו" offers a starter product before an own one.

Proved later by (Phase 3, run by the loop, not the builder): the kept scripts pc-d02 (F-010; truth rows PC-D02-01, PC-D02-03, PC-D02-04) and ct-d12 (F-087; truth row CT-D12-01). New check row F-047: Event page > "+ הוסף קורס" > "+ הוסף מנה" > type "מוס שוקולד" → expected the first row of the list is the business's own "מוס שוקולד" and no rename is needed to add it. New check row F-040: Stock count > "ספירה בקול או בטקסט" > paste "ספרנו היום: עגבניות 8 קילו, בצל 6 קילו, תפוחי אדמה 12 קילו, מלפפונים 3 קילו, בזיליקום חצי קילו, חזה עוף 7 קילו, בשר טחון 12 קילו, פרמזן 4 קילו" > press the button → expected the own tomatoes, onion, potatoes, cucumbers and chicken are matched without a click and "בשר טחון" offers "בשר בקר טחון" first.

## Execution Mode
- Parallel: no — the dish row component is also in the scopes of draft plans 915, 916 and 925; run this plan after them or alone.
- Concurrent plans: none.
- Isolated DB: no
- No stored-data change (not a hold): own versus starter is read from the existing `_masterId` field; nothing is written or migrated.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/own-first.util.ts
src/app/core/utils/own-first.util.spec.ts
src/app/core/utils/product-name-match.util.ts
src/app/core/utils/product-name-match.util.spec.ts
src/app/core/services/product-name-matcher.service.ts
src/app/core/services/product-name-matcher.service.spec.ts
src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.ts
src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.spec.ts
server/utils/stock-extract.js
server/test/ai-stock-extract.test.js
docs/brain/inventory.md
docs/brain/component-families.md
server/test/stock-extract-util.test.js
docs/workflow-kit/manifest.json
server/routes/ai/stock.js
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — no ownership change; the helper only reads `_masterId`.
- INV-2: preserves — the server match still reads only the caller's business products.
- INV-6: preserves — no new AI call and no key on the client; the existing `/ai/match-product-names` call is unchanged.
- INV-none: preserves — no schema, route or data-service change.

## Reuse Check

- `src/app/core/utils/own-first.util.ts` (`isOwnItem`, `ownFirst`) — family: helpers — rung: 3 — why: one pure rule "an item with no `_masterId` is the client's own, own items come first, order otherwise kept" shared by the dish search, the name matcher and the product-name util; no existing util knows the starter copy mark (`grep _masterId src/app/core/utils` finds none).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- show-source-file — exception — why: this plan only reorders match lists for an invoice scan; how the source file is stored and opened does not change
- ai-knows-now — exception — why: this plan adds no AI request and changes no prompt; it only orders the lists the existing request sends and reads
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: this plan adds no delete or discard
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: this plan does not change that behaviour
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

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a caterer, I want my own "מוס שוקולד" at the top of the dish search, so that I do not rename a dish to add it to an event.
- As a chef importing an invoice, I want a printed name to find my own product before a starter product, so that my supplier's price lands where my recipes read it.
- As a cook counting by voice, I want the product I named to be matched to my own product, so that I do not click eight chips.

## Functional Requirements

### Must Have (P0)
- [ ] `ownFirst(items)` returns the items with the own ones (no `_masterId`) first; inside each group the original order is kept; it never mutates its input.
- [ ] The event page's dish search lists own recipes before starter ones (the 12-row cap stays).
- [ ] `matchProductName`: among products with an equal name an own one wins; a starter product matched by its name while exactly one own product's words are all contained in the starter name (or the other way round) gives the own product (`variant`); with two or more such own products the result is `ambiguous` with own ones first; a starter-only exact name still links the starter product.
- [ ] `ProductNameMatcherService`: the product list sent to the AI starts with own products; an AI pick of a starter product is never a link — the key stays unlinked and the product is its first option; an AI pick of an own product links as before; options list own products before starter ones.
- [ ] `server/utils/stock-extract.js`: a candidate that is the business's own ranks before a starter one at equal score; one own product with an exact or starts-with name wins automatically when the other fits are starter products; when no own product fits better, the best own product with any fit (score above 0) is placed first in the candidate list.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame, header or layout changes; the order of rows in existing lists and the link state of an import row change.
- New dictionary keys: none.

## Model option (plan-checks)

The AI steps are the import's name match (`/ai/match-product-names`) and the voice stock count (the model only reads amounts and units; the product match
is code in `server/utils/stock-extract.js`). The question is who decides between an own and a starter product.

| | A. Code decides (recommended) | B. Tell the model which products are the client's own |
| --- | --- | --- |
| What it does | Lists are ordered own-first; a model pick of a starter product is only an option; exact names and the stock-count ranking use the own mark | The request carries an own marker or count and the prompt says "prefer the business's own product" |
| Result quality | Same every time; the own product wins by rule | The model usually follows, not always; the run on the same invoice already differed between two businesses (F-010) |
| Cost per use / month | No new call, no extra tokens: same one call per paste (about 35,000 input tokens for 3,000 product names) | Same call plus about 30 tokens; needs a schema, prompt and test change in `server/routes/ai.js` and `shared/schemas/ai-product-match.schema.ts` |
| Speed | Unchanged (1 to 2 seconds) | Unchanged |
| When it is wrong | A starter product the chef wanted is offered as an option, one click | A starter product is linked silently and a price lands on it |

Code wins: the result decides where a supplier price or a counted amount is saved, so it must be identical every time. The model keeps the understanding
(same food in another spelling or language); code keeps the choice of the shelf. The Planner could not run a live example (no server, no key). To try it by hand paste
into the Gemini app: "NAMES: 0. \"פילה סלמון\" (גרם)  PRODUCTS: 0. \"פילה סלמון טרי\" (גרם) 1. \"סלמון מעושן\" (גרם)" with the plan's system prompt in
`server/routes/ai.js`; the expected model answer is product 0, and the plan turns that into an option, not a link.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add one rule that tells the client's own items from the starter copies and puts the own ones first — `isOwnItem(item)` is true without `_masterId`; `ownFirst(items)` is a stable partition that keeps the input untouched; spec with 3 own and 4 starter items and an empty list — `src/app/core/utils/own-first.util.ts`, `src/app/core/utils/own-first.util.spec.ts`
- [x] A2: Show the own dishes first in the event page's dish search — `recipes` input of the dish row gets `transform: ownFirst`, so the cap of 12 never cuts an own dish; spec with 17 starter recipes and the own "מוס שוקולד" (first row, not 8th) — `src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.ts`, `src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.spec.ts`
- [x] A3: Make an exact or variant name link the own product when an own and a starter product fit — `matchProductName` prefers own among equal names and covers the "own words inside the starter name" case ("חזה עוף" in "חזה עוף טרי") as a `variant`; two such own products are `ambiguous`, own first; starter-only names link as before; specs from F-010 repeat and F-087 — `src/app/core/utils/product-name-match.util.ts`, `src/app/core/utils/product-name-match.util.spec.ts`
- [x] A4: Stop a guess of the AI from linking a starter product and offer the own products first — in `matchNamesWithOptions` sort the candidate list with `ownFirst`, turn an AI pick whose product is a starter one into an option (first), keep an own pick as a link, and put own options before starter ones; specs for salmon (option only) and own chicken (link) — `src/app/core/services/product-name-matcher.service.ts`, `src/app/core/services/product-name-matcher.service.spec.ts`
- [x] A5: Let the spoken stock count match the business's own product first — in `nameIndex` add `own` (no `_masterId`), rank own before counted-before at equal score, let one own product with an exact or starts-with fit win over starter fits, and always list the best own fit first in a choice; server tests with the F-040 names (onion and chicken matched, ground beef offers the own product first, starter-only names unchanged) — `server/utils/stock-extract.js`, `server/test/ai-stock-extract.test.js`
- [x] A6: Record the new helper — one line each in `docs/brain/inventory.md` and the `helpers` family of `docs/brain/component-families.md` — those two files

## Technical Considerations
- Dependencies: `Product` and `Recipe` models (`_masterId?`), `foldProductName` in `product-name-match.util.ts`, `computeEventPlan` is not touched.
- New files needed: `src/app/core/utils/own-first.util.ts` and its spec.
- Model changes: none. Backend / API: no route or schema change; `server/utils/stock-extract.js` reads `_masterId` from the product documents it already loads.
- Auth and validation: none. Security surface: none (the ranking reads the caller's own business only).
- Data / migration: none (see Execution Mode).
- Size: 6 source files, 1 new util, 5 specs, 2 docs lines. The invoice scan and the import page need no change: they call `ProductNameMatcherService`.
- Project checks: reuse (helpers family, docs lines), no dictionary key, log-query item, model option (above).

## Out of Scope
- A "use my own / create new" chip on an import row that links a starter product by an equal name with no own product (sugar, carrots): the link stays, as the starter catalog's shared prices are a feature (R-09 average); a chip belongs in `product-import.component.ts`, which plans 926 and 929 change.
- The price per gram shown for starter products (plan 929), supplier dropped on invoice scan (F-044), the 12-row cap itself.
- Search lists other than the event dish search, the matcher and the stock count (recipe-builder pickers and the products list keep their order).
- Changing which starter product the starter catalog copy points to.

## Critical Questions
- Q: What is "the client's own item"? A: decided by Planner (recommended): an item with no `_masterId`; a starter copy the chef edited keeps its mark and counts as starter, because the platform's sync still manages it.
- Q: Should an AI pick of a starter product ever link? A: decided by Planner (recommended): no — it becomes the first option; an equal-name match (exact or variant) of a starter product still links, because that is the chef's own typed name.
- Q: Keep the 12-row cap on the dish search? A: decided by Planner (recommended): yes — with own first the cap no longer hides own dishes.

## Execution Notes
- behaviour: own items come first in the dish search; the cap stays 12.
- behaviour: an AI-guessed starter product is shown as an option and never linked; an exact starter name still links.
- behaviour: a starter product whose name contains all words of exactly one own product is replaced by the own product (own "חזה עוף" for printed "חזה עוף טרי"); with several own products the row asks.
- behaviour: in the voice count one own product wins over starter fits at an exact or starts-with score; otherwise the best own fit is listed first.
- open plans sharing files: draft plans 915, 916 and 925 also change `menu-dish-row.component.ts` and its spec (one added `transform` on one input here); draft plan 929 and saved plan 926 change `product-import.component.ts`, which this plan does not touch; open drafts 754 and 773 list `server/test/ai-stock-extract.test.js` (this plan only adds tests to it); the broad house-style drafts 747, 758, 759 and 762 match only by wide globs.
- A5 code written in server/utils/stock-extract.js (own rank, own-wins, best own first) + 4 server tests, but BLOCKED: server/routes/ai/stock.js:40 projects only nameHebrew/baseUnit/purchaseOptions/minStockLevel, so _masterId never reaches the ranking. Needs scope: server/routes/ai/stock.js (add _masterId: 1 to the projection).
- ng focused specs -> exit 0, 55 SUCCESS. docs/brain/inventory.md is generated (scripts/inventory.mjs) and does not list utils; no change; helper recorded in component-families.md.
- A5 unblocked: added _masterId: 1 to the projection in server/routes/ai/stock.js (ask 933-1 approved).
