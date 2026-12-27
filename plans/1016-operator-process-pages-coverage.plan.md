# Plan 1016 — One page per process, and a check that no action the assistant may do is missing its skill or its page

Status: draft
Depends-on: 1013
Snapshot: 54989ed1

> Size note for the Planner: 14 paths in scope, but one of them is a folder glob that holds 76 generated files (74 process pages, a rules page and an index) and six are one-line edits of the skill files of plan 1013. The builder writes one check script, its test file and one pending list, and produces the pages with a one-off split script that lives outside the repo (in a scratch folder) and is not committed. If a run is too big, the natural cut is after A4: A1–A4 is the pages and the index (docs only), and A5–A8 are the check script, its tests, the skill links and the records.

## Problem Statement

The research of the operator program (`docs/operator/research/catalog.md`, 58 KB) describes 74 processes of the app, P01–P74, one block each: where the member does it, the data and the API, the fields, the rules, the undo, the risk class and what a skill must ask or resolve. It is one long file. The skills of plan 1013 and the actions of `server/operator/actions.json` (plan 1011) are the other two halves of the same map, and nothing keeps the three together: a new action can be switched on with no skill that teaches the model how to do it, and nobody would see it until a member's request went wrong.

This plan does two things.

1. **Cuts the catalog into one page per process**, `docs/operator/processes/Pxx-<slug>.md`, with a short header (id, title, area, the action ids it covers, the entities, the routes, the risk class, the skill that handles it), a rules page (the shared §0 of the catalog) and a README index. One page is one chunk: this is the corpus a later search or retrieval step will read ("how do I…" questions), the place a developer looks to learn what a process does, and the place a skill author starts from. The catalog file becomes a pointer, so there is one source and no second copy to drift.
2. **Adds a check, `scripts/operator-coverage.mjs`**, that fails when an action whose mode is not `off` has no skill file or no process page, and when the files disagree with each other (a page that names a skill that does not list it, an action id that exists nowhere). It is wired as an npm script and runs as an `[auto]` check. Because plan 1013 ships six skills and `actions.json` switches on actions for areas whose skills come later (recipes, purchase orders, menus), the check reads one small file, `docs/operator/coverage-pending.json`, that lists those actions with a reason; an entry that is no longer true (the action is off, unknown, or already has a skill) fails too, so the list can only shrink and every later skill plan deletes its lines.

The six skill files get a `processes` line in their header that names their pages, so a skill author finds the research and a reader of a page finds the playbook.

Docs and one script. No app code, no route, no schema.

## Goals & Success Criteria

**Primary:** a developer who adds an action to `server/operator/actions.json` with mode `confirm` and no skill sees `node scripts/operator-coverage.mjs` fail with the action's id and what is missing; a member-facing assistant therefore never offers an action that has no playbook and no page unless the pending list says so, in writing.

