# Plan 003 — the feature carousel, the three rooms, the facts grid and the questions

Status: draft
Depends-on: 002
Snapshot:

## Problem Statement

After plans 001 and 002 the marketing site has its frame and its opening. The body of the approved look
(`design/look-v4.html`) is still missing: a carousel of what the product does, a
switcher that walks through the app's three rooms (office, kitchen, table), a grid of four facts, and a short
questions section. These are the sections that will change most often as the app grows, so each card, room, fact and
question must be one entry in the content file, with its small illustration chosen by name and filled from data.

## Goals & Success Criteria

**Primary:** the home page is complete in the approved look, and adding or removing a feature card, a room, a fact
or a question is an edit of `content/pages/index.he.json` only.

- [auto] `pnpm run test` → exits 0, and its output has no `# fail` count above 0 (new tests cover: each of the nine illustration kinds renders from data and rejects a missing field; a features entry with five cards builds five; in a browser at 1280px, pressing "next" in the carousel moves the focused card from the second to the third and the left arrow key does the same; at 390px the carousel starts on the first card, the arrows are hidden, and pressing the third dot focuses the third card; clicking the second room tab shows the kitchen panel and marks the tab selected; after a click the rooms stop changing by themselves; opening a question shows its answer; the whole page has no sideways scroll at 390px, 820px, 1280px and 1600px; at 390px the facts grid has two columns and the room tabs sit in one row)
- [auto] `pnpm run build` → exits 0 and prints a line starting `SITE_BUILD ok`
- [human] Run `node serve.mjs`, open `http://localhost:4310/` · scroll, drag and use the arrow buttons in the feature carousel · the middle card is larger and lit and its neighbours are dimmed; on a desktop the carousel starts on the second card with arrows, on a phone on the first card with dots under it
- [human] Same page · wait on the three-rooms section, then click a room · the rooms change by themselves every six seconds with a brass bar filling under the active tab, the whole panel changes colour with each room, and after a click they stay on the chosen room
- [human] Same page on a desktop · move the mouse over the four fact tiles · a soft brass light follows the pointer inside each tile
- [human] Compare the whole page with `design/look-v4.html` at phone, tablet, desktop and large-screen widths (its switcher) · same sections in the same order, nothing crowded or cut at any width
- [human] Remove one card from the `features` entry in `content/pages/index.he.json`, run `node build.mjs`, reload · the carousel has five cards and the counter on each reads "… / 05"

## Execution Mode
- Parallel: no — runs after plan 002 (both edit `content/pages/index.he.json`)
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (this project has none).

