# Plan 1041 — One shared rows piece: the values sit beside the name, first on two dashboard cards

Status: draft
Track: design
Depends-on: none
Snapshot: da9d0d24

## Problem Statement

Many cards and panels show a group of rows, each a name with a few values: a product with its old and new price, a
diagnosis with its date, a dish with its cost before and after. Each screen built its own row, and almost all of them
push the name to one edge of the card and the values to the other (`justify-content: space-between`). A card is as wide
as its page, up to 72–80rem, so on a big screen a short name and a short number sit far apart with empty space between,
and the eye has to travel across the screen to connect them. The Human finds these screens hard to read
(2026-12-30).

A code inventory of 2026-12-30 found 26 hand-built row classes of this kind in 36 template places, and no shared piece
for "a name and its values": the nearest engine, `.c-list`, is a full list with search, selection and a column carousel.

This plan adds the shared piece and moves the first two cards onto it, so the look can be judged in the real app before
the other screens follow.

## Goals & Success Criteria

**Primary:** one shared set of classes draws "a name, then its values in aligned columns, in a card only as wide as its
content", and the dashboard's price rises card and diagnoses card use it.

- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.spec.ts` passes. New and kept cases: a row still holds the product, the supplier, both prices, the unit text, the percent and the date; the row is a `li.c-rows__row` inside `ul.c-rows`; the list has one `.c-rows__head` with the six column titles; the row holds no "←".
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/dashboard/components/diagnosis-card/diagnosis-card.component.spec.ts` passes. New and kept cases: a row is a `li.c-rows__row` whose name is the link to `/diagnosis/<id>` and whose one value is the date; the empty state and the open count are unchanged.
- [auto] `node scripts/reuse-lint.mjs --check-registry` → exit 0.
- [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/dashboard` on a big screen, as an owner with price rises · look at "מחירים שעלו ב-60 הימים האחרונים" · the card is only as wide as its content, the values sit right beside each product under the titles "מוצר, ספק, מחיר קודם, מחיר חדש, שינוי, תאריך", and nothing is pushed to the far edge.
- [human] The same screen as a consultant with diagnoses · look at "אבחונים" · each diagnosis has its date right beside its name; the name still opens the diagnosis.
- [human] The same two cards on a phone · look at a row · the card is full width, the name is on its own line, each value under it has its small label, and only the previous price with its label sits in a shaded box.

## Execution Mode
- Parallel: yes
- Concurrent plans: 1038, 1039, 1040 (none of them changes these two card components or adds to the same place in `src/styles.scss`)
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/styles.scss
src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.html
src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.scss
src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.spec.ts
src/app/pages/dashboard/components/diagnosis-card/diagnosis-card.component.html
src/app/pages/dashboard/components/diagnosis-card/diagnosis-card.component.scss
src/app/pages/dashboard/components/diagnosis-card/diagnosis-card.component.spec.ts
public/assets/data/dictionary.json
docs/brain/component-families.md
docs/brain/inventory.md
docs/agent/house-style.md
scripts/test/style-709.test.mjs
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — style classes and two templates only; no data, service, route or server file changes.

## Reuse Check

- `.c-rows` engine classes (`.c-rows-card`, `.c-rows`, `.c-rows__head`, `.c-rows__row`, `.c-rows__name`, `.c-rows__values`, `.c-rows__value`, `.c-rows__value--muted`, `.c-rows__value--danger`, `.c-rows__value--boxed`, `.c-rows__label`) — family: engine-classes — rung: 3 — why: no engine draws a name with its values; `.c-list` is a full list (search, selection, column carousel) and `.c-cluster` only wraps, so 26 screens wrote their own row — uses: .c-glass-panel, .c-card-head, .c-num, --space-1, --space-2, --space-3, --space-6, --bg-muted, --radius-sm, --border-row, --color-text-muted, --color-danger, --fs-sm, --fs-xs, --fw-bold

## Adopt Check

- none — why: a rung-3 extension of the project's own engine classes; no package and no new capability

## Defaults

- one-breakpoint-set — applies — how: the shared breakpoint names at the top of src/styles.scss ($break-phone-small-max, $break-phone-max, $break-tablet-max, $break-large-min), used in every @media; plans 656 and 874 make them the only set
- empty-state-on-list — exception — why: no list is added; the diagnoses card keeps its empty state and the price card still hides itself when it has no rows
- app-list-container — exception — why: a group of a few rows inside a card, not a list on a page; that difference is the reason for the new piece
- house-column-carousel — exception — why: not a list page; the group has at most six short columns, and at phone width the values stack under the name
- row-action-icons — exception — why: the rows have no edit, remove or delete action
- loading-and-error-states — exception — why: no data request is added or changed
- confirm-destructive-action — exception — why: nothing is deleted or discarded; only unused style rules leave the code
- deleted-product-keeps-recipe-row — exception — why: no product is deleted and no recipe row changes
- unit-dropdown-add — exception — why: no dropdown; a unit appears only as text beside a price
- house-scroll — exception — why: no scrolling block is added

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want a product's numbers right beside its name so that I read a row at a glance on a big screen.
- As a chef, I want every card of this kind to look the same so that I learn it once.

## Functional Requirements

### Must Have (P0)
- [ ] One set of `.c-rows*` classes in `src/styles.scss` draws the group: a name column no wider than 18rem, then one column per value, all sized to their content and shared by every row of the group.
- [ ] One line of column titles heads the group; a row never repeats a label on a computer.
- [ ] `.c-rows-card` makes the card as wide as its content, never wider than its container, at the start of the line.
- [ ] At phone width the card is full width, the titles line is hidden, the name has its own line and each value shows its small label.
- [ ] A screen reader hears each value with its label at every width.
- [ ] The price rises card and the diagnoses card use the classes and keep every value, link and test id they have.
- [ ] The piece is registered in the component families and has a rule in the house style.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-board — לוח בקרה (`/dashboard`): the two cards keep their `.c-card-head` title row and their content; only the rows inside and the card's width change.
- Behaviour: none new (no drag, inner scroll area or animation).
- Hebrew RTL; logical properties only; the one breakpoint used is `$break-phone-max`.
- New keys in `public/assets/data/dictionary.json` (appended):
  - `price_rises_col_before`: "מחיר קודם"
  - `price_rises_col_after`: "מחיר חדש"
  - `price_rises_col_change`: "שינוי"
  - `diag_card_col_name`: "אבחון"
  - `diag_card_col_created`: "נוצר"
- Existing keys used as they are: `product` ("מוצר"), `supplier` ("ספק"), `date` ("תאריך").

## Mockups
- none — the look was agreed with the Human in chat on 2026-12-30 (values beside the name in aligned columns; on a phone the flowing layout with only the previous price in a shaded box); there is no approved mockup file, so the run shows each changed page as a design card.

## Atomic Sub-tasks

- [x] A1: Add the shared rows classes, so a name and its values are drawn one way everywhere — append one block at the end of `src/styles.scss`, headed by a comment naming plan 1041: `.c-rows-card { display: grid; gap: var(--space-3); align-self: start; justify-self: start; inline-size: fit-content; max-inline-size: 100%; padding: var(--space-4) var(--space-5); }`; `.c-rows { display: grid; grid-template-columns: fit-content(var(--rows-name-max, 18rem)) repeat(var(--rows-values, 1), max-content); column-gap: var(--space-6); margin: 0; padding: 0; list-style: none; font-size: var(--fs-sm); }`; `.c-rows__head, .c-rows__row { display: grid; grid-template-columns: subgrid; grid-column: 1 / -1; align-items: baseline; }`; `.c-rows__head { padding-block-end: var(--space-1); color: var(--color-text-muted); font-size: var(--fs-xs); }`; `.c-rows__row { padding-block: var(--space-2); border-block-start: 1px solid var(--border-row); }`; `.c-rows__name { min-inline-size: 0; font-weight: var(--fw-bold); overflow-wrap: anywhere; }`; `.c-rows__values { display: contents; }`; `.c-rows__value { white-space: nowrap; }`, `.c-rows__value--muted { color: var(--color-text-muted); }`, `.c-rows__value--danger { color: var(--color-danger); }`; `.c-rows__label` carries the same declarations as the existing `.visually-hidden` (line 1212), so it is read aloud but not seen. Inside `@media (max-width: $break-phone-max)`: `.c-rows-card { align-self: stretch; justify-self: stretch; inline-size: auto; }`, `.c-rows, .c-rows__row { display: block; }`, `.c-rows__head { display: none; }`, `.c-rows__name { display: block; }`, `.c-rows__values { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3); margin-block-start: var(--space-2); }`, `.c-rows__value--boxed { padding: var(--space-1) var(--space-2); background: var(--bg-muted); border-radius: var(--radius-sm); }` (inside this media query only), and `.c-rows__label` becomes visible inline (reset the hiding declarations; `margin-inline-end: var(--space-1)`, `color: var(--color-text-muted)`, `font-size: var(--fs-xs)`). Follow the five-group property order of the cssLayer skill. The count of value columns is set on the list: `style="--rows-values: N"` in a template is `[style.--rows-values]="N"` — `src/styles.scss`
- [x] A2: Move the price rises card onto the shared rows — in `price-rises-card.component.html` the `<section>` gets the classes `c-glass-panel c-rows-card` (keep `pr-card` only if a rule still needs it) and keeps its `c-card-head`; the list becomes `<ul class="c-rows" [style.--rows-values]="5">` with a first `<li class="c-rows__head" aria-hidden="true">` holding six `<span>`s: `product`, `supplier`, `price_rises_col_before`, `price_rises_col_after`, `price_rises_col_change`, `date` (through `translatePipe`); each row is `<li class="c-rows__row" data-testid="price-rise-row">` with `<span class="c-rows__name">{{ row.name }}</span>` and `<span class="c-rows__values">` holding five `<span class="c-rows__value">` in this order, each starting with `<span class="c-rows__label">` and the same title key: the supplier (`--muted`), the old price (`--boxed`; `<span class="c-num" dir="ltr">`), the new price followed by `row.unit` when there is one, the percent (`--danger`), the date (`--muted`). The arrow "←" is removed. `moreText()` stays under the list. In the `.scss` delete the rules the template no longer uses (`.pr-card`, `.pr-card__list`, `.pr-card__row`, `.pr-card__who`, `.pr-card__nums`, `.pr-card__name`, `.pr-card__supplier`, `.pr-card__date`, `.pr-card__pct`) and keep `:host` and `.pr-card__more`. Append the three `price_rises_col_*` keys. Update the spec — `src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.html`, `price-rises-card.component.scss`, `src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A3: Move the diagnoses card onto the shared rows — in `diagnosis-card.component.html` the `<section>` gets `c-glass-panel c-rows-card` and keeps its head, its empty state and its create button (`justify-self: start` stays on the button); the list becomes `<ul class="c-rows" [style.--rows-values]="1">` with a head line (`diag_card_col_name`, `diag_card_col_created`) and rows `<li class="c-rows__row" data-testid="diagnosis-card-row">` holding the link `<a class="c-rows__name" [routerLink]="['/diagnosis', row._id]" dir="auto">` and one `c-rows__value c-rows__value--muted` with its label and the date in `c-num`. In the `.scss` delete `.diag-card`, `.diag-card__list`, `.diag-card__row`, `.diag-card__name` and `.diag-card__date`; keep `:host`, `.diag-card__count` and `.diag-card__create`. Append the two `diag_card_col_*` keys. Update the spec — `src/app/pages/dashboard/components/diagnosis-card/diagnosis-card.component.html`, `diagnosis-card.component.scss`, `src/app/pages/dashboard/components/diagnosis-card/diagnosis-card.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A4: Register the piece and write its rule, so the next screen uses it and nobody builds a spread row again — in `docs/brain/component-families.md`, under `### engine-classes`, add one line: "Rows piece (plan 1041): `.c-rows-card`, `.c-rows`, `.c-rows__head`, `.c-rows__row`, `.c-rows__name`, `.c-rows__values`, `.c-rows__value` (`--muted`, `--danger`; `--boxed` shades one value on a phone, the one that must not be confused with its neighbour), `.c-rows__label` — a group of rows that are a name with a few values, inside a card or panel: values in aligned columns right beside the name, one titles line, the card as wide as its content; set the number of value columns with `--rows-values`. Not for a full list page (family list-page)." In `docs/agent/house-style.md`, beside the existing list rules, add the rule: "A name with its values (a card or panel of rows) uses the rows piece `.c-rows`: the values sit beside the name in aligned columns under one line of titles, and the card is as wide as its content. A row never pushes its values to the far edge of a wide card." Run `node scripts/inventory.mjs` to rewrite `docs/brain/inventory.md`, then `node scripts/reuse-lint.mjs --check-registry` — `docs/brain/component-families.md`, `docs/agent/house-style.md`, `docs/brain/inventory.md`