- [auto] `node scripts/operator-coverage.mjs` → exit 0 and its output has the line `COVERAGE: ok` with the counts of actions, skills, pages and pending entries.
- [auto] `node --test scripts/test/operator-coverage.test.mjs` passes, with these named cases (each is one `test` title in the file named):
  - "passes on a complete tree": a temporary tree (made with `--root`) with an `actions.json` of three actions (`confirm`, `auto`, `off`), two skills, three pages and an empty pending list exits 0 and prints `COVERAGE: ok`.
  - "fails when an action that is on has no skill": the `confirm` action is listed by no skill and is not pending → exit 1 and a line `COVERAGE: no skill for C1` (the action's id).
  - "fails when an action that is on has no page": no page lists the action → exit 1 and `COVERAGE: no process page for C1`.
  - "an action that is off needs neither": the `off` action has no skill and no page and the run passes.
  - "pending entries must be true": an id in the pending list that is `off`, unknown, or covered by a skill → exit 1 with `COVERAGE: pending C1 is stale (off | unknown | has skill X)`; an entry without a reason text → exit 1.
  - "a pending action may have a page and no skill": an action that is on, pending, with a page passes.
  - "fails on a broken page header": each of these exits 1 with the file name in the line: a missing key, an `id` that differs from the file name's prefix, a file name that is not `P<two digits>-<slug>.md`, a repeated `id`, an unknown action id, a `risk` that is not one of `R`, `S`, `D`, `N`, a header line that is not `key: <JSON>`, a body that does not start with `# <id> `.
  - "skill and page link both ways": a page with `skill: "suppliers"` that the skill's `processes` does not list → exit 1; a skill whose `processes` names a page that does not exist → exit 1; a skill that lists a page whose `skill` is another id → exit 1; a page whose `skill` names a skill file that does not exist → exit 1.
  - "every skill names its pages": a skill file with no `processes` line or an empty one → exit 1.
  - "the index must list every page": a README that lacks a page's link → exit 1; `--write-index` writes the table (id, title, area, actions, skill, risk, one row per page in id order) and a second run changes nothing.
  - "the npm script is wired": `package.json` has `scripts["operator:coverage"]` equal to `node scripts/operator-coverage.mjs`.
  - "the real repo is clean": run against the repository root it exits 0, finds exactly the pages `P01` to `P74` with no gap, and every skill of `server/operator/skills/` has at least one page.
- [auto] `node scripts/kit-manifest-check.mjs` → exit 0.
- [auto] `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/plan-ledger-check.mjs` → exit 0.
- [human] `docs/operator/processes/README.md` open in the editor · read the table · 74 rows with the id, a title, the area letter, the action ids, the skill and the risk class; the six skills of plan 1013 appear in their rows; click `P18` · the page opens and tells how a member adds a supplier and what the assistant must ask before it proposes one.
- [human] `docs/operator/coverage-pending.json` open in the editor · read the lines · each action that is on and has no skill has one line with a reason in plain words ("recipes skill, a later plan"), and nothing in the list is a thing you want the assistant to do already.

## Execution Mode
- Parallel: yes
- Concurrent plans: any plan that does not write `docs/operator/**`, `server/operator/skills/`, `package.json` or `docs/workflow-kit/manifest.json`
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
scripts/operator-coverage.mjs
scripts/test/operator-coverage.test.mjs
package.json
docs/operator/processes/**
docs/operator/coverage-pending.json
docs/operator/research/catalog.md
server/operator/skills/suppliers.md
server/operator/skills/clients.md
server/operator/skills/products.md
server/operator/skills/waste.md
server/operator/skills/events-intake.md
server/operator/skills/reads.md
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- none — the scope holds documentation (`docs/operator/**`), the header lines of six skill files, one check script and one npm script line; no route, schema, service, query or model call is touched, so no invariant of `docs/brain/invariants.md` is touched.

## Reuse Check

- none — `scripts/operator-coverage.mjs` is a node check script (like `scripts/breadcrumbs-check.mjs`): it adds no component, util, pipe, service or `.c-*` class. It reads the `key: <JSON>` header lines of the skill files and the pages with its own 12-line reader instead of `server/operator/skills.js`, on purpose: the check must run before `pnpm run build:schemas` (the loader needs the built schemas) and a check that fails when the loader fails would hide which file is wrong.

## Adopt Check

- none — why: no rung-4 row; `package.json` is in scope only for one `scripts` line (`operator:coverage`) and no dependency is added; the header reader is a dozen lines, not a YAML package

## Defaults

- confirm-destructive-action — exception — why: nothing is deleted or discarded in the app; docs and a check script only
- unsaved-changes-on-leave — exception — why: no form and no screen
- deleted-product-keeps-recipe-row — exception — why: no product or recipe is touched
- ai-knows-now — exception — why: no prompt is written or changed; the skill header lines are not prompt text
- empty-state-on-list — exception — why: no list and no screen is built; the README table is a document
- app-list-container — exception — why: no list of records is built; docs only
- row-action-icons — exception — why: no list rows exist; docs only
- loader-centered — exception — why: no loader is built; docs only
- loading-and-error-states — exception — why: no screen; the check prints its problems and exits 1
- one-breakpoint-set — exception — why: no stylesheet
- unit-dropdown-add — exception — why: no dropdown and no unit is written

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Symbols this plan relies on: `docs/operator/research/catalog.md` with its sections `0.` to `0.5` and the process headings `### P01` … `### P74` (74 of them); `server/operator/actions.json` (array of `{ id, entity, kind, mode, roles, money, label }`) from plan 1011; the six skill files of plan 1013 in `server/operator/skills/` with their `actions` and (optional) `processes` header lines; the action ids of `docs/operator/actions.md` (R1–R6, A1–A5, B1–B4, C1–C7, D1–D4, E1–E9, F1–F7, G1–G4, J1–J2, L1–L2); the scripts `scripts/kit-manifest-check.mjs`, `scripts/breadcrumbs-check.mjs`, `scripts/plan-ledger-check.mjs`. The builder reads `actions.json` first: its real ids and modes decide the pending list, not the table below.

## User Stories
- As Dandan, I want a check that fails when the assistant may do something nobody wrote a playbook or a page for, so that I never find out by a member's wrong card.
- As a developer writing the next skill, I want the process page of the task in one small file with its fields, rules and undo, so that I do not read a 58 KB catalog to write 40 lines.
- As a developer, I want every skill to say which pages it came from and every page to say which skill handles it, so that a change in one points me to the other.

## Functional Requirements

### Must Have (P0)
- [ ] `docs/operator/processes/Pxx-<slug>.md` for every process P01–P74 of the catalog: a header of `key: <JSON>` lines between two `---` lines — `id` (`"P18"`), `title` (the catalog heading's words), `area` (the catalog section letter and name), `actions` (action ids), `entities` (the entity types it reads or writes), `routes` (the page routes and API routes the block names), `risk` (`"R"`, `"S"`, `"D"` or `"N"`, the first class the block names), `skill` (a skill id or `null`) — then the catalog block unchanged under `# P18 Add a supplier` (the heading's `###` becomes `#`). The slug is the title in lower-case ASCII words joined by `-`.
- [ ] `docs/operator/processes/00-rules.md`: the shared sections `0.` to `0.5` of the catalog, unchanged, under a `#` heading; `docs/operator/processes/README.md`: what the folder is, how a page is made, the link to `00-rules.md` and the table of all pages, written by `node scripts/operator-coverage.mjs --write-index`.
- [ ] `docs/operator/research/catalog.md` becomes about 15 lines: what it was, that the processes moved to `docs/operator/processes/`, and a list of the 74 ids with their titles as links, so the other research files that mention `catalog.md` still find the processes.
- [ ] The action ids per page follow this table (decided by Claude from `docs/operator/actions.md`; a process that has no action row gets `[]`): P01 A1 · P02 A2 · P03 A5 · P04 A3 · P05 A1, A2 · P06 A4 · P07, P08 none · P09 R4 · P10 R1 · P11 B1 · P12 B2 · P13 B1 · P14 B3 · P15 none · P16 B4 · P17 R1 · P18 C1 · P19 C2 · P20 C3 · P21 none · P22 C4 · P23 C5 · P24 C6 · P25 C7 · P26 D2, D3 · P27 D4 · P28 D1 · P29 R2 · P30 E1 · P31 E2 · P32 E3 · P33 E4 · P34 E6 · P35 E5, E6 · P36 E7 · P37 E7 · P38 none · P39 E7 · P40 E8 · P41, P42 none · P43 R3 · P44 E9 · P45 E9 · P46 F1 · P47 F2 · P48 F3 · P49 F4 · P50 none · P51 F5 · P52 F6 · P53 none · P54 F7 · P55, P56 none · P57 G1 · P58 G2 · P59, P60 none · P61 G3 · P62 G3 · P63 none · P64 G4 · P65 G4 · P66 none · P67 J2 · P68 J2 · P69 J2 · P70 J1 · P71 R5 · P72 J2 · P73 R6 · P74 L1, L2. Every action id of `actions.json` appears on at least one page.
- [ ] `skill` of a page is the id of the skill file whose `actions` share an id with the page's `actions`, else `null`; the `processes` line of that skill file lists exactly the pages that name it.
- [ ] `scripts/operator-coverage.mjs` with the checks of the Done-when, `--root=<dir>` (the tree to check, default the repository root), `--write-index`, one line `COVERAGE: <problem>` per problem on stdout, exit 1 on any problem, and `COVERAGE: ok (<A> actions, <S> skills, <P> pages, <K> pending)` on success.
- [ ] `docs/operator/coverage-pending.json`: an object `{ "<action id>": "<reason in plain words>" }` listing every action that is not `off` and has no skill. Expected from the defaults of `docs/operator/actions.md`: A3, A4, B1, B2, B3, B4, C4, D2, D4, E4, E5, E7, E8, E9, F6, G1, G3, J1, L1, and any R id that the `reads` skill leaves out; the builder derives the real list from `actions.json` and the skill files, never from this sentence.
- [ ] `package.json` gets the script `"operator:coverage": "node scripts/operator-coverage.mjs"`.

### Should Have (P1)
- [ ] The README table links each id to its page and each skill id to its file.

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: none — no screen: docs and a check script only
- No translation keys, no template, no stylesheet.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Split the catalog into pages with a throwaway script — in a scratch folder outside the repo, write a one-off node script that reads `catalog.md`, writes `00-rules.md` from sections 0.–0.5, and for each `### Pxx` block writes `Pxx-<slug>.md` with the header lines of the Must Have (`actions` from the table, `entities` from the `entity` and `/data/<type>` words of the block's `Data:` line, `routes` from the paths in backticks of its `UI:` and `Data:` lines, `risk` from its `Risk` word, `skill` left `null` for now); run it, read five pages of different areas by eye, then delete the script — docs/operator/processes/**
- [x] A2: Check that nothing was lost — the 74 pages together hold every line of the 74 catalog blocks (compare line counts and the text of three long blocks, P01, P30 and P70, with the catalog's text from git); fix the header lines that came out empty by hand — docs/operator/processes/**
- [x] A3: Turn the catalog into a pointer — about 15 lines, with the list of the 74 ids and titles as links to the pages — docs/operator/research/catalog.md
- [x] A4: Write the check script — read `actions.json`, the skill files' `actions` and `processes`, the page headers, `coverage-pending.json` and the README; the problems of the Done-when, one `COVERAGE:` line each; `--root`; `--write-index` writes the README's table between two marker comments and leaves the text around them alone — scripts/operator-coverage.mjs
- [x] A5: Write the pending list and link the skills — set each page's `skill` from the six skill files' `actions`; add to each skill file one header line `processes: ["P18", "P19", "P20"]` (its own pages, no body change, the 40-line body limit of plan 1013 stays true); write `coverage-pending.json` from what the script reports; run `--write-index`; run the script until it prints `COVERAGE: ok` — docs/operator/processes/**, docs/operator/coverage-pending.json, server/operator/skills/suppliers.md, server/operator/skills/clients.md, server/operator/skills/products.md, server/operator/skills/waste.md, server/operator/skills/events-intake.md, server/operator/skills/reads.md
- [x] A6: Wire the npm script — one line in `scripts`; the test case "the npm script is wired" proves it — package.json
- [x] A7: Prove the check with temporary trees — `scripts/test/operator-coverage.test.mjs` builds a small tree in the system temp folder for each case (an `actions.json`, skill files, pages, a README, a pending list), runs the script with `--root` through `node:child_process`, and asserts the exit code and the `COVERAGE:` line; one `test` per [auto] item that names the file; the last case runs against the real repo root — scripts/test/operator-coverage.test.mjs
- [x] A8: Record the new files — add the script and its test to the kit manifest the way the other project scripts are listed, then run `node scripts/kit-manifest-check.mjs` — docs/workflow-kit/manifest.json

## Technical Considerations
- Dependencies: plan 1013 (the skill files and their headers), plan 1011 (`actions.json`), `docs/operator/research/catalog.md` (the source, rewritten here).
- New files needed: `scripts/operator-coverage.mjs`, `scripts/test/operator-coverage.test.mjs`, `docs/operator/coverage-pending.json`, `docs/operator/processes/README.md`, `00-rules.md` and 74 `Pxx-<slug>.md`.
- Model changes: none. Backend / API: none.
- Auth and validation: none; the script reads repository files only and writes only the README table, and only with `--write-index`.
- Security surface: none; no network, no secret, no database. The process pages contain file and line references and no business data.
- Data / migration: none.
- Model option (plan check): no model step; the split is a mechanical text job and the check is plain code. Writing the `entities`, `routes` and `risk` header lines by script from the block text is the cheap path; the builder reads five pages by eye to confirm.
- Known limits: the check proves the files agree with each other, not that a skill is good (plan 1015's scenario evals do that). A page's `actions` come from a table written from `docs/operator/actions.md`; when that table and a later `actions.json` disagree, the check says which id has no page.
- Project checks: `node scripts/operator-coverage.mjs`; `node --test scripts/test/operator-coverage.test.mjs`; `node scripts/kit-manifest-check.mjs`; `node scripts/breadcrumbs-check.mjs`; `node scripts/plan-ledger-check.mjs`; no page, so no recipe and no dictionary key.

## Out of Scope
- Writing more skills, or filling the pending list's actions (each later skill plan removes its own lines).
- A search or retrieval step over the pages, an embedding index, a model reading the pages at run time.
- Generating the pages from the code (the field tables stay in `docs/operator/research/fields-reference.md`).
- Changing `server/operator/actions.json`, the skill loader or the skill bodies (plans 1011 and 1013).
- Wiring the check into CI beyond the `[auto]` item and the npm script.

## Critical Questions
- Q: What happens to an action that is on but whose skill comes later? A: it goes in `coverage-pending.json` with a reason, and the check fails when the entry stops being true (decided by Claude: `actions.json` switches on whole areas by the owner's decisions, and failing until every skill exists would make the check useless today; a visible list that can only shrink keeps the promise honest).
- Q: Does an action that is `off` need a page? A: no (decided by Claude: the pages describe what a member does, and every process has a page anyway; the check only asks for what the assistant may really do).
- Q: Does an action that is on need a page even when it is pending? A: yes (decided by Claude: pages are research that already exists for all 74 processes; only skills are missing).
- Q: Does the catalog stay as a second copy? A: no, it becomes a pointer (decided by Claude: two copies would drift, and the other research files only need the ids to stay findable).
- Q: Who decides which skill a page belongs to? A: the skill file's `actions` (decided by Claude: one source; the page's `skill` and the skill's `processes` are both derived from it and the check proves they agree).
- Q: Why does the script read the skill headers itself? A: so it runs before the schemas are built and names the broken file (decided by Claude: a check that depends on the loader hides which file is wrong; the loader's own test proves the skill files).
- Q: Which actions map to which page? A: the table of the Must Have (decided by Claude: `docs/operator/actions.md` names the actions by task and the catalog by process; where one process serves two actions, both are listed; processes with no action row get an empty list and still get a page).

## Execution Notes

- Drafted 2026-12-25 against the shared names of the operator program; the plan's gate checks were run from the wt-1 folder with `--plan` on the scratch file.
- A1/A2: one-off split script in the temp folder (deleted): 74 pages + 00-rules.md; compared with the catalog at HEAD: 180 block lines and 27 rule lines, 0 lost (P01 7 lines, P30 5, P70 3). Empty entities and routes, and the risk of P49, P58, P74, filled by hand.
- `node scripts/operator-coverage.mjs` -> exit 0, `COVERAGE: ok (66 actions, 6 skills, 74 pages, 34 pending)`.
- `node --test scripts/test/operator-coverage.test.mjs` -> exit 0, 12 pass, 0 fail.
- `node scripts/kit-manifest-check.mjs` -> exit 0, `KIT_MANIFEST: ok - 546 classified, 0 unclassified`.
- A short id of the action table (A5, B1, E9 ...) stands for every action id of actions.json under it (A5.trash, A5.restore ...). The P70 title is cut at its colon.
