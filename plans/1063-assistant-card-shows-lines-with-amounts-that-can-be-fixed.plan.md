# Plan 1063 — The assistant's card shows lines with amounts, and a line can be corrected or taken off

Status: draft
Depends-on: 1062
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
The second base for Step 4. An order, a goods receipt, a stock count and a recipe are lists of lines. Today the card shows a list as small labels with names only:

1. The member would confirm an order without seeing one amount.
2. One wrong line of ten means writing another message and hoping that the other nine stay.

## Goals & Success Criteria
**Primary:** a card with ten lines shows every name and amount, and the member corrects one amount or takes one line off before saving.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay operator-proposal-view operator-registry` passes, with the new cases of the steps below.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/operator-card-format.util.spec.ts --include=src/app/core/components/operator-widget/operator-widget.component.spec.ts --include=src/app/core/services/operator-chat.service.spec.ts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] At 360, 390, 600, 1024 and 1440 px a card with 12 lines has no cut amount, and `אישור` can be reached without scrolling the whole list.
- [human] Ask for a change of two ingredients in a recipe: the card shows the changed lines with old and new amount, and the rest folded.
- [human] Change one amount, take one line off, press `אישור`: the recipe page shows exactly that.

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/ai-operator.schema.ts
server/operator/**
server/services/operator-*.js
server/test/operator-*.test.js
scripts/operator-sim/**
src/app/core/utils/operator-card-format.util.ts
src/app/core/utils/operator-card-format.util.spec.ts
src/app/core/components/operator-widget/**
src/app/core/components/hero-fab/hero-fab.component.spec.ts
src/app/core/services/product-name-matcher.service.spec.ts
src/app/core/services/user.service.spec.ts
public/assets/data/dictionary.json
docs/operator/**
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
server/breadcrumbs.md
src/app/core/services/operator-chat.service.ts
src/app/core/services/operator-chat.service.spec.ts
e2e/ui/1063-*.spec.ts
docs/app-guide/shell.md
src/app/core/services/breadcrumbs.md
plans/mockups/1063/**
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — every read and every write runs as the member through the route the page uses, which decides again.
- INV-2: preserves — business and member come from the signed token; an id of another business is `not_found`.
- INV-3: preserves — one route call per confirmed step; the route keeps stock, totals and links consistent as today.
- INV-4: preserves — what the model may send is a strict Zod shape built from the shared schemas; the route checks the body again.
- INV-6: preserves — the model is called only by the server.

## Reuse Check

- lineRows — family: operator-assistant — rung: 3 — why: the server turns a list field of any action into rows of name, amount, unit and mark, from a small description beside the action — uses: none (server code beside editableFields)
- the lines on the card — family: operator-assistant — rung: 3 — why: the recipe page's table belongs to its form and is too wide for the panel; rows of the card with the app's own controls — uses: .c-input, app-custom-select, .c-icon-btn, --space-2, --fs-base, --border-row

## Adopt Check

- none — why: no new dependency; the app's own routes and the existing tools do the work.

## Defaults

- ai-knows-now — exception — why: the prompt keeps its date lines; days are counted from them as today.
- empty-state-on-list — exception — why: no list page is added or changed.
- loading-and-error-states — exception — why: no screen loads data; the panel keeps its working steps, messages and retry (plan 1059).
- hints-in-tooltips — exception — why: no hint is added.
- unit-dropdown-add — exception — why: a unit list on a card offers only units the item can be converted from (plan 1059).
- leave-and-return — exception — why: no new page state.
- app-list-container — exception — why: no list page.
- one-breakpoint-set — exception — why: no breakpoint is added.
- house-tooltip — applies — how: the name of the small cross.
- row-action-icons — exception — why: no row action is added.
- live-summary — exception — why: no summary panel.
- tooltip-tap-dismiss — exception — why: the tooltip directive is not changed.
- show-source-file — exception — why: nothing is imported from a file.
- unsaved-changes-on-leave — exception — why: the card is not a form of a page; it stays in the service when the member moves to another page.
- dropdown-opens-down — exception — why: no new dropdown; the card keeps the lists of plan 1059.
- disabled-explains-why — applies — how: `אישור` with a missing amount or no line left says what is missing.
- house-keyboard-focus — applies — how: Tab goes amount, cross, next line; after a line is taken off the focus stays on its "להחזיר".
- loader-centered — exception — why: no loader is added.
- house-scroll — exception — why: no scrolling block is added.
- confirm-destructive-action — exception — why: every write already waits for the card; nothing is deleted for good.
- deleted-product-keeps-recipe-row — exception — why: no delete of a product is added or changed; a deleted product keeps its row in a recipe as today.
- anchored-popup — exception — why: no floating box is added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `editable` and the fields on the card (plan 1059), `plainText` and `rowsOf` (`operator-card-format.util.ts`), `decoratePlan` (`proposal-view.js`), `operatorValueSchema` and its limits, `nameSnapshot`.

## User Stories
- As a chef, I want to see every amount before I approve an order, so that no supplier brings 300 kilos.
- As a cook, I want to take one line off the card, so that I do not have to say the whole list again.

## Functional Requirements

### Must Have (P0)
**Seeing.**
- [ ] A list of lines is rows: name, amount with unit, and a second small text when the action has one (a reason, a pack). Ids are never shown.
- [ ] On a change of an existing list the changed lines come first, marked new, changed (old → new) or removed; the unchanged ones are one folded row: `עוד 8 שורות בלי שינוי`.
- [ ] More than 8 lines: the first 8 and `עוד {n} שורות`, which opens the rest. The total number stands in the card's title.
**Correcting.**
- [ ] An amount is a number field. A line can be taken off, and comes back with the same button until the card is confirmed.
- [ ] A line without an amount that needs one is marked and blocks `אישור` with the reason.
- [ ] Taking off the last line blocks `אישור`: a card without lines saves nothing.
- [ ] The server checks the whole list again, as it does today. It trusts neither names nor marks of the card.
**Limits.**
- [ ] A card holds up to 60 lines. The limit of 8,000 characters for a card's values becomes 24,000 for the lists an action describes; every other value keeps its limit.
- [ ] An action says in its row which field holds lines and how a line is read. The general create and change of recipes, dishes, orders and saved menus use the same description.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; rows with amounts are one more piece inside its card.
- The mockup `plans/mockups/1063/card-lines.html` is the reference; when the worktree lacks it, read it in the main folder.
- Behaviour: the card keeps its two buttons in place while the lines open above them; the panel scrolls, not the card.
- On a phone an amount opens the number keyboard (`inputmode="decimal"`); each button is 44 px.
- New keys: `op_lines_more` (`עוד {n} שורות`), `op_lines_same` (`עוד {n} שורות בלי שינוי`), `op_line_new`, `op_line_removed`, `op_line_off` (`להוריד את השורה`), `op_line_back` (`להחזיר`), `op_line_no_amount` (`חסרה כמות`), `op_lines_empty` (`לא נשארו שורות`).

## Mockups
- card-lines — page: every page, the assistant — change — file: plans/mockups/1063/card-lines.html — covers: src/app/core/components/operator-widget/** — does: an amount can be typed over; the small cross takes a line off and "להחזיר" brings it back; "עוד שורות" opens the rest; "אישור" saves the lines that are left; "ביטול" saves nothing

## Atomic Sub-tasks

- [ ] A1: Describe once how the lines of an order, a receipt, a count and a recipe are read — `lines: { field, name, amount, unit, detail? }` beside an action or an entity; `lineRows({ value, before })` answers rows with a mark. Tests: new, changed, removed and same; a line that names a deleted product; 60 lines; two lines of the same product — server/operator/registry.js, server/operator/proposal-view.js, shared/schemas/ai-operator.schema.ts, server/test/operator-proposal-view.test.js, server/test/operator-registry.test.js
- [ ] A2: Allow long lists on a card without loosening the other limits — the larger limit only for a described list. Tests: a list of 61; a long text in another field is still refused — shared/schemas/ai-operator.schema.ts, server/services/operator-write-tools.js, server/test/operator-write-tools.test.js
- [ ] A3: Show the lines on the card — names, amounts, marks, the folded rest. Tests: each mark; 12 lines; a card without lines looks as today — src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, src/app/core/components/operator-widget/**, public/assets/data/dictionary.json
- [ ] A4: Let an amount be typed over and a line be taken off — the chat service keeps the changes and sends the whole list with them. A list whose lines belong to stored places (a receipt's `lineIndex`) keeps those places. Tests: one amount changed, the other lines sent as they came; a line off and back; the last line off; a refused line is marked — src/app/core/components/operator-widget/**, src/app/core/services/operator-chat.service.ts, src/app/core/services/operator-chat.service.spec.ts, server/services/operator-confirm.js, server/test/operator-write-route.test.js
- [ ] A5: Check it in a browser at each width — 12 lines, one missing amount, one line off — e2e/ui/1063-*.spec.ts
- [ ] A6: Write down what the assistant can do now, for users and for the next builder — the page `shell` of the app guide, and the rule "how an action describes its lines"; the actions document and `actions.json` say the same, `coverage-pending.json` loses the rows that are done, the scoreboard row says `in work`, registry rows, folder map, manifest — docs/operator/**, server/operator/actions.json, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plan 1059 (fields on the card), 1060.
- Model changes: none. Backend / API: `rows` in the decorated card, for showing only; the confirm ignores it.
- Security surface: a forged line is one more line of a list the route already checks.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- Adding a line on the card: the member says it ("ותוסיף 3 קילו בצל").
- Changing the product of a line on the card.

## Critical Questions
- none

## Execution Notes
