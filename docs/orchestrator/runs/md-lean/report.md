# Orchestrator run md-lean

Run branch: `orch/md-lean` (from `origin/main` at 23f2601) · started 2026-11-28T20:27:52.697Z · finished 2026-11-28T22:27:34.309Z
Result: 2 merged, 0 parked, skipped or left out, 2 in the run (counted from git and status.json).
`main` untouched: yes — origin/main is 23f2601.

Final gate: ok (attempt 1)

## Decided without you

5 decision(s) the run made itself. Read them before `merge it`; each says how to undo it.

### Questions up front (1)

- plan 775 · advisor · readiness: the question up front (tests and manifest the plan needs) answered: approved: server/test/menu-design-ai-clean.test.js
  - why: scope: 1 named file(s), none sensitive — the same rule as a scope ask
  - undo: before merge it: on the run branch, drop those lines from the plan's scope block and git checkout origin/main -- server/test/menu-design-ai-clean.test.js

### Tests that check less (4)

- plan 774 · test changed — fewer checks?: src/app/shared/menu-designer/menu-designer.component.spec.ts: 46 → 40 checks
  - why: an existing test the plan changed now checks less; it may be right (an old check removed on purpose) or a test bent to pass
  - undo: read the diff: git diff dbbcb913^1 dbbcb913 -- src/app/shared/menu-designer/menu-designer.component.spec.ts
- plan 775 · test changed — fewer checks?: server/test/ai-menu-design.test.js: 68 → 31 checks
  - why: an existing test the plan changed now checks less; it may be right (an old check removed on purpose) or a test bent to pass
  - undo: read the diff: git diff cc9fb003^1 cc9fb003 -- server/test/ai-menu-design.test.js
- plan 775 · test changed — fewer checks?: server/test/menu-design-ai-clean.test.js: 38 → 26 checks
  - why: an existing test the plan changed now checks less; it may be right (an old check removed on purpose) or a test bent to pass
  - undo: read the diff: git diff cc9fb003^1 cc9fb003 -- server/test/menu-design-ai-clean.test.js
- plan 775 · test changed — fewer checks?: src/app/core/services/menu-design-ai.service.spec.ts: 13 → 11 checks
  - why: an existing test the plan changed now checks less; it may be right (an old check removed on purpose) or a test bent to pass
  - undo: read the diff: git diff cc9fb003^1 cc9fb003 -- src/app/core/services/menu-design-ai.service.spec.ts

## Plans

| Plan | State | Rounds | Builder tier | Merge | Why |
| --- | --- | --- | --- | --- | --- |
| 774 Menu designs may use any free Google font that writes Hebrew, not only our 14 | merged | 0 | build | dbbcb91 |  |
| 775 A lean menu designer: the AI makes the picture, the chef only fine-tunes | merged | 0 | build | cc9fb00 |  |

## Scorecard

- Wall: 118 min · gate passes: 2 · asks raised mid-run: 0
- Minutes per state (summed over plans): building 84.7 · gate 22.5 · checking 4 · merging 2
- Checks left out (cached, skipped, not run, same tree): 0, about 0 min saved

## App errors since the run started

Command (from the main folder): `node scripts/log-query.mjs --since=2026-11-28T20:27:52.697Z --level=error`
Exit code: 0

```text
SKIP: no database configured
```

## Decisions

triage: shadow · agreement (last 50): 56% · collapsed: 0 · ask: 0 · follow-ups: 0

### Not triaged

