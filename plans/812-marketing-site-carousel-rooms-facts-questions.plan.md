# Plan 812 — Marketing site: the feature carousel, the three rooms, the facts grid and the questions

Status: draft
Depends-on: 811
Snapshot: df07c93

## Problem Statement

After plans 810 and 811 the marketing site has its frame and its opening. The body of the approved look
(`.interface-design/handoffs/marketing-site/look-v3.html`) is still missing: a carousel of what the product does, a
switcher that walks through the app's three rooms (office, kitchen, table), a grid of four facts, and a short
questions section. These are the sections that will change most often as the app grows, so each card, room, fact and
question must be one entry in the content file, with its small illustration chosen by name and filled from data.

## Goals & Success Criteria

**Primary:** the home page is complete in the approved look, and adding or removing a feature card, a room, a fact
or a question is an edit of `site/content/pages/index.he.json` only.

- [auto] `node --test "site/test/**/*.test.mjs"` → exits 0, and its output has no `# fail` count above 0 (new tests cover: each of the nine illustration kinds renders from data and rejects a missing field; a features entry with five cards builds five; in a browser, pressing "next" in the carousel moves the focused card from the second to the third, the left arrow key does the same, and the progress bar grows; clicking the second room tab shows the kitchen panel and marks the tab selected; after a click the rooms stop changing by themselves; opening a question shows its answer; the whole page has no sideways scroll at 390px and 1280px)
- [auto] `pnpm run build` → exits 0
- [human] Run `node site/serve.mjs`, open `http://localhost:4310/` · scroll, drag and use the arrow buttons in the feature carousel · the middle card is larger and lit, its neighbours are smaller and dimmed, and the page starts on the second card
- [human] Same page · wait on the three-rooms section, then click a room · the rooms change by themselves every six seconds with a brass bar filling under the active tab, the whole panel changes colour with each room, and after a click they stay on the chosen room
- [human] Same page on a desktop · move the mouse over the four fact tiles · a soft brass light follows the pointer inside each tile
- [human] Compare the whole page with `.interface-design/handoffs/marketing-site/look-v3.html` · same sections in the same order, plus the questions section before the closing block
- [human] Remove one card from the `features` entry in `site/content/pages/index.he.json`, run `node site/build.mjs`, reload · the carousel has five cards and the counter on each reads "… / 05"

