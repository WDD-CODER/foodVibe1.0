# Plan 811 — Marketing site: the live costing card, the moving ticker and the before/after slider

Status: draft
Depends-on: 810
Snapshot: df07c93

## Problem Statement

Plan 810 leaves the marketing site with a page frame: top bar, hero texts, closing call, footer. The approved look
(`.interface-design/handoffs/marketing-site/look-v3.html`) opens with three moving parts that show what the product
does before the visitor reads a word: a costing card in the hero that recalculates as a supplier price is dragged, a
moving ticker of the product's abilities, and a slider that compares "before" (notes and a broken spreadsheet) with
"after" (one checked number). This plan builds those three, driven by the content file like every other section.

## Goals & Success Criteria

**Primary:** the top of the home page matches the approved look and its three interactive parts work with mouse,
touch and keyboard, with every text and number coming from `site/content/pages/index.he.json`.

- [auto] `node --test "site/test/**/*.test.mjs"` → exits 0, and its output has no `# fail` count above 0 (new tests cover: the costing maths for three inputs; the hero renders the demo's first numbers at build time; in a browser, moving the price slider to 110 changes the cost per portion to "₪22.10", the food cost to "35.6%" and shows the over-target message with "₪74"; pressing the plus button twice changes the selling price to "₪66"; the ticker section is hidden from assistive technology; moving the before/after slider to 80 sets the split to 80%; with reduced motion the ticker does not move and the card does not tilt)
- [auto] `pnpm run build` → exits 0
- [human] Run `node site/serve.mjs`, open `http://localhost:4310/` · drag the price slider in the hero card and press plus and minus · the three numbers and the brass "ready" line react at once, and the line turns coral with a suggested price when the food cost passes 30%
- [human] Same page on a desktop · move the mouse over the hero · a soft brass light and the grid lines follow the pointer, and the costing card tilts a little toward it
- [human] Same page · look at the ticker under the hero, then drag the before/after handle with the mouse and with the keyboard arrows · the ticker moves steadily and pauses under the mouse; the handle reveals more of one side and less of the other
- [human] Same page on a phone-width window (390px) · scroll the top of the page · the hero is one column, the two floating notes do not cover the card's numbers, nothing scrolls sideways

## Execution Mode
- Parallel: no — runs after plan 810 and before plan 812 (all three edit `site/content/pages/index.he.json`)
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
site/README.md
site/content/pages/index.he.json
site/src/sections/hero.mjs
site/src/sections/hero.css
site/src/sections/hero.client.mjs
site/src/sections/ticker.mjs
site/src/sections/ticker.css
site/src/sections/before-after.mjs
site/src/sections/before-after.css
site/src/sections/before-after.client.mjs
site/src/client/**
site/test/**
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — static site files only; nothing under `src/` or `server/` changes and the demo calls no API (the numbers are invented and computed in the browser).

## Reuse Check

- none — the site is a separate static folder outside the Angular app: it adds no component, util, pipe, service or `.c-*` class to `src/`. The costing maths here is a five-line demo on invented numbers; it must not import or copy the app's costing code, which works on real recipes and yields.

## Adopt Check

- none — why: no package is added and no `package.json` is written.

## Defaults

- loading-and-error-states — exception — why: a static page with no data request; there is nothing to load or fail
- one-breakpoint-set — exception — why: the default's piece is the Sass breakpoint set in `src/styles.scss`, which a plain-CSS site outside the app cannot import; the site uses its own two breakpoints from plan 810
- empty-state-on-list — exception — why: the site shows no list of records; its lists are fixed marketing content from a content file
- unit-dropdown-add — exception — why: the site has no unit dropdown; units appear only as fixed demo text
- app-list-container — exception — why: the site shows no list of records and cannot use the Angular list shell
- house-keyboard-focus — exception — why: the default's piece is the app's Angular focus styling; the site meets the same rule with its own :focus-visible outline (plan 810) and keyboard tests
- row-action-icons — exception — why: the site has no rows and no row actions
- live-summary — exception — why: the site has no summary of saved data; the hero card is an invented demo

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Also confirm plan 810 left: `site/build.mjs` exporting `build(options)`, the section contract (`type`, `fields`, `render(section, ctx)`, optional `.css` and `.client.mjs` beside it), `site/test/helpers/browser.mjs` exporting `openSite`, and the hero section type with an optional `demo` field. If one is missing, STOP and tell the Human.

## User Stories
- As a chef visiting the site, I want to drag a supplier price and watch a dish's cost change so that I understand what the product does in five seconds.
- As a chef who works from notes and a spreadsheet, I want to see my current mess next to the tidy version so that I recognise my own problem.

## Functional Requirements

### Must Have (P0)
- [ ] The hero shows a costing card beside the texts when the hero entry has a `demo` field; without it the hero stays one column (plan 810 behaviour)
- [ ] The card recalculates cost per portion, food cost percent and the ready / over-target line as the price slider and the selling-price buttons change
- [ ] The first numbers are already in the HTML at build time, so the card is correct before any script runs and when scripts are off
- [ ] A ticker section that moves a list of short phrases across the page
- [ ] A before/after section with a slider that splits two layers
- [ ] All three work with the keyboard and respect reduced motion

### Should Have (P1)
- [ ] The pointer light in the hero and the card tilt, on devices with a mouse only
- [ ] Up to two floating notes around the card, from the content file

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: none — a static marketing page outside the Angular app (decided in plan 810).
- Reference: `.interface-design/handoffs/marketing-site/look-v3.html`. Copy the CSS of `.hero::before`, `.hero::after`, `.hero-grid`, `.stage`, `.cost`, `.cost-head`, `.row`, `.ctrl`, `input[type=range]`, `.totals`, `.tot`, `.step`, `.pass`, `.float`, `.marquee*`, `.ba*`, `.note`, `.n1`-`.n3`, `.sheet`, `.clean`, and their `max-width: 900px` rules, with the same values. Replace the reference's `env(safe-area-inset-*)` expressions with the plain gutter of plan 810.
- The before/after block is the one place that needs physical positioning (`left: var(--pos)` on the handle, and the block is `direction: ltr` so the slider and the split agree in both text directions). Mark each such line `/* physical-ok: the split follows the slider, not the text direction */` so the style test of plan 810 passes.
- Costing card behaviour (the reference script is the model):
  - Content: `demo.title`, `demo.portions` (10), `demo.rows` (each `{ name, qty, cost }`, cost in shekels as a number), `demo.variable` (`{ name, qty, qtyKg: 1.2, price: 68, min: 50, max: 120, label }`), `demo.sell` (`{ start: 62, min: 30, max: 120, step: 2 }`), `demo.targetPercent` (30), and the texts `demo.labels` (`portions`, `perPortion`, `sell`, `foodCost`, `perKg`, `ready`, `over`, `sellUp`, `sellDown`).
  - Maths: variable cost = `qtyKg × price`; total = sum of `rows[].cost` + variable cost; per portion = total ÷ `portions`; food cost percent = per portion ÷ selling price × 100; ready when percent ≤ `targetPercent`; suggested price when over = per portion ÷ (`targetPercent` ÷ 100), rounded up to a whole shekel.
  - Format: money is "₪" + two decimals for costs and no decimals for prices; percent has one decimal and a "%" sign; all inside `.num` so they read left to right.
  - Ready line text is `labels.ready`; over line is `labels.over` followed by the suggested price. The line has `role="status"`.
  - The slider is a native `input type="range"` with a visible label; the plus and minus buttons have `aria-label`s from `labels.sellUp` / `labels.sellDown` and stop at `min` / `max`.
- Pointer effects: only when `(hover: hover)` matches and reduced motion is not requested. The light sets `--gx` / `--gy` on the hero from the pointer position; the tilt sets `--rx` / `--ry` on the card (at most 9° sideways, 7° up-down) and returns to 0 when the pointer leaves the card's column.
- Floating notes: `demo.notes` (0-2 strings). The first sits at the top inline-start corner of the card, the second at the bottom inline-end corner; each bobs 9px over 5 seconds; with reduced motion they do not move.
- Ticker: `items` (string[], at least 4). The markup repeats the list four times so the loop has no gap, the whole section is `aria-hidden="true"`, every second item is drawn as an outline, the track moves over 42 seconds and pauses while the pointer is over it; with reduced motion it does not move.
- Before/after: content `kicker`, `headline`, `text`, `beforeLabel`, `afterLabel`, `sliderLabel`, `notes` (1-3 strings, the sticky notes), `sheet` (string[][], the broken spreadsheet's cells; a cell that starts with `#` is drawn as an error), `after` (each `{ label, value, ready?: boolean }`, 2-4 lines; a `ready` line is drawn in brass). The slider runs 8-92, starts at 50, and sets `--pos` to its value in percent. The before layer is fully visible and the after layer is clipped to the slider position.
- Content to add to `site/content/pages/index.he.json` (copy exactly; all numbers are invented demo data):
  - hero `demo`: title "ריזוטו פטריות יער"; rows "אורז ארבוריו" / "1 ק״ג" / 14, "פרמזן" / "300 גר׳" / 36, "חמאה, יין לבן, ציר" / "לפי המתכון" / 39; variable name "פטריות יער", qty "1.2 ק״ג", label "גררו: מחיר הספק לפטריות"; labels: portions "מנות", perPortion "עלות למנה", sell "מחיר מכירה", foodCost "עלות מזון, יעד 30%", perKg "לק״ג", ready "המחיר נבדק. המנה מוכנה לצאת.", over "עלות המזון מעל היעד. מחיר שעומד ביעד:", sellUp "העלאת מחיר", sellDown "הורדת מחיר"; notes "חשבונית נסרקה: 14 מחירים עודכנו", "בקשה חדשה: חתונה, 180 אורחים".
  - `ticker` section (after the hero): items "תמחור מנות", "אירועים", "ספירות מלאי", "הזמנות מספקים", "הצעות מחיר", "דפי הכנה", "סריקת חשבוניות", "עיצוב תפריטים".
  - `before-after` section (after the ticker, `id` "before"): kicker "לפני ואחרי"; headline "מפתקים ואקסל למספר אחד שאפשר לסמוך עליו"; text "גררו את הידית ימינה ושמאלה. מצד אחד איך זה נראה היום, מהצד השני אותה מנה בתוך המערכת."; beforeLabel "לפני"; afterLabel "אחרי"; sliderLabel "השוואה בין לפני לאחרי"; notes "פטריות עלו שוב?? לבדוק מול הספק", "כמה עולה לנו הריזוטו בכלל", "חתונה ב־14: מי סגר מחיר?"; sheet rows `["risotto_v7_final","cost","%"]`, `["mushroom","81.6?","#REF!"]`, `["parmesan","36","#DIV/0!"]`, `["total","#REF!","???"]`; after lines "ריזוטו פטריות יער" / "₪17.06", "עלות מזון" / "27.5%", "מחיר ספק עודכן" / "היום", "המחיר נבדק" / "מוכן לצאת" (ready).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [ ] A1: Put the demo's arithmetic in one tested place so the page and the build agree — `costing(demo, price, sell)` returns `{ variableCost, total, perPortion, percent, ready, suggested }`, and `money(n, decimals)` / `percent(n)` format them, exactly per UI/UX Notes; pure functions, no DOM — `site/src/client/costing.mjs`, `site/test/unit/costing.test.mjs`
- [ ] A2: Show the costing card beside the hero texts with correct numbers before any script runs — the hero `render` adds the second column when `demo` is set (declare `demo`'s inner fields in the hero's `fields` so a missing one is a content error), computes the first numbers at build time with `costing(demo, demo.variable.price, demo.sell.start)`, and renders the rows, slider, three totals, ready line and notes with the reference's markup and class names; CSS per UI/UX Notes — `site/src/sections/hero.mjs`, `site/src/sections/hero.css`
- [ ] A3: Make the card react to the visitor — the hero client script reads the demo data from a `data-demo` JSON attribute on the card, listens to the slider and the two buttons, recomputes with `costing` and updates the five texts and the ready / over state; then, only with a mouse and without reduced motion, adds the pointer light and the tilt — `site/src/sections/hero.client.mjs`
- [ ] A4: Add the moving ticker of abilities under the hero — section type `ticker` (field `items` string[]) with the markup and CSS in UI/UX Notes; no client script (CSS animation only) — `site/src/sections/ticker.mjs`, `site/src/sections/ticker.css`
- [ ] A5: Add the before/after comparison a visitor can drag — section type `before-after` with the fields, markup and CSS in UI/UX Notes; the first split (50%) is in the HTML as an inline custom property, and the client script only copies the slider's value to `--pos` — `site/src/sections/before-after.mjs`, `site/src/sections/before-after.css`, `site/src/sections/before-after.client.mjs`
- [ ] A6: Add the three parts to the home page and show the owner how to edit them — append the `demo` field to the hero entry and the `ticker` and `before-after` entries after it, with the exact content in UI/UX Notes; add a "The demo card" paragraph to the README saying which numbers are safe to change and that they are invented examples — `site/content/pages/index.he.json`, `site/README.md`
- [ ] A7: Prove the three parts in a real browser — `site/test/unit/hero.test.mjs` (the built page has "₪17.06", "27.5%" and the ready text; a hero entry without `demo` builds one column; a `demo` without `targetPercent` is a content error), `site/test/browser/hero-demo.test.mjs` (the slider and button cases in Done-when; `role="status"` on the line), `site/test/browser/ticker-before-after.test.mjs` (ticker `aria-hidden`; slider to 80 sets `--pos` to `80%`; with `reducedMotion: 'reduce'` the ticker track's computed `animation-name` is `none` and moving the mouse over the hero leaves `--rx` unset) — `site/test/unit/hero.test.mjs`, `site/test/browser/hero-demo.test.mjs`, `site/test/browser/ticker-before-after.test.mjs`

## Technical Considerations
- Dependencies: plan 810 (builder, section contract, browser test helper).
- New files needed: `site/src/client/costing.mjs`, `site/src/sections/hero.client.mjs`, `site/src/sections/ticker.{mjs,css}`, `site/src/sections/before-after.{mjs,css,client.mjs}`, the four test files.
- Client scripts are ES modules. A section's client file imports shared browser code from `site/src/client/` with the address `../client/<name>.mjs`; plan 810's build copies that folder to `assets/js/lib/` and rewrites the address.
- The Content-Security-Policy of plan 810 forbids inline script, so the demo data travels in a `data-demo` attribute, never in an inline `<script>`. Inline `style` attributes are also blocked by `style-src 'self'`: the first `--pos` and the bar widths must therefore be set by classes or by the client script, or the policy line is extended with a hash. Simplest option: set `--pos: 50%` in the section's CSS as the default and let the script override it through the CSS Object Model (`element.style.setProperty`), which the policy allows.
- Model changes: none. Backend / API: none. Auth and validation: none.
- Security surface: the `data-demo` value is JSON written through `attr()` (escaped); the client parses it with `JSON.parse` and writes results with `textContent` only, never `innerHTML`.
- Data / migration: none.
- Project checks: no app or server code is touched, so the log-query item does not apply; logical CSS only, with the marked exception for the before/after split; no step meets the model-option trigger.

## Out of Scope
- Plan 812: the feature carousel, the three-rooms switcher, the facts grid and the questions.
- Plan 813: legal pages, search and sharing tags, the accessibility pass.
- Plan 814: publishing.
- Follow-up: a demo fed by a real recipe from the app; real screenshots.

## Critical Questions
- none

## Execution Notes
- Program: marketing site, plans 810-814, run in order.
- The demo's numbers come from the approved look v3 (Human, 2026-12-02): rows 14 + 36 + 39, mushrooms 1.2 kg at ₪68, 10 portions, selling price ₪62, target 30%.
