# Plan 813 — Marketing site: legal pages, search and sharing tags, the accessibility pass and the launch checklist

Status: draft
Depends-on: 812
Snapshot: df07c93

## Problem Statement

After plans 810-812 the marketing site's home page is complete, but it cannot go public yet. Its footer links to a
terms page, a privacy page and an accessibility statement that do not exist. Search engines and link previews get no
description, no picture and no site map. An Israeli public business site must meet Israeli Standard 5568 (WCAG level
AA) and publish an accessibility statement with a named contact. And nothing tells the owner which facts (the site's
address, a contact address, the accessibility contact) are still empty before going live.

## Goals & Success Criteria

**Primary:** the site has its legal pages, correct tags for search and sharing, passes an automated accessibility
check on every page, and one command lists what the owner still has to fill in before launch.

- [auto] `node --test "site/test/**/*.test.mjs"` → exits 0, and its output has no `# fail` count above 0 (new tests cover: `terms.html`, `privacy.html`, `accessibility.html` and `404.html` are built; the terms page shows every section heading of `public/assets/legal/terms.he.json` and its version; each page has exactly one `h1`, no skipped heading level, a description, Open Graph tags and a `lang="he" dir="rtl"` root; `404.html` carries `noindex`; with a `siteUrl` the build writes `sitemap.xml`, canonical links and a `Sitemap:` line in `robots.txt`, and without one it leaves all three out; `site/static/og.png` is a PNG of 1200×630; the colour pairs listed in Technical Considerations reach a contrast of 4.5:1; in a browser, axe reports no serious or critical violation on the five pages at 390px and 1280px; the first Tab press focuses the skip link and Enter moves focus to the main content; `checkLaunch` lists each empty launch fact)
- [auto] `pnpm run build` → exits 0
- [human] Run `node site/serve.mjs`, open `http://localhost:4310/terms.html`, `privacy.html` and `accessibility.html` · read the three pages · the terms match the app's pilot terms, and the privacy and accessibility texts say only things that are true for this site (approve or correct the wording)
- [human] Open the home page and use only the keyboard: Tab through the whole page, operate the price slider, the carousel, the rooms and the questions · every control is reachable, shows a clear focus outline, and nothing traps the focus
- [human] Set the browser zoom to 200% on the home page · all text is readable and nothing overlaps or scrolls sideways
- [human] Run `node site/build.mjs --check-launch` · it lists the facts still missing; fill them in `site/content/site.json` (site address, contact email or WhatsApp number, accessibility contact name, phone or email, and the statement's date) and run it again until it prints `LAUNCH ok`
- [human] Decide with a professional whether the business is exempt from the accessibility regulations; this plan builds to level AA either way and does not answer that legal question

## Execution Mode
- Parallel: no — runs after plan 812 and before plan 814
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
site/README.md
site/build.mjs
site/content/**
site/src/**
site/static/og.png
site/tools/og.mjs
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

- INV-none: preserves — static site files only; the build reads `public/assets/legal/terms.he.json` and never writes it; nothing under `src/` or `server/` changes.

## Reuse Check

- none — the site is a separate static folder outside the Angular app: it adds no component, util, pipe, service or `.c-*` class to `src/`. The terms text is reused, not copied: the site's terms page is generated from the app's own `public/assets/legal/terms.he.json`.

## Adopt Check

- none — why: no package is added and no `package.json` is written; the accessibility test uses `@axe-core/playwright`, already a dev dependency.

## Defaults

- loading-and-error-states — exception — why: static pages with no data request; a wrong address shows the 404 page this plan adds
- one-breakpoint-set — exception — why: the default's piece is the Sass breakpoint set in `src/styles.scss`, which a plain-CSS site outside the app cannot import; the site uses its own two breakpoints from plan 810
- house-keyboard-focus — exception — why: the default's piece is the app's Angular focus styling; the site meets the same rule with its own `:focus-visible` outline from plan 810, checked by this plan's keyboard test and card
- empty-state-on-list — exception — why: the site shows no list of records; its lists are fixed marketing content from a content file
- unit-dropdown-add — exception — why: the site has no unit dropdown; units appear only as fixed demo text
- app-list-container — exception — why: the site shows no list of records and cannot use the Angular list shell
- row-action-icons — exception — why: the site has no rows and no row actions

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Also confirm: `public/assets/legal/terms.he.json` still has the keys `version`, `title`, `updated` and `sections` (each `{ heading, paragraphs }`); the home page has the entries nav, hero, ticker, before-after, features, rooms, facts, faq, closing, footer; `@axe-core/playwright` is still a dev dependency in `package.json`. If one is not true, STOP and tell the Human.

## User Stories
- As a chef who uses a screen reader or only a keyboard, I want the whole site to work for me so that I can judge the product like anyone else.
- As a chef about to open an account, I want to read the terms and what happens to my information so that I can trust the product.
- As the owner of foodCo, I want one command that tells me what is still missing before launch so that I do not publish a half-filled site.

## Functional Requirements

### Must Have (P0)
- [ ] A terms page generated from the app's own terms file, so the two never differ
- [ ] A privacy page and an accessibility statement, with the texts below, pending the Human's approval of the wording
- [ ] A 404 page
- [ ] Every page: one `h1`, ordered headings, a skip link, landmarks, a description, Open Graph tags, a favicon and a theme colour
- [ ] Automated accessibility check with no serious or critical finding on every page
- [ ] `node site/build.mjs --check-launch` lists the missing launch facts and exits 1 until they are filled

### Should Have (P1)
- [ ] `sitemap.xml`, canonical links and the `Sitemap:` line, written only when the site's address is known
- [ ] A sharing picture (`og.png`) and structured data describing the product
- [ ] A contrast test on the colour tokens, so a future colour change cannot quietly break readability

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: none — static marketing pages outside the Angular app (decided in plan 810).
- Text pages look: the top bar and the footer of the home page (the same `nav` and `footer` entries), and between them one `.band` with a column at most 44em wide: the `h1` in the display font at `clamp(32px, 4.6vw, 58px)`, a muted line under it for the version and date, `h2` at 24px with 32px space above, paragraphs and lists in `--on-night` at 17px with line height 1.75, links in `--sage` with an underline.
- New section types:
  - `prose` — fields `title`, `meta` (string, optional, the muted line), `blocks` (each `{ heading?: string, paragraphs?: string[], list?: string[] }`).
  - `terms` — field `source` (a path from the repo root, here `public/assets/legal/terms.he.json`); renders the file's `title` as the `h1`, "גרסה `<version>` · עודכן `<updated>`" as the muted line, and each section as an `h2` with its paragraphs. A missing file or a missing key is a content error in plan 810's format.
  - `accessibility` — fields `title`, `intro` string[], `doneTitle`, `done` string[], `limitsTitle`, `limits` string[], `contactTitle`, `contactText`, `updatedLabel`; the contact name, phone, email and the date come from `site.accessibility` in `site/content/site.json`; a contact fact that is empty is left out of the page (the launch check reports it).
- `site/content/site.json` gains `"accessibility": { "coordinator": "", "phone": "", "email": "", "updated": "" }`.
- Skip link: the first element in `<body>` on every page, text "דילוג לתוכן", target `#main` on the `<main>` element (which gets `tabindex="-1"`); visually hidden until focused, then a `--on-night` pill with `--night` text at the top inline-start corner.
- Landmarks: the `nav` section renders inside `<header>`, the page's other sections inside `<main id="main">`, the `footer` section inside `<footer>`. Decorative SVG (the brand mark beside the written name, the hero underline) is `aria-hidden="true"`.
- Texts (copy exactly; the Human approves the wording in a card):
  - `privacy.he.json` — page title "פרטיות"; `prose` title "פרטיות באתר"; blocks: heading "מה האתר הזה אוסף" · "האתר הזה הוא אתר תדמית. אין בו הרשמה, טפסים או עוגיות, ואיננו אוספים בו מידע אישי."; heading "שירותים חיצוניים" · "הגופנים באתר נטענים מ־Google Fonts. בעת הטעינה הדפדפן שלכם פונה לשרתי Google, שמקבלים את כתובת ה־IP שלכם כמו בכל גלישה." · "ספק האחסון של האתר שומר רישומי גישה טכניים, כמו כתובת IP, שעה ודף, לצורכי אבטחה ותפעול."; heading "האפליקציה" · "לחיצה על פתיחת חשבון או כניסה מעבירה אתכם לאפליקציה. שם חלים תנאי השימוש של הפיילוט, שמפרטים איזה מידע נשמר ואיך מייצאים או מוחקים אותו."; heading "יצירת קשר" · "לשאלות על פרטיות אפשר לפנות אלינו בפרטי הקשר שבתחתית העמוד."
  - `accessibility.he.json` — page title "הצהרת נגישות"; title "הצהרת נגישות"; intro "אנחנו רוצים שכל אדם יוכל להשתמש באתר הזה." · "האתר נבנה לפי תקן ישראלי 5568 ברמה AA, המבוסס על הנחיות WCAG 2.1."; doneTitle "מה עשינו"; done "אפשר להגיע לכל חלק באתר ולהפעיל אותו במקלדת בלבד" · "צבעי הטקסט עומדים ביחס ניגודיות של 4.5 ל־1 לפחות" · "לכל עמוד כותרות מסודרות ואזורים מסומנים לקוראי מסך" · "כשבמכשיר מופעלת ההגדרה להפחתת תנועה, החלקים הנעים באתר נעצרים" · "האתר מותאם לטלפון ולהגדלת התצוגה עד 200%"; limitsTitle "מה עוד לא מושלם"; limits "האיורים בעמוד הבית הם הדגמות חזותיות עם נתונים לדוגמה. המידע החשוב שבהם כתוב גם בטקסט שלצידם."; contactTitle "נתקלתם בבעיה?"; contactText "כתבו או התקשרו לרכז הנגישות שלנו, ונטפל בפנייה בהקדם."; updatedLabel "ההצהרה עודכנה בתאריך"
  - `terms.he.json` — page title "תנאי שימוש"; sections nav, `terms`, footer.
  - `404.he.json` — page title "הדף לא נמצא"; `"index": false`; `prose` title "הדף לא נמצא"; one block: "הכתובת שהגעתם אליה לא קיימת." and a list with one link line; because `prose` text is plain, add to `prose` an optional field `link` (a `link`, rendered as a primary button under the blocks) with label "חזרה לעמוד הבית" and target `index.html`.
- Head tags on every page (`site/src/lib/page.mjs`): `<meta name="theme-color" content="#071412">`, `<link rel="icon" href="favicon.svg" type="image/svg+xml">`, `og:type` "website", `og:title`, `og:description`, `og:locale` "he_IL", `og:site_name` (the brand), `og:image` and `twitter:card` "summary_large_image" (the image address is absolute, so both are written only when `siteUrl` is set), `og:url` and `<link rel="canonical">` (only when `siteUrl` is set), `<meta name="robots" content="noindex">` when the page has `"index": false`. On the home page only: a `<script type="application/ld+json">` block of type `SoftwareApplication` with `name` (the brand), `applicationCategory` "BusinessApplication", `operatingSystem` "Web", `description`, `inLanguage` "he" and `url` (when set); no price, rating or review fields.
- `robots.txt`: `User-agent: *` and `Allow: /`, plus `Sitemap: <siteUrl>/sitemap.xml` when `siteUrl` is set. `sitemap.xml`: every page without `"index": false`, written only when `siteUrl` is set; otherwise the build prints `SITE_BUILD note: no siteUrl, sitemap and canonical links left out`.
- Sharing picture: 1200×630, background `--night` with the hero's sage-green glow, the brand mark and "foodCo" at the top inline-start corner, the hero headline's two lines in the display font (the second in `--sage` with the brass underline), on the left the costing card's three totals. `site/tools/og.mjs` renders this with Playwright from a small HTML template inside the script and saves `site/static/og.png`; the builder runs it once and commits the picture.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [ ] A1: Add a plain text-page section so any written page needs only a content file — section type `prose` with the fields and look in UI/UX Notes, including the optional `link` — `site/src/sections/prose.mjs`, `site/src/sections/prose.css`
- [ ] A2: Show the app's own terms on the site so the two can never differ — section type `terms` that reads the file named in `source` at build time (the build passes the repo root in `ctx`), with the errors in UI/UX Notes; the page file — `site/src/sections/terms.mjs`, `site/content/pages/terms.he.json`
- [ ] A3: Publish the privacy page with the agreed draft text — the page file with nav, `prose`, footer and the exact texts in UI/UX Notes — `site/content/pages/privacy.he.json`
- [ ] A4: Publish the accessibility statement with the contact facts kept in one place — section type `accessibility`, the `accessibility` object in `site.json`, the page file with the exact texts — `site/src/sections/accessibility.mjs`, `site/src/sections/accessibility.css`, `site/content/site.json`, `site/content/pages/accessibility.he.json`
- [ ] A5: Give a wrong address a helpful page instead of a blank one — the 404 page file; pages gain the optional `"index": false` flag in the content loader — `site/content/pages/404.he.json`, `site/src/lib/content.mjs`
- [ ] A6: Make every page readable by assistive technology — the skip link, the `header` / `main` / `footer` landmarks, `aria-hidden` on decorative SVG, exactly one `h1` per page and ordered headings (fix any section type that breaks the order) — `site/src/lib/page.mjs`, `site/src/styles/base.css`, `site/src/sections/nav.mjs`, `site/src/sections/footer.mjs`, `site/src/sections/hero.mjs`
- [ ] A7: Tell search engines and link previews what the site is — the head tags, the structured data block, `robots.txt` and `sitemap.xml` per UI/UX Notes — `site/src/lib/page.mjs`, `site/build.mjs`
- [ ] A8: Give shared links a picture — `site/tools/og.mjs` renders the sharing picture and saves it; run it once and commit the result — `site/tools/og.mjs`, `site/static/og.png`
- [ ] A9: Tell the owner what is missing before launch — `checkLaunch(site)` returns the list of empty facts (`siteUrl`; `contact.email` or `contact.whatsapp`; `accessibility.coordinator`; `accessibility.phone` or `accessibility.email`; `accessibility.updated`); `node site/build.mjs --check-launch` builds, then prints one `LAUNCH missing: <fact>` line per item and exits 1, or prints `LAUNCH ok`; a "Before going live" section in the README lists the same facts in plain words — `site/src/lib/launch.mjs`, `site/build.mjs`, `site/README.md`
- [ ] A10: Prove the pages, the tags and the accessibility with tests — `site/test/unit/pages.test.mjs` (the four pages build; terms headings and version; one `h1` and no skipped level on every page; `noindex` on 404), `site/test/unit/head.test.mjs` (description and Open Graph on every page; with a `siteUrl` fixture: canonical, `og:image`, sitemap entries, the `Sitemap:` line; without: none of them and the note line; structured data only on the home page and valid JSON), `site/test/unit/contrast.test.mjs` (reads `tokens.css`, computes WCAG contrast for the pairs in Technical Considerations, each at least 4.5), `site/test/unit/launch.test.mjs` (each empty fact is listed; a full fixture gives none), `site/test/unit/og.test.mjs` (PNG signature and 1200×630 from the file's header), `site/test/browser/a11y.test.mjs` (axe with the tags `wcag2a`, `wcag2aa`, `wcag21aa` on the five pages at 390px and 1280px: no violation of impact `serious` or `critical`; the skip-link case) — `site/test/unit/pages.test.mjs`, `site/test/unit/head.test.mjs`, `site/test/unit/contrast.test.mjs`, `site/test/unit/launch.test.mjs`, `site/test/unit/og.test.mjs`, `site/test/browser/a11y.test.mjs`
- [ ] A11: Fix what the accessibility check finds without changing the approved colours — for each axe finding, change markup, labels or opacity, never a colour token; the known candidate is the carousel's dimmed cards (plan 812 lets them fade to 0.45): raise the lowest opacity only as far as the check needs, and write the old and new values in Execution Notes — `site/src/sections/features.client.mjs`, `site/src/sections/features.css`, and any other section file a finding names

## Technical Considerations
- Dependencies: plans 810-812; `public/assets/legal/terms.he.json` (read only); `@axe-core/playwright` and `@playwright/test` (existing dev dependencies) in tests and in `site/tools/og.mjs` only.
- New files needed: three section types, four page files, `site/src/lib/launch.mjs`, `site/tools/og.mjs`, `site/static/og.png`, six test files.
- Contrast pairs for `contrast.test.mjs` (text on background): `--on-night` on `--night`, `--night-2`, `--night-3`, `--graphite`, `--umber`, `--pine`; `--on-night-muted` on `--night` and `--night-2`; `--sage` on `--night` and `--night-2`; `--brass` on `--night` and `--night-2`; `--coral` on `--night`; `--ink` on `--stone`, `--stone-2`, `--paper`; `--ink-2` on `--stone`, `--stone-2`, `--paper`; `--night` on `--on-night` and on `--brass` (button text). If a pair fails, STOP and tell the Human the pair and its ratio: a token change alters the approved look and is the Human's decision.
- The structured data block is a data script (`type="application/ld+json"`); the page's Content-Security-Policy from plan 810 does not need a change because the browser never runs it.
- The accessibility statement must stay true: each line of `done` is backed by a test or a card in this plan (keyboard — the skip-link test and the keyboard card; contrast — `contrast.test.mjs`; headings and landmarks — `pages.test.mjs` and axe; reduced motion — the tests of plans 811 and 812; phone and zoom — the smoke test and the zoom card). If a line cannot be backed, remove the line, do not weaken the check.
- Model changes: none. Backend / API: none. Auth and validation: none.
- Security surface: the `terms` section reads one file by a path fixed in the content file; reject a `source` that leaves the repo root (`..`) with a content error. No new input reaches the page unescaped.
- Data / migration: none.
- Project checks: no app or server code is touched, so the log-query item does not apply; logical CSS only; model option — the privacy and accessibility texts are written here by the Planner as drafts and approved by the Human in a card, because legal wording must be the same every time and is the owner's responsibility; no AI call is added.

## Out of Scope
- Plan 814: publishing the site and waking the app from it.
- A legal opinion on whether the business is exempt from the accessibility regulations, and legal review of the privacy text (the Human's, with a professional).
- Follow-up: a cookie notice (not needed while the site sets no cookie and runs no analytics), analytics, self-hosted fonts (which would remove the Google Fonts line from the privacy page), an English version, a manual screen-reader test by an accessibility professional.

## Critical Questions
- none

## Execution Notes
- Program: marketing site, plans 810-814, run in order.
- The privacy and accessibility texts are Planner drafts (2026-12-02); the Human approves the wording through this plan's first card.
- behaviour: a launch fact that is still empty is left out of its page instead of showing a placeholder, and `--check-launch` reports it (simplest option; a placeholder on a public legal page would be worse than a missing line).
