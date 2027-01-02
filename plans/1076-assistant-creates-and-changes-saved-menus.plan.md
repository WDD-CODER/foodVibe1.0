# Plan 1076 — The assistant builds a saved menu from dishes, changes it, and starts an event with it

Status: draft
Depends-on: 1075
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
Flow 15 of Step 4. Action G1, page P57 and the templates of P41. A saved menu has sections, and each section has dishes of the app. The general create would take a dish by name only, and a menu with text in place of a dish has no cost and no shopping list.

## Goals & Success Criteria
**Primary:** "תבנה תפריט קיץ: ראשונות סלט עגבניות וחציל, עיקרית עוף בגריל" gives one card with two sections and three linked dishes.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay event-template operator-write-tools operator-registry` passes, with the new cases of the steps below.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/operator-card-format.util.spec.ts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Paste `תבנה תפריט קיץ: ראשונות סלט עגבניות וחציל קלוי, עיקרית עוף בגריל`: a card with sections, each dish under its own.
- [human] Paste `תוסיף לתפריט קיץ קינוח סורבה לימון`: the card shows one new line.
- [human] Paste `תפתח אירוע ל-80 איש ב-12.2 עם תפריט קיץ`: the event has the menu's dishes.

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

- menuSections — family: operator-assistant — rung: 3 — why: reads and changes dishes inside sections with `changeLines` of plan 1068; the same for a saved menu and for the menu of an event — uses: none (server code)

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
- house-tooltip — exception — why: no tooltip is added.
- row-action-icons — exception — why: no row action is added.
- live-summary — exception — why: no summary panel.
- tooltip-tap-dismiss — exception — why: the tooltip directive is not changed.
- show-source-file — exception — why: nothing is imported from a file.
- unsaved-changes-on-leave — exception — why: the card is not a form of a page; it stays in the service when the member moves to another page.
- dropdown-opens-down — exception — why: no new dropdown; the card keeps the lists of plan 1059.
- disabled-explains-why — exception — why: no new button that can be blocked; the card keeps the rule of plan 1059.
- house-keyboard-focus — exception — why: no new control; the card keeps the keys of plan 1059.
- loader-centered — exception — why: no loader is added.
- house-scroll — exception — why: no scrolling block is added.
- confirm-destructive-action — exception — why: every write already waits for the card; nothing is deleted for good.
- deleted-product-keeps-recipe-row — exception — why: no delete of a product is added or changed; a deleted product keeps its row in a recipe as today.
- anchored-popup — exception — why: no floating box is added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `eventTemplateSchema`, `sections` of `menuEventSchema`, `sourceEventId`, G1 in `actions.json`, `resolve_item` with `names`, `changeLines`, `usedIn` (plan 1068), E1 and the skill `events-intake`.

## User Stories
- As a chef, I want to say a menu section by section, so that the next event starts from it.
- As an owner, I want a new event to open with a saved menu, so that the quote is ready the same day.

## Functional Requirements

### Must Have (P0)
- [ ] **Building** (owner and consultant).
- [ ] Name, kind of event, kind of serving, sections with dishes. All dishes are looked up in one call. An unknown dish is asked about: make it (plan 1068), or leave it out. It never becomes free text by itself.
- [ ] The section of a dish that the member did not say is taken from the dish's own category; when it has none, asked.
- [ ] A price per guest only by owner and consultant, and only when said.
- [ ] **Changing.** Add, remove or move a dish; rename a section; change name and number of guests. The model says the change and the server applies it to the stored menu.
- [ ] **From and to an event.** "שמור את התפריט של החתונה" makes a saved menu from an event, without client, date, payments and notes. "עם תפריט קיץ" opens an event with a copy of its sections; a later change of the saved menu does not change the event.
- [ ] The same words change the menu of an event that is not closed (E2).
- [ ] **Answers.** What is in a menu, in how many dishes, and which allergens the dishes have, as the app knows them. The assistant says that this is from the dish cards and is no promise.
- [ ] Undo as for every create and change. Designing a menu and pictures of it stay a link to the design page.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; its card, answers and buttons are pieces of plans 1058 to 1063 and are used as they are.
- Sections are headings between the lines of plan 1063. New keys: `op_menu_section`, `op_menu_from_event`, `op_menu_copied`, `op_link_menu_design`.

## Mockups
- none — why: the lines of plan 1063 with a small heading between them, in the same type as the card's "last actions" heading; no new piece.

## Atomic Sub-tasks

- [ ] A1: Change dishes inside sections without repeating the menu — `menuSections` for add, remove, move and rename. Tests: the same dish in two sections; an empty section; a deleted dish; the other sections stay as stored — server/operator/registry.js, server/services/operator-write-tools.js, shared/schemas/ai-operator.schema.ts, server/test/operator-write-tools.test.js
- [ ] A2: Build a saved menu only from dishes that exist — create of `eventTemplates` with looked-up dishes; the default section. Tests: an unknown dish; staff; a price from staff; a menu with the same name — server/services/operator-write-tools.js, server/operator/registry.js, server/test/operator-write-tools.test.js, server/test/operator-registry.test.js
- [ ] A3: Save an event's menu, and open an event with a saved one — the server copies the sections; no client data in the saved menu. Tests: nothing personal is copied; an event without a menu; the copy stays when the source changes — server/operator/actions/**, server/operator/actions.json, server/test/operator-record-actions.test.js
- [ ] A4: Show the dishes under their sections on the card — Tests: two sections; one new line in a folded menu — server/operator/proposal-view.js, src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, src/app/core/components/operator-widget/**, public/assets/data/dictionary.json
- [ ] A5: Write the sentences first, then teach the skill to pass them — at least 6 new cases and 25 phrasings in natural kitchen Hebrew in the cases file of `menus`, at least 8 of them `holdout: true`, 3 to 5 phrasings per case, at most 4 `expectTools`. They cover: two sections; no sections said; an unknown dish; add and remove; "תחליף את הסלט בחציל"; save the menu of the last event; open an event with a menu; what is in a menu; allergens; "תעצב לי תפריט" gets the link; a staff member. Then the skill `menus`: body of 40 lines at most, tools named once, all dishes go into one lookup; the skill `events-intake` gets one line on opening with a saved menu. Recorded answers by `--write-scripted`; missing example data goes into `fixtures.js`. The one who tunes does not read holdout failures, and no assertion is removed to raise a score — server/operator/skills/menus.md, server/operator/evals/**, server/services/operator-prompt.js, server/test/operator-skills.test.js, server/test/operator-evals-replay.test.js
- [ ] A6: Write down what the assistant can do now, for users and for the next builder — the pages P57 and P41 and the row G1; the actions document and `actions.json` say the same, `coverage-pending.json` loses the rows that are done, the scoreboard row says `in work`, registry rows, folder map, manifest — docs/operator/**, server/operator/actions.json, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 832 (saved menus), 1063, 1068. Backend / API: none new.
- The cost of a menu is calculated in the browser; the assistant gives the price per guest that is stored, and for the rest links to the page.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- The design of a menu and its pictures.
- The restaurant's daily menu and its sales: links.
- Calculating a cost per guest.

## Critical Questions
- none

## Execution Notes