```scope
README.md
content/pages/index.he.json
src/sections/features.mjs
src/sections/features.css
src/sections/features.client.mjs
src/sections/rooms.mjs
src/sections/rooms.css
src/sections/rooms.client.mjs
src/sections/facts.mjs
src/sections/facts.css
src/sections/facts.client.mjs
src/sections/faq.mjs
src/sections/faq.css
src/mocks/**
src/client/**
test/**
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — a static site with no data, no sign-in and no server of its own; the project has no architecture invariant that these files reach.

## Reuse Check

- none — a new project: every piece is new and is named in the Atomic Sub-tasks; from plan 002 on, a section reuses the helpers plan 001 builds (`src/lib/html.mjs`, the section contract) instead of writing its own.

## Adopt Check

- none — why: no package is added and no `package.json` is written; the carousel is native scroll-snap with about forty lines of script.

## Defaults

<!-- Filled by the Planner of the site project from its own `_shared/product-defaults.md` when the plan is saved there. -->

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Also confirm plans 001 and 002 left: the section contract, `src/client/` copied by the build, `openSite` in `test/helpers/browser.mjs`, and the home page with the entries nav, hero, ticker, before-after, closing, footer in that order. If one is missing, STOP and tell the Human.

## User Stories
- As a chef visiting the site, I want to flick through what the product covers so that I can see whether it fits my kitchen.
- As the owner of foodCo, I want to add a card when the app gains an ability so that the site never lags behind the product.

## Functional Requirements

### Must Have (P0)
- [ ] A features section: a sideways carousel of cards, each with a counter, a small illustration, a title and one line
- [ ] Nine illustration kinds chosen by name in the content file and filled from data; no markup in the content file
- [ ] A rooms section: tabs that switch one panel between rooms, each room with its own colours, three bullet points and one illustration
- [ ] A facts section: a grid of tiles, each a title and a line, or one large number and a line
- [ ] A questions section: each question opens to show its answer
- [ ] Everything works with the keyboard; moving parts stop under reduced motion

### Should Have (P1)
- [ ] The carousel's focus effect (the middle card larger and lit) and its progress bar
- [ ] The rooms change by themselves until the visitor chooses one
- [ ] The pointer light inside the fact tiles, with a mouse only

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Reference: `design/look-v4.html`, at the screen sizes of plan 001 (match the look, not every pixel; record size changes in Execution Notes). Take the rules of `.car-head`, `.car-ctrl`, `.round`, `.car`, `.fcard`, `.t1`-`.t6`, every `.m-*` rule, `.dots`, `.rooms`, `.tabs`, `.tab`, `.panel` and its three room variants, `.pmock`, `.pair`, `.prep`, `.box`, `.done`, `.menu`, `.stamp`, `.grid`, `.tile`, `.huge`, the span classes `.a`-`.d`, `.faq`, `details`, `summary`, and their rules in each screen-size block.
- By screen: carousel cards are `min(80vw, 330px)` wide on a phone, 340px on a tablet, 360px on a desktop and 400px on a large screen, with illustration heights 150 / 170 / 190 / 210px; phone and tablet show dots under the carousel (one per card, the current one long and brass), the round arrows appear from 768px and the dots hide from 1024px; the carousel starts on the first card below 1024px and on the second from 1024px. Room tabs are three equal pills in one row on a phone and size to their text from 768px; the room panel is one column on a phone (two points; the third appears from 768px) and two columns from 768px. Facts are a 2×2 grid on phones and tablets and the 12-column 7/5 layout from 1024px. Questions are one column on a phone and two from 768px.
- Illustration kinds (`src/mocks/<kind>.mjs`, each exports `kind`, `fields` and `render(data, ctx)`; data shapes):
  - `percent` — `{ value, caption, bars: number[] }` (bars are widths in percent, 1-4 of them)
  - `steps` — `{ steps: [{ label, state: 'done' | 'now' | 'next' }], caption }`
  - `stock` — `{ rows: [{ name, level: number, flag?: string }] }` (a row with `flag` is drawn in coral with the flag text)
  - `quotes` — `{ rows: [{ initial, name, status, amount }] }`
  - `bubbles` — `{ items: [{ text, note?: string }] }`
  - `draft` — `{ prompt, lines: number[], chip }` (lines are skeleton widths in percent)
  - `pairs` — `{ rows: [{ label, value }] }`
  - `prep` — `{ items: [{ name, amount, done?: boolean }] }`
  - `menu` — `{ title, dishes: [{ name, note }], stamp?: string }`
  - Bar and line widths are numbers in the content; because the page's policy blocks inline styles, each mock writes them as `data-w` attributes and one shared client helper `src/client/widths.mjs` copies them to the `--w` custom property on load. The CSS default for `--w` is 60%, so the page is readable before the script runs.
- Features section (`features`): fields `kicker`, `headline`, `text` (optional), `prevLabel`, `nextLabel`, `label` (the carousel's accessible name), `cards` (each `{ tone: 't1'…'t6', title, text, mock: { kind, …data } }`, 3-8 cards). Each card shows a counter "0n / 0N" from its position. Behaviour: a native sideways scroller with `scroll-snap-type: x mandatory` and one centred snap point per card; on load the scroller jumps (no animation) to the second card when there are at least two; the two round buttons, the dots and the left / right arrow keys on the focused scroller move one card (left arrow = next, because the page reads right to left); the middle card gets the class `is-focus`, and each card's scale (1 down to 0.9) and opacity (1 down to 0.45) follow its distance from the middle, recomputed on scroll and resize inside `requestAnimationFrame`; the dots follow the focused card and a dot press scrolls to its card. Under reduced motion the buttons jump without smooth scrolling and cards keep scale 1.
- Rooms section (`rooms`): fields `kicker`, `headline`, `rooms` (each `{ id, look: 'office' | 'kitchen' | 'table', name, text, points: string[], mock: { kind, …data } }`, 2-4 rooms). All rooms' panels are in the HTML; the first is visible and the others carry `hidden`, so the section is complete without script. Tabs follow the ARIA tabs pattern: `role="tablist"`, each tab `role="tab"` with `aria-selected` and `aria-controls`, each panel `role="tabpanel"` with `aria-labelledby`; left / right arrows move between tabs (left = next). The active tab's brass bar fills over 6 seconds and the next room then shows; the fill pauses while the pointer is over the section or focus is inside it; the first click or key press on a tab stops the automatic change for good (a visitor must be able to stop moving content); under reduced motion there is no automatic change and no bar.
- Facts section (`facts`): fields `kicker`, `headline`, `tiles` (each `{ size: 'wide' | 'narrow', title?, number?, text }`, exactly one of `title` / `number`; 2-6 tiles). From 1024px wide spans 7 of 12 columns and narrow 5; below 1024px the tiles form two equal columns. A `number` tile draws the number as a large brass outline. The pointer light sets `--mx` / `--my` per tile, with a mouse only.
- Questions section (`faq`): fields `kicker`, `headline`, `items` (each `{ q, a }`, 2-8 items). Markup: one native `<details>` per item with the question in `<summary>`; no script. Style: the section is a `.band alt` (the headline on the inline-start side, the questions on the other, 0.8fr / 1.2fr), two columns from 768px and one column on a phone; each item has a 1px `--line-night` rule under it and 12px block padding; the summary is 16px, weight 700, with a brass "+" at its end that becomes "–" when open; the answer is `--on-night-muted`, at most 38em wide.
- Content to add to `content/pages/index.he.json` (copy exactly; all numbers and names are invented demo data), in this order between the before-after and closing entries:
  - `features` (`id` "features"): kicker "מה יש בפנים"; headline "כל העסק, במסך אחד"; prevLabel "הקודם"; nextLabel "הבא"; label "יכולות המערכת"; cards:
    1. t1 · "מתכונים ותמחור חי" · "העלות מתעדכנת תוך כדי עריכה." · percent: value "27.5%", caption "עלות מזון · ריזוטו פטריות יער", bars 82, 54, 36
    2. t2 · "אירועים מפנייה עד סיום" · "תפריט, מקום ולוגיסטיקה, שלב אחר שלב." · steps: "פנייה" done, "הצעת מחיר" done, "אישור" now, "אירוע" next; caption "חתונה · 180 אורחים"
    3. t3 · "מלאי וספקים" · "סופרים מלאי ורואים מה להזמין." · stock: "שמן זית" 74, "פרמזן" 16 flag "להזמין", "ארבוריו" 52
    4. t4 · "לקוחות והצעות מחיר" · "כל לקוח, האירועים שלו וההצעה." · quotes: "ד" / "דנה לוי" / "הצעה נשלחה" / "₪18,400"; "י" / "יואב כהן" / "ממתין לאישור" / "₪7,250"
    5. t5 · "דלפק קבלה" · "בקשות מהאתר נכנסות לתיבה אחת." · bubbles: "בר מצווה, 120 אורחים" note "בקשה חדשה"; "ארוחת צוות, 35 סועדים" note "בקשה חדשה"
    6. t6 · "עוזרי AI" · "טיוטת תפריט ממשפט אחד." · draft: prompt "ארוחת ערב ל־40, חלבי, בלי אגוזים", lines 88, 64, chip "ממתינה לבדיקה שלך"
  - `rooms` (`id` "rooms"): kicker "שלושה חדרים"; headline "משנים פעם אחת. מתעדכן בכל מקום."; rooms:
    1. id "office", look office · "המשרד" · "תמחור, ורווח צפוי מול רווח בפועל." · points "עלות לכל מנה", "רווח לכל אירוע", "מחירי ספקים במקום אחד" · pairs: "חתונה, 180 אורחים" / "₪86,400"; "רווח צפוי" / "₪31,200"; "רווח בפועל" / "₪29,850"
    2. id "kitchen", look kitchen · "המטבח" · "דפי הכנה וכמויות מדויקות לצוות." · points "כמויות לפי מספר אורחים", "רשימות לכל תחנה", "מסך כהה שנוח לקרוא" · prep: "ציר ירקות" / "54 ל׳" done; "בסיס ריזוטו" / "18 ק״ג"; "קרם פטריות" / "9 ל׳"
    3. id "table", look table · "השולחן" · "תפריטים והצעות שהלקוח רואה." · points "תפריט מתוך המתכונים", "הצעת מחיר מסודרת", "רק מה שאושר יוצא" · menu: title "תפריט הערב"; dishes "ריזוטו פטריות יער" / "פרמזן, חמאה חומה"; "פילה דניס על הפלנצ׳ה" / "עשבי תיבול, לימון כבוש"; stamp "מאושר"
  - `facts` (`id` "why"): kicker "למה אנחנו"; headline "נבנה בשביל מטבח אמיתי"; tiles: wide · title "עברית מהיסוד" · "ימין לשמאל, מונחי מטבח, שקלים."; narrow · number "100" · "פעולות AI כלולות"; narrow · title "המידע נשאר שלכם" · "ייצוא או מחיקה בכל רגע."; wide · title "בנוי לטלפון" · "גם באמצע סרוויס."
  - `faq` (`id` "faq"): kicker "שאלות נפוצות"; headline "לפני שמתחילים"; items: "כמה זמן לוקח להתחיל?" → "פותחים חשבון ומזינים מתכונים באותו יום. אפשר לצלם חשבונית ספק במקום להקליד מחירים."; "כמה זה עולה?" → "המערכת בשלב פיילוט. התנאים נקבעים מול כל עסק, ונשמח לדבר."; "מה קורה למידע שלי?" → "המידע שייך לעסק שלכם. אפשר לייצא אותו או למחוק אותו בכל רגע."; "מתאים גם לשף פרטי?" → "כן. המערכת בנויה למסעדות, לקייטרינג ולשפים פרטיים, ומתחילים רק עם מה שצריך."
- Top bar: after this plan the anchors `#features`, `#rooms` and `#faq` of plan 001's links exist.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [ ] A1: Let the content file choose a small illustration by name instead of carrying markup — `src/mocks/index.mjs` discovers the kinds in its folder and exports `renderMock(mock, ctx)` (unknown kind or a missing field is a content error in plan 001's format, naming the card or room); the nine kinds with the data shapes in UI/UX Notes, each a small file using the reference's class names; `widths.mjs` copies every `data-w` to `--w` — `src/mocks/index.mjs`, `src/mocks/percent.mjs`, `src/mocks/steps.mjs`, `src/mocks/stock.mjs`, `src/mocks/quotes.mjs`, `src/mocks/bubbles.mjs`, `src/mocks/draft.mjs`, `src/mocks/pairs.mjs`, `src/mocks/prep.mjs`, `src/mocks/menu.mjs`, `src/mocks/mocks.css`, `src/client/widths.mjs`
- [ ] A2: Show what the product covers as a carousel a visitor can flick through — section type `features` with the fields, markup and CSS in UI/UX Notes; the section exports `styles = ['mocks/mocks.css']` (plan 001's contract) so the illustration rules are included once — `src/sections/features.mjs`, `src/sections/features.css`
- [ ] A3: Make the carousel move, focus its middle card and show where the visitor is — the client script per the behaviour in UI/UX Notes: start on the second card, buttons, arrow keys, focus scale and opacity, progress, reduced motion — `src/sections/features.client.mjs`
- [ ] A4: Walk the visitor through the three rooms with one panel that changes its look — section type `rooms` with every panel in the HTML and the ARIA tabs markup; CSS per the reference, with the same `styles` export as the features section; the client script switches panels, runs the six-second bar, pauses on hover and focus, and stops for good after the first tab click or key press — `src/sections/rooms.mjs`, `src/sections/rooms.css`, `src/sections/rooms.client.mjs`
- [ ] A5: Add the facts grid with its pointer light — section type `facts` with the tile rules in UI/UX Notes; the client script sets `--mx` / `--my`, with a mouse only and without reduced motion — `src/sections/facts.mjs`, `src/sections/facts.css`, `src/sections/facts.client.mjs`
- [ ] A6: Answer the common questions in a section that needs no script — section type `faq` with native `details` and the style in UI/UX Notes — `src/sections/faq.mjs`, `src/sections/faq.css`
- [ ] A7: Add the four sections to the home page and document the illustration kinds — insert the four entries with the exact content in UI/UX Notes; add an "Illustrations" table to the README: each kind, what it shows and its fields — `content/pages/index.he.json`, `README.md`
- [ ] A8: Prove the sections with tests — `test/unit/mocks.test.mjs` (each kind renders its data; a missing field and an unknown kind are content errors), `test/unit/sections-body.test.mjs` (five cards build five with counters "01 / 05"; all three room panels are in the HTML and only the first lacks `hidden`; a tile with both `title` and `number` is a content error; each `details` has its question and answer), `test/browser/features.test.mjs` (the carousel cases in Done-when), `test/browser/rooms-faq.test.mjs` (tab click, selected state, no automatic change after a click checked by waiting 7 seconds, a question opens), and extend `test/browser/smoke.test.mjs` to assert no sideways scroll on the complete page — `test/unit/mocks.test.mjs`, `test/unit/sections-body.test.mjs`, `test/browser/features.test.mjs`, `test/browser/rooms-faq.test.mjs`, `test/browser/smoke.test.mjs`

## Technical Considerations
- Dependencies: plans 001 and 002.
- New files needed: the four section types, the mocks folder, `src/client/widths.mjs`, the four new test files.
- Right-to-left scrolling: in a right-to-left scroller `scrollLeft` is 0 at the start and negative as the visitor moves on, in every current browser. Move with `scrollBy({ left: -step })` for "next" and compute progress from `Math.abs(scrollLeft)`.
- The carousel's first and last cards must be able to reach the middle: give the scroller inline padding of half its width minus half a card.
- Model changes: none. Backend / API: none. Auth and validation: none.
- Security surface: the content file carries data only; every mock builds its markup through plan 001's `html` helper, so a text can never inject markup. Client scripts write with `textContent`, `classList`, `hidden` and `style.setProperty` only.
- Data / migration: none.

## Out of Scope
- Plan 004: legal pages, search and sharing tags, the full accessibility pass (contrast, screen-reader check, statement).
- Plan 005: publishing.
- Follow-up: real screenshots in place of the illustrations, customer quotes, a pricing table, an English version.

## Critical Questions
- none

## Execution Notes
- Program: marketing site, plans 001-005, run in order.
- Texts are the shorter ones of preview v4 (Human, 2026-12-02: v3 was too crowded on a phone).
- All texts and demo numbers come from the approved look v3 (Human, 2026-12-02). The questions section is not in v3; its four questions come from look v1, which the Human saw on the same day, plus one about business types.
- behaviour: the rooms stop changing by themselves after the visitor's first tab click or key press (the approved preview kept changing; moving content a visitor cannot stop fails the accessibility standard the site must meet in plan 004).