- D1 · 774 · none · behaviour: the refresh script also writes google-hebrew-fonts.generated.ts beside the JSON, because importing the JSON needs a tsconfig change outside the scope; --check fails when the two differ — reverse: set resolveJsonModule in both tsconfigs, import the JSON and delete the generated file
- D2 · 774 · none · behaviour: the font list has a second header «כל שאר הגופנים» under «מומלצים» and a no-match row «לא נמצא גופן בשם הזה» (two dictionary keys the plan did not name) — reverse: change or remove menu_design_font_more and menu_design_font_no_match
- D3 · 774 · none · behaviour: the chosen family is written in its own font beside each slot label, and the search empties after a pick — reverse: drop the data-font-chosen span and the query reset in onFontPick
- D4 · 774 · none · behaviour: a tap on a font search that already has the focus opens its list again — reverse: remove onFontSearchClick from menu-designer.component
- D5 · 774 · none · behaviour: a font link asks for weights 300, 400 and 700 where the family has them (else its first weight), not every catalog weight — reverse: change MENU_WEIGHTS and familyQuery in menu-font-catalog.ts
- D6 · 774 · none · behaviour: the AI is asked for {family, kind}; an unknown name without a kind takes the kind of the slot it replaces (also for a picture's design), and the nearest family is chosen by shared name words, then weight, then suggested order — reverse: change answeredFamily in server/utils/menu-design-ai.js and nearestCatalogFont
- D7 · 774 · none · seen: server/services/menu-pdf/fonts.js:15 — the 'embedded' font mode carries only Heebo and Frank Ruhl Libre, so a PDF made in that mode would not draw any other font; today only the pdf-smoke route and its tests use it
- D8 · 775 · none · behaviour: the veil slider is always in the fine-tune section and is disabled while the background is not a picture — reverse: show it only for a picture background.
- D9 · 775 · none · removes: change in words on a design with no background picture (the box now shows only with a picture background, or while there is an AI change to undo) — reverse: drop showsRefine in menu-designer.component.ts.
- D10 · 775 · none · behaviour: the two pictures show inside the AI box; only the picked one is uploaded, and both leave the screen after the pick (a failed upload keeps them) — reverse: keep choices_ after a pick.
- D11 · 775 · none · behaviour: a ready background is set to fill the page (not tiled) and leaves frame, divider and veil as they were — reverse: drop imageFit 'cover' in uploadImage.
- D12 · 775 · none · behaviour: uploading a logo also sets it to show at the top, as there is no placement control any more — reverse: keep the stored placement in uploadImage.
- D13 · 775 · none · behaviour: the designs list intro no longer names a frame — reverse: restore the word in menu_designs_intro.
- D14 · 775 · none · seen: e2e/ui/765-3.spec.ts:30 fills the business name without opening «כוונון», so it needs a click on menu-design-fine-tune first (outside the scope).
- D15 · 775 · none · seen: src/app/core/services/breadcrumbs.md:72 still says the AI service makes variants and refine calls (outside the scope).
- D16 · 775 · none · seen: server/services/menu-pdf.js:141 screenshotUrl and the isSafeUrl export at server/routes/ai.js:1897 no longer have a caller in the app (outside the scope).

## Run notes

- 775: decided without the Human: advisor · readiness: the question up front (tests and manifest the plan needs) answered: approved: server/test/menu-design-ai-clean.test.js
- 774: the folder foodVibe1.0-orch-md-lean-774 was installed (root, scripts, server)
- 774: the folder foodVibe1.0-orch-merge-md-lean was installed (root, scripts, server)
- 774: decided without the Human: test changed — fewer checks?: src/app/shared/menu-designer/menu-designer.component.spec.ts: 46 → 40 checks
- 775: the folder foodVibe1.0-orch-md-lean-775 was installed (root, scripts, server)
- 775: builder left undone (round 0): [ui] e2e/ui/775-1.spec.ts: written, not run; [human] items: left for the Human
- 775: [ui] `e2e/ui/775-1.spec.ts` (AI routes stubbed): `/menu-design/new` shows «מהתפריט שלי» and «תיארו במילים», no: written, not run — checked by the run's [ui] step / the Human
- 775: decided without the Human: test changed — fewer checks?: server/test/ai-menu-design.test.js: 68 → 31 checks
- 775: decided without the Human: test changed — fewer checks?: server/test/menu-design-ai-clean.test.js: 38 → 26 checks
- 775: decided without the Human: test changed — fewer checks?: src/app/core/services/menu-design-ai.service.spec.ts: 13 → 11 checks
- FINAL: same tree as plan 775's gate — node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm, pnpm run build, pnpm run lint, pnpm run test:ci, node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs --checkout-branch
- make this a default? the font list has a second header «כל שאר הגופנים» under «מומלצים» and a no-match row «לא נמצא גופן בשם הזה» (two dictionary keys the plan did not name) — reverse: change or remove menu_design_font_mo (trigger: list) — reply: default yes run-list
- make this a default? the two pictures show inside the AI box; only the picked one is uploaded, and both leave the screen after the pick (a failed upload keeps them) — reverse: keep choices_ after a pick. (trigger: screen) — reply: default yes run-screen

## Models per agent

- 774 builder: sonnet
- 774 reviewer: sonnet
- 775 builder: sonnet
- 775 reviewer: sonnet

## What only the Human can do

### Removed behaviour — check before merging the PR

1. 775: D9 removes: change in words on a design with no background picture (the box now shows only with a picture background, or while there is an AI change to undo) — reverse: drop showsRefine in menu-designer.component.ts. — open the screen; accept: decisions: ok · keep it: D9 ✗ restore

### The plans' [human] items (no UI check ran)

2. 775: `e2e/ui/775-1.spec.ts` (AI routes stubbed): `/menu-design/new` shows «מהתפריט שלי» and «תיארו במילים», no — a [ui] card no script could check and the browser step was off; on a page not named
3. 774 Menu designs may use any free Google font that writes Hebrew, not only our 14: In the designer, search for a Hebrew Google font outside the 14 (for example «Rubik Dirt» or «Gveret Levin»),
4. 775 A lean menu designer: the AI makes the picture, the chef only fine-tunes: the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page — here: with the server stopped, «תיארו במילים» shows «לא הצלחנו ליצור עיצובים» with «נסו שוב» and the current design stays.
5. 775 A lean menu designer: the AI makes the picture, the chef only fine-tunes: On the phone: the designer fits without long scrolling; describe a look in a few words and pick one of the

- Review and merge the run branch (PowerShell, one line each):

```powershell
git fetch origin
gh pr create --base main --head orch/md-lean --title "Orchestrator run md-lean" --body-file .claude\orchestrator-runs\md-lean.md
```

Context added by learning: 3.7k chars across 6 roles

Trend (last 3 runs): ✗ per plan 0 → 0 → - · fix rounds per plan 0 → 0 → 0 · parked 1 → 0 → 0