## Technical Considerations
- Dependencies: `.c-glass-panel`, `.c-card-head`, `.c-num`, `.visually-hidden`; the two card components keep their class files untouched.
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: the log-query Done-when item; the Page recipe line; new dictionary keys named; `docs/brain/component-families.md` and `docs/brain/inventory.md` are in scope because the Reuse Check adds a piece; hotspots appended only. CSS subgrid is supported by every browser the app targets (Chrome 117, Safari 16, Firefox 71 and later).

## Out of Scope
- The other 24 row classes of the inventory. They follow in later plans, by group: the order-by-stock screen and receiving (after plan 1037 merges), the import panels, the prep and production screens, the stock count panels, the venue and diagnosis pages, the event panels.
- The default columns of `.c-list` (`minmax(0, 1fr) auto`), which spread in the same way inside panels. That is one change for many screens and needs its own decision.
- Rows with inputs or buttons at the end; the piece is built so they fit (any element can be a value), and the first such screen proves it.
- Putting two narrow cards side by side on a big screen.
- The dashboard's other cards and tiles.

## Critical Questions
- none

## Execution Notes

- `pnpm run build` → exit 0.
- `ng test` on the price rises, diagnoses, dashboard overview, translation and breakpoints specs → 66 SUCCESS; the two card specs again after the last change → 18 SUCCESS.
- `vitest run test/assistant-flow-dictionary.test.js test/fixed-text.test.js` → 11 passed.
- `node scripts/reuse-lint.mjs --check-registry` → ok; `kit-checks.mjs --base origin/orch/rows-shared` → ok (9 checks); `scope-check --diff` → SCOPE: ok.
- The diagnoses count uses `.c-note` (muted, `--fs-base`) and keeps only `white-space: nowrap` locally: a local colour and size rule was rejected as a duplicate style block.
- OPEN: `node --test scripts/test/style-709.test.mjs` fails: it rejects any class ending in `__head` in a dashboard template, and this plan requires `.c-rows__head`. CI runs it (`test:scripts`). Needs `approved: scripts/test/style-709.test.mjs`.
- `scripts/test/style-720.test.mjs` fails above the plan 720 marker; this plan's only `src/styles.scss` hunk is appended after line 4195, below it.
