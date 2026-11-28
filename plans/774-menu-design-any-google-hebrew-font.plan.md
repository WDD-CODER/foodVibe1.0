# Plan 774 — Menu designs may use any free Google font that writes Hebrew, not only our 14

Status: draft
Depends-on: 766
Track: code
Snapshot: 5ae2038aff9e692a8ac6c59c75d6656e5f44cc94

## Problem Statement
Dandan, 2026-11-28: a design from his own menu picture must not be limited to our 14 curated fonts. Today
`menuDesignSchema.fonts.*` is an enum of `MENU_FONT_IDS` (plan 764), the template and the AI map every font to that
list. Google Fonts serves dozens of free families with Hebrew letters, each loadable by name. The AI should name the
font it sees; when Google has it with Hebrew, it is used as is, otherwise the closest Google Hebrew family. Paid
foundry fonts cannot be downloaded for him; the closest free match stands in (uploading a font file he owns is a
later step).

## Goals & Success Criteria
**Primary:** a design stores any Google family that has the Hebrew subset; the designer, the PDF and the editor load
it by name; the 14 stay as suggestions.

- [auto] `pnpm run test:server` exits 0, including: the schema accepts `"Rubik Dirt"`-style names that are in the
  catalog and refuses a name that is not; an old design saved with an id (`"heebo"`) still parses and reads as `"Heebo"`;
  `renderMenuDocument` builds one Google Fonts link naming the three families with weights the catalog lists for them
  (never a weight a family lacks); the AI colors-and-fonts cleaner maps a named font to itself when it is in the
  catalog and to the nearest catalog family of the same kind when it is not.
- [auto] `pnpm run test:ci` exits 0, including the font picker spec: typing filters the full catalog; the 14 curated
  ones show first as suggestions.
- [auto] `node scripts/menu-fonts-catalog.mjs --check` exits 0 (the committed catalog file parses; every curated id is in it).
- [auto] `npm run build` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] In the designer, search for a Hebrew Google font outside the 14 (for example «Rubik Dirt» or «Gveret Levin»),
  pick it for the dish names: the sample menu shows it, and after saving and reopening it is still there.

## Execution Mode
- Parallel: no
- Isolated DB: no

## Read-Write Scope

```scope
shared/schemas/menu-design/**
shared/schemas/entities/menu-design.schema.ts
shared/schemas/ai-menu-design.schema.ts
server/utils/menu-design-ai.js
scripts/menu-fonts-catalog.mjs
scripts/test/menu-fonts-catalog.test.mjs
src/app/core/utils/menu-fonts-link.util.ts
src/app/core/utils/menu-fonts-link.util.spec.ts
src/app/shared/menu-designer/**
src/app/pages/menu-design/**
server/test/menu-design-template.test.js
server/test/menu-design-schema.test.js
server/test/menu-design-ai-clean.test.js
server/test/menu-design-from-image.test.js
server/test/ai-menu-design.test.js
public/assets/data/dictionary.json
docs/menu-design/menu-design-map.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file
outside the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done
in-scope; offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-4: preserves — the font field stays defined once in `shared/schemas`; it widens from an enum to a catalog-checked family name, with old ids read through a preprocess, and the server still validates every write.
- INV-6: preserves — the AI font naming runs in the existing server-side cleaner; no browser key.

## Reuse Check

- Google Hebrew font catalog `shared/schemas/menu-design/google-hebrew-fonts.json` + `menu-font-catalog.ts` — family: helpers — rung: 3 — why: extends `menu-fonts.ts` (plan 764) from 14 entries to the catalog; the 14 become `suggested: true`.
- `scripts/menu-fonts-catalog.mjs` (refresh / check) — family: none — rung: 4 — why: no script in the repo fetches an outside catalog; small, runs by hand, writes one JSON file.
- font search in the designer — family: search-combobox — rung: 2 — why: the existing search picker with the catalog as options.

## Adopt Check
- scripts/menu-fonts-catalog.mjs (refresh / check) — verdict: skip — why: a 40-line fetch-and-filter of one public JSON; the data source is the row below.
- Google Hebrew font list — candidate: Google Fonts public metadata (`https://fonts.google.com/metadata/fonts`, families with the `hebrew` subset and their weights) — considered: Google Fonts Developer API (needs a key), a hand-kept list — verdict: build — license: OFL/Apache fonts, metadata public — why: a dated JSON snapshot in the repo, refreshed by a script; no runtime call, no key.

## Defaults