## Execution Mode
- Parallel: no — runs after plan 811 (both edit `site/content/pages/index.he.json`)
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
site/README.md
site/content/pages/index.he.json
site/src/sections/features.mjs
site/src/sections/features.css
site/src/sections/features.client.mjs
site/src/sections/rooms.mjs
site/src/sections/rooms.css
site/src/sections/rooms.client.mjs
site/src/sections/facts.mjs
site/src/sections/facts.css
site/src/sections/facts.client.mjs
site/src/sections/faq.mjs
site/src/sections/faq.css
site/src/mocks/**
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

- INV-none: preserves — static site files only; nothing under `src/` or `server/` changes and no API is called.

## Reuse Check

- none — the site is a separate static folder outside the Angular app: it adds no component, util, pipe, service or `.c-*` class to `src/`. The carousel here is plain CSS scroll-snap for a marketing page; the app's own carousel and sideways-row pieces are Angular code and stay untouched.

## Adopt Check

- none — why: no package is added and no `package.json` is written; the carousel is native scroll-snap with about forty lines of script.

## Defaults

- loading-and-error-states — exception — why: a static page with no data request; there is nothing to load or fail
- one-breakpoint-set — exception — why: the default's piece is the Sass breakpoint set in `src/styles.scss`, which a plain-CSS site outside the app cannot import; the site uses its own two breakpoints from plan 810
- empty-state-on-list — exception — why: the site shows no list of records; its lists are fixed marketing content from a content file
- unit-dropdown-add — exception — why: the site has no unit dropdown; units appear only as fixed demo text
- app-list-container — exception — why: the site shows no list of records and cannot use the Angular list shell
- house-keyboard-focus — exception — why: the default's piece is the app's Angular focus styling; the site meets the same rule with its own :focus-visible outline (plan 810) and keyboard tests
- row-action-icons — exception — why: the site has no rows and no row actions

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Also confirm plans 810 and 811 left: the section contract, `site/src/client/` copied by the build, `openSite` in `site/test/helpers/browser.mjs`, and the home page with the entries nav, hero, ticker, before-after, closing, footer in that order. If one is missing, STOP and tell the Human.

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
- Page recipe: none — a static marketing page outside the Angular app (decided in plan 810).
- Reference: `.interface-design/handoffs/marketing-site/look-v3.html`. Copy the CSS of `.car-head`, `.car-ctrl`, `.round`, `.car`, `.fcard`, `.t1`-`.t6`, every `.m-*` rule, `.car-prog`, `.rooms`, `.tabs`, `.tab`, `.panel` and its three room variants, `.pmock`, `.pair`, `.prep`, `.box`, `.done`, `.menu`, `.stamp`, `.grid`, `.tile`, `.huge`, the span classes `.a`-`.d`, and their `max-width: 900px` rules, with the same values. The reference has no questions section; its style is given below.
- Illustration kinds (`site/src/mocks/<kind>.mjs`, each exports `kind`, `fields` and `render(data, ctx)`; data shapes):
  - `percent` — `{ value, caption, bars: number[] }` (bars are widths in percent, 1-4 of them)
  - `steps` — `{ steps: [{ label, state: 'done' | 'now' | 'next' }], caption }`
  - `stock` — `{ rows: [{ name, level: number, flag?: string }] }` (a row with `flag` is drawn in coral with the flag text)
  - `quotes` — `{ rows: [{ initial, name, status, amount }] }`
  - `bubbles` — `{ items: [{ text, note?: string }] }`
  - `draft` — `{ prompt, lines: number[], chip }` (lines are skeleton widths in percent)
  - `pairs` — `{ rows: [{ label, value }] }`
  - `prep` — `{ items: [{ name, amount, done?: boolean }] }`
  - `menu` — `{ title, dishes: [{ name, note }], stamp?: string }`
  - Bar and line widths are numbers in the content; because the page's policy blocks inline styles, each mock writes them as `data-w` attributes and one shared client helper `site/src/client/widths.mjs` copies them to the `--w` custom property on load. The CSS default for `--w` is 60%, so the page is readable before the script runs.
- Features section (`features`): fields `kicker`, `headline`, `text`, `prevLabel`, `nextLabel`, `label` (the carousel's accessible name), `cards` (each `{ tone: 't1'…'t6', title, text, mock: { kind, …data } }`, 3-8 cards). Each card shows a counter "0n / 0N" from its position. Behaviour: a native sideways scroller with `scroll-snap-type: x mandatory` and one centred snap point per card; on load the scroller jumps (no animation) to the second card when there are at least two; the two round buttons and the left / right arrow keys on the focused scroller move one card (left arrow = next, because the page reads right to left); the middle card gets the class `is-focus`, and each card's scale (1 down to 0.9) and opacity (1 down to 0.45) follow its distance from the middle, recomputed on scroll and resize inside `requestAnimationFrame`; the progress bar's `--p` runs from 0.16 to 1 with the scroll position. Under reduced motion the buttons jump without smooth scrolling and cards keep scale 1.
- Rooms section (`rooms`): fields `kicker`, `headline`, `rooms` (each `{ id, look: 'office' | 'kitchen' | 'table', name, text, points: string[], mock: { kind, …data } }`, 2-4 rooms). All rooms' panels are in the HTML; the first is visible and the others carry `hidden`, so the section is complete without script. Tabs follow the ARIA tabs pattern: `role="tablist"`, each tab `role="tab"` with `aria-selected` and `aria-controls`, each panel `role="tabpanel"` with `aria-labelledby`; left / right arrows move between tabs (left = next). The active tab's brass bar fills over 6 seconds and the next room then shows; the fill pauses while the pointer is over the section or focus is inside it; the first click or key press on a tab stops the automatic change for good (a visitor must be able to stop moving content); under reduced motion there is no automatic change and no bar.
- Facts section (`facts`): fields `kicker`, `headline`, `tiles` (each `{ size: 'wide' | 'narrow', title?, number?, text }`, exactly one of `title` / `number`; 2-6 tiles). Wide spans 7 of 12 columns and narrow 5; under 900px every tile spans the full width. A `number` tile draws the number as a large brass outline. The pointer light sets `--mx` / `--my` per tile, with a mouse only.
- Questions section (`faq`): fields `kicker`, `headline`, `items` (each `{ q, a }`, 2-8 items). Markup: one native `<details>` per item with the question in `<summary>`; no script. Style: the section is a `.band`, two columns at desktop width (the headline on the inline-start side, the questions on the other, 0.8fr / 1.2fr), one column under 900px; each item has a 1px `--line-night` rule under it and 14px block padding; the summary is 18px, weight 600, with a brass "+" at its end that becomes "–" when open; the answer is `--on-night-muted`, at most 38em wide.
- Content to add to `site/content/pages/index.he.json` (copy exactly; all numbers and names are invented demo data), in this order between the before-after and closing entries:
  - `features` (`id` "features"): kicker "מה יש בפנים"; headline "כל העסק, במסך אחד"; text "הכרטיס שבמרכז מקבל את האור. גללו, גררו או השתמשו בחצים."; prevLabel "הקודם"; nextLabel "הבא"; label "יכולות המערכת"; cards:
    1. t1 · "מתכונים ותמחור חי" · "בונים מנה ממרכיבים והכנות, והעלות מתעדכנת תוך כדי עריכה." · percent: value "27.5%", caption "עלות מזון · ריזוטו פטריות יער", bars 82, 54, 36
    2. t2 · "אירועים מפנייה עד סיום" · "תפריט, מקום ולוגיסטיקה לכל אירוע, עם שלב ברור לכל אחד." · steps: "פנייה" done, "הצעת מחיר" done, "אישור" now, "אירוע" next; caption "חתונה · 180 אורחים"
    3. t3 · "מלאי, ספירות וספקים" · "מוצרים, מחירים וציוד. סופרים מלאי ורואים מה צריך להזמין." · stock: "שמן זית" 74, "פרמזן" 16 flag "להזמין", "ארבוריו" 52
    4. t4 · "לקוחות והצעות מחיר" · "כרטיס לקוח עם האירועים והבקשות שלו, והצעה שיוצאת מסודרת." · quotes: "ד" / "דנה לוי" / "הצעת מחיר נשלחה" / "₪18,400"; "י" / "יואב כהן" / "ממתין לאישור" / "₪7,250"
    5. t5 · "דלפק קבלה" · "עמוד בקשות ציבורי שמזין תיבת פניות, לצד הזמנות ובסיס ידע." · bubbles: "בר מצווה, 120 אורחים" note "בקשה חדשה מהאתר"; "ארוחת צוות, 35 סועדים" note "בקשה חדשה מהאתר"
    6. t6 · "עוזרי AI" · "טיוטת תפריט מטקסט חופשי, קריאת חשבוניות, והודעות קוליות לטקסט." · draft: prompt "ארוחת ערב ל־40, חלבי, בלי אגוזים", lines 88, 64, 76, chip "ממתינה לבדיקה שלך"
  - `rooms` (`id` "rooms"): kicker "שלושה חדרים"; headline "משנים פעם אחת. מתעדכן בכל מקום."; rooms:
    1. id "office", look office · "המשרד" · "תמחור מנות ואירועים, ורווח צפוי מול רווח בפועל." · points "עלות לכל מנה, מעודכנת", "רווח לכל אירוע", "מחירי ספקים במקום אחד" · pairs: "חתונה, 180 אורחים" / "₪86,400"; "רווח צפוי" / "₪31,200"; "רווח בפועל" / "₪29,850"
    2. id "kitchen", look kitchen · "המטבח" · "דפי הכנה, כמויות מדויקות ותצוגת בישול לצוות." · points "כמויות לפי מספר האורחים", "רשימות הכנה לכל תחנה", "מסך כהה שנוח לקרוא במטבח" · prep: "ציר ירקות" / "54 ל׳" done; "בסיס ריזוטו" / "18 ק״ג"; "קרם פטריות" / "9 ל׳"
    3. id "table", look table · "השולחן" · "תפריטים והצעות מחיר שהלקוח שלכם רואה." · points "תפריט מעוצב מתוך המתכונים", "הצעת מחיר מסודרת", "רק מה שאושר יוצא ללקוח" · menu: title "תפריט הערב"; dishes "ריזוטו פטריות יער" / "פרמזן, חמאה חומה"; "פילה דניס על הפלנצ׳ה" / "עשבי תיבול, לימון כבוש"; stamp "מאושר"
  - `facts` (`id` "why"): kicker "למה אנחנו"; headline "נבנה בשביל מטבח אמיתי"; tiles: wide · title "עברית מהיסוד" · "ימין לשמאל, מונחי מטבח, שקלים. לא תרגום של מערכת מחו״ל."; narrow · number "100" · "פעולות AI כלולות בכל חשבון חדש"; narrow · title "המידע שלכם נשאר שלכם" · "ייצוא מלא או מחיקה של העסק בכל רגע."; wide · title "בנוי לטלפון, באמצע סרוויס" · "כפתורים גדולים, מספרים ברורים, לעמידה ולידיים עסוקות."
  - `faq` (`id` "faq"): kicker "שאלות נפוצות"; headline "שאלות שכדאי לשאול לפני שמתחילים"; items: "כמה זמן לוקח להתחיל לעבוד?" → "פותחים חשבון ומתחילים להזין מתכונים באותו יום. אפשר לצלם חשבונית ספק כדי להכניס מחירים בלי להקליד."; "כמה זה עולה?" → "המערכת נמצאת בשלב פיילוט. התנאים נקבעים מול כל עסק, ונשמח לדבר."; "מה קורה למידע שלי?" → "המידע שייך לעסק שלכם. אפשר לייצא אותו או למחוק אותו בכל רגע."; "זה מתאים גם לשף פרטי או רק למסעדה?" → "המערכת בנויה למסעדות, לקייטרינג ולשפים פרטיים, ואפשר להתחיל רק עם מה שצריך."
- Top bar: after this plan the anchors `#features`, `#rooms` and `#faq` of plan 810's links exist.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [ ] A1: Let the content file choose a small illustration by name instead of carrying markup — `site/src/mocks/index.mjs` discovers the kinds in its folder and exports `renderMock(mock, ctx)` (unknown kind or a missing field is a content error in plan 810's format, naming the card or room); the nine kinds with the data shapes in UI/UX Notes, each a small file using the reference's class names; `widths.mjs` copies every `data-w` to `--w` — `site/src/mocks/index.mjs`, `site/src/mocks/percent.mjs`, `site/src/mocks/steps.mjs`, `site/src/mocks/stock.mjs`, `site/src/mocks/quotes.mjs`, `site/src/mocks/bubbles.mjs`, `site/src/mocks/draft.mjs`, `site/src/mocks/pairs.mjs`, `site/src/mocks/prep.mjs`, `site/src/mocks/menu.mjs`, `site/src/mocks/mocks.css`, `site/src/client/widths.mjs`
- [ ] A2: Show what the product covers as a carousel a visitor can flick through — section type `features` with the fields, markup and CSS in UI/UX Notes; the section exports `styles = ['mocks/mocks.css']` (plan 810's contract) so the illustration rules are included once — `site/src/sections/features.mjs`, `site/src/sections/features.css`
- [ ] A3: Make the carousel move, focus its middle card and show progress — the client script per the behaviour in UI/UX Notes: start on the second card, buttons, arrow keys, focus scale and opacity, progress, reduced motion — `site/src/sections/features.client.mjs`
- [ ] A4: Walk the visitor through the three rooms with one panel that changes its look — section type `rooms` with every panel in the HTML and the ARIA tabs markup; CSS per the reference, with the same `styles` export as the features section; the client script switches panels, runs the six-second bar, pauses on hover and focus, and stops for good after the first tab click or key press — `site/src/sections/rooms.mjs`, `site/src/sections/rooms.css`, `site/src/sections/rooms.client.mjs`
- [ ] A5: Add the facts grid with its pointer light — section type `facts` with the tile rules in UI/UX Notes; the client script sets `--mx` / `--my`, with a mouse only and without reduced motion — `site/src/sections/facts.mjs`, `site/src/sections/facts.css`, `site/src/sections/facts.client.mjs`
- [ ] A6: Answer the common questions in a section that needs no script — section type `faq` with native `details` and the style in UI/UX Notes — `site/src/sections/faq.mjs`, `site/src/sections/faq.css`
- [ ] A7: Add the four sections to the home page and document the illustration kinds — insert the four entries with the exact content in UI/UX Notes; add an "Illustrations" table to the README: each kind, what it shows and its fields — `site/content/pages/index.he.json`, `site/README.md`
- [ ] A8: Prove the sections with tests — `site/test/unit/mocks.test.mjs` (each kind renders its data; a missing field and an unknown kind are content errors), `site/test/unit/sections-body.test.mjs` (five cards build five with counters "01 / 05"; all three room panels are in the HTML and only the first lacks `hidden`; a tile with both `title` and `number` is a content error; each `details` has its question and answer), `site/test/browser/features.test.mjs` (the carousel cases in Done-when), `site/test/browser/rooms-faq.test.mjs` (tab click, selected state, no automatic change after a click checked by waiting 7 seconds, a question opens), and extend `site/test/browser/smoke.test.mjs` to assert no sideways scroll on the complete page — `site/test/unit/mocks.test.mjs`, `site/test/unit/sections-body.test.mjs`, `site/test/browser/features.test.mjs`, `site/test/browser/rooms-faq.test.mjs`, `site/test/browser/smoke.test.mjs`

## Technical Considerations
- Dependencies: plans 810 and 811.
- New files needed: the four section types, the mocks folder, `site/src/client/widths.mjs`, the four new test files.
- Right-to-left scrolling: in a right-to-left scroller `scrollLeft` is 0 at the start and negative as the visitor moves on, in every current browser. Move with `scrollBy({ left: -step })` for "next" and compute progress from `Math.abs(scrollLeft)`.
- The carousel's first and last cards must be able to reach the middle: give the scroller inline padding of half its width minus half a card.
- Model changes: none. Backend / API: none. Auth and validation: none.
- Security surface: the content file carries data only; every mock builds its markup through plan 810's `html` helper, so a text can never inject markup. Client scripts write with `textContent`, `classList`, `hidden` and `style.setProperty` only.
- Data / migration: none.
- Project checks: no app or server code is touched, so the log-query item does not apply; logical CSS only; `Behaviour:` — the site's carousel and auto-changing tabs are specified in full above because the app's behaviour rules in `docs/agent/house-style.md` describe Angular pieces that this static page cannot use; no step meets the model-option trigger.

## Out of Scope
- Plan 813: legal pages, search and sharing tags, the full accessibility pass (contrast, screen-reader check, statement).
- Plan 814: publishing.
- Follow-up: real screenshots in place of the illustrations, customer quotes, a pricing table, an English version.

## Critical Questions
- none

## Execution Notes
- Program: marketing site, plans 810-814, run in order.
- All texts and demo numbers come from the approved look v3 (Human, 2026-12-02). The questions section is not in v3; its four questions come from look v1, which the Human saw on the same day, plus one about business types.
- behaviour: the rooms stop changing by themselves after the visitor's first tab click or key press (the approved preview kept changing; moving content a visitor cannot stop fails the accessibility standard the site must meet in plan 813).