- app-list-container — exception — why: no list page; a search picker inside the designer.
- row-action-icons — exception — why: no rows with edit or delete actions; picker rows only select a font.
- empty-state-on-list — exception — why: no list screen; a search picker whose no-match row is its existing empty text.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`.

## User Stories
- As a chef, I want my menu's own font (or the closest free one) to be found automatically so that my designs look like my menu.

## Functional Requirements

### Must Have (P0)
- [ ] `scripts/menu-fonts-catalog.mjs`: fetches the public Google Fonts metadata, keeps families with the `hebrew`
  subset, writes `shared/schemas/menu-design/google-hebrew-fonts.json` = `[{ family, category, weights }]` sorted by
  family, plus `asOf`. `--check` validates the file. Run once in this plan; the file is committed.
- [ ] `menu-font-catalog.ts`: `isCatalogFont(family)`, `catalogFont(family)`, `nearestCatalogFont(name, kind)`; the 14
  of `MENU_FONTS` are marked suggested and kept first.
- [ ] Schema: `fonts.title|section|dish` = a family string that `isCatalogFont` accepts; a z.preprocess maps a legacy
  `MENU_FONT_IDS` id to its family, so stored designs keep working without a migration.
- [ ] Template + browser font link: weights come from the catalog entry; the fallback stack from its category.
- [ ] AI (plan 766 refine/variants and plan 773 from-image): the prompt asks for the font's family name as seen; the
  cleaner keeps it when in the catalog, else `nearestCatalogFont`; never an unknown name stored.
- [ ] Designer: the three font controls become one search picker each over the catalog, suggestions first, each row
  drawn in its own font (loaded lazily, one link per visible family batch).

## UI/UX Notes
- Dictionary: `menu_design_font_search` «חיפוש גופן», `menu_design_font_suggested` «מומלצים».
- Page recipe: none — no new page; controls inside the existing designer (plan 765).

## Atomic Sub-tasks

- [x] A1: Keep a dated list of every free Google font that writes Hebrew, with a script that refreshes it — catalog script, JSON snapshot, --check, test — scripts/menu-fonts-catalog.mjs, shared/schemas/menu-design/google-hebrew-fonts.json, scripts/test/menu-fonts-catalog.test.mjs
- [x] A2: Let a design store any font from that list while old designs keep working — catalog helpers, schema preprocess, tests — shared/schemas/menu-design/menu-font-catalog.ts, shared/schemas/entities/menu-design.schema.ts, server/test/menu-design-schema.test.js
- [x] A3: Load any listed font by name in the sample menu, the PDF and the app — template link and fallback from the catalog — shared/schemas/menu-design/menu-template.ts, src/app/core/utils/menu-fonts-link.util.ts, server/test/menu-design-template.test.js
- [x] A4: Have the AI name the font it sees and fall back to the closest free one — prompts and cleaner — server/utils/menu-design-ai.js, shared/schemas/ai-menu-design.schema.ts, server/test/menu-design-ai-clean.test.js
- [x] A5: Pick any listed font in the designer with a search, the suggested ones first — search picker per font slot, Hebrew texts, spec — src/app/shared/menu-designer/**, public/assets/data/dictionary.json

## Technical Considerations
- Dependencies: plans 764, 765, 766, 773.
- Backend / API: none new.
- Auth and validation: the schema check above.
- Security surface: font names go into a Google Fonts URL — only catalog names, URL-encoded; no free text reaches the URL.
- Data / migration: none — legacy ids read through the preprocess.

## Out of Scope
- Uploading a font file the chef owns; paid foundry fonts.

## Critical Questions
- none

## Execution Notes
- Planner 2026-11-28: Depends-on names 766, not 773: 773's code is on main (PR #698); it stays open only for its human trial (A1, needs billing on the key).
- Builder 2026-11-28: the shared build and Angular read no JSON without a tsconfig change (outside the scope; trying it gave
  `error TS2732`), so the refresh script also writes `google-hebrew-fonts.generated.ts` beside the JSON; `--check` fails
  when the two differ. The JSON is `{ asOf, fonts: [{ family, category, weights }] }`: 62 families.
- Builder 2026-11-28: the font search is `app-search-combobox` inside the designer (Reuse Check, rung 2); the only new
  piece is `menu-font-row.directive.ts`, which loads a row's font when the row is on screen.
- Evidence: `node scripts/menu-fonts-catalog.mjs --check` → exit 0, `menu font catalog ok: 62 families, as of 2026-11-28`.
- Evidence: `node --test scripts/test/menu-fonts-catalog.test.mjs` → exit 0, pass 5, fail 0.
- Evidence: `pnpm run test:server` → exit 0, 158 files, 2163 tests passed.
- Evidence: `pnpm run test:ci` → exit 0, TOTAL 2920 SUCCESS (includes `menu-designer-font-search.spec.ts`).
- Evidence: `pnpm run build`, `npm run build`, `pnpm run lint` → exit 0 (lint: 0 errors).
- Evidence: `node scripts/log-query.mjs --since=plan-start --level=error` → `SKIP: no database configured`, no entries.
- Evidence: one request to Google Fonts per catalog family, at the address the app builds → 62 families, 0 refused.
- The `[human]` item (pick a font in the designer, save, reopen) is the Human's; not run here.
